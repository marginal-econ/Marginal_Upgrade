import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { setRuntimeEnv } from "../src/server/env";
import { gradeEssay } from "../src/lib/examiner/grade.server";
import {
  isEvaluativeQuestion,
  TARIFF_SPLIT_8_LEGACY,
  TARIFF_SPLITS,
} from "../src/lib/examiner/config";

const envPath = path.resolve(process.cwd(), ".env");
const envObj: Record<string, string> = {};
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const idx = t.indexOf("=");
    if (idx > 0) {
      const k = t.slice(0, idx).trim();
      const v = t.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
      process.env[k] = v;
      envObj[k] = v;
    }
  }
}
setRuntimeEnv(envObj);

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.BACKEND_URL!,
  process.env.SUPABASE_SECRET_KEY || process.env.BACKEND_SERVICE_ROLE_KEY!,
);

function getSplit(question: string, maxMark: number) {
  if (maxMark === 8 && !isEvaluativeQuestion(question)) return TARIFF_SPLIT_8_LEGACY;
  return TARIFF_SPLITS[maxMark] ?? { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 };
}

async function runPool<T, R>(items: T[], concurrency: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        out[idx] = await fn(items[idx], idx);
      }
    }),
  );
  return out;
}

function summarize(label: string, rows: any[]) {
  const valid = rows.filter((r) => !r.error);
  if (valid.length === 0) return;
  const mae = valid.reduce((s, r) => s + r.absError, 0) / valid.length;
  const avgMax = valid.reduce((s, r) => s + r.tariff, 0) / valid.length;
  const acc = Math.max(0, (1 - mae / avgMax) * 100);
  const exact = (valid.filter((r) => r.absError === 0).length / valid.length) * 100;
  const w1 = (valid.filter((r) => r.absError <= 1).length / valid.length) * 100;
  const w2 = (valid.filter((r) => r.absError <= 2).length / valid.length) * 100;
  const tail3 = valid.filter((r) => r.absError >= 3).length;
  const bias = valid.reduce((s, r) => s + r.signedError, 0) / valid.length;
  console.log(
    `${label.padEnd(8)} | n=${String(valid.length).padStart(2)} | Acc=${acc.toFixed(1)}% | MAE=${mae.toFixed(2)} | Exact=${exact.toFixed(0)}% | ±1=${w1.toFixed(0)}% | ±2=${w2.toFixed(0)}% | Tail(>=3)=${tail3} | Bias=${bias >= 0 ? "+" : ""}${bias.toFixed(2)}`,
  );
}

async function main() {
  const { data, error } = await supabase
    .from("calibration_anchors")
    .select("id, question, essay_text, mark, max_mark, band_label")
    .eq("active", true)
    .order("max_mark", { ascending: true });
  if (error || !data) throw new Error(error?.message || "No anchors");

  console.log(`\n=== MARGINAL V9 LIVE CAMBRIDGE ECR BENCHMARK (${data.length} scripts, LOO) ===\n`);

  const results = await runPool(data, 3, async (row: any, idx: number) => {
    const split = getSplit(row.question, row.max_mark);
    const t0 = Date.now();
    try {
      const out = await gradeEssay(supabase, {
        question: row.question,
        essayText: row.essay_text,
        maxMark: row.max_mark,
        split,
        auditPass: true,
        skipSyllabusPreflight: true,
      });
      const g = out.grading;
      const err = g.total_mark - row.mark;
      const absErr = Math.abs(err);
      const p = g.ensemble_panel;
      const r = {
        id: row.id.slice(0, 8),
        tariff: row.max_mark,
        cambridgeMark: row.mark,
        v9Mark: g.total_mark,
        absError: absErr,
        signedError: err,
        pros: p?.prosecutorMark ?? null,
        def: p?.defenceMark ?? null,
        judge: p?.judgeMark ?? null,
        comp: p?.comparativeMark ?? null,
        bsChains: p?.blankSlateChains ?? null,
        winLvl: p?.winningLevel ?? null,
        review: p?.needsHumanReview ?? false,
        latencyMs: Date.now() - t0,
      };
      const tag = absErr === 0 ? "EXACT" : absErr === 1 ? "±1   " : absErr === 2 ? "±2   " : `ERR${absErr} `;
      console.log(
        `[${String(idx + 1).padStart(2)}/${data.length}] ${tag} | ${row.max_mark}m | Cam=${String(row.mark).padStart(2)} V9=${String(g.total_mark).padStart(2)} (P=${r.pros},D=${r.def},J=${r.judge},C=${r.comp},BS=${r.bsChains},${r.winLvl}${r.review ? ",REV" : ""}) | ${(r.latencyMs / 1000).toFixed(1)}s`,
      );
      return r;
    } catch (e: any) {
      console.error(`[${idx + 1}/${data.length}] FAILED ${row.max_mark}m: ${e?.message || e}`);
      return { id: row.id.slice(0, 8), tariff: row.max_mark, cambridgeMark: row.mark, v9Mark: -1, absError: row.max_mark, signedError: -row.mark, error: String(e?.message || e) };
    }
  });

  console.log("\n=== V9 BENCHMARK SUMMARY ===");
  summarize("OVERALL", results);
  summarize("8-MARK", results.filter((r) => r.tariff === 8));
  summarize("12-MARK", results.filter((r) => r.tariff === 12));
  summarize("20-MARK", results.filter((r) => r.tariff === 20));
  const accepted = results.filter((r: any) => !r.error && !r.review);
  if (accepted.length > 0 && accepted.length < results.length) {
    summarize("ACCEPTED", accepted);
  }
  console.log("============================\n");

  const outPath = "C:/Users/Saikrish/.gemini/antigravity/brain/4452b4d1-8563-448e-a187-656d1a820582/scratch/v9-benchmark-results.json";
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log("Saved:", outPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
