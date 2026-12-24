import { describe, expect, it } from "vitest";
import { GOLD_STANDARD_CANONICAL_NOTES } from "./canonical-notes-seed";
import { validateCanonicalNote } from "./note-validator";

describe("Gold-standard pilot canonical notes (10-point Perfection Gate)", () => {
  it("passes every quality & AS/A2 scope check for AS Units 1–2", () => {
    for (const [slug, note] of Object.entries(GOLD_STANDARD_CANONICAL_NOTES)) {
      const report = validateCanonicalNote(note);
      const failed = report.checks.filter((c) => !c.ok);
      expect(failed, `Note "${slug}" failed checks: ${JSON.stringify(failed)}`).toEqual([]);
      expect(report.passed).toBe(true);
      expect(report.score).toBe(100);
    }
  });
});
