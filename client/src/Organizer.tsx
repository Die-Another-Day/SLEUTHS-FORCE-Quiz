// Organizer console: create competitions, build question banks, publish,
// and watch attempts + the integrity log live.

import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Ban,
CheckCircle2,
ChevronDown,
Copy,
Eye,
ListPlus,
Pencil,
Play,
Plus,
RefreshCw,
ShieldAlert,
Square,
Trash2,
Trophy,
XCircle,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { formatDateTime, formatDuration, RippleButton, violationLabel } from "./ui";

const FIELDS = actionFields<typeof Actions>();
type QuizAdmin = ApiResponse<typeof api, "listQuizzesAdmin">["quizzes"][number];
type QuestionAdmin = ApiResponse<typeof api, "listQuestions">["questions"][number];

const inputCls =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--bg-2)] px-3 py-2.5 text-[var(--text)] outline-none transition-colors placeholder:text-[var(--dim)]/60 focus:border-[var(--accent)]";
const labelCls = "mb-1.5 block font-mono text-xs font-semibold uppercase tracking-[0.15em] text-[var(--dim)]";

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

type QuizFormValues = {
  title: string;
  description: string;
  category: string;
  durationMinutes: number;
  perQuestionSeconds: number;
  negativeMarks: number;
  maxViolations: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  opensAt: string;
  closesAt: string;
};

const emptyForm: QuizFormValues = {
  title: "",
  description: "",
  category: "Forensic Science",
  durationMinutes: 30,
  perQuestionSeconds: 0,
  negativeMarks: 0,
  maxViolations: 3,
  shuffleQuestions: true,
  shuffleOptions: true,
  opensAt: "",
  closesAt: "",
};

function QuizForm({
  initial,
  variant,
  idPrefix,
  submitLabel,
  pending,
  error,
  onSubmit,
}: {
  initial: QuizFormValues;
  variant: "create" | "update";
  idPrefix: string;
  submitLabel: string;
  pending: boolean;
  error: string;
  onSubmit: (values: QuizFormValues) => void;
}) {
  const [v, setV] = useState<QuizFormValues>(initial);
  useEffect(() => setV(initial), [initial]);
  const set = <K extends keyof QuizFormValues>(key: K, value: QuizFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(v);
  };

  return (
    <form onSubmit={submit} data-variant={variant} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-title`} className={labelCls}>Competition title</label>
        <input id={`${idPrefix}-title`} {...FIELDS.createQuiz.title} {...FIELDS.updateQuiz.title} className={inputCls} value={v.title}
          onChange={(e) => set("title", e.target.value)} placeholder="e.g. National Forensic Quiz — Round 1" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-desc`} className={labelCls}>Description</label>
        <textarea id={`${idPrefix}-desc`} {...FIELDS.createQuiz.description} {...FIELDS.updateQuiz.description} rows={3} className={inputCls} value={v.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="What is this competition about? Who should take part?" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-cat`} className={labelCls}>Category</label>
        <input id={`${idPrefix}-cat`} {...FIELDS.createQuiz.category} {...FIELDS.updateQuiz.category} className={inputCls} value={v.category}
          onChange={(e) => set("category", e.target.value)} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-dur`} className={labelCls}>Duration (minutes)</label>
        <input id={`${idPrefix}-dur`} {...FIELDS.createQuiz.durationMinutes} {...FIELDS.updateQuiz.durationMinutes} type="number" className={inputCls} value={v.durationMinutes}
          onChange={(e) => set("durationMinutes", Number(e.target.value))} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-pq`} className={labelCls}>Seconds per question (0 = off)</label>
        <input id={`${idPrefix}-pq`} {...FIELDS.createQuiz.perQuestionSeconds} {...FIELDS.updateQuiz.perQuestionSeconds} type="number" className={inputCls} value={v.perQuestionSeconds}
          onChange={(e) => set("perQuestionSeconds", Number(e.target.value))} />
        <p className="mt-1 text-xs text-[var(--dim)]">On = one question at a time, auto-advances, no going back.</p>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-neg`} className={labelCls}>Negative marks per wrong answer</label>
        <input id={`${idPrefix}-neg`} {...FIELDS.createQuiz.negativeMarks} {...FIELDS.updateQuiz.negativeMarks} type="number" className={inputCls} value={v.negativeMarks}
          onChange={(e) => set("negativeMarks", Number(e.target.value))} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-maxv`} className={labelCls}>Integrity strikes before disqualification</label>
        <input id={`${idPrefix}-maxv`} {...FIELDS.createQuiz.maxViolations} {...FIELDS.updateQuiz.maxViolations} type="number" className={inputCls} value={v.maxViolations}
          onChange={(e) => set("maxViolations", Number(e.target.value))} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-open`} className={labelCls}>Opens at (optional)</label>
        <input id={`${idPrefix}-open`} type="datetime-local" className={inputCls} value={v.opensAt}
          onChange={(e) => set("opensAt", e.target.value)} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-close`} className={labelCls}>Closes at (optional)</label>
        <input id={`${idPrefix}-close`} type="datetime-local" className={inputCls} value={v.closesAt}
          onChange={(e) => set("closesAt", e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2">
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input type="checkbox" checked={v.shuffleQuestions} onChange={(e) => set("shuffleQuestions", e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]" />
          Shuffle question order per participant
        </label>
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input type="checkbox" checked={v.shuffleOptions} onChange={(e) => set("shuffleOptions", e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]" />
          Shuffle options per participant
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-[var(--red)] sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2">
        <RippleButton type="submit" disabled={pending}
          className="rounded-full bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)]">
          {pending ? "Saving…" : submitLabel}
        </RippleButton>
      </div>
    </form>
  );
}

function formToPayload(v: QuizFormValues) {
  return {
    title: v.title,
    description: v.description,
    category: v.category,
    durationMinutes: v.durationMinutes,
    perQuestionSeconds: v.perQuestionSeconds,
    negativeMarks: v.negativeMarks,
    maxViolations: v.maxViolations,
    shuffleQuestions: v.shuffleQuestions,
    shuffleOptions: v.shuffleOptions,
    opensAt: fromLocalInput(v.opensAt),
    closesAt: fromLocalInput(v.closesAt),
  };
}

function quizToForm(q: QuizAdmin): QuizFormValues {
  return {
    title: q.title,
    description: q.description,
    category: q.category,
    durationMinutes: q.durationMinutes,
    perQuestionSeconds: q.perQuestionSeconds,
    negativeMarks: q.negativeMarks,
    maxViolations: q.maxViolations,
    shuffleQuestions: true,
    shuffleOptions: true,
    opensAt: toLocalInput(q.opensAt),
    closesAt: toLocalInput(q.closesAt),
  };
}

/* ---------------- Question editor ---------------- */
function QuestionForm({
  quizId,
  editing,
  onDone,
}: {
  quizId: number;
  editing: QuestionAdmin | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState<string[]>(["", "", "", ""]);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [points, setPoints] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    if (editing) {
      setPrompt(editing.prompt);
      setOptions(editing.options);
      setCorrectIndex(editing.correctIndex);
      setPoints(editing.points);
    } else {
      setPrompt("");
      setOptions(["", "", "", ""]);
      setCorrectIndex(0);
      setPoints(1);
    }
    setError("");
  }, [editing]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["questions", quizId] });
    queryClient.invalidateQueries({ queryKey: ["quizzes-admin"] });
    queryClient.invalidateQueries({ queryKey: ["competitions"] });
  };
  const addMutation = useMutation({
    mutationFn: async () =>
      editing
        ? await api.updateQuestion({ questionId: editing.id, prompt, options, correctIndex, points })
        : await api.addQuestion({ quizId, prompt, options, correctIndex, points }),
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save the question."),
    onSuccess: () => {
      invalidate();
      onDone();
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const filled = options.map((o) => o.trim());
    if (!prompt.trim()) {
      setError("Write the question first.");
      return;
    }
    if (filled.some((o) => !o)) {
      setError("Every option needs text — remove empty options instead.");
      return;
    }
    setError("");
    addMutation.mutate();
  };

  return (
    <form onSubmit={submit} className="rounded-[var(--radius)] border border-[var(--accent-deep)]/50 bg-[var(--surface-2)] p-4 sm:p-5">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
        {editing ? `Editing question #${editing.id}` : "New question"}
      </p>
      <div className="mt-3">
        <label htmlFor="qq-prompt" className={labelCls}>Question</label>
        <textarea id="qq-prompt" {...FIELDS.addQuestion.prompt} rows={3} className={inputCls} value={prompt}
          onChange={(e) => setPrompt(e.target.value)} placeholder="Type the question exactly as participants will see it…" />
      </div>
      <div className="mt-4 grid gap-3">
        {options.map((opt, i) => (
          <div key={i} className="flex items-center gap-2">
            <label className="flex min-h-10 items-center gap-2" aria-label={`Mark option ${String.fromCharCode(65 + i)} as correct`}>
              <input type="radio" name="correct-option" checked={correctIndex === i}
                onChange={() => setCorrectIndex(i)} className="h-4 w-4 accent-[var(--green)]" />
            </label>
            <span className="font-mono text-sm text-[var(--dim)]">{String.fromCharCode(65 + i)}</span>
            <input aria-label={`Option ${String.fromCharCode(65 + i)}`} maxLength={500} className={inputCls} value={opt}
              onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
              placeholder={`Option ${String.fromCharCode(65 + i)}`} />
            {options.length > 2 && (
              <button type="button" aria-label={`Remove option ${String.fromCharCode(65 + i)}`}
                onClick={() => {
                  const next = options.filter((_, j) => j !== i);
                  setOptions(next);
                  if (correctIndex >= next.length) setCorrectIndex(0);
                }}
                className="px-2 text-[var(--dim)] transition-colors hover:text-[var(--red)]">
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {options.length < 6 && (
          <button type="button" onClick={() => setOptions([...options, ""])}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 py-2 text-sm font-medium">
            <Plus className="h-4 w-4" /> Add option
          </button>
        )}
        <span className="text-xs text-[var(--dim)]">The green-selected radio marks the correct answer.</span>
        <label className="ml-auto flex items-center gap-2 text-sm">
          Marks
          <input {...FIELDS.addQuestion.points} type="number" aria-label="Marks for this question"
            className={`${inputCls} w-20`} value={points} onChange={(e) => setPoints(Number(e.target.value))} />
        </label>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-[var(--red)]">{error}</p>}
      <div className="mt-4 flex gap-2">
        <RippleButton type="submit" disabled={addMutation.isPending}
          className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]">
          {addMutation.isPending ? "Saving…" : editing ? "Save changes" : "Add question"}
        </RippleButton>
        {editing && (
          <button type="button" onClick={onDone} className="rounded-full border border-[var(--border)] px-5 py-2.5 font-medium">
            Cancel edit
          </button>
        )}
      </div>
    </form>
  );
}

/* ---------------- Monitor ---------------- */
function Monitor({ quiz }: { quiz: QuizAdmin }) {
  const queryClient = useQueryClient();
  const attemptsQuery = useQuery({
    queryKey: ["attempts", quiz.id],
    queryFn: () => api.listAttempts({ quizId: quiz.id }),
    refetchInterval: 4000,
  });
  const violationsQuery = useQuery({
    queryKey: ["violations", quiz.id],
    queryFn: () => api.listViolations({ quizId: quiz.id }),
    refetchInterval: 4000,
  });
  const dqMutation = useMutation({
    mutationFn: (attemptId: number) => api.disqualifyAttempt({ attemptId }),
    onError: () => {},
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["attempts", quiz.id] });
      queryClient.invalidateQueries({ queryKey: ["violations", quiz.id] });
    },
  });
  const attempts = attemptsQuery.data?.attempts ?? [];
  const violations = violationsQuery.data?.violations ?? [];
  const live = attempts.filter((a) => a.status === "active").length;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-semibold uppercase tracking-wide">
          <Eye className="h-5 w-5 text-[var(--accent)]" /> Participants
          {live > 0 && (
            <span className="ml-auto flex items-center gap-1.5 font-mono text-xs normal-case tracking-normal text-[var(--green)]">
              <span className="h-2 w-2 animate-[blink-dot_1.2s_infinite] rounded-full bg-[var(--green)]" />
              {live} in the exam room now
            </span>
          )}
        </h3>
        {attempts.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--dim)]">No one has entered this competition yet. Share the access code to begin.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {attempts.map((a) => (
              <li key={a.attemptId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[var(--surface-2)] px-3.5 py-2.5 text-sm">
                <span className="font-semibold">{a.participantName}</span>
                {a.idLabel && <span className="font-mono text-xs text-[var(--dim)]">{a.idLabel}</span>}
                <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                  a.status === "active" ? "bg-[var(--green)]/15 text-[var(--green)]"
                  : a.status === "submitted" ? "bg-[var(--accent)]/15 text-[var(--accent)]"
                  : "bg-[var(--red)]/15 text-[var(--red)]"}`}>
                  {a.status}
                </span>
                {a.status !== "active" && a.score !== null && (
                  <span className="font-mono text-xs">{a.score}/{a.totalPoints} marks</span>
                )}
                <span className="flex items-center gap-1 font-mono text-xs text-[var(--dim)]">
                  <ShieldAlert className={`h-3.5 w-3.5 ${a.violationCount > 0 ? "text-[var(--amber)]" : ""}`} />
                  {a.violationCount}
                </span>
                <span className="font-mono text-xs text-[var(--dim)]">
                  {a.submittedAt
                    ? `done in ${formatDuration((new Date(a.submittedAt).getTime() - new Date(a.startedAt).getTime()) / 1000)}`
                    : `started ${formatDateTime(a.startedAt)}`}
                </span>
                {a.status === "active" && (
                  <button type="button" onClick={() => dqMutation.mutate(a.attemptId)}
                    className="ml-auto flex items-center gap-1 rounded-full border border-[var(--red)]/60 px-3 py-1.5 text-xs font-semibold text-[var(--red)] transition-colors hover:bg-[var(--red)] hover:text-white">
                    <Ban className="h-3.5 w-3.5" /> Disqualify
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-semibold uppercase tracking-wide">
          <ShieldAlert className="h-5 w-5 text-[var(--amber)]" /> Integrity log
        </h3>
        {violations.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--dim)]">Clean so far — no integrity events recorded for this competition.</p>
        ) : (
          <ul className="mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {violations.map((v) => (
              <li key={v.id} className="rounded-lg border-l-2 border-[var(--amber)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm">
                <p>
                  <span className="font-semibold">{v.participantName}</span>{" "}
                  <span className="text-[var(--amber)]">— {violationLabel(v.type)}</span>
                </p>
                {v.detail && <p className="mt-0.5 text-xs text-[var(--dim)]">{v.detail}</p>}
                <p className="mt-0.5 font-mono text-[11px] text-[var(--dim)]">{formatDateTime(v.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------------- Main console ---------------- */
export function Organizer() {
  const queryClient = useQueryClient();
  const quizzesQuery = useQuery({
    queryKey: ["quizzes-admin"],
    queryFn: () => api.listQuizzesAdmin({}),
  });
  const quizzes = quizzesQuery.data?.quizzes ?? [];
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState("");
  const [actionError, setActionError] = useState("");
  const [editingQuestion, setEditingQuestion] = useState<QuestionAdmin | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const selected = quizzes.find((q) => q.id === selectedId) ?? null;

  const questionsQuery = useQuery({
    queryKey: ["questions", selectedId],
    queryFn: () => api.listQuestions({ quizId: selectedId ?? 0 }),
    enabled: selectedId !== null,
  });
  const boardQuery = useQuery({
    queryKey: ["leaderboard", selectedId],
    queryFn: () => api.getLeaderboard({ quizId: selectedId ?? 0 }),
    enabled: selectedId !== null,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["quizzes-admin"] });
    queryClient.invalidateQueries({ queryKey: ["competitions"] });
    queryClient.invalidateQueries({ queryKey: ["stats"] });
  };
  const createMutation = useMutation({
    mutationFn: (v: QuizFormValues) => api.createQuiz(formToPayload(v)),
    onError: (e) => setCreateError(e instanceof Error ? e.message : "Couldn't create the competition."),
    onSuccess: (res) => {
      setCreateError("");
      setShowCreate(false);
      setSelectedId(res.quiz.id);
      invalidateAll();
    },
  });
  const updateMutation = useMutation({
    mutationFn: async (v: QuizFormValues) =>
      selected ? await api.updateQuiz({ quizId: selected.id, ...formToPayload(v) }) : { ok: false },
    onError: (e) => setActionError(e instanceof Error ? e.message : "Couldn't save changes."),
    onSuccess: () => {
      setActionError("");
      invalidateAll();
    },
  });
  const statusMutation = useMutation({
    mutationFn: (args: { quizId: number; status: "draft" | "live" | "closed" }) =>
      api.setQuizStatus(args),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Couldn't change the status."),
    onSuccess: invalidateAll,
  });
  const codeMutation = useMutation({
    mutationFn: (quizId: number) => api.regenerateAccessCode({ quizId }),
    onError: () => {},
    onSuccess: invalidateAll,
  });
  const deleteMutation = useMutation({
    mutationFn: (quizId: number) => api.deleteQuiz({ quizId }),
    onError: () => {},
    onSuccess: (_res, quizId) => {
      if (selectedId === quizId) setSelectedId(null);
      setConfirmDelete(null);
      invalidateAll();
    },
  });
  const deleteQuestionMutation = useMutation({
    mutationFn: (questionId: number) => api.deleteQuestion({ questionId }),
    onError: () => {},
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["questions", selectedId] });
      invalidateAll();
    },
  });

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code).then(
      () => {
        setCopiedCode(code);
        window.setTimeout(() => setCopiedCode(null), 1600);
      },
      () => {},
    );
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 pb-safe">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.3em] text-[var(--accent)]">
            Restricted — Organizers only
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-4xl font-semibold uppercase tracking-wide">
            Mission control
          </h1>
          <p className="mt-1 max-w-xl text-sm text-[var(--dim)]">
            Build competitions, publish them with one tap, and watch every attempt and integrity
            strike as it happens.
          </p>
        </div>
        <RippleButton type="button" onClick={() => setShowCreate((s) => !s)}
          className="flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--on-accent)]">
          <ListPlus className="h-5 w-5" /> New competition
        </RippleButton>
      </div>

      {showCreate && (
        <section className="animate__animated animate__zoomIn animate__faster mt-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold uppercase tracking-wide">
            Create a competition
          </h2>
          <div className="mt-4">
            <QuizForm initial={emptyForm} variant="create" idPrefix="create" submitLabel="Create competition"
              pending={createMutation.isPending} error={createError}
              onSubmit={(v) => createMutation.mutate(v)} />
          </div>
        </section>
      )}

      {actionError && (
        <p role="alert" className="animate__animated animate__zoomIn animate__faster mt-4 rounded-lg border border-[var(--red)]/50 bg-[var(--red)]/10 px-4 py-3 text-sm text-[var(--red)]">
          {actionError}
        </p>
      )}

      {/* Quiz list */}
      <section className="mt-8">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.25em] text-[var(--dim)]">
          All competitions ({quizzes.length})
        </h2>
        {quizzesQuery.isPending ? (
          <p className="mt-4 font-mono text-sm text-[var(--dim)]">Loading the case files…</p>
        ) : quizzes.length === 0 ? (
          <div className="mt-4 rounded-[var(--radius)] border border-dashed border-[var(--border)] px-5 py-10 text-center">
            <p className="text-[var(--dim)]">No competitions yet. Create the first one above — it starts as a draft you can fill with questions.</p>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {quizzes.map((q) => (
              <article key={q.id}
                className={`group rounded-[var(--radius)] border bg-[var(--surface)] p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_40px_-18px_rgba(13,148,136,0.4)] ${
                  selectedId === q.id ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--dim)]">{q.category}</p>
                    <h3 className="mt-1 truncate font-[family-name:var(--font-display)] text-xl font-semibold uppercase tracking-wide">
                      {q.title}
                    </h3>
                  </div>
                  <StatusBadge status={q.status} />
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-[var(--dim)]">{q.description || "No description yet."}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-[var(--dim)]">
                  <span>{q.questionCount} questions</span>
                  <span>{q.totalPoints} marks</span>
                  <span>{q.durationMinutes} min</span>
                  <span>{q.participantCount} participants</span>
                </div>
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-[var(--bg-2)] px-3 py-2">
                  <span className="font-mono text-xs uppercase tracking-widest text-[var(--dim)]">Access code</span>
                  <span className="font-mono text-lg font-bold tracking-[0.3em] text-[var(--amber)]">{q.accessCode}</span>
                  <button type="button" onClick={() => copyCode(q.accessCode)} aria-label={`Copy access code for ${q.title}`}
                    className="ml-auto flex items-center gap-1 px-2 py-1 text-xs font-medium text-[var(--accent)]">
                    {copiedCode === q.accessCode ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedCode === q.accessCode ? "Copied" : "Copy"}
                  </button>
                  <button type="button" onClick={() => codeMutation.mutate(q.id)} aria-label={`Regenerate access code for ${q.title}`}
                    className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-[var(--dim)]">
                    <RefreshCw className="h-3.5 w-3.5" /> New
                  </button>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {q.status === "draft" && (
                    <button type="button" onClick={() => statusMutation.mutate({ quizId: q.id, status: "live" })}
                      className="flex items-center gap-1.5 rounded-full bg-[var(--green)] px-4 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.03] active:scale-95">
                      <Play className="h-4 w-4" /> Publish
                    </button>
                  )}
                  {q.status === "live" && (
                    <button type="button" onClick={() => statusMutation.mutate({ quizId: q.id, status: "closed" })}
                      className="flex items-center gap-1.5 rounded-full bg-[var(--red)] px-4 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.03] active:scale-95">
                      <Square className="h-4 w-4" /> Close entries
                    </button>
                  )}
                  {q.status === "closed" && (
                    <button type="button" onClick={() => statusMutation.mutate({ quizId: q.id, status: "live" })}
                      className="flex items-center gap-1.5 rounded-full bg-[var(--green)] px-4 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.03] active:scale-95">
                      <Play className="h-4 w-4" /> Reopen
                    </button>
                  )}
                  <button type="button" onClick={() => {
                      setSelectedId(selectedId === q.id ? null : q.id);
                      setEditingQuestion(null);
                    }}
                    className="flex items-center gap-1.5 rounded-full border border-[var(--accent-deep)] px-4 py-2 text-sm font-semibold text-[var(--accent)]">
                    <Pencil className="h-4 w-4" /> {selectedId === q.id ? "Hide manager" : "Manage"}
                    <ChevronDown className={`h-4 w-4 transition-transform ${selectedId === q.id ? "rotate-180" : ""}`} />
                  </button>
                  {confirmDelete === q.id ? (
                    <span className="animate__animated animate__zoomIn animate__faster flex items-center gap-2">
                      <button type="button" onClick={() => deleteMutation.mutate(q.id)}
                        className="rounded-full bg-[var(--red)] px-4 py-2 text-sm font-semibold text-white">
                        Confirm delete
                      </button>
                      <button type="button" onClick={() => setConfirmDelete(null)}
                        className="rounded-full border border-[var(--border)] px-4 py-2 text-sm">
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmDelete(q.id)} aria-label={`Delete ${q.title}`}
                      className="ml-auto px-2 py-2 text-[var(--dim)] transition-colors hover:text-[var(--red)]">
                      <Trash2 className="h-4.5 w-4.5" />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Manager for the selected quiz */}
      {selected && (
        <section className="animate__animated animate__zoomIn animate__faster mt-8 space-y-6">
          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold uppercase tracking-wide">
              Settings — {selected.title}
            </h2>
            <div className="mt-4">
              <QuizForm key={selected.id} initial={quizToForm(selected)} variant="update" idPrefix="edit"
                submitLabel="Save settings" pending={updateMutation.isPending} error=""
                onSubmit={(v) => updateMutation.mutate(v)} />
            </div>
          </div>

          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold uppercase tracking-wide">
              Question bank ({questionsQuery.data?.questions.length ?? 0})
            </h2>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Correct answers stay on the server — participants only ever see their own shuffled paper.
            </p>
            <div className="mt-4">
              <QuestionForm quizId={selected.id} editing={editingQuestion} onDone={() => setEditingQuestion(null)} />
            </div>
            <ol className="mt-5 space-y-3">
              {(questionsQuery.data?.questions ?? []).map((q, i) => (
                <li key={q.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)] p-4">
                  <div className="flex items-start gap-3">
                    <span className="font-mono text-sm font-bold text-[var(--accent)]">{String(i + 1).padStart(2, "0")}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{q.prompt}</p>
                      <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                        {q.options.map((opt, oi) => (
                          <li key={oi} className={`flex items-center gap-1.5 ${oi === q.correctIndex ? "font-semibold text-[var(--green)]" : "text-[var(--dim)]"}`}>
                            {oi === q.correctIndex ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0 opacity-40" />}
                            <span className="truncate">{String.fromCharCode(65 + oi)}. {opt}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1.5 font-mono text-xs text-[var(--dim)]">{q.points} {q.points === 1 ? "mark" : "marks"}</p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      <button type="button" onClick={() => setEditingQuestion(q)} aria-label={`Edit question ${i + 1}`}
                        className="px-2 py-1.5 text-[var(--dim)] transition-colors hover:text-[var(--accent)]">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => deleteQuestionMutation.mutate(q.id)} aria-label={`Delete question ${i + 1}`}
                        className="px-2 py-1.5 text-[var(--dim)] transition-colors hover:text-[var(--red)]">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            {(questionsQuery.data?.questions.length ?? 0) === 0 && (
              <p className="mt-3 text-sm text-[var(--dim)]">No questions yet — add the first one above, then hit Publish.</p>
            )}
          </div>

          <Monitor quiz={selected} />

          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-xl font-semibold uppercase tracking-wide">
              <Trophy className="h-5 w-5 text-[var(--amber)]" /> Leaderboard
            </h2>
            {(boardQuery.data?.entries.length ?? 0) === 0 ? (
              <p className="mt-3 text-sm text-[var(--dim)]">No submitted attempts yet — the board fills in as participants finish.</p>
            ) : (
              <ol className="mt-4 space-y-2">
                {boardQuery.data?.entries.map((e, i) => (
                  <li key={e.attemptId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[var(--surface-2)] px-4 py-2.5 text-sm">
                    <span className="font-mono font-bold text-[var(--amber)]">#{i + 1}</span>
                    <span className="font-semibold">{e.participantName}</span>
                    {e.idLabel && <span className="font-mono text-xs text-[var(--dim)]">{e.idLabel}</span>}
                    <span className="ml-auto font-mono font-semibold">{e.score}/{e.totalPoints}</span>
                    <span className="font-mono text-xs text-[var(--dim)]">{formatDuration(e.timeUsedSeconds)}</span>
                    {e.violationCount > 0 && (
                      <span className="flex items-center gap-1 font-mono text-xs text-[var(--amber)]">
                        <ShieldAlert className="h-3.5 w-3.5" /> {e.violationCount}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

export function StatusBadge({ status }: { status: "draft" | "live" | "closed" }) {
  if (status === "live") {
    return (
      <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--green)]/15 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--green)]">
        <span className="h-1.5 w-1.5 animate-[blink-dot_1.2s_infinite] rounded-full bg-[var(--green)]" /> Live
      </span>
    );
  }
  if (status === "closed") {
    return (
      <span className="shrink-0 rounded-full bg-[var(--red)]/12 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--red)]">
        Closed
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-[var(--surface-2)] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--dim)]">
      Draft
    </span>
  );
}
