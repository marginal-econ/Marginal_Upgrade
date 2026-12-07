import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BookText,
  Check,
  ChevronDown,
  Copy,
  Download,
  Flame,
  Globe2,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  LineChart,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeft,
  PenLine,
  Send,
  ShieldCheck,
  Shuffle,
  SkipForward,
  Sliders,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { ChatQuizCard } from "@/components/app/chat-quiz-card";
import { ProFeatureGate } from "@/components/app/pro-feature-gate";
import { EconMarkdown, renderInlineFormatting } from "@/components/app/econ-markdown";
import { EconomicsDiagram } from "@/components/diagrams/economics-diagram";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  evaluateChatQuizAnswer,
  sendGroundedChatMessage,
  type ChatDiagramPayload,
  type EconChatMode,
  type GroundedChatReply,
} from "@/lib/chat.functions";
import {
  classifyQuizChatReply,
  computeThreadQuizStats,
  gradeMcqLocally,
  prettifyEconNotation,
  type ChatQuizAttempt,
  type ChatQuizPayload,
  type EconQuizFormat,
  type QuizLetter,
} from "@/lib/chat-quiz";
import { cn } from "@/lib/utils";

const searchSchema = z
  .object({
    q: z.string().optional().catch(undefined),
    mode: z.enum(["quick", "exam", "diagram", "quiz"]).optional().catch(undefined),
  })
  .passthrough()
  .catch({});

export const Route = createFileRoute("/_authenticated/chat")({
  validateSearch: (search: Record<string, unknown>) => searchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Marginal Tutor — AI Economics Assistant" },
      {
        name: "description",
        content:
          "Specialized AI Economics tutor grounded in verified Cambridge 9708 mark schemes, interactive diagrams, and real-world case studies.",
      },
    ],
  }),
  component: () => (
    <ProFeatureGate
      featureName="Marginal Tutor Chatbot"
      featureTag="Marginal Pro · Grounded 9708 AI Tutor"
      description="Ask any AS or A Level Economics (9708) question and receive mark-scheme-grounded explanations, interactive curve diagrams, real-world evidence, and MCQ drills."
    >
      <MarginalTutorPage />
    </ProFeatureGate>
  ),
});

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  voiceoverSummary?: string;
  latencyMs?: number;
  kbVerified?: boolean;
  sources?: GroundedChatReply["sources"];
  diagram?: ChatDiagramPayload | null;
  quiz?: ChatQuizPayload | null;
  quizAttempt?: ChatQuizAttempt | null;
  keyDefinition?: GroundedChatReply["keyDefinition"];
  realWorldExample?: GroundedChatReply["realWorldExample"];
  nextTopics?: string[];
  autoDraftPrompt?: GroundedChatReply["autoDraftPrompt"];
  mode?: EconChatMode;
  timestamp: string;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessageItem[];
}

const THREADS_STORAGE_KEY = "marginal.econgpt.threads.v1";

const MODE_OPTIONS: Array<{
  id: EconChatMode;
  label: string;
  shortLabel: string;
  hint: string;
  icon: typeof Sparkles;
}> = [
  {
    id: "quick",
    label: "Quick",
    shortLabel: "Quick",
    hint: "Fast 45-second intuition, causal steps & real example",
    icon: Zap,
  },
  {
    id: "exam",
    label: "Exam A*",
    shortLabel: "Exam A*",
    hint: "Full Cambridge 9708 AO1 / AO2 / AO3 precision",
    icon: GraduationCap,
  },
  {
    id: "diagram",
    label: "Graphs",
    shortLabel: "Graphs",
    hint: "Interactive diagram + step-by-step curve walkthrough",
    icon: LineChart,
  },
  {
    id: "quiz",
    label: "Quiz Me",
    shortLabel: "Quiz",
    hint: "Interactive MCQs & 2–4 mark Cambridge checks with instant grading",
    icon: HelpCircle,
  },
];

const QUIZ_FORMAT_OPTIONS: Array<{
  id: EconQuizFormat;
  label: string;
  hint: string;
}> = [
  { id: "mcq", label: "MCQ", hint: "Clickable A–D questions with instant option feedback" },
  {
    id: "short_answer",
    label: "2–4 Mark",
    hint: "Written exam questions graded against 9708 mark schemes",
  },
  { id: "mixed", label: "Mixed", hint: "Alternates MCQs and 2–4 mark written checks" },
];

const QUIZ_STARTER_TOPICS: Array<{
  title: string;
  tag: string;
  prompt: string;
  withDiagram?: boolean;
}> = [
  {
    title: "PED & Cigarette Tax Incidence",
    tag: "Micro · Elasticity",
    prompt: "Quiz me on price elasticity of demand and indirect tax incidence.",
    withDiagram: true,
  },
  {
    title: "Keynesian Multiplier & Crowding Out",
    tag: "Macro · Fiscal",
    prompt: "Quiz me on the Keynesian multiplier and financial crowding out.",
  },
  {
    title: "Monopoly & Deadweight Loss",
    tag: "Micro · Market Structure",
    prompt: "Quiz me with a diagram on monopoly equilibrium and deadweight welfare loss.",
    withDiagram: true,
  },
  {
    title: "Stagflation & Monetary Dilemma",
    tag: "Macro · Policy",
    prompt:
      "Quiz me on cost-push inflation, stagflation, and central bank interest-rate trade-offs.",
  },
  {
    title: "Tariffs vs Import Quotas",
    tag: "Trade · Protectionism",
    prompt: "Quiz me on the welfare effects of import tariffs vs quotas.",
  },
  {
    title: "Carbon Tax & Negative Externalities",
    tag: "Micro · Market Failure",
    prompt:
      "Quiz me with a diagram on negative production externalities and Pigouvian carbon taxes.",
    withDiagram: true,
  },
];

const STARTER_PROMPTS: Array<{
  title: string;
  tag: string;
  prompt: string;
  mode: EconChatMode;
}> = [
  {
    title: "Marshall-Lerner & the J-Curve",
    tag: "Trade",
    prompt:
      "Explain the Marshall-Lerner condition and the J-Curve simply with a diagram and real example.",
    mode: "diagram",
  },
  {
    title: "Monopoly & Deadweight Loss",
    tag: "Micro",
    prompt: "Show a monopoly diagram and explain why P > MC creates deadweight welfare loss.",
    mode: "diagram",
  },
  {
    title: "Price Ceilings & Black Markets",
    tag: "Micro",
    prompt:
      "Explain how a binding maximum price causes a shortage and black market with a diagram.",
    mode: "diagram",
  },
  {
    title: "Stagflation & Central Bank Dilemma",
    tag: "Macro",
    prompt:
      "Draw a custom AD/AS graph showing stagflation and explain why central banks face a trade-off.",
    mode: "diagram",
  },
  {
    title: "Cigarette Tax Incidence & PED",
    tag: "Elasticity",
    prompt:
      "Why do consumers pay most of a cigarette tax? Explain clearly with a diagram and real example.",
    mode: "quick",
  },
  {
    title: "Keynesian Multiplier & Crowding Out",
    tag: "Fiscal",
    prompt:
      "Explain the Keynesian multiplier and crowding out simply, then quiz me with one question.",
    mode: "quiz",
  },
];

const EXPLORE_TOPICS = [
  {
    label: "Carbon tax & negative externalities",
    prompt: "Explain how a carbon tax fixes negative production externalities with a diagram.",
  },
  {
    label: "Tariffs vs import quotas",
    prompt: "Show a tariff diagram and compare tariffs vs quotas with real-world trade cases.",
  },
  {
    label: "Short-run vs long-run Phillips curve",
    prompt: "Explain the short-run vs long-run Phillips curve with a diagram.",
  },
  {
    label: "Kinked demand curve in oligopoly",
    prompt: "Explain the kinked demand curve and price rigidity in oligopoly with a diagram.",
  },
  {
    label: "Income & substitution effects",
    prompt: "Explain income and substitution effects for normal vs inferior goods simply.",
  },
  {
    label: "Comparative vs absolute advantage",
    prompt: "Explain comparative advantage with a crisp numerical example.",
  },
];

function loadSavedThreads(): ChatThread[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveThreads(threads: ChatThread[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(threads.slice(0, 20)));
  } catch {
    // ignore quota errors
  }
}

function serializeHistoryForTutor(messages: ChatMessageItem[]) {
  return messages.slice(-6).map((m) => {
    if (m.role === "assistant" && m.quiz) {
      const opts = m.quiz.options?.map((o) => `${o.id}) ${o.text}`).join(" | ") || "";
      const status =
        m.quizAttempt?.status === "graded"
          ? m.quizAttempt.revealed
            ? "Revealed"
            : m.quizAttempt.isCorrect
              ? `Correct (${m.quizAttempt.marksAwarded ?? 1}/${m.quizAttempt.maxMarks ?? m.quiz.marks})`
              : `Incorrect (${m.quizAttempt.marksAwarded ?? 0}/${m.quizAttempt.maxMarks ?? m.quiz.marks})`
          : "Unanswered";
      const summary = `[Quiz Asked (${m.quiz.type}, ${m.quiz.marks}m): "${m.quiz.question}"${opts ? ` | Options: ${opts}` : ""}${m.quiz.correctOption ? ` | Key: ${m.quiz.correctOption}` : ""} | Student: ${status}]`;
      return {
        role: m.role,
        content: `${m.content}\n${summary}`.slice(0, 2900),
      };
    }
    return {
      role: m.role,
      content: m.content.slice(0, 2900),
    };
  });
}

/**
 * Full-width spacious diagram canvas so axes, labels, and shaded regions
 * breathe cleanly without ever feeling squished or overlapped.
 */
function ChatDiagramCard({
  diagram,
  onModify,
}: {
  diagram: ChatDiagramPayload;
  onModify: (title: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const handleDownloadSvg = () => {
    const svg = containerRef.current?.querySelector("svg");
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${diagram.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Saved diagram as SVG");
  };

  return (
    <div className="my-4 rounded-2xl border border-border/80 bg-card overflow-hidden shadow-xs">
      {/* Slim Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border/60 bg-muted/20">
        <div className="flex items-center gap-2 min-w-0">
          <LineChart className="size-4 text-primary shrink-0" />
          <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
            {diagram.title}
          </span>
          <Badge
            variant="outline"
            className="text-[10px] font-medium px-1.5 py-0 border-border/80 text-muted-foreground shrink-0"
          >
            {diagram.kind === "custom" ? "Custom Graph" : "9708 Diagram"}
          </Badge>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onModify(diagram.title)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-muted text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <Wand2 className="size-3 text-primary" />
            <span>Modify</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-muted text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <Download className="size-3" />
            <span className="hidden sm:inline">SVG</span>
          </button>
          <Link
            to="/diagram-lab"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-muted text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <Sliders className="size-3 text-violet-500" />
            <span className="hidden sm:inline">CAD Lab</span>
          </Link>
        </div>
      </div>

      {/* Spacious Centered Diagram Canvas */}
      <div ref={containerRef} className="px-4 sm:px-6 pt-4 pb-3 flex flex-col items-center bg-card">
        <div className="w-full max-w-[520px]">
          <EconomicsDiagram spec={diagram.spec} title={diagram.title} />
        </div>
        {diagram.caption && (
          <p className="mt-2 text-xs text-center text-muted-foreground max-w-lg leading-relaxed">
            {renderInlineFormatting(diagram.caption)}
          </p>
        )}
      </div>

      {/* Clean Compact 2-Column Step Key Underneath */}
      {diagram.walkthrough.length > 0 && (
        <div className="border-t border-border/60 bg-muted/15 px-4 sm:px-5 py-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
            {diagram.walkthrough.map((step, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 text-xs text-foreground/85 leading-relaxed"
              >
                <span className="size-4.5 rounded-full bg-primary/12 text-primary font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{renderInlineFormatting(step)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function MarginalTutorPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const sendFn = useServerFn(sendGroundedChatMessage);
  const gradeQuizFn = useServerFn(evaluateChatQuizAnswer);

  const [threads, setThreads] = useState<ChatThread[]>(() => loadSavedThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [mode, setMode] = useState<EconChatMode>(search.mode ?? "quick");
  const [quizFormat, setQuizFormat] = useState<EconQuizFormat>("mcq");
  const [forceGraph, setForceGraph] = useState<boolean>(false);
  const [inputMessage, setInputMessage] = useState(search.q ?? "");
  const [isSending, setIsSending] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [openSourcesMsgId, setOpenSourcesMsgId] = useState<string | null>(null);
  const [isDictating, setIsDictating] = useState(false);

  const [activeDraft, setActiveDraft] = useState<GroundedChatReply["autoDraftPrompt"] | null>(null);
  const [draftModalOpen, setDraftModalOpen] = useState(false);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dictationRecRef = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const initialQueryRanRef = useRef(false);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId],
  );
  const messages = useMemo(() => activeThread?.messages ?? [], [activeThread]);

  const quizStats = useMemo(() => computeThreadQuizStats(messages), [messages]);

  const quizNumberByMsgId = useMemo(() => {
    const map: Record<string, number> = {};
    let count = 0;
    for (const m of messages) {
      if (m.role === "assistant" && m.quiz) {
        count++;
        map[m.id] = count;
      }
    }
    return map;
  }, [messages]);

  const activeUnansweredQuizMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]!;
      if (m.role === "assistant" && m.quiz) {
        if (!m.quizAttempt || m.quizAttempt.status === "unanswered") {
          return m;
        }
        return null;
      }
    }
    return null;
  }, [messages]);

  useEffect(() => {
    saveThreads(threads);
  }, [threads]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      if (dictationRecRef.current) {
        try {
          dictationRecRef.current.abort();
        } catch {
          /* ignore speech abort error */
        }
      }
    };
  }, []);

  const updateMessageQuizAttempt = useCallback(
    (
      threadId: string,
      msgId: string,
      updater: (prev: ChatQuizAttempt | null | undefined) => ChatQuizAttempt,
    ) => {
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? {
                ...t,
                updatedAt: new Date().toISOString(),
                messages: t.messages.map((m) =>
                  m.id === msgId ? { ...m, quizAttempt: updater(m.quizAttempt) } : m,
                ),
              }
            : t,
        ),
      );
    },
    [],
  );

  const appendMessagesToThread = useCallback((threadId: string, newMsgs: ChatMessageItem[]) => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? { ...t, updatedAt: new Date().toISOString(), messages: [...t.messages, ...newMsgs] }
          : t,
      ),
    );
  }, []);

  const handleNewChat = () => {
    setActiveThreadId(null);
    setInputMessage("");
    setForceGraph(false);
    textareaRef.current?.focus();
  };

  const handleDeleteThread = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setThreads((prev) => prev.filter((t) => t.id !== id));
    if (activeThreadId === id) {
      setActiveThreadId(null);
    }
  };

  const handleSend = useCallback(
    async (
      overrideText?: string,
      overrideMode?: EconChatMode,
      overrideGraph?: boolean,
      overrideQuizFormat?: EconQuizFormat,
    ) => {
      if (isDictating && dictationRecRef.current) {
        try {
          dictationRecRef.current.stop();
        } catch {
          /* ignore speech stop error */
        }
        setIsDictating(false);
      }

      const textToSend = (overrideText ?? inputMessage).trim();
      if (!textToSend || isSending) return;

      let outgoingText = textToSend;
      let outgoingModeOverride = overrideMode;
      let outgoingGraphOverride = overrideGraph;
      let outgoingQuizFormatOverride = overrideQuizFormat;

      // Smart routing when student types directly into the main chat bar while a quiz is awaiting an answer
      if (!overrideText && !overrideMode && activeThreadId && activeUnansweredQuizMsg?.quiz) {
        const activeQuiz = activeUnansweredQuizMsg.quiz;
        const intent = classifyQuizChatReply(textToSend, activeQuiz);
        const allowWrittenGrading = mode === "quiz";

        if (intent.kind === "hint") {
          setInputMessage("");
          updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, (prev) => ({
            ...(prev ?? { status: "unanswered" }),
            hintUsed: true,
          }));
          if (activeQuiz.hint) {
            toast.info("Hint revealed on the active question above");
            return;
          }
          outgoingText = `Give me a short 1-sentence hint without revealing the answer for: "${activeQuiz.question}"`;
          outgoingModeOverride = "quick";
        } else if (intent.kind === "reveal") {
          setInputMessage("");
          const userBubble: ChatMessageItem = {
            id: `u-${Date.now()}`,
            role: "user",
            content: textToSend,
            mode,
            timestamp: new Date().toISOString(),
          };
          appendMessagesToThread(activeThreadId, [userBubble]);
          if (activeQuiz.type === "mcq" && !activeQuiz.correctOption) {
            updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
              status: "grading",
              revealed: true,
            }));
            try {
              const graded = await gradeQuizFn({
                data: {
                  question: activeQuiz.question,
                  type: activeQuiz.type,
                  topic: activeQuiz.topic,
                  marks: activeQuiz.marks,
                  options: activeQuiz.options,
                  correctOption: activeQuiz.correctOption,
                  markSchemePoints: activeQuiz.markSchemePoints,
                  modelAnswer: activeQuiz.modelAnswer,
                  explanation: activeQuiz.explanation,
                  examinerTip: activeQuiz.examinerTip,
                  studentAnswer: "Please reveal the correct answer and explain.",
                },
              });
              updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
                status: "graded",
                revealed: true,
                marksAwarded: 0,
                maxMarks: 1,
                correctOption: graded.correctOption,
                feedback: graded.feedback,
                modelAnswer: graded.modelAnswer,
                examinerTip: graded.examinerTip,
                answeredAt: new Date().toISOString(),
              }));
              appendMessagesToThread(activeThreadId, [
                {
                  id: `a-${Date.now() + 1}`,
                  role: "assistant",
                  content: `The answer is **${graded.correctOption ?? "shown above"}**. ${graded.feedback}`,
                  nextTopics: [
                    `Next question on ${activeQuiz.topic}`,
                    `Quiz me with a diagram on ${activeQuiz.topic}`,
                  ],
                  mode: "quiz",
                  timestamp: new Date().toISOString(),
                },
              ]);
            } catch {
              updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
                status: "unanswered",
              }));
            }
          } else {
            updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
              status: "graded",
              revealed: true,
              marksAwarded: 0,
              maxMarks: activeQuiz.marks,
              correctOption: activeQuiz.correctOption,
              feedback: activeQuiz.explanation,
              modelAnswer: activeQuiz.modelAnswer,
              examinerTip: activeQuiz.examinerTip,
              answeredAt: new Date().toISOString(),
            }));
            appendMessagesToThread(activeThreadId, [
              {
                id: `a-${Date.now() + 1}`,
                role: "assistant",
                content:
                  activeQuiz.type === "mcq" && activeQuiz.correctOption
                    ? `The correct answer is **Option ${activeQuiz.correctOption}**. ${activeQuiz.explanation}`
                    : `Here is the Cambridge 9708 mark scheme:\n\n${activeQuiz.modelAnswer || activeQuiz.explanation}`,
                nextTopics: [
                  `Next question on ${activeQuiz.topic}`,
                  `Quiz me with a diagram on ${activeQuiz.topic}`,
                ],
                mode: "quiz",
                timestamp: new Date().toISOString(),
              },
            ]);
          }
          return;
        } else if (intent.kind === "next") {
          setInputMessage("");
          outgoingText = `Next question on ${activeQuiz.topic}`;
          outgoingModeOverride = "quiz";
          outgoingGraphOverride = false;
          outgoingQuizFormatOverride = quizFormat;
        } else if (intent.kind === "mcq_answer") {
          setInputMessage("");
          const userBubble: ChatMessageItem = {
            id: `u-${Date.now()}`,
            role: "user",
            content: textToSend,
            mode: "quiz",
            timestamp: new Date().toISOString(),
          };
          appendMessagesToThread(activeThreadId, [userBubble]);

          if (!intent.hasExtraReasoning && activeQuiz.correctOption) {
            const local = gradeMcqLocally(activeQuiz, intent.letter);
            if (local) {
              updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
                status: "graded",
                selectedOption: intent.letter,
                isCorrect: local.isCorrect,
                marksAwarded: local.marksAwarded,
                maxMarks: 1,
                correctOption: local.correctOption,
                feedback: local.feedback,
                examinerTip: local.examinerTip,
                answeredAt: new Date().toISOString(),
              }));
              appendMessagesToThread(activeThreadId, [
                {
                  id: `a-${Date.now() + 1}`,
                  role: "assistant",
                  content: local.isCorrect
                    ? `**Spot on — Option ${intent.letter} is correct!** (+1 mark)\n\n${local.feedback}`
                    : `**Not quite — you chose Option ${intent.letter}**, while the correct answer is **Option ${local.correctOption}**.\n\n${local.feedback}`,
                  nextTopics: [
                    `Next question on ${activeQuiz.topic}`,
                    `Give me a harder A2 question on ${activeQuiz.topic}`,
                    `Quiz me with a diagram on ${activeQuiz.topic}`,
                  ],
                  mode: "quiz",
                  timestamp: new Date().toISOString(),
                },
              ]);
              return;
            }
          }

          // Reasoned MCQ reply or missing answer key -> grade via server examiner
          updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
            status: "grading",
            selectedOption: intent.letter,
            writtenAnswer: intent.hasExtraReasoning ? textToSend : undefined,
          }));
          setIsSending(true);
          try {
            const graded = await gradeQuizFn({
              data: {
                question: activeQuiz.question,
                type: "mcq",
                topic: activeQuiz.topic,
                marks: 1,
                options: activeQuiz.options,
                correctOption: activeQuiz.correctOption,
                explanation: activeQuiz.explanation,
                examinerTip: activeQuiz.examinerTip,
                studentAnswer: textToSend,
              },
            });
            updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
              status: "graded",
              selectedOption: intent.letter,
              writtenAnswer: intent.hasExtraReasoning ? textToSend : undefined,
              isCorrect: graded.isCorrect,
              marksAwarded: graded.marksAwarded,
              maxMarks: 1,
              correctOption: graded.correctOption,
              feedback: graded.feedback,
              strengths: graded.strengths,
              missingPoints: graded.missingPoints,
              examinerTip: graded.examinerTip,
              answeredAt: new Date().toISOString(),
            }));
            appendMessagesToThread(activeThreadId, [
              {
                id: `a-${Date.now() + 1}`,
                role: "assistant",
                content: graded.isCorrect
                  ? `**Correct — Option ${intent.letter}!**\n\n${graded.feedback}`
                  : `**Option ${graded.correctOption ?? "?"} is correct** (you selected ${intent.letter}).\n\n${graded.feedback}`,
                nextTopics: [
                  `Next question on ${activeQuiz.topic}`,
                  `Give me a harder A2 question on ${activeQuiz.topic}`,
                ],
                mode: "quiz",
                timestamp: new Date().toISOString(),
              },
            ]);
          } catch (err: unknown) {
            toast.error(
              err instanceof Error ? err.message : "Could not check your answer right now.",
            );
            updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
              status: "unanswered",
            }));
          } finally {
            setIsSending(false);
          }
          return;
        } else if (intent.kind === "written_answer" && allowWrittenGrading) {
          setInputMessage("");
          const userBubble: ChatMessageItem = {
            id: `u-${Date.now()}`,
            role: "user",
            content: textToSend,
            mode: "quiz",
            timestamp: new Date().toISOString(),
          };
          appendMessagesToThread(activeThreadId, [userBubble]);
          updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
            status: "grading",
            writtenAnswer: textToSend,
          }));
          setIsSending(true);
          try {
            const graded = await gradeQuizFn({
              data: {
                question: activeQuiz.question,
                type: "short_answer",
                topic: activeQuiz.topic,
                marks: activeQuiz.marks,
                markSchemePoints: activeQuiz.markSchemePoints,
                modelAnswer: activeQuiz.modelAnswer,
                explanation: activeQuiz.explanation,
                examinerTip: activeQuiz.examinerTip,
                studentAnswer: textToSend,
              },
            });
            updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
              status: "graded",
              writtenAnswer: textToSend,
              isCorrect: graded.isCorrect,
              marksAwarded: graded.marksAwarded,
              maxMarks: graded.maxMarks,
              feedback: graded.feedback,
              strengths: graded.strengths,
              missingPoints: graded.missingPoints,
              modelAnswer: graded.modelAnswer,
              examinerTip: graded.examinerTip,
              answeredAt: new Date().toISOString(),
            }));
            appendMessagesToThread(activeThreadId, [
              {
                id: `a-${Date.now() + 1}`,
                role: "assistant",
                content: `**Marked: ${graded.marksAwarded}/${graded.maxMarks} Marks**\n\n${graded.feedback}`,
                nextTopics: [
                  `Next question on ${activeQuiz.topic}`,
                  `Give me a harder A2 question on ${activeQuiz.topic}`,
                  `Explain ${activeQuiz.topic} in full A* exam detail`,
                ],
                mode: "quiz",
                timestamp: new Date().toISOString(),
              },
            ]);
          } catch (err: unknown) {
            toast.error(
              err instanceof Error ? err.message : "Could not grade your answer right now.",
            );
            updateMessageQuizAttempt(activeThreadId, activeUnansweredQuizMsg.id, () => ({
              status: "unanswered",
            }));
          } finally {
            setIsSending(false);
          }
          return;
        }
      }

      // Auto-switch into Quiz mode when clicking or typing an explicit quiz request
      const inferredQuizPrompt =
        !outgoingModeOverride &&
        /\b(quiz me|test me|next question|another question|practice question|active recall)\b/i.test(
          outgoingText,
        );
      const effectiveMode: EconChatMode =
        outgoingModeOverride ?? (inferredQuizPrompt ? "quiz" : mode);
      if (inferredQuizPrompt && mode !== "quiz") {
        setMode("quiz");
      }

      const effectiveGraph = outgoingGraphOverride ?? forceGraph;
      const effectiveQuizFormat = outgoingQuizFormatOverride ?? quizFormat;

      const userMsg: ChatMessageItem = {
        id: `u-${Date.now()}`,
        role: "user",
        content: outgoingText,
        mode: effectiveMode,
        timestamp: new Date().toISOString(),
      };

      let targetThreadId = activeThreadId;
      const priorMessages = activeThread?.messages ?? [];

      if (!targetThreadId) {
        targetThreadId = `thread-${Date.now()}`;
        const newThread: ChatThread = {
          id: targetThreadId,
          title: outgoingText.length > 44 ? `${outgoingText.slice(0, 44)}…` : outgoingText,
          updatedAt: new Date().toISOString(),
          messages: [userMsg],
        };
        setThreads((prev) => [newThread, ...prev]);
        setActiveThreadId(targetThreadId);
      } else {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, updatedAt: new Date().toISOString(), messages: [...t.messages, userMsg] }
              : t,
          ),
        );
      }

      setInputMessage("");
      setForceGraph(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      setIsSending(true);

      try {
        const history = serializeHistoryForTutor(priorMessages);

        const res = await sendFn({
          data: {
            message: outgoingText,
            mode: effectiveMode,
            quizFormat: effectiveQuizFormat,
            forceGraph: effectiveGraph,
            history,
          },
        });

        const assistantMsg: ChatMessageItem = {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          voiceoverSummary: res.voiceoverSummary,
          latencyMs: res.latencyMs,
          kbVerified: res.kbVerified,
          sources: res.sources,
          diagram: res.diagram,
          quiz: res.quiz ?? null,
          quizAttempt: res.quiz ? { status: "unanswered" } : undefined,
          keyDefinition: res.keyDefinition,
          realWorldExample: res.realWorldExample,
          nextTopics: res.nextTopics,
          autoDraftPrompt: res.autoDraftPrompt,
          mode: effectiveMode,
          timestamp: new Date().toISOString(),
        };

        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? {
                  ...t,
                  updatedAt: new Date().toISOString(),
                  messages: [...t.messages, assistantMsg],
                }
              : t,
          ),
        );

        if (res.isEssayDraftRequest && res.autoDraftPrompt) {
          setActiveDraft(res.autoDraftPrompt);
          setDraftModalOpen(true);
        }
      } catch (err: unknown) {
        const errMessage =
          err instanceof Error
            ? err.message
            : "Could not reach Marginal Tutor right now. Please try again.";
        toast.error(errMessage);
        const failMsg: ChatMessageItem = {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Something went wrong reaching Marginal Tutor: ${errMessage}. Please try again in a moment.`,
          nextTopics: [
            "Try asking that again",
            "Explain price elasticity of demand with a diagram",
          ],
          timestamp: new Date().toISOString(),
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId ? { ...t, messages: [...t.messages, failMsg] } : t,
          ),
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      activeThread,
      activeThreadId,
      activeUnansweredQuizMsg,
      appendMessagesToThread,
      forceGraph,
      gradeQuizFn,
      inputMessage,
      isDictating,
      isSending,
      mode,
      quizFormat,
      sendFn,
      updateMessageQuizAttempt,
    ],
  );

  const handleCardSelectMcqOption = useCallback(
    async (msg: ChatMessageItem, letter: QuizLetter) => {
      if (!activeThreadId || !msg.quiz || msg.quiz.type !== "mcq") return;
      const quiz = msg.quiz;

      if (quiz.correctOption) {
        const local = gradeMcqLocally(quiz, letter);
        if (local) {
          updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
            status: "graded",
            selectedOption: letter,
            isCorrect: local.isCorrect,
            marksAwarded: local.marksAwarded,
            maxMarks: 1,
            correctOption: local.correctOption,
            feedback: local.feedback,
            examinerTip: local.examinerTip,
            answeredAt: new Date().toISOString(),
          }));
          if (local.isCorrect) {
            toast.success("Spot on! +1 mark");
          }
          return;
        }
      }

      updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
        status: "grading",
        selectedOption: letter,
      }));
      try {
        const graded = await gradeQuizFn({
          data: {
            question: quiz.question,
            type: "mcq",
            topic: quiz.topic,
            marks: 1,
            options: quiz.options,
            correctOption: quiz.correctOption,
            explanation: quiz.explanation,
            examinerTip: quiz.examinerTip,
            studentAnswer: letter,
          },
        });
        updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
          status: "graded",
          selectedOption: letter,
          isCorrect: graded.isCorrect,
          marksAwarded: graded.marksAwarded,
          maxMarks: 1,
          correctOption: graded.correctOption,
          feedback: graded.feedback,
          examinerTip: graded.examinerTip,
          answeredAt: new Date().toISOString(),
        }));
        if (graded.isCorrect) toast.success("Spot on! +1 mark");
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Could not check option right now.");
        updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
          status: "unanswered",
        }));
      }
    },
    [activeThreadId, gradeQuizFn, updateMessageQuizAttempt],
  );

  const handleCardSubmitWritten = useCallback(
    async (msg: ChatMessageItem, answer: string) => {
      if (!activeThreadId || !msg.quiz) return;
      const quiz = msg.quiz;
      updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
        status: "grading",
        writtenAnswer: answer,
      }));
      try {
        const graded = await gradeQuizFn({
          data: {
            question: quiz.question,
            type: "short_answer",
            topic: quiz.topic,
            marks: quiz.marks,
            markSchemePoints: quiz.markSchemePoints,
            modelAnswer: quiz.modelAnswer,
            explanation: quiz.explanation,
            examinerTip: quiz.examinerTip,
            studentAnswer: answer,
          },
        });
        updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
          status: "graded",
          writtenAnswer: answer,
          isCorrect: graded.isCorrect,
          marksAwarded: graded.marksAwarded,
          maxMarks: graded.maxMarks,
          feedback: graded.feedback,
          strengths: graded.strengths,
          missingPoints: graded.missingPoints,
          modelAnswer: graded.modelAnswer,
          examinerTip: graded.examinerTip,
          answeredAt: new Date().toISOString(),
        }));
        if (graded.marksAwarded >= graded.maxMarks) {
          toast.success(`Full marks (${graded.marksAwarded}/${graded.maxMarks})!`);
        }
      } catch (err: unknown) {
        toast.error(
          err instanceof Error ? err.message : "Could not grade your response right now.",
        );
        updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
          status: "unanswered",
          writtenAnswer: answer,
        }));
      }
    },
    [activeThreadId, gradeQuizFn, updateMessageQuizAttempt],
  );

  const handleCardRevealAnswer = useCallback(
    async (msg: ChatMessageItem) => {
      if (!activeThreadId || !msg.quiz) return;
      const quiz = msg.quiz;
      if (quiz.type === "mcq" && !quiz.correctOption) {
        updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
          status: "grading",
          revealed: true,
        }));
        try {
          const graded = await gradeQuizFn({
            data: {
              question: quiz.question,
              type: "mcq",
              topic: quiz.topic,
              marks: 1,
              options: quiz.options,
              explanation: quiz.explanation,
              examinerTip: quiz.examinerTip,
              studentAnswer: "Please reveal the correct option.",
            },
          });
          updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
            status: "graded",
            revealed: true,
            marksAwarded: 0,
            maxMarks: 1,
            correctOption: graded.correctOption,
            feedback: graded.feedback,
            examinerTip: graded.examinerTip,
            answeredAt: new Date().toISOString(),
          }));
        } catch {
          updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
            status: "unanswered",
          }));
        }
        return;
      }

      updateMessageQuizAttempt(activeThreadId, msg.id, () => ({
        status: "graded",
        revealed: true,
        marksAwarded: 0,
        maxMarks: quiz.marks,
        correctOption: quiz.correctOption,
        feedback: quiz.explanation,
        modelAnswer: quiz.modelAnswer,
        examinerTip: quiz.examinerTip,
        answeredAt: new Date().toISOString(),
      }));
    },
    [activeThreadId, gradeQuizFn, updateMessageQuizAttempt],
  );

  const handleCardUseHint = useCallback(
    (msg: ChatMessageItem) => {
      if (!activeThreadId) return;
      updateMessageQuizAttempt(activeThreadId, msg.id, (prev) => ({
        ...(prev ?? { status: "unanswered" }),
        hintUsed: true,
      }));
    },
    [activeThreadId, updateMessageQuizAttempt],
  );

  const handleNextQuizQuestion = useCallback(
    (
      style: "same" | "harder" | "diagram" | "switch_format" = "same",
      sourceQuiz?: ChatQuizPayload | null,
    ) => {
      const topic =
        sourceQuiz?.topic ||
        [...messages].reverse().find((m) => m.quiz)?.quiz?.topic ||
        "Cambridge 9708 Economics";
      setMode("quiz");

      if (style === "switch_format") {
        const nextFmt: EconQuizFormat = sourceQuiz?.type === "mcq" ? "short_answer" : "mcq";
        setQuizFormat(nextFmt);
        void handleSend(
          nextFmt === "short_answer"
            ? `Give me a 2-mark short-answer question on ${topic}`
            : `Give me an MCQ question on ${topic}`,
          "quiz",
          false,
          nextFmt,
        );
        return;
      }

      if (style === "harder") {
        void handleSend(
          `Give me a harder A2 evaluation question on ${topic}`,
          "quiz",
          false,
          quizFormat,
        );
        return;
      }

      if (style === "diagram") {
        void handleSend(`Quiz me with a diagram on ${topic}`, "quiz", true, quizFormat);
        return;
      }

      void handleSend(`Next question on ${topic}`, "quiz", false, quizFormat);
    },
    [handleSend, messages, quizFormat],
  );

  const handleAskTutorWhy = useCallback(
    (msg: ChatMessageItem) => {
      if (!msg.quiz) return;
      const keyAns = msg.quiz.correctOption
        ? `Option ${msg.quiz.correctOption}`
        : "the model answer";
      void handleSend(
        `Walk me through why ${keyAns} is correct for: "${msg.quiz.question.slice(0, 180)}"`,
        "quiz",
      );
    },
    [handleSend],
  );

  const handleSurpriseQuiz = useCallback(() => {
    const pick = QUIZ_STARTER_TOPICS[Math.floor(Math.random() * QUIZ_STARTER_TOPICS.length)]!;
    setMode("quiz");
    void handleSend(pick.prompt, "quiz", Boolean(pick.withDiagram), quizFormat);
  }, [handleSend, quizFormat]);

  useEffect(() => {
    if (search.q && !initialQueryRanRef.current) {
      initialQueryRanRef.current = true;
      handleSend(search.q, search.mode ?? "quick");
    }
  }, [search.q, search.mode, handleSend]);

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputMessage(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 150)}px`;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const toggleVoiceDictation = () => {
    if (typeof window === "undefined") return;
    if (isDictating) {
      try {
        dictationRecRef.current?.stop();
      } catch {
        /* ignore speech stop error */
      }
      setIsDictating(false);
      return;
    }

    type SpeechRecognitionInstance = {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      onstart: () => void;
      onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
      abort: () => void;
    };
    type SpeechWindow = Window & {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const win = window as SpeechWindow;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error("Voice dictation requires Chrome, Edge, or Safari.");
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.continuous = true;
      rec.onstart = () => setIsDictating(true);
      rec.onresult = (event) => {
        let txt = "";
        for (let i = 0; i < event.results.length; i++) {
          if (event.results[i]?.[0]) txt += event.results[i][0].transcript + " ";
        }
        setInputMessage(txt.trim());
      };
      rec.onerror = () => setIsDictating(false);
      rec.onend = () => setIsDictating(false);
      dictationRecRef.current = rec;
      rec.start();
    } catch {
      setIsDictating(false);
    }
  };

  const handleToggleSpeak = (msg: ChatMessageItem) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      toast.error("Text-to-speech is not supported in this browser.");
      return;
    }
    if (speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const spoken = prettifyEconNotation(msg.voiceoverSummary || msg.content)
      .replace(/[*_#>`~|]/g, "")
      .trim();
    if (!spoken) return;
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleCopy = (text: string, id: string) => {
    if (typeof navigator === "undefined") return;
    navigator.clipboard.writeText(prettifyEconNotation(text).replace(/\*\*/g, ""));
    setCopiedId(id);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleModifyGraph = (title: string) => {
    setForceGraph(true);
    setInputMessage(`Modify the "${title}" diagram to show `);
    textareaRef.current?.focus();
  };

  const handleTransferToGrader = () => {
    if (!activeDraft) return;
    try {
      sessionStorage.setItem("marginal_prefill_draft", activeDraft.essayDraft);
      sessionStorage.setItem("marginal_prefill_q", activeDraft.question);
    } catch {
      /* ignore sessionStorage quota error */
    }
    setDraftModalOpen(false);
    toast.success("Draft loaded into Essay Grader");
    navigate({
      to: "/grade",
      search: { q: activeDraft.question, marks: activeDraft.marks },
    });
  };

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] bg-background overflow-hidden">
      {/* ── MINIMAL LEFT THREAD SIDEBAR ── */}
      <aside
        className={cn(
          "border-r border-border/60 bg-muted/15 flex-col shrink-0 transition-all duration-200 hidden md:flex",
          sidebarOpen ? "w-64" : "w-0 overflow-hidden border-r-0",
        )}
      >
        <div className="p-3">
          <Button
            onClick={handleNewChat}
            variant="outline"
            size="sm"
            className="w-full h-9 rounded-xl justify-start gap-2 text-xs font-semibold bg-background/80 hover:bg-muted border-border/70 cursor-pointer"
          >
            <MessageSquarePlus className="size-3.5 text-primary" />
            <span>New chat</span>
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-4">
          {threads.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                Recent
              </p>
              {threads.map((t) => {
                const isActive = t.id === activeThreadId;
                return (
                  <div
                    key={t.id}
                    onClick={() => setActiveThreadId(t.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && setActiveThreadId(t.id)}
                    className={cn(
                      "group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors",
                      isActive
                        ? "bg-muted font-semibold text-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60",
                    )}
                  >
                    <span className="truncate">{t.title}</span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteThread(t.id, e)}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:text-destructive transition-all cursor-pointer shrink-0"
                      aria-label="Delete thread"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-0.5 pt-2 border-t border-border/50">
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              Explore Topics
            </p>
            {EXPLORE_TOPICS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleSend(item.prompt, "diagram", false)}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer truncate"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="px-3.5 py-2.5 border-t border-border/50 text-[11px] text-muted-foreground flex items-center gap-1.5">
          <ShieldCheck className="size-3.5 text-emerald-500 shrink-0" />
          <span>Cambridge 9708 Verified</span>
        </div>
      </aside>

      {/* ── MAIN EDITORIAL CHATGPT WORKSPACE ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Minimal Header */}
        <header className="shrink-0 h-12 border-b border-border/60 bg-background/95 backdrop-blur-sm px-3 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((o) => !o)}
              className="hidden md:inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
              title="Toggle sidebar"
              aria-label="Toggle sidebar"
            >
              <PanelLeft className="size-4" />
            </button>
            <span className="text-sm font-bold tracking-tight text-foreground">Marginal Tutor</span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-muted-foreground pl-1">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Syllabus Verified
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Compact 4-Mode Segmented Control */}
            <div className="flex items-center rounded-lg bg-muted/60 p-0.5 border border-border/60">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    title={opt.hint}
                    className={cn(
                      "flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer",
                      active
                        ? "bg-background text-foreground shadow-2xs font-semibold"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className={cn("size-3", active ? "text-primary" : "opacity-65")} />
                    <span>{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleNewChat}
              className="md:hidden inline-flex size-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:text-foreground cursor-pointer"
              title="New chat"
              aria-label="New chat"
            >
              <MessageSquarePlus className="size-4" />
            </button>
          </div>
        </header>

        {/* Compact Quiz Studio Bar (shown in Quiz mode or when active thread has quizzes) */}
        {(mode === "quiz" || quizStats.totalQuestions > 0) && (
          <div className="shrink-0 border-b border-border/50 bg-muted/20 px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary mr-0.5">
                <Target className="size-3.5" />
                <span className="hidden sm:inline">Quiz Format:</span>
              </span>
              <div className="flex items-center rounded-lg bg-background/80 p-0.5 border border-border/60">
                {QUIZ_FORMAT_OPTIONS.map((opt) => {
                  const active = quizFormat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setQuizFormat(opt.id)}
                      title={opt.hint}
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer",
                        active
                          ? "bg-primary/12 text-primary font-semibold"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {quizStats.totalQuestions > 0 && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-background border border-border/70 font-medium text-foreground">
                    <Trophy className="size-3 text-amber-500" />
                    <span>
                      {quizStats.answeredCount > 0
                        ? `${quizStats.correctCount}/${quizStats.answeredCount} (${quizStats.accuracyPct}%)`
                        : `${quizStats.totalQuestions} active`}
                    </span>
                  </span>

                  {quizStats.maxMarks > 0 && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-background border border-border/70 font-mono text-[10.5px] text-muted-foreground">
                      {quizStats.marksAwarded}/{quizStats.maxMarks} marks
                    </span>
                  )}

                  {quizStats.streak >= 2 && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                      <Flame className="size-3" />
                      <span>{quizStats.streak}</span>
                    </span>
                  )}
                </div>
              )}

              {messages.length > 0 && mode === "quiz" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isSending}
                  onClick={() => handleNextQuizQuestion("same")}
                  className="h-6 px-2.5 text-[11px] font-semibold rounded-lg cursor-pointer bg-background"
                >
                  <Sparkles className="size-3 mr-1 text-primary" />
                  Next Question
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Message Stream OR Calm Welcome Canvas */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="max-w-3xl mx-auto">
            {messages.length === 0 ? (
              mode === "quiz" ? (
                <div className="pt-6 sm:pt-12 pb-6 space-y-7">
                  <div className="text-center space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/25 text-[11px] font-semibold text-primary">
                      <Target className="size-3" />
                      <span>Active Recall Studio · Instant Grading &amp; 9708 Mark Schemes</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                      Test your Economics intuition interactively.
                    </h1>
                    <p className="text-xs sm:text-sm text-muted-foreground max-w-lg mx-auto">
                      Pick a topic below or type any concept — click A–D options directly or write
                      2–4 mark answers in the card or chat bar.
                    </p>
                    <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSurpriseQuiz}
                        disabled={isSending}
                        className="rounded-full h-8 px-4 text-xs font-semibold cursor-pointer"
                      >
                        <Shuffle className="size-3.5 mr-1.5" />
                        Surprise Me (Random 9708 Question)
                      </Button>
                    </div>
                  </div>

                  {/* Interactive Quiz Starter Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {QUIZ_STARTER_TOPICS.map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        disabled={isSending}
                        onClick={() =>
                          handleSend(item.prompt, "quiz", Boolean(item.withDiagram), quizFormat)
                        }
                        className="group text-left p-3.5 rounded-xl border border-border/70 bg-card/60 hover:bg-card hover:border-primary/45 transition-all cursor-pointer flex flex-col justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-primary/80">
                              {item.tag}
                            </span>
                            {item.withDiagram && (
                              <LineChart className="size-3 text-muted-foreground group-hover:text-primary transition-colors" />
                            )}
                          </div>
                          <p className="text-xs sm:text-[13px] font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">
                            {item.title}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground group-hover:text-primary transition-colors">
                          Start Quiz{" "}
                          <ArrowRight className="size-3 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="pt-8 sm:pt-14 pb-6 space-y-8">
                  <div className="text-center space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted/60 border border-border/70 text-[11px] font-medium text-muted-foreground">
                      <Sparkles className="size-3 text-primary" />
                      <span>Cambridge 9708 Verified · Live Diagrams &amp; Real Examples</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                      What economics topic do you want to master?
                    </h1>
                    <p className="text-xs sm:text-sm text-muted-foreground max-w-lg mx-auto">
                      Ask anything — get fast explanations, interactive diagrams, real-world cases,
                      and mark-scheme accurate answers.
                    </p>
                  </div>

                  {/* Clean 2x3 Minimal Starter Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => {
                          if (item.mode === "quiz") setMode("quiz");
                          handleSend(item.prompt, item.mode, false);
                        }}
                        className="group text-left p-3.5 rounded-xl border border-border/70 bg-card/60 hover:bg-card hover:border-primary/40 transition-all cursor-pointer flex flex-col justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-primary/80">
                            {item.tag}
                          </span>
                          <p className="text-xs sm:text-[13px] font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">
                            {item.title}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground group-hover:text-primary transition-colors">
                          Explore{" "}
                          <ArrowRight className="size-3 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-8 pb-6">
                {messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] sm:max-w-[72%] rounded-2xl rounded-br-sm bg-muted/90 border border-border/60 text-foreground px-4 py-2.5 text-sm leading-relaxed">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <article key={msg.id} className="space-y-3.5">
                      {/* Minimal Assistant Label */}
                      <div className="flex items-center gap-2 text-xs">
                        <span className="size-5 rounded-md bg-primary/12 border border-primary/25 flex items-center justify-center text-primary shrink-0">
                          <Sparkles className="size-3" />
                        </span>
                        <span className="font-semibold text-foreground">Marginal Tutor</span>
                        {msg.kbVerified && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                            <ShieldCheck className="size-3" />
                            Verified
                          </span>
                        )}
                      </div>

                      {/* Key Definition (Slim Left-Border Note) */}
                      {msg.keyDefinition && (
                        <div className="border-l-2 border-sky-500/60 bg-sky-500/[0.04] pl-3.5 pr-3 py-2 rounded-r-lg text-xs leading-relaxed">
                          <span className="font-semibold text-foreground inline-flex items-center gap-1 mr-1">
                            <BookText className="size-3 text-sky-500 inline" />
                            {msg.keyDefinition.term}:
                          </span>
                          <span className="text-foreground/85">
                            {renderInlineFormatting(msg.keyDefinition.definition)}
                          </span>
                        </div>
                      )}

                      {/* Clean Box-Free Editorial Prose */}
                      <EconMarkdown content={msg.content} />

                      {/* Full-Width Spacious Interactive Diagram */}
                      {msg.diagram && (
                        <ChatDiagramCard diagram={msg.diagram} onModify={handleModifyGraph} />
                      )}

                      {/* Interactive Active Recall Quiz Card */}
                      {msg.quiz && (
                        <ChatQuizCard
                          quiz={msg.quiz}
                          questionNumber={quizNumberByMsgId[msg.id] ?? 1}
                          attempt={msg.quizAttempt}
                          disabled={isSending}
                          onSelectMcqOption={(letter) => handleCardSelectMcqOption(msg, letter)}
                          onSubmitWrittenAnswer={(ans) => handleCardSubmitWritten(msg, ans)}
                          onRevealAnswer={() => handleCardRevealAnswer(msg)}
                          onUseHint={() => handleCardUseHint(msg)}
                          onNextQuestion={(style) => handleNextQuizQuestion(style, msg.quiz)}
                          onAskTutorWhy={() => handleAskTutorWhy(msg)}
                        />
                      )}

                      {/* Real-World Case (Slim Accent Strip) */}
                      {msg.realWorldExample && (
                        <div className="border-l-2 border-emerald-500/60 bg-emerald-500/[0.04] pl-3.5 pr-3 py-2.5 rounded-r-lg space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap text-xs">
                            <Globe2 className="size-3.5 text-emerald-500 shrink-0" />
                            <span className="font-semibold text-foreground">
                              {msg.realWorldExample.title}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              · {msg.realWorldExample.region}
                            </span>
                          </div>
                          {msg.realWorldExample.stat && (
                            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                              {renderInlineFormatting(msg.realWorldExample.stat)}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {renderInlineFormatting(msg.realWorldExample.takeaway)}
                          </p>
                        </div>
                      )}

                      {/* Clean Utility Bar + Collapsible Sources */}
                      <div className="flex items-center flex-wrap gap-1 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.content, msg.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="size-3 text-emerald-500" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                          <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSpeak(msg)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
                        >
                          {speakingMsgId === msg.id ? (
                            <VolumeX className="size-3 text-primary" />
                          ) : (
                            <Volume2 className="size-3" />
                          )}
                          <span>{speakingMsgId === msg.id ? "Stop" : "Listen"}</span>
                        </button>

                        {msg.autoDraftPrompt && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveDraft(msg.autoDraftPrompt ?? null);
                              setDraftModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          >
                            <PenLine className="size-3" />
                            <span>Essay draft</span>
                          </button>
                        )}

                        {msg.sources && msg.sources.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setOpenSourcesMsgId((curr) => (curr === msg.id ? null : msg.id))
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer ml-auto"
                          >
                            <BookOpen className="size-3" />
                            <span>Sources ({msg.sources.length})</span>
                            <ChevronDown
                              className={cn(
                                "size-3 transition-transform",
                                openSourcesMsgId === msg.id && "rotate-180",
                              )}
                            />
                          </button>
                        )}
                      </div>

                      {openSourcesMsgId === msg.id && msg.sources && (
                        <div className="rounded-xl border border-border/60 bg-muted/25 p-3 space-y-2">
                          {msg.sources.map((src, idx) => (
                            <div key={idx} className="text-xs">
                              <p className="font-semibold text-foreground">
                                {src.title}{" "}
                                <span className="font-normal text-muted-foreground">
                                  · {src.chapter}
                                </span>
                              </p>
                              {src.snippet && (
                                <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                                  {src.snippet}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Clean Follow-Up Pills */}
                      {msg.nextTopics && msg.nextTopics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.nextTopics.map((topic, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                const isQuizFollowUp =
                                  /\b(quiz me|test me|next question|another question|harder .*question|with a diagram on)\b/i.test(
                                    topic,
                                  );
                                const wantsDiag = /\b(diagram|graph)\b/i.test(topic);
                                if (isQuizFollowUp) {
                                  setMode("quiz");
                                  handleSend(topic, "quiz", wantsDiag, quizFormat);
                                } else if (/^explain .*full a\* exam detail/i.test(topic)) {
                                  handleSend(topic, "exam", false);
                                } else {
                                  handleSend(topic);
                                }
                              }}
                              disabled={isSending}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-border/70 bg-background hover:bg-muted/70 hover:border-primary/40 text-xs text-muted-foreground hover:text-foreground transition-all cursor-pointer text-left"
                            >
                              <span>{topic}</span>
                              <ArrowUpRight className="size-3 shrink-0 opacity-60" />
                            </button>
                          ))}
                        </div>
                      )}
                    </article>
                  ),
                )}

                {/* Clean Thinking Indicator */}
                {isSending && (
                  <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
                    <div className="flex gap-1">
                      <span className="size-1.5 rounded-full bg-primary animate-bounce [animation-delay:0ms]" />
                      <span className="size-1.5 rounded-full bg-primary/70 animate-bounce [animation-delay:150ms]" />
                      <span className="size-1.5 rounded-full bg-primary/40 animate-bounce [animation-delay:300ms]" />
                    </div>
                    <span>
                      {mode === "quiz"
                        ? "Crafting your Cambridge 9708 question & verifying mark scheme…"
                        : "Verifying syllabus facts & preparing explanation…"}
                    </span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* ── CLEAN FLOATING COMPOSER ── */}
        <div className="shrink-0 bg-gradient-to-t from-background via-background to-transparent px-4 sm:px-6 pb-4 pt-2">
          <div className="max-w-3xl mx-auto">
            <div className="rounded-2xl border border-border/80 bg-card shadow-sm focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10 transition-all px-3.5 py-2.5">
              {/* Active Unanswered Quiz Context Strip */}
              {activeUnansweredQuizMsg?.quiz && (
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-border/50 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0 text-primary font-medium">
                    <span className="size-1.5 rounded-full bg-primary animate-pulse shrink-0" />
                    <span className="truncate">
                      Answering Q{quizNumberByMsgId[activeUnansweredQuizMsg.id] ?? 1} ·{" "}
                      {activeUnansweredQuizMsg.quiz.type === "mcq"
                        ? "Click an option above or type A–D below"
                        : `Type your ${activeUnansweredQuizMsg.quiz.marks}-mark answer below`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {activeUnansweredQuizMsg.quiz.hint &&
                      !activeUnansweredQuizMsg.quizAttempt?.hintUsed && (
                        <button
                          type="button"
                          onClick={() => handleCardUseHint(activeUnansweredQuizMsg)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 font-medium cursor-pointer"
                        >
                          <Lightbulb className="size-3" />
                          <span>Hint</span>
                        </button>
                      )}
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => handleNextQuizQuestion("same", activeUnansweredQuizMsg.quiz)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground font-medium cursor-pointer"
                    >
                      <SkipForward className="size-3" />
                      <span>Skip</span>
                    </button>
                  </div>
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={inputMessage}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder={
                  activeUnansweredQuizMsg?.quiz
                    ? activeUnansweredQuizMsg.quiz.type === "mcq"
                      ? "Type A, B, C, or D (or ask 'why...' for help)…"
                      : `Write your ${activeUnansweredQuizMsg.quiz.marks}-mark answer here (or ask for a hint)…`
                    : mode === "quiz"
                      ? "Enter any Cambridge 9708 topic to quiz yourself (e.g., 'Price ceilings', 'Phillips curve')…"
                      : "Ask any economics concept, or say 'Draw a graph for...'"
                }
                className="w-full resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none py-0.5 max-h-36"
              />

              <div className="flex items-center justify-between gap-2 pt-2 mt-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForceGraph((g) => !g)}
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-all cursor-pointer",
                      forceGraph
                        ? "border-primary/45 bg-primary/10 text-primary font-semibold"
                        : "border-border/70 bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/60",
                    )}
                    title="Generate a fresh custom graph with your next answer"
                  >
                    <LineChart className="size-3" />
                    <span>{forceGraph ? "Custom Graph On" : "+ Graph"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleVoiceDictation}
                    className={cn(
                      "inline-flex items-center justify-center size-7 rounded-full border transition-all cursor-pointer",
                      isDictating
                        ? "border-rose-500/45 bg-rose-500/15 text-rose-500 animate-pulse"
                        : "border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted/60",
                    )}
                    title="Voice input"
                    aria-label="Voice input"
                  >
                    {isDictating ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                  </button>
                </div>

                <Button
                  type="button"
                  size="icon"
                  disabled={!inputMessage.trim() || isSending}
                  onClick={() => handleSend()}
                  className="size-8 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer shadow-2xs"
                  aria-label="Send message"
                >
                  <Send className="size-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── ESSAY DRAFT MODAL ── */}
      <Dialog open={draftModalOpen} onOpenChange={setDraftModalOpen}>
        <DialogContent className="max-w-2xl max-h-[82vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <PenLine className="size-4 text-primary" />
              Cambridge 9708 Essay Draft ({activeDraft?.marks ?? 12} Marks)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Starter structure generated from your discussion — open in Essay Grader to refine and
              mark.
            </DialogDescription>
          </DialogHeader>
          {activeDraft && (
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              <div className="rounded-xl border border-border/80 bg-muted/30 p-3">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                  Question Prompt
                </p>
                <p className="text-xs sm:text-sm font-semibold text-foreground mt-0.5">
                  {activeDraft.question}
                </p>
              </div>
              <div className="rounded-xl border border-border/80 bg-card p-4">
                <EconMarkdown content={activeDraft.essayDraft} />
              </div>
            </div>
          )}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (!activeDraft) return;
                navigator.clipboard.writeText(activeDraft.essayDraft);
                setCopiedDraft(true);
                setTimeout(() => setCopiedDraft(false), 1800);
              }}
            >
              {copiedDraft ? (
                <Check className="size-3.5 mr-1" />
              ) : (
                <Copy className="size-3.5 mr-1" />
              )}
              {copiedDraft ? "Copied" : "Copy Draft"}
            </Button>
            <Button type="button" size="sm" onClick={handleTransferToGrader}>
              Open in Essay Grader
              <ArrowRight className="size-3.5 ml-1" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
