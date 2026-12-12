// Post-attempt result: server-computed score, rank on the leaderboard, and a
// per-question review (answers are only revealed after submission).

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Home, ShieldAlert, Trophy, XCircle, MinusCircle } from "lucide-react";
import { api } from "./api";
import { formatDuration, RippleButton } from "./ui";

export function Result({
  attemptId,
  onHome,
  onLeaderboard,
}: {
  attemptId: number;
  onHome: () => void;
  onLeaderboard: (quizId: number) => void;
}) {
  const attemptQuery = useQuery({
    queryKey: ["attempt", attemptId],
    queryFn: () => api.getAttempt({ attemptId }),
  });
  const attempt = attemptQuery.data?.attempt;
  const boardQuery = useQuery({
    queryKey: ["leaderboard", attempt?.quizId],
    queryFn: () => api.getLeaderboard({ quizId: attempt?.quizId ?? 0 }),
    enabled: Boolean(attempt?.quizId),
  });

  if (attemptQuery.isPending || !attempt) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="font-mono text-sm text-[var(--dim)]">Scoring your paper…</p>
      </div>
    );
  }

  const disqualified = attempt.status === "disqualified";
  const score = attempt.score ?? 0;
  const pct = attempt.totalPoints > 0 ? Math.max(0, Math.round((score / attempt.totalPoints) * 100)) : 0;
  const entries = boardQuery.data?.entries ?? [];
  const rank = entries.findIndex((e) => e.attemptId === attemptId) + 1;
  const timeUsed =
    attempt.submittedAt && attempt.startedAt
      ? (new Date(attempt.submittedAt).getTime() - new Date(attempt.startedAt).getTime()) / 1000
      : 0;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 pb-safe">
      <div className="animate__animated animate__zoomIn animate__faster overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <div className={`px-6 py-8 text-center ${disqualified ? "bg-[var(--red)]/10" : "bg-[var(--accent)]/8"}`}>
          {disqualified ? (
            <ShieldAlert className="mx-auto h-12 w-12 text-[var(--red)]" />
          ) : (
            <Trophy className="anim-float mx-auto h-12 w-12 text-[var(--amber)]" />
          )}
          <h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-normal uppercase leading-snug tracking-[0.02em] sm:text-4xl">
            {disqualified ? "Attempt disqualified" : "Case closed"}
          </h1>
          <div className="mt-4">
            <span className={`stamp anim-stamp ${disqualified ? "text-[var(--red)]" : "text-[var(--green)]"}`}>
              {disqualified ? "Disqualified" : "Verdict recorded"}
            </span>
          </div>
          <p className="mt-1 font-mono text-sm text-[var(--dim)]">
            {attempt.quizTitle} • {attempt.participantName}
            {attempt.idLabel ? ` • ${attempt.idLabel}` : ""}
          </p>
          {disqualified ? (
            <p className="mx-auto mt-4 max-w-md text-sm text-[var(--dim)]">
              This attempt was closed for integrity violations ({attempt.violationCount} strikes
              logged). The organizer holds the complete evidence log.
            </p>
          ) : (
            <>
              <p
                className="animate__animated animate__bounceIn mt-5 font-[family-name:var(--font-display)] text-7xl font-normal tracking-wide"
                style={{ animationDelay: "0.35s" }}
              >
                {score}
                <span className="text-2xl text-[var(--dim)]"> / {attempt.totalPoints}</span>
              </p>
              <div className="mx-auto mt-4 h-2.5 max-w-sm overflow-hidden rounded-full bg-[var(--surface-2)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-1000"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2 font-mono text-xs text-[var(--dim)]">
                {rank > 0 && (
                  <span className="rounded-full border border-[var(--amber)]/50 px-3 py-1.5 text-[var(--amber)]">
                    Rank #{rank} of {entries.length}
                  </span>
                )}
                <span className="rounded-full border border-[var(--border)] px-3 py-1.5">
                  {pct}% score
                </span>
                {timeUsed > 0 && (
                  <span className="rounded-full border border-[var(--border)] px-3 py-1.5">
                    Finished in {formatDuration(timeUsed)}
                  </span>
                )}
                <span className="rounded-full border border-[var(--border)] px-3 py-1.5">
                  {attempt.violationCount} integrity {attempt.violationCount === 1 ? "strike" : "strikes"}
                </span>
              </div>
            </>
          )}
        </div>

        {!disqualified && attempt.breakdown.length > 0 && (
          <div className="px-6 py-6">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.25em] text-[var(--dim)]">
              Evidence review — question by question
            </h2>
            <ol className="mt-4 space-y-3">
              {attempt.breakdown.map((b, i) => (
                <li
                  key={b.questionId}
                  className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)] p-4"
                >
                  <div className="flex items-start gap-3">
                    {b.correct ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--green)]" />
                    ) : b.chosenIndex === null ? (
                      <MinusCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--dim)]" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--red)]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        <span className="mr-2 font-mono text-xs text-[var(--dim)]">Q{i + 1}</span>
                        {b.prompt}
                      </p>
                      <p className="mt-1.5 text-sm text-[var(--dim)]">
                        {b.chosenIndex === null ? (
                          <>Not answered. </>
                        ) : (
                          <>
                            Your answer:{" "}
                            <span className={b.correct ? "text-[var(--green)]" : "text-[var(--red)]"}>
                              {b.options[b.chosenIndex]}
                            </span>
                            .{" "}
                          </>
                        )}
                        {!b.correct && (
                          <>
                            Correct answer:{" "}
                            <span className="text-[var(--green)]">{b.options[b.correctIndex]}</span>
                          </>
                        )}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-sm font-semibold ${
                        b.pointsAwarded > 0
                          ? "text-[var(--green)]"
                          : b.pointsAwarded < 0
                            ? "text-[var(--red)]"
                            : "text-[var(--dim)]"
                      }`}
                    >
                      {b.pointsAwarded > 0 ? `+${b.pointsAwarded}` : b.pointsAwarded}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3 pb-4">
        <RippleButton
          type="button"
          onClick={() => onLeaderboard(attempt.quizId)}
          className="rounded-full bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)]"
        >
          View leaderboard
        </RippleButton>
        <RippleButton
          type="button"
          onClick={onHome}
          className="flex items-center gap-2 rounded-full border border-[var(--border)] px-6 py-3 font-semibold"
        >
          <Home className="h-4 w-4" /> Back to home
        </RippleButton>
      </div>
    </main>
  );
}
