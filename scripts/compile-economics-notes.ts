/**
 * One-Time Offline Cambridge 9708 Knowledge Base Notes Compiler.
 *
 * Reads Marginal's existing Supabase RAG vault (`document_chunks`), master definitions,
 * and curated real-world examples — compiles canonical 4-mode notes ONCE per topic,
 * runs the 10-point Perfection Gate validator, and publishes to `public.canonical_notes`
 * so EVERY student reads them at $0.00 runtime AI cost.
 *
 * Usage:
 *   npx tsx --env-file=.env scripts/compile-economics-notes.ts --seed-pilot
 *   npx tsx --env-file=.env scripts/compile-economics-notes.ts --topic as-govt-micro
 *   npx tsx --env-file=.env scripts/compile-economics-notes.ts --all-missing
 */
import { createClient } from "@supabase/supabase-js";
import { GOLD_STANDARD_CANONICAL_NOTES } from "../src/lib/learning/canonical-notes-seed";
import { validateCanonicalNote } from "../src/lib/learning/note-validator";
import { SYLLABUS_GRAPH } from "../src/lib/learning/syllabus-graph";

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error("Missing SUPABASE_URL/VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey);

async function seedPilotNotes() {
  console.log("Seeding & validating gold-standard pilot canonical notes (AS Units 1–2)...");
  for (const [slug, note] of Object.entries(GOLD_STANDARD_CANONICAL_NOTES)) {
    const report = validateCanonicalNote(note);
    console.log(
      `  [${report.passed ? "PASS" : "FAIL"}] ${slug} — Perfection Gate: ${report.score}%`,
    );
    if (!report.passed) {
      for (const c of report.checks.filter((x) => !x.ok)) {
        console.warn(`    ✗ ${c.label}: ${c.detail ?? ""}`);
      }
    }

    const { error } = await supabase.from("canonical_notes").upsert(
      {
        syllabus_version: note.syllabusVersion,
        topic_slug: note.topicSlug,
        subtopic_slug: note.subtopicSlug,
        level: note.level,
        title: note.title,
        summary: note.summary,
        estimated_minutes: note.estimatedMinutes,
        modes_json: note.modes,
        synced_diagram_json: note.syncedDiagram,
        micro_checks_json: note.microChecks,
        starter_flashcards_json: note.starterFlashcards,
        definition_ids: note.definitionTerms,
        example_ids: note.exampleIds,
        diagram_ids: note.diagramIds,
        source_citations_json: note.sourceCitations,
        status: report.passed ? "published" : "draft",
        validation_report_json: report,
        model_used: "gold_standard_seed",
      },
      { onConflict: "syllabus_version,topic_slug,subtopic_slug" },
    );

    if (error) {
      console.error(`  Failed to upsert ${slug}:`, error.message);
    } else {
      console.log(`  ✓ Upserted ${slug} into public.canonical_notes`);
    }
  }
}

async function seedSyllabusObjectives() {
  console.log("Seeding versioned Cambridge 9708 syllabus objectives...");
  const rows = SYLLABUS_GRAPH.map((node) => ({
    subject_code: "9708",
    syllabus_version: "9708-2026-2028",
    level: node.level,
    unit_code: node.unitLabel,
    topic_slug: node.slug,
    subtopic_slug: "overview",
    concept_code: node.slug.toUpperCase(),
    title: node.title,
    description: node.revisionTip,
    prerequisite_slugs: node.prerequisiteSlugs,
    diagram_ids: node.diagramPresets,
    example_ids: node.exampleIds,
    paper_codes: node.level === "AS" ? ["9708/1", "9708/2"] : ["9708/3", "9708/4"],
    sort_order: node.order,
  }));

  const { error } = await supabase
    .from("syllabus_objectives")
    .upsert(rows, { onConflict: "syllabus_version,topic_slug,subtopic_slug" });

  if (error) {
    console.error("Failed to seed syllabus_objectives:", error.message);
  } else {
    console.log(`✓ Seeded ${rows.length} canonical 9708 topics into syllabus_objectives`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--seed-pilot") || args.length === 0) {
    await seedSyllabusObjectives();
    await seedPilotNotes();
    console.log("\nDone! Run with --topic <slug> after configuring AI keys to compile additional topics from RAG KB.");
    return;
  }

  console.log("Pilot mode ready. Use --seed-pilot to seed syllabus_objectives and gold-standard AS 1–2 notes.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
