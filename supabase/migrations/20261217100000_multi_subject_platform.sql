-- Marginal 2.0: Multi-Subject Platform Schema (Economics, Mathematics, Business, Biology, Chemistry)
-- Additive & backward-compatible: preserves all existing Cambridge 9708 Economics rows.

-- 1. Seed the 5 core subjects
INSERT INTO public.subjects (code, name, level)
VALUES
  ('9708', 'Economics', 'AS/A Level'),
  ('9709', 'Mathematics', 'AS/A Level'),
  ('9609', 'Business', 'AS/A Level'),
  ('9700', 'Biology', 'AS/A Level'),
  ('9701', 'Chemistry', 'AS/A Level')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    level = EXCLUDED.level;

-- 2. Ensure essay_submissions exists & add subject_id + generalized columns across existing tables
CREATE TABLE IF NOT EXISTS public.essay_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  essay_text TEXT NOT NULL,
  max_marks INT NOT NULL DEFAULT 20,
  awarded_marks INT,
  band TEXT,
  grading_result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.essay_submissions TO authenticated, service_role;
ALTER TABLE public.essay_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "essay_submissions_read" ON public.essay_submissions;
CREATE POLICY "essay_submissions_read" ON public.essay_submissions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_staff(auth.uid()));
DROP POLICY IF EXISTS "essay_submissions_insert" ON public.essay_submissions;
CREATE POLICY "essay_submissions_insert" ON public.essay_submissions FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

ALTER TABLE public.essay_submissions
  ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS topic_id UUID REFERENCES public.topics(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS submission_type TEXT NOT NULL DEFAULT 'essay',
  ADD COLUMN IF NOT EXISTS subject_slug TEXT NOT NULL DEFAULT 'economics';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'essays'
  ) THEN
    ALTER TABLE public.essays
      ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS subject_slug TEXT NOT NULL DEFAULT 'economics';
  END IF;
END $$;

ALTER TABLE public.mcq_pdf_papers
  ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subject_slug TEXT NOT NULL DEFAULT 'economics';

ALTER TABLE public.mcq_pdf_attempts
  ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subject_slug TEXT NOT NULL DEFAULT 'economics';

ALTER TABLE public.definitions
  ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subject_slug TEXT NOT NULL DEFAULT 'economics',
  ADD COLUMN IF NOT EXISTS term_type TEXT NOT NULL DEFAULT 'definition';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'live_examiner_sessions'
  ) THEN
    ALTER TABLE public.live_examiner_sessions
      ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS subject_slug TEXT NOT NULL DEFAULT 'economics';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'calibration_anchors'
  ) THEN
    ALTER TABLE public.calibration_anchors
      ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS subject_slug TEXT NOT NULL DEFAULT 'economics';
  END IF;
END $$;

-- Backfill existing Economics rows to subject 9708
UPDATE public.essay_submissions
SET subject_id = s.id
FROM public.subjects s
WHERE s.code = '9708' AND public.essay_submissions.subject_id IS NULL;

UPDATE public.mcq_pdf_papers
SET subject_id = s.id
FROM public.subjects s
WHERE s.code = '9708' AND public.mcq_pdf_papers.subject_id IS NULL;

UPDATE public.mcq_pdf_attempts
SET subject_id = s.id
FROM public.subjects s
WHERE s.code = '9708' AND public.mcq_pdf_attempts.subject_id IS NULL;

UPDATE public.definitions
SET subject_id = s.id
FROM public.subjects s
WHERE s.code = '9708' AND public.definitions.subject_id IS NULL;

UPDATE public.knowledge_documents
SET subject_id = s.id
FROM public.subjects s
WHERE s.code = '9708' AND public.knowledge_documents.subject_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_essay_submissions_user_subject
  ON public.essay_submissions (user_id, subject_slug, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcq_papers_subject
  ON public.mcq_pdf_papers (subject_slug, level);

CREATE INDEX IF NOT EXISTS idx_mcq_attempts_user_subject
  ON public.mcq_pdf_attempts (user_id, subject_slug, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_definitions_subject
  ON public.definitions (subject_slug, term);

-- 3. Update match_document_chunks to support optional subject isolation
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  query_embedding vector(2048),
  match_count INT DEFAULT 8,
  filter_doc_types public.doc_type[] DEFAULT NULL,
  filter_topic_id UUID DEFAULT NULL,
  filter_subject_id UUID DEFAULT NULL
)
RETURNS TABLE (
  chunk_id UUID,
  document_id UUID,
  document_title TEXT,
  doc_type public.doc_type,
  heading TEXT,
  content TEXT,
  similarity FLOAT
)
LANGUAGE SQL STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT
    c.id, d.id, d.title, d.doc_type, c.heading, c.content,
    1 - (c.embedding::halfvec(2048) <=> query_embedding::halfvec(2048))
  FROM public.document_chunks c
  JOIN public.knowledge_documents d ON d.id = c.document_id
  WHERE c.embedding IS NOT NULL
    AND d.status = 'ready'
    AND (filter_doc_types IS NULL OR d.doc_type = ANY(filter_doc_types))
    AND (filter_topic_id IS NULL OR c.topic_id = filter_topic_id OR d.topic_id = filter_topic_id)
    AND (filter_subject_id IS NULL OR d.subject_id = filter_subject_id)
  ORDER BY c.embedding::halfvec(2048) <=> query_embedding::halfvec(2048)
  LIMIT match_count;
$$;

-- 4. Unified Self-Study Tables: Spaced Repetition, Mistake Ledger, Topic Progress
CREATE TABLE IF NOT EXISTS public.study_card_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_slug TEXT NOT NULL,
  topic_slug TEXT NOT NULL,
  card_key TEXT NOT NULL,
  ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  interval_days INT NOT NULL DEFAULT 0,
  repetitions INT NOT NULL DEFAULT 0,
  lapses INT NOT NULL DEFAULT 0,
  due_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, card_key)
);

GRANT ALL ON public.study_card_reviews TO authenticated, service_role;
ALTER TABLE public.study_card_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "study_card_reviews_own" ON public.study_card_reviews;
CREATE POLICY "study_card_reviews_own" ON public.study_card_reviews
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_study_card_reviews_due
  ON public.study_card_reviews (user_id, subject_slug, due_at);

CREATE TABLE IF NOT EXISTS public.mistake_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_slug TEXT NOT NULL,
  topic_slug TEXT NOT NULL DEFAULT 'general',
  source_type TEXT NOT NULL CHECK (source_type IN ('grade', 'mcq', 'practice')),
  source_id TEXT,
  question_preview TEXT NOT NULL,
  error_category TEXT NOT NULL,
  what_went_wrong TEXT NOT NULL,
  correction_rule TEXT NOT NULL,
  marks_lost DOUBLE PRECISION NOT NULL DEFAULT 1,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.mistake_ledger TO authenticated, service_role;
ALTER TABLE public.mistake_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mistake_ledger_own" ON public.mistake_ledger;
CREATE POLICY "mistake_ledger_own" ON public.mistake_ledger
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_mistake_ledger_user_subject
  ON public.mistake_ledger (user_id, subject_slug, resolved_at, created_at DESC);

CREATE TABLE IF NOT EXISTS public.learning_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_slug TEXT NOT NULL,
  topic_slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('not_started', 'in_progress', 'mastered')),
  notes_read BOOLEAN NOT NULL DEFAULT false,
  examples_viewed INT NOT NULL DEFAULT 0,
  drill_attempts INT NOT NULL DEFAULT 0,
  drill_correct INT NOT NULL DEFAULT 0,
  last_studied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, subject_slug, topic_slug)
);

GRANT ALL ON public.learning_progress TO authenticated, service_role;
ALTER TABLE public.learning_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "learning_progress_own" ON public.learning_progress;
CREATE POLICY "learning_progress_own" ON public.learning_progress
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_learning_progress_user_subject
  ON public.learning_progress (user_id, subject_slug, last_studied_at DESC);
