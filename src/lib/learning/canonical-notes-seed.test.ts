import { describe, expect, it } from "vitest";
import { ALL_CANONICAL_NOTES } from "./canonical-notes-all";
import { validateCanonicalNote } from "./note-validator";
import { SYLLABUS_GRAPH } from "./syllabus-graph";

describe("All 16 Cambridge 9708 canonical notes (10-point Perfection Gate)", () => {
  it("covers every single AS & A2 topic in SYLLABUS_GRAPH with 100% Perfection Gate pass", () => {
    expect(Object.keys(ALL_CANONICAL_NOTES).length).toBe(SYLLABUS_GRAPH.length);
    for (const node of SYLLABUS_GRAPH) {
      const note = ALL_CANONICAL_NOTES[node.slug];
      expect(note, `Missing canonical note for ${node.slug}`).toBeDefined();
      const report = validateCanonicalNote(note!);
      const failed = report.checks.filter((c) => !c.ok);
      expect(failed, `Note "${node.slug}" failed: ${JSON.stringify(failed)}`).toEqual([]);
      expect(report.passed).toBe(true);
      expect(report.score).toBe(100);
    }
  });
});
