-- Marginal Product Expansion 1.0: Complete Economics Learning System
-- Purely additive & backward-compatible. Reuses existing auth, profiles,
-- knowledge_documents, document_chunks, definitions, study_card_reviews,
-- mistake_ledger, learning_progress, essay_submissions, and mcq_pdf_attempts.

-- 1. Student Learning Profiles (onboarding, exam target, sprint track)
CREATE TABLE IF NOT EXISTS public.student_learning_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  experience_level TEXT NOT NULL DEFAULT 'zero'
    CHECK (experience_level IN ('zero', 'igcse', 'as', 'struggling', 'revising')),
  qualification TEXT NOT NULL DEFAULT 'full_a_level'
    CHECK (qualification IN ('as', 'a2', 'full_a_level')),
  syllabus_version TEXT NOT NULL DEFAULT '9708-2026-2028',
  exam_session TEXT NOT NULL DEFAULT 'june_2026',
  exam_date DATE,
  target_grade TEXT NOT NULL DEFAULT 'A'
    CHECK (target_grade IN ('A*', 'A', 'B', 'C', 'D', 'E')),
  sprint_track TEXT NOT NULL DEFAULT '60_day'
    CHECK (sprint_track IN ('30_day', '60_day', 'self_paced')),
  daily_study_minutes INT NOT NULL DEFAULT 150
    CHECK (daily_study_minutes BETWEEN 15 AND 480),
  preferred_methods JSONB NOT NULL DEFAULT '["visual", "examples", "practice"]'::jsonb,
  self_confidence_by_topic JSONB NOT NULL DEFAULT '{}'::jsonb,
  previous_performance TEXT,
  learning_speed_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  streak_days INT NOT NULL DEFAULT 0,
  streak_freeze_tokens INT NOT NULL DEFAULT 1,
  last_active_date DATE,
  onboarding_completed_at TIMESTAMPTZ,
  diagnostic_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.student_learning_profiles TO authenticated, service_role;
ALTER TABLE public.student_learning_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_learning_profiles_own" ON public.student_learning_profiles;
CREATE POLICY "student_learning_profiles_own" ON public.student_learning_profiles
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 2. Configurable Syllabus Objectives (versioned Cambridge 9708 hierarchy)
CREATE TABLE IF NOT EXISTS public.syllabus_objectives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_code TEXT NOT NULL DEFAULT '9708',
  syllabus_version TEXT NOT NULL DEFAULT '9708-2026-2028',
  level TEXT NOT NULL CHECK (level IN ('AS', 'A2')),
  unit_code TEXT NOT NULL,
  topic_slug TEXT NOT NULL,
  subtopic_slug TEXT,
  concept_code TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  prerequisite_slugs TEXT[] NOT NULL DEFAULT '{}',
  diagram_ids TEXT[] NOT NULL DEFAULT '{}',
  example_ids TEXT[] NOT NULL DEFAULT '{}',
  paper_codes TEXT[] NOT NULL DEFAULT '{}',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (syllabus_version, topic_slug, subtopic_slug)
);

GRANT SELECT ON public.syllabus_objectives TO authenticated, anon;
GRANT ALL ON public.syllabus_objectives TO service_role;
ALTER TABLE public.syllabus_objectives ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "syllabus_objectives_read" ON public.syllabus_objectives;
CREATE POLICY "syllabus_objectives_read" ON public.syllabus_objectives
  FOR SELECT TO authenticated, anon
  USING (true);

CREATE INDEX IF NOT EXISTS idx_syllabus_objectives_topic
  ON public.syllabus_objectives (syllabus_version, level, sort_order);

-- 3. Canonical KB-Compiled Notes (compile once, serve to every student at $0 AI cost)
CREATE TABLE IF NOT EXISTS public.canonical_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  syllabus_version TEXT NOT NULL DEFAULT '9708-2026-2028',
  topic_slug TEXT NOT NULL,
  subtopic_slug TEXT NOT NULL DEFAULT 'overview',
  level TEXT NOT NULL CHECK (level IN ('AS', 'A2')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  estimated_minutes INT NOT NULL DEFAULT 15,
  modes_json JSONB NOT NULL,
  synced_diagram_json JSONB,
  micro_checks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  starter_flashcards_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  definition_ids TEXT[] NOT NULL DEFAULT '{}',
  example_ids TEXT[] NOT NULL DEFAULT '{}',
  diagram_ids TEXT[] NOT NULL DEFAULT '{}',
  source_citations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'verified', 'published')),
  validation_report_json JSONB,
  version INT NOT NULL DEFAULT 1,
  model_used TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (syllabus_version, topic_slug, subtopic_slug)
);

GRANT SELECT ON public.canonical_notes TO authenticated, anon;
GRANT ALL ON public.canonical_notes TO service_role;
ALTER TABLE public.canonical_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "canonical_notes_read" ON public.canonical_notes;
CREATE POLICY "canonical_notes_read" ON public.canonical_notes
  FOR SELECT TO authenticated, anon
  USING (status = 'published' OR public.is_staff(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_canonical_notes_topic
  ON public.canonical_notes (syllabus_version, topic_slug, status);

-- 4. Student Personal Notes (editable forks, custom notes, highlights, pins)
CREATE TABLE IF NOT EXISTS public.student_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  canonical_note_id UUID REFERENCES public.canonical_notes(id) ON DELETE SET NULL,
  topic_slug TEXT NOT NULL,
  subtopic_slug TEXT NOT NULL DEFAULT 'general',
  note_mode TEXT NOT NULL DEFAULT 'comprehensive'
    CHECK (note_mode IN ('beginner', 'comprehensive', 'revision', 'exam', 'custom')),
  title TEXT NOT NULL,
  content_md TEXT NOT NULL DEFAULT '',
  folder TEXT NOT NULL DEFAULT 'My Notes',
  tags TEXT[] NOT NULL DEFAULT '{}',
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.student_notes TO authenticated, service_role;
ALTER TABLE public.student_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_notes_own" ON public.student_notes;
CREATE POLICY "student_notes_own" ON public.student_notes
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_student_notes_user_topic
  ON public.student_notes (user_id, topic_slug, is_pinned DESC, updated_at DESC);

-- 5. Diagnostic Attempts (adaptive onboarding profiling)
CREATE TABLE IF NOT EXISTS public.diagnostic_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  qualification TEXT NOT NULL DEFAULT 'full_a_level',
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('in_progress', 'completed')),
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  skill_scores_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  topic_signals_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  recommended_start_slug TEXT,
  overall_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.diagnostic_attempts TO authenticated, service_role;
ALTER TABLE public.diagnostic_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "diagnostic_attempts_own" ON public.diagnostic_attempts;
CREATE POLICY "diagnostic_attempts_own" ON public.diagnostic_attempts
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_diagnostic_attempts_user
  ON public.diagnostic_attempts (user_id, created_at DESC);

-- 6. Topic Mastery (multi-signal evidence state per student & topic)
CREATE TABLE IF NOT EXISTS public.topic_mastery (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic_slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'learning', 'developing', 'needs_revision', 'exam_practice', 'mastered')),
  overall_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  ao1_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  ao2_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  ao3_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  application_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  diagram_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  recall_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  exam_technique_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  confidence_gap DOUBLE PRECISION NOT NULL DEFAULT 0,
  evidence_count INT NOT NULL DEFAULT 0,
  exam_response_count INT NOT NULL DEFAULT 0,
  last_evidence_at TIMESTAMPTZ,
  next_review_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, topic_slug)
);

GRANT ALL ON public.topic_mastery TO authenticated, service_role;
ALTER TABLE public.topic_mastery ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "topic_mastery_own" ON public.topic_mastery;
CREATE POLICY "topic_mastery_own" ON public.topic_mastery
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_topic_mastery_user
  ON public.topic_mastery (user_id, status, overall_score);

-- 7. Learning Events (immutable evidence ledger powering mastery & rewards)
CREATE TABLE IF NOT EXISTS public.learning_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic_slug TEXT NOT NULL,
  subtopic_slug TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'diagnostic_item',
    'lesson_read',
    'lesson_check',
    'flashcard_review',
    'diagram_check',
    'application_drill',
    'mcq_item',
    'coach_point',
    'essay_graded',
    'data_response_graded',
    'full_paper',
    'mistake_cleared'
  )),
  skill_dimension TEXT NOT NULL DEFAULT 'ao1'
    CHECK (skill_dimension IN ('ao1', 'ao2', 'ao3', 'application', 'diagram', 'recall', 'exam_technique')),
  score DOUBLE PRECISION NOT NULL DEFAULT 0,
  max_score DOUBLE PRECISION NOT NULL DEFAULT 1,
  source_ref_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.learning_events TO authenticated, service_role;
ALTER TABLE public.learning_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "learning_events_own" ON public.learning_events;
CREATE POLICY "learning_events_own" ON public.learning_events
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_learning_events_user_topic
  ON public.learning_events (user_id, topic_slug, created_at DESC);

-- 8. Student Flashcards (auto-generated & user-created; review state lives in study_card_reviews)
CREATE TABLE IF NOT EXISTS public.student_flashcards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_key TEXT NOT NULL,
  topic_slug TEXT NOT NULL,
  subtopic_slug TEXT,
  card_kind TEXT NOT NULL DEFAULT 'definition'
    CHECK (card_kind IN ('definition', 'mechanism', 'diagram', 'relationship', 'application', 'exam_prompt', 'mistake')),
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  diagram_id TEXT,
  examiner_tip TEXT,
  source_type TEXT NOT NULL DEFAULT 'note'
    CHECK (source_type IN ('lesson', 'note', 'definition', 'diagram', 'mistake', 'manual')),
  source_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, card_key)
);

GRANT ALL ON public.student_flashcards TO authenticated, service_role;
ALTER TABLE public.student_flashcards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_flashcards_own" ON public.student_flashcards;
CREATE POLICY "student_flashcards_own" ON public.student_flashcards
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_student_flashcards_user_topic
  ON public.student_flashcards (user_id, topic_slug, created_at DESC);

-- 9. Dynamic Study Plans (30-day, 60-day, self-paced auto-rebalanced daily plan)
CREATE TABLE IF NOT EXISTS public.study_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_date DATE NOT NULL,
  tasks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_minutes INT NOT NULL DEFAULT 0,
  target_minutes INT NOT NULL DEFAULT 150,
  generated_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, plan_date)
);

GRANT ALL ON public.study_plans TO authenticated, service_role;
ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "study_plans_own" ON public.study_plans;
CREATE POLICY "study_plans_own" ON public.study_plans
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 10. Tutor Q&A Cache (prevents paying AI tokens twice for repeated economics questions)
CREATE TABLE IF NOT EXISTS public.tutor_qa_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_slug TEXT NOT NULL,
  normalized_question TEXT NOT NULL,
  answer_md TEXT NOT NULL,
  sources_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  hit_count INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (topic_slug, normalized_question)
);

GRANT SELECT ON public.tutor_qa_cache TO authenticated;
GRANT ALL ON public.tutor_qa_cache TO service_role;
ALTER TABLE public.tutor_qa_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tutor_qa_cache_read" ON public.tutor_qa_cache;
CREATE POLICY "tutor_qa_cache_read" ON public.tutor_qa_cache
  FOR SELECT TO authenticated
  USING (true);

-- 11. Persistent Socratic Tutor Sessions
CREATE TABLE IF NOT EXISTS public.tutor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic_slug TEXT NOT NULL,
  note_id UUID REFERENCES public.student_notes(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'teach'
    CHECK (mode IN ('teach', 'socratic', 'remediate', 'exam_walkthrough')),
  messages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  detected_misconceptions TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.tutor_sessions TO authenticated, service_role;
ALTER TABLE public.tutor_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tutor_sessions_own" ON public.tutor_sessions;
CREATE POLICY "tutor_sessions_own" ON public.tutor_sessions
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 12. Deterministic Reward Events (XP, milestones, mistakes cleared — $0 AI cost)
CREATE TABLE IF NOT EXISTS public.reward_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_key TEXT NOT NULL,
  reward_type TEXT NOT NULL CHECK (reward_type IN ('xp', 'milestone', 'mistake_cleared', 'streak')),
  title TEXT NOT NULL,
  xp_amount INT NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.reward_events TO authenticated, service_role;
ALTER TABLE public.reward_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reward_events_own" ON public.reward_events;
CREATE POLICY "reward_events_own" ON public.reward_events
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_reward_events_user
  ON public.reward_events (user_id, created_at DESC);
