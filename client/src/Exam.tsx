// The locked-down exam room.
//
// Layers working together:
//  - fullscreen lock (leaving it is a strike), tab-switch and window-blur
//    detection, copy / cut / paste / right-click / shortcut blocking — every
//    attempt is reported to the server and logged; hitting the strike limit
//    disqualifies the attempt server-side.
//  - the whole paper is non-selectable and covered by a tiled watermark with
//    the participant's name and attempt number, so a photo of a question
//    taken for a second-device image search identifies exactly who leaked it.
//  - questions and options arrive pre-shuffled for this participant only, and
//    the countdown runs off the server-issued deadline.

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
AlarmClock,
AlertTriangle,
CheckCircle2,
ChevronLeft,
ChevronRight,
Expand,
Flag,
ShieldAlert,
ShieldCheck,
} from "lucide-react";
import { api } from "./api";
import { formatClock, violationLabel } from "./ui";

export function Exam({
  attemptId,
  onFinished,
  onExit,
}: {
  attemptId: number;
  onFinished: (attemptId: number) => void;
  onExit: () => void;
}) {
  const queryClient = useQueryClient();
  const attemptQuery = useQuery({
    queryKey: ["attempt", attemptId],
    queryFn: () => api.getAttempt({ attemptId }),
    refetchInterval: 5000,
  });
  const attempt = attemptQuery.data?.attempt;

  const [answers, setAnswers] = useState<Record<string, number> | null>(null);
  const [current, setCurrent] = useState(0);
  const [, setClockTick] = useState(0);
  const [offsetMs, setOffsetMs] = useState(0);
  const [questionDeadline, setQuestionDeadline] = useState<number | null>(null);
  const [warning, setWarning] = useState<{ id: number; text: string } | null>(null);
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);
  const [dqShown, setDqShown] = useState(false);
  const [inFullscreen, setInFullscreen] = useState(Boolean(document.fullscreenElement));

  const throttleRef = useRef<Record<string, number>>({});
  const devtoolsFlagRef = useRef(false);
  const submittedRef = useRef(false);
  const finishedRef = useRef(false);

  // Seed local state from the server copy once per attempt.
  useEffect(() => {
    if (attempt && answers === null) {
      setAnswers(attempt.answers);
      setOffsetMs(new Date(attempt.serverNow).getTime() - Date.now());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt?.attemptId]);

  const serverNow = useCallback(() => Date.now() + offsetMs, [offsetMs]);

  /* ---------- violation reporting ---------- */
  const violationMutation = useMutation({
    mutationFn: (v: { type: string; detail: string }) =>
      api.reportViolation({ attemptId, type: v.type, detail: v.detail }),
    onError: () => {},
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["attempt", attemptId] });
      if (res.disqualified) {
        setDqShown(true);
        window.setTimeout(() => {
          if (!finishedRef.current) {
            finishedRef.current = true;
            onFinished(attemptId);
          }
        }, 3200);
      }
    },
  });

  const report = useCallback(
    (type: string, detail: string, throttleMs = 4000) => {
      if (!attempt || attempt.status !== "active" || submittedRef.current) return;
      const now = Date.now();
      if (now - (throttleRef.current[type] ?? 0) < throttleMs) return;
      throttleRef.current[type] = now;
      setWarning({
        id: now,
        text: `${violationLabel(type)} detected — this has been logged as a strike.`,
      });
      violationMutation.mutate({ type, detail });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attempt?.status, attemptId],
  );

  /* ---------- submit ---------- */
  const submitMutation = useMutation({
    mutationFn: (finalAnswers: Record<string, number>) =>
      api.submitAttempt({ attemptId, answers: finalAnswers }),
    onError: () => {},
    onSuccess: () => {
      if (!finishedRef.current) {
        finishedRef.current = true;
        onFinished(attemptId);
      }
    },
  });

  const doSubmit = useCallback(() => {
    if (submittedRef.current || !answers) return;
    submittedRef.current = true;
    submitMutation.mutate(answers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, attemptId]);

  /* ---------- clocks ---------- */
  useEffect(() => {
    const t = window.setInterval(() => setClockTick((n) => n + 1), 250);
    return () => window.clearInterval(t);
  }, []);

  const endsAtMs = attempt ? new Date(attempt.endsAt).getTime() : 0;
  const remaining = attempt ? Math.max(0, (endsAtMs - serverNow()) / 1000) : 0;

  useEffect(() => {
    if (attempt?.status === "active" && remaining <= 0 && answers !== null) {
      doSubmit();
    }
  }, [remaining, attempt?.status, answers, doSubmit]);

  // Per-question timer: a fresh deadline whenever the question changes.
  useEffect(() => {
    if (attempt && attempt.perQuestionSeconds > 0 && attempt.status === "active") {
      setQuestionDeadline(serverNow() + attempt.perQuestionSeconds * 1000);
    } else {
      setQuestionDeadline(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, attempt?.attemptId]);

  const questionRemaining =
    questionDeadline !== null ? Math.max(0, (questionDeadline - serverNow()) / 1000) : null;

  const advanceFromTimer = useCallback(() => {
    if (!attempt) return;
    if (current < attempt.questions.length - 1) {
      setCurrent(current + 1);
    } else {
      doSubmit();
    }
  }, [attempt, current, doSubmit]);

  useEffect(() => {
    if (questionRemaining !== null && questionRemaining <= 0 && attempt?.status === "active") {
      advanceFromTimer();
    }
  }, [questionRemaining, attempt?.status, advanceFromTimer]);

  /* ---------- integrity listeners ---------- */
  useEffect(() => {
    if (!attempt || attempt.status !== "active") return;

    const onVisibility = () => {
      if (document.hidden) report("tab_switch", "The exam tab was hidden or the app was switched.");
    };
    const onBlur = () => report("window_blur", "The exam window lost focus.");
    const onFullscreen = () => {
      const inside = Boolean(document.fullscreenElement);
      setInFullscreen(inside);
      if (!inside) report("fullscreen_exit", "Fullscreen was exited during the exam.");
    };
    const block = (type: string, detail: string) => (e: Event) => {
      e.preventDefault();
      report(type, detail);
    };
    const onCopy = block("copy_attempt", "Copy was attempted on exam content.");
    const onCut = block("cut_attempt", "Cut was attempted on exam content.");
    const onPaste = block("paste_attempt", "Paste was attempted during the exam.");
    const onMenu = block("context_menu", "The right-click menu was opened during the exam.");
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const blocked =
        (mod && ["c", "v", "x", "u", "s", "p"].includes(key)) ||
        (mod && e.shiftKey && ["i", "j", "c"].includes(key)) ||
        e.key === "F12" ||
        e.key === "PrintScreen";
      if (blocked) {
        e.preventDefault();
        report("shortcut_attempt", `Blocked shortcut used: ${e.key}`);
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const devtoolsTimer = window.setInterval(() => {
      const wide = window.outerWidth - window.innerWidth > 170;
      const tall = window.outerHeight - window.innerHeight > 170;
      if ((wide || tall) && !devtoolsFlagRef.current) {
        devtoolsFlagRef.current = true;
        report("devtools_suspected", "A large viewport gap suggests developer tools are open.", 60000);
      }
    }, 3000);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("copy", onCopy, true);
    document.addEventListener("cut", onCut, true);
    document.addEventListener("paste", onPaste, true);
    document.addEventListener("contextmenu", onMenu, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    document.body.classList.add("exam-locked");
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("cut", onCut, true);
      document.removeEventListener("paste", onPaste, true);
      document.removeEventListener("contextmenu", onMenu, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.body.classList.remove("exam-locked");
      window.clearInterval(devtoolsTimer);
    };
  }, [attempt?.status, report]);

  // Organizer disqualified this attempt from the monitor.
  useEffect(() => {
    if (attempt?.status === "disqualified" && !finishedRef.current) {
      setDqShown(true);
      const t = window.setTimeout(() => {
        if (!finishedRef.current) {
          finishedRef.current = true;
          onFinished(attemptId);
        }
      }, 3200);
      return () => window.clearTimeout(t);
    }
    if (attempt?.status === "submitted" && !finishedRef.current && !submittedRef.current) {
      finishedRef.current = true;
      onFinished(attemptId);
    }
    return undefined;
  }, [attempt?.status, attemptId, onFinished]);

  const saveAnswerMutation = useMutation({
    mutationFn: (a: { questionId: number; optionIndex: number }) =>
      api.saveAnswer({ attemptId, questionId: a.questionId, optionIndex: a.optionIndex }),
    onError: () => {},
  });

  const enterFullscreen = () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
  };

  if (attemptQuery.isError) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <AlertTriangle className="mx-auto h-9 w-9 text-[var(--amber)]" />
        <p className="mt-4">This attempt couldn't be loaded. It may have been removed by the organizer.</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-6 rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]"
        >
          Back to the case file
        </button>
      </div>
    );
  }
  if (attemptQuery.isPending || !attempt || answers === null) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="animate__animated animate__zoomIn animate__faster text-center">
          <ShieldCheck className="mx-auto h-10 w-10 animate-pulse text-[var(--accent)]" />
          <p className="mt-4 font-mono text-sm text-[var(--dim)]">Securing your exam room…</p>
        </div>
      </div>
    );
  }

  const questions = attempt.questions;
  const question = questions[current];
  const answeredCount = Object.keys(answers).length;
  const strikes = attempt.violationCount;
  const perQuestionMode = attempt.perQuestionSeconds > 0;

  const choose = (optionIndex: number) => {
    if (!question || attempt.status !== "active") return;
    setAnswers({ ...answers, [String(question.id)]: optionIndex });
    saveAnswerMutation.mutate({ questionId: question.id, optionIndex });
  };

  return (
    <div className="exam-locked relative min-h-screen">
      {/* Tiled identity watermark */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
        <div className="flex h-[140%] w-[140%] -translate-x-[12%] -translate-y-[12%] flex-wrap content-start">
          {Array.from({ length: 42 }).map((_, i) => (
            <span
              key={i}
              className="m-7 -rotate-[24deg] whitespace-nowrap font-mono text-[13px] font-semibold uppercase tracking-widest text-[var(--accent)] opacity-[0.055]"
            >
              {attempt.participantName} • Attempt #{attempt.attemptId} • FORCE
            </span>
          ))}
        </div>
      </div>

      {/* Disqualification overlay */}
      {dqShown && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 px-4">
          <div className="animate__animated animate__zoomIn animate__faster max-w-md text-center">
            <ShieldAlert className="mx-auto h-14 w-14 text-[var(--red)]" />
            <h2 className="mt-4 font-[family-name:var(--font-display)] text-3xl font-normal uppercase leading-snug tracking-[0.02em] sm:text-4xl">
              Attempt disqualified
            </h2>
            <p className="mt-3 text-[var(--dim)]">
              The integrity strike limit was reached. This attempt has been closed and the
              organizer has the full log.
            </p>
          </div>
        </div>
      )}

      {/* Strike warning toast */}
      {warning && attempt.status === "active" && (
        <div
          key={warning.id}
          role="alert"
          className="animate__animated animate__fadeInDown animate__faster fixed left-1/2 top-20 z-[110] w-[calc(100%-2rem)] max-w-md -translate-x-1/2"
        >
          <div className="anim-shake flex items-start gap-3 rounded-[var(--radius)] border border-[var(--amber)]/60 bg-[#241a05]/95 px-4 py-3 shadow-2xl">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--amber)]" />
            <div className="text-sm">
              <p className="font-semibold text-[var(--amber)]">
                Strike {Math.min(strikes + 1, attempt.maxViolations)} of {attempt.maxViolations}
              </p>
              <p className="text-[var(--text)]">{warning.text}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss warning"
              onClick={() => setWarning(null)}
              className="ml-auto px-1 text-[var(--dim)]"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Exam header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/92 pt-safe backdrop-blur">
        <div className="caution-tape h-1.5 w-full" aria-hidden />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-[family-name:var(--font-display)] text-lg font-normal uppercase tracking-[0.03em]">
              {attempt.quizTitle}
            </p>
            <p className="font-mono text-xs text-[var(--dim)]">
              {attempt.participantName}
              {attempt.idLabel ? ` • ${attempt.idLabel}` : ""} • Attempt #{attempt.attemptId}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <div
              className="flex items-center gap-1.5"
              aria-label={`${strikes} of ${attempt.maxViolations} integrity strikes used`}
            >
              {Array.from({ length: attempt.maxViolations }).map((_, i) => (
                <ShieldAlert
                  key={i}
                  className={`h-5 w-5 ${i < strikes ? "text-[var(--red)]" : "text-[var(--border)]"}`}
                />
              ))}
            </div>
            {!inFullscreen && (
              <button
                type="button"
                onClick={enterFullscreen}
                className="flex items-center gap-1.5 rounded-full border border-[var(--amber)] px-3 py-1.5 text-xs font-semibold text-[var(--amber)]"
              >
                <Expand className="h-3.5 w-3.5" /> Fullscreen required
              </button>
            )}
            <div
              className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-base font-semibold ${
                remaining < 60
                  ? "animate-pulse border-[var(--red)] text-[var(--red)]"
                  : "border-[var(--border)] text-[var(--text)]"
              }`}
              aria-label={`Time remaining ${formatClock(remaining)}`}
            >
              <AlarmClock className="h-4 w-4" />
              {formatClock(remaining)}
            </div>
          </div>
        </div>
        <div className="h-1 bg-[var(--surface-2)]">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-500"
            style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }}
          />
        </div>
      </header>

      <main className="relative z-10 mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_240px]">
        <section>
          {question && (
            <article
              key={question.id}
              className="animate__animated animate__fadeInRight animate__faster rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="evidence-tag">
                  Exhibit {String(current + 1).padStart(2, "0")} / {String(questions.length).padStart(2, "0")}
                </span>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
                  Question {current + 1}
                </span>
                <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 font-mono text-xs text-[var(--dim)]">
                  {question.points} {question.points === 1 ? "mark" : "marks"}
                </span>
                {perQuestionMode && questionRemaining !== null && (
                  <span
                    className={`ml-auto flex items-center gap-1.5 font-mono text-sm font-semibold ${
                      questionRemaining <= 5 ? "animate-pulse text-[var(--red)]" : "text-[var(--amber)]"
                    }`}
                  >
                    <AlarmClock className="h-4 w-4" />
                    {formatClock(questionRemaining)} for this question
                  </span>
                )}
              </div>
              <h2 className="mt-4 text-xl font-bold leading-relaxed tracking-[-0.01em] sm:text-2xl">
                {question.prompt}
              </h2>
              <div className="mt-6 grid gap-3" role="radiogroup" aria-label="Answer options">
                {question.options.map((option, i) => {
                  const selected = answers[String(question.id)] === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => choose(i)}
                      className={`group flex items-center gap-3.5 rounded-[var(--radius)] border px-4 py-3.5 text-left text-base transition-all duration-200 active:scale-[0.99] ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent)]/14 shadow-[0_0_0_1px_var(--accent)]"
                          : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent-deep)] hover:bg-[var(--accent)]/6"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-mono text-sm font-semibold transition-colors ${
                          selected
                            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                            : "border-[var(--border)] text-[var(--dim)] group-hover:border-[var(--accent)] group-hover:text-[var(--accent)]"
                        }`}
                      >
                        {String.fromCharCode(65 + i)}
                      </span>
                      <span>{option}</span>
                      {selected && <CheckCircle2 className="ml-auto h-5 w-5 shrink-0 text-[var(--accent)]" />}
                    </button>
                  );
                })}
              </div>
            </article>
          )}

          {/* Navigation */}
          <div className="mt-5 flex items-center gap-3 pb-safe">
            {!perQuestionMode && (
              <button
                type="button"
                disabled={current === 0}
                onClick={() => setCurrent(current - 1)}
                className="flex items-center gap-1 rounded-full border border-[var(--border)] px-4 py-2.5 font-medium disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
            )}
            {current < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrent(current + 1)}
                className="ml-auto flex items-center gap-1 rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            ) : !confirmingSubmit ? (
              <button
                type="button"
                onClick={() => setConfirmingSubmit(true)}
                className="ml-auto flex items-center gap-2 rounded-full bg-[var(--amber)] px-5 py-2.5 font-semibold text-black"
              >
                <Flag className="h-4 w-4" /> Finish &amp; submit
              </button>
            ) : (
              <div className="animate__animated animate__zoomIn animate__faster ml-auto flex flex-wrap items-center gap-2">
                <span className="text-sm text-[var(--dim)]">
                  Submit now? {answeredCount}/{questions.length} answered — unanswered questions score 0.
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmingSubmit(false)}
                  className="rounded-full border border-[var(--border)] px-4 py-2.5 font-medium"
                >
                  Keep writing
                </button>
                <button
                  type="button"
                  onClick={doSubmit}
                  disabled={submitMutation.isPending}
                  className="rounded-full bg-[var(--red)] px-5 py-2.5 font-semibold text-white disabled:opacity-50"
                >
                  {submitMutation.isPending ? "Submitting…" : "Yes, submit"}
                </button>
              </div>
            )}
          </div>
          {submitMutation.isError && (
            <p role="alert" className="mt-3 text-sm text-[var(--red)]">
              Submission didn't reach the server. Check your connection and submit again — your
              answers are still on this screen.
            </p>
          )}
        </section>

        {/* Question palette */}
        <aside className="h-fit rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 lg:sticky lg:top-24">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[var(--dim)]">
            Case file — {answeredCount}/{questions.length} answered
          </p>
          <div className="mt-3 grid grid-cols-6 gap-2 lg:grid-cols-4">
            {questions.map((q, i) => {
              const answered = answers[String(q.id)] !== undefined;
              return (
                <button
                  key={q.id}
                  type="button"
                  disabled={perQuestionMode && i < current}
                  onClick={() => !perQuestionMode && setCurrent(i)}
                  aria-label={`Go to question ${i + 1}${answered ? " (answered)" : ""}`}
                  className={`flex h-10 items-center justify-center rounded-lg font-mono text-sm font-semibold transition-all ${
                    i === current
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : answered
                        ? "bg-[var(--accent)]/18 text-[var(--accent)]"
                        : "bg-[var(--surface-2)] text-[var(--dim)] hover:text-[var(--text)]"
                  } ${perQuestionMode && i < current ? "opacity-35" : ""}`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
            This paper was shuffled uniquely for you. Copying, switching tabs, or leaving
            fullscreen is logged as a strike — {attempt.maxViolations} strikes ends the attempt.
          </p>
        </aside>
      </main>
    </div>
  );
}
