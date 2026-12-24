export type SubjectSlug =
  | "economics"
  | "mathematics"
  | "business"
  | "biology"
  | "chemistry";

export type GradingEngineKind =
  | "discursive_v10"
  | "symbolic_math"
  | "science_markpoint";

export type MarkCriterion = {
  key: string;
  code: string;
  name: string;
  description: string;
};

export type GradeModeOption = {
  id: string;
  label: string;
  description: string;
  placeholder: string;
  defaultMaxMarks: number;
  allowedMarks: number[];
  supportsDiagrams?: boolean;
  supportsMathPad?: boolean;
  supportsCaseContext?: boolean;
  supportsMarkSchemeInput?: boolean;
};

export type SubjectSpec = {
  slug: SubjectSlug;
  code: string;
  name: string;
  shortName: string;
  level: string;
  tagline: string;
  accentHex: string;
  accentBgClass: string;
  accentTextClass: string;
  accentBorderClass: string;
  engineKind: GradingEngineKind;
  papers: { code: string; title: string; format: string }[];
  markCriteria: MarkCriterion[];
  gradeModes: GradeModeOption[];
  thresholds: {
    aStar: number;
    a: number;
    b: number;
    c: number;
    d: number;
    e: number;
  };
  quickPrompts: {
    label: string;
    question: string;
    maxMarks: number;
    topicSlug: string;
  }[];
};

export type WorkedExampleStep = {
  label: string;
  content: string;
  examinerNote: string;
};

export type WorkedExample = {
  id: string;
  question: string;
  maxMarks: number;
  paperRef?: string;
  steps: WorkedExampleStep[];
  finalTakeaway: string;
};

export type FlashcardItem = {
  key: string;
  front: string;
  back: string;
  kind: "definition" | "formula" | "equation" | "mechanism" | "trap";
  examinerTip?: string;
};

export type TopicDrillQuestion = {
  id: string;
  type: "mcq" | "short";
  prompt: string;
  options?: string[];
  correctOptionIndex?: number;
  expectedPoints?: string[];
  maxMarks?: number;
  explanation: string;
};

export type SyllabusTopicContent = {
  slug: string;
  unitSlug: string;
  code: string;
  title: string;
  level: "AS" | "A2";
  summary: string;
  learningOutcomes: string[];
  coreNotes: string[];
  commonTraps: string[];
  keyFormulasOrTerms: { label: string; value: string }[];
  flashcards: FlashcardItem[];
  workedExamples: WorkedExample[];
  drillQuestions: TopicDrillQuestion[];
};

export type SyllabusUnit = {
  slug: string;
  code: string;
  title: string;
  level: "AS" | "A2";
  description: string;
};

export type SubjectCurriculum = {
  subject: SubjectSlug;
  units: SyllabusUnit[];
  topics: SyllabusTopicContent[];
};
