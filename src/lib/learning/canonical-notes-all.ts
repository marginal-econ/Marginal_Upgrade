import { A2_CANONICAL_NOTES } from "./canonical-notes-a2";
import { AS_REST_CANONICAL_NOTES } from "./canonical-notes-as-rest";
import { GOLD_STANDARD_CANONICAL_NOTES } from "./canonical-notes-seed";
import type { CanonicalNoteRecord } from "./types";

/**
 * Complete 16/16 Cambridge 9708 canonical notes registry (8 AS + 8 A2).
 * Served from public.canonical_notes in Supabase with zero runtime AI cost.
 */
export const ALL_CANONICAL_NOTES: Record<string, CanonicalNoteRecord> = {
  ...GOLD_STANDARD_CANONICAL_NOTES,
  ...AS_REST_CANONICAL_NOTES,
  ...A2_CANONICAL_NOTES,
};
