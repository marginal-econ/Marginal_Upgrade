import type { DiagramPreset, DiagramState } from "@/lib/diagram-lab/types";

export type ExperienceLevel = "zero" | "igcse" | "as" | "struggling" | "revising";
export type QualificationTrack = "as" | "a2" | "full_a_level";
export type SprintTrack = "30_day" | "60_day" | "self_paced";
export type NoteReadingMode = "beginner" | "comprehensive" | "revision" | "exam";

export type MasteryStatus =
  | "not_started"
  | "learning"
  | "developing"
  | "needs_revision"
  | "exam_practice"
  | "mastered";

export type SkillDimension =
  | "ao1"
  | "ao2"
  | "ao3"
  | "application"
  | "diagram"
  | "recall"
  | "exam_technique";

export type LearningEventType =
  | "diagnostic_item"
  | "lesson_read"
  | "lesson_check"
  | "flashcard_review"
  | "diagram_check"
  | "application_drill"
  | "mcq_item"
  | "coach_point"
  | "essay_graded"
  | "data_response_graded"
  | "full_paper"
  | "mistake_cleared";

export interface SyllabusNode {
  slug: string;
  unitLabel: string;
  level: "AS" | "A2";
  domain: "micro" | "macro";
  title: string;
  shortTitle: string;
  order: number;
  estimatedMinutes: number;
  examWeight: "high" | "medium";
  prerequisiteSlugs: string[];
  diagramPresets: DiagramPreset[];
  exampleIds: string[];
  definitionTerms: string[];
  subtopics: Array<{ slug: string; label: string }>;
  revisionTip: string;
  sprint30DayRange: [number, number];
  sprint60DayRange: [number, number];
}

export interface DiagramWalkthroughStep {
  id: string;
  title: string;
  instruction: string;
  focusPart: "axes" | "curves" | "equilibrium" | "shift" | "adjustment" | "shading" | "exam_tip";
  statePatch: Partial<DiagramState>;
  checkQuestion?: {
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export interface SyncedDiagramConfig {
  preset: DiagramPreset;
  title: string;
  subtitle: string;
  initialState?: Partial<DiagramState>;
  steps: DiagramWalkthroughStep[];
  examDrawChecklist: string[];
  commonDiagramErrors: string[];
}

export interface NoteSectionBlock {
  heading: string;
  body: string;
  analogy?: string;
  workedNumbers?: {
    label: string;
    steps: string[];
    takeaway: string;
  };
  mustSay?: string[];
  avoidSaying?: string[];
}

export interface ChainOfReasoning {
  title: string;
  steps: string[];
  examSentence: string;
}

export interface CanonicalNoteModes {
  beginner: {
    humanStory: string;
    oneSentenceIdea: string;
    sections: NoteSectionBlock[];
    rememberThree: string[];
  };
  comprehensive: {
    whyItMatters: string;
    sections: NoteSectionBlock[];
    chains: ChainOfReasoning[];
    evaluationPoints: Array<{ criterion: string; argument: string; dependsOn: string }>;
    misconceptions: Array<{ myth: string; reality: string; examinerNote: string }>;
    rememberThree: string[];
  };
  revision: {
    coreSummary: string[];
    mustKnowDefinitions: Array<{ term: string; exact: string; trap: string }>;
    rapidChains: string[];
    keyFormulas: Array<{ label: string; formula: string }>;
    examTraps: string[];
  };
  exam: {
    commandGuide: Array<{ command: string; expectation: string; tariff: string }>;
    aoBlueprint: {
      ao1: string[];
      ao2: string[];
      ao3: string[];
    };
    weakVsStrong: {
      question: string;
      weak: string;
      weakWhy: string;
      strong: string;
      strongWhy: string;
    };
    applicationPrompts: Array<{
      level: "familiar" | "unfamiliar" | "exam";
      context: string;
      prompt: string;
      hint: string;
      modelOutline: string[];
    }>;
  };
}

export interface MicroCheckItem {
  id: string;
  kind: "concept" | "diagram" | "trap" | "application";
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  skillDimension: SkillDimension;
}

export interface StarterFlashcard {
  key: string;
  kind: "definition" | "mechanism" | "diagram" | "relationship" | "application" | "exam_prompt";
  front: string;
  back: string;
  diagramId?: DiagramPreset;
  examinerTip?: string;
}

export interface CanonicalNoteRecord {
  syllabusVersion: string;
  topicSlug: string;
  subtopicSlug: string;
  level: "AS" | "A2";
  title: string;
  summary: string;
  estimatedMinutes: number;
  modes: CanonicalNoteModes;
  syncedDiagram: SyncedDiagramConfig | null;
  microChecks: MicroCheckItem[];
  starterFlashcards: StarterFlashcard[];
  definitionTerms: string[];
  exampleIds: string[];
  diagramIds: DiagramPreset[];
  sourceCitations: Array<{ title: string; docType: string; snippet?: string }>;
}

export interface TopicMasterySnapshot {
  topicSlug: string;
  status: MasteryStatus;
  overallScore: number;
  ao1Score: number;
  ao2Score: number;
  ao3Score: number;
  applicationScore: number;
  diagramScore: number;
  recallScore: number;
  examTechniqueScore: number;
  confidenceGap: number;
  evidenceCount: number;
  examResponseCount: number;
  dueFlashcardsCount?: number;
  openMistakesCount?: number;
  lastEvidenceAt: string | null;
}

export interface StudyPlanTask {
  id: string;
  type: "recall" | "learn" | "diagram" | "apply" | "exam" | "remediate";
  topicSlug: string;
  title: string;
  reason: string;
  estimatedMinutes: number;
  route: string;
  priority: number;
  completed: boolean;
}

export interface RecommendedAction {
  title: string;
  subtitle: string;
  reason: string;
  ctaLabel: string;
  route: string;
  type: "onboard" | "remediate" | "recall" | "learn" | "diagram" | "exam" | "full_paper";
  topicSlug?: string;
  estimatedMinutes: number;
}
