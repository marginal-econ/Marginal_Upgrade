import { DIAGRAM_PRESET_META } from "@/lib/diagram-lab/math";
import { ECONOMICS_EXAMPLES } from "@/lib/economics-examples";
import type { CanonicalNoteRecord } from "./types";

const BANNED_A2_IN_AS_PATTERNS: Array<{ term: string; regex: RegExp }> = [
  { term: "diminishing marginal utility", regex: /\bdiminishing marginal utility\b/i },
  { term: "equi-marginal principle", regex: /\bequi[- ]marginal\b/i },
  { term: "indifference curve", regex: /\bindifference curve/i },
  { term: "MRPL", regex: /\bmrpl\b|\bmarginal revenue product\b/i },
  { term: "kinked demand curve", regex: /\bkinked demand\b/i },
  { term: "monopsony", regex: /\bmonopsony\b/i },
  { term: "expectations-augmented Phillips curve", regex: /\bexpectations[- ]augmented phillips\b/i },
  { term: "Pareto efficiency", regex: /\bpareto (optimality|efficiency)\b/i },
];

const VALID_PRESETS = new Set(Object.keys(DIAGRAM_PRESET_META));
const VALID_EXAMPLES = new Set(ECONOMICS_EXAMPLES.map((e) => e.id));

export interface NoteValidationReport {
  passed: boolean;
  score: number;
  checks: Array<{ id: string; label: string; ok: boolean; detail?: string }>;
}

/**
 * 10-Point Perfection Gate run deterministically before publishing any canonical note.
 */
export function validateCanonicalNote(note: CanonicalNoteRecord): NoteValidationReport {
  const checks: NoteValidationReport["checks"] = [];

  // 1. Grounded sources
  checks.push({
    id: "grounded_sources",
    label: "Grounded in Cambridge 9708 KB sources",
    ok: note.sourceCitations.length > 0,
    detail: `${note.sourceCitations.length} citation(s)`,
  });

  // 2. Strict AS/A2 scope check
  let scopeLeak: string | null = null;
  if (note.level === "AS") {
    const haystack = JSON.stringify(note.modes);
    for (const item of BANNED_A2_IN_AS_PATTERNS) {
      if (item.regex.test(haystack)) {
        scopeLeak = item.term;
        break;
      }
    }
  }
  checks.push({
    id: "scope_clean",
    label: "Strict AS / A2 syllabus scope clean",
    ok: scopeLeak === null,
    detail: scopeLeak ? `Found A2 term in AS note: ${scopeLeak}` : "Clean",
  });

  // 3. Exact definitions linked
  checks.push({
    id: "definitions_linked",
    label: "Master definitions linked",
    ok: note.definitionTerms.length >= 2,
    detail: `${note.definitionTerms.length} term(s)`,
  });

  // 4. Valid interactive diagram preset
  const invalidPreset = note.diagramIds.find((id) => !VALID_PRESETS.has(id));
  const hasSteps = Boolean(note.syncedDiagram && note.syncedDiagram.steps.length >= 3);
  checks.push({
    id: "diagram_synced",
    label: "Valid synced interactive diagram linked",
    ok: note.diagramIds.length > 0 && !invalidPreset && hasSteps,
    detail: invalidPreset
      ? `Invalid preset: ${invalidPreset}`
      : hasSteps
        ? `${note.syncedDiagram!.steps.length} synced steps`
        : "Missing synced diagram steps",
  });

  // 5. Beginner human story & one-sentence idea
  checks.push({
    id: "beginner_clarity",
    label: "Beginner human story & one-sentence idea present",
    ok:
      note.modes.beginner.humanStory.trim().length >= 30 &&
      note.modes.beginner.oneSentenceIdea.trim().length >= 15,
  });

  // 6. Explicit AO2 cause→effect chain
  checks.push({
    id: "ao2_chains",
    label: "Explicit cause-to-effect AO2 chains included",
    ok: note.modes.comprehensive.chains.some((c) => c.steps.length >= 3),
  });

  // 7. Valid real-world examples
  const invalidEx = note.exampleIds.find((id) => !VALID_EXAMPLES.has(id));
  checks.push({
    id: "examples_linked",
    label: "Real-world example links valid",
    ok: !invalidEx,
    detail: invalidEx ? `Invalid example ID: ${invalidEx}` : `${note.exampleIds.length} linked`,
  });

  // 8. Misconceptions / examiner traps
  checks.push({
    id: "examiner_traps",
    label: "Real misconceptions & examiner traps included",
    ok: note.modes.comprehensive.misconceptions.length >= 1,
  });

  // 9. Micro-checks & starter flashcards
  checks.push({
    id: "active_recall_pack",
    label: "Micro-checks & starter SM-2 flashcards included",
    ok: note.microChecks.length >= 2 && note.starterFlashcards.length >= 3,
    detail: `${note.microChecks.length} checks, ${note.starterFlashcards.length} cards`,
  });

  // 10. Clean prose (no raw markdown asterisk clutter)
  const rawProse = JSON.stringify(note.modes);
  const hasAsteriskNoise = /\*\*[A-Za-z0-9]/.test(rawProse);
  checks.push({
    id: "clean_formatting",
    label: "Clean formatting (no stray markdown asterisks)",
    ok: !hasAsteriskNoise,
  });

  const passedCount = checks.filter((c) => c.ok).length;
  return {
    passed: checks.every((c) => c.ok),
    score: Math.round((passedCount / checks.length) * 100),
    checks,
  };
}
