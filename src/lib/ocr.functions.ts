import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/backend/auth-middleware";

const TranscribeInput = z.object({
  /** Page images as data URLs, in reading order. */
  images: z
    .array(z.string().startsWith("data:image/", "Each page must be an image."))
    .min(1, "Add at least one page image.")
    .max(12, "Up to 12 pages at a time."),
  hint: z.string().trim().max(2000).optional(),
});

/** Read a handwritten answer into plain text for marking or AO coaching. */
export const transcribeHandwriting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TranscribeInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Enforce active Marginal Pro subscription & essay quota (Admin bypasses automatically)
    const { requirePaidProAccess } = await import("./pro-guard.server");
    await requirePaidProAccess(context, { requireEssayQuota: true });

    const { transcribeWithGemini } = await import("./ocr/gemini.server");
    const { supabaseAdmin } = await import("@/integrations/backend/client.server");

    try {
      const outcome = await transcribeWithGemini(data.images, data.hint);

      await supabaseAdmin.from("ai_usage_log").insert({
        user_id: userId,
        feature: "transcribe_handwriting",
        model: outcome.model,
        latency_ms: outcome.latencyMs,
        ok: true,
      });

      return {
        text: outcome.text,
        pageTexts: outcome.pageTexts,
        pages: outcome.pages,
        failedPages: outcome.failedPages,
        pageErrors: outcome.pageErrors,
      };
    } catch (error) {
      await supabaseAdmin.from("ai_usage_log").insert({
        user_id: userId,
        feature: "transcribe_handwriting",
        model: "handwriting-ocr",
        ok: false,
        error_message: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  });
