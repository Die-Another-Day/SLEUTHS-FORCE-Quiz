// FORCE — SLEUTH'S, the flagship forensic-science quiz.
// A simple, colorful single page: animated aurora background, hero with the
// entry desk, the six exhibits, a one-line Integrity Shield strip, and the
// FORCE registration lines. Exam room and result screen live in
// their own modules.

import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bug,
  Crosshair,
  Dna,
  Eye,
  Fingerprint,
  FlaskConical,
  Lock,
  Microscope,
  Play,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Timer,
  Trophy,
  Users,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { formatDuration, Reveal, RippleButton } from "./ui";
import { Exam } from "./Exam";
import { Result } from "./Result";
import logoUrl from "./assets/logo.png";

const FIELDS = actionFields<typeof Actions>();
type Quiz = ApiResponse<typeof api, "getFlagshipQuiz">["quiz"];

type View =
  | { name: "home" }
  | { name: "leaderboard" }
  | { name: "exam"; attemptId: number }
  | { name: "result"; attemptId: number };

const REG_LINES = [
  "Registered under Govt. of Karnataka — ORB1/SOR/277/2024-2025",
  "Registered under MSME — Yelahanka, Bengaluru, Karnataka, 562157",
];

const TOPICS = [
  { icon: FlaskConical, tag: "Exhibit A", title: "Crime Scene Investigation", tint: "bg-teal-500/15 text-teal-700" },
  { icon: Fingerprint, tag: "Exhibit B", title: "Fingerprints & Impressions", tint: "bg-sky-500/15 text-sky-700" },
  { icon: Dna, tag: "Exhibit C", title: "Forensic Biology & DNA", tint: "bg-rose-500/15 text-rose-700" },
  { icon: Microscope, tag: "Exhibit D", title: "Toxicology & Chemistry", tint: "bg-violet-500/15 text-violet-700" },
  { icon: Crosshair, tag: "Exhibit E", title: "Firearms & Ballistics", tint: "bg-amber-500/15 text-amber-700" },
  { icon: Bug, tag: "Exhibit F", title: "Death Investigation & Law", tint: "bg-emerald-500/15 text-emerald-700" },
];

const SHIELD_POINTS = [
  { icon: Lock, label: "Fullscreen lockdown" },
  { icon: Eye, label: "Tab & focus sentinel" },
  { icon: Fingerprint, label: "Name watermark on every screen" },
  { icon: Shuffle, label: "Fresh paper drawn for every attempt" },
  { icon: Timer, label: "Server-clock timing" },
  { icon: ShieldCheck, label: "Answers never leave the server" },
];

function storedAttempt(quizId: number): number | null {
  try {
    const raw = localStorage.getItem("force-attempts");
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, number>;
    return map[String(quizId)] ?? null;
  } catch {
    return null;
  }
}
function storeAttempt(quizId: number, attemptId: number) {
  try {
    const raw = localStorage.getItem("force-attempts");
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[String(quizId)] = attemptId;
    localStorage.setItem("force-attempts", JSON.stringify(map));
  } catch {
    /* storage unavailable — resume simply won't be offered */
  }
}

/* Style for a floating chip: its resting tilt + a staggered bob delay. */
function chipStyle(tiltDeg: string, delay: string): CSSProperties {
  return { "--tilt": tiltDeg, animationDelay: delay } as CSSProperties;
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* Animated aurora background: flowing color wash + four drifting color blobs
   + a drifting dot texture, fixed behind the whole page. */
function AuroraBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="aurora-wash" />
      <div className="aurora aurora-teal" />
      <div className="aurora aurora-amber" />
      <div className="aurora aurora-rose" />
      <div className="aurora aurora-sky" />
      <div className="paper-pattern" />
    </div>
  );
}

export function App() {
  const [view, setView] = useState<View>({ name: "home" });

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  if (view.name === "exam") {
    return (
      <Exam
        attemptId={view.attemptId}
        onFinished={(attemptId) => setView({ name: "result", attemptId })}
        onExit={() => setView({ name: "home" })}
      />
    );
  }

  return (
    <div className="relative min-h-screen text-[var(--text)]">
      <AuroraBackground />
      <div className="relative">
        <Header view={view} go={setView} />
        {view.name === "home" && (
          <Home
            onEnterExam={(attemptId) => setView({ name: "exam", attemptId })}
            onResult={(attemptId) => setView({ name: "result", attemptId })}
            onLeaderboard={() => setView({ name: "leaderboard" })}
          />
        )}
        {view.name === "leaderboard" && (
          <LeaderboardView onBack={() => setView({ name: "home" })} />
        )}
        {view.name === "result" && (
          <Result
            attemptId={view.attemptId}
            onHome={() => setView({ name: "home" })}
            onLeaderboard={() => setView({ name: "leaderboard" })}
          />
        )}
        <Footer />
      </div>
    </div>
  );
}

/* ---------------- Header ---------------- */
function Header({ view, go }: { view: View; go: (v: View) => void }) {
  const toSection = (id: string) => {
    if (view.name !== "home") {
      go({ name: "home" });
      window.setTimeout(() => scrollToId(id), 80);
    } else {
      scrollToId(id);
    }
  };
  const navBtn =
    "rounded-full px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.14em] transition-all duration-200 hover:-translate-y-0.5";
  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border)]/70 bg-[var(--surface)]/80 pt-safe backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
        <button
          type="button"
          onClick={() => go({ name: "home" })}
          className="flex min-w-0 items-center gap-2.5 text-left"
          aria-label="SLEUTH'S — back to the case file"
        >
          <img src={logoUrl} alt="FORCE seal" className="anim-bob h-10 w-10 shrink-0 rounded-full ring-1 ring-[var(--accent-deep)]" />
          <span className="min-w-0 leading-none">
            <span className="block font-[family-name:var(--font-display)] text-[22px] font-normal uppercase tracking-[0.04em]">
              SLEUTH'S
            </span>
            <span className="mt-0.5 block truncate font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--dim)]">
              The forensic-science quiz — by FORCE
            </span>
          </span>
        </button>
        <nav className="order-3 flex w-full items-center gap-1 sm:order-none sm:ml-auto sm:w-auto sm:gap-1.5" aria-label="Main">
          <button type="button" onClick={() => toSection("enter")} className={`${navBtn} text-[var(--dim)] hover:text-[var(--text)]`}>
            Enter the quiz
          </button>
          <button
            type="button"
            onClick={() => go({ name: "leaderboard" })}
            aria-current={view.name === "leaderboard" ? "page" : undefined}
            className={`${navBtn} ${view.name === "leaderboard" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--dim)] hover:text-[var(--text)]"}`}
          >
            Leaderboard
          </button>
        </nav>
      </div>
      <div className="caution-tape h-1.5 w-full opacity-80" aria-hidden />
    </header>
  );
}

/* ---------------- Footer ---------------- */
function Footer() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)]/70 backdrop-blur-sm">
      <div className="caution-tape-alt h-1.5 w-full opacity-70" aria-hidden />
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-10 text-center">
        <img src={logoUrl} alt="FORCE seal" className="anim-bob h-16 w-16 rounded-full opacity-90 ring-1 ring-[var(--border)]" />
        <p className="max-w-xl text-balance font-[family-name:var(--font-display)] text-lg font-normal uppercase leading-snug tracking-[0.04em] sm:text-xl">
          Forensic Organization for Research and Crime Enigma
        </p>
        <div className="space-y-1 font-mono text-xs text-[var(--dim)]">
          {REG_LINES.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <p className="max-w-md text-xs leading-relaxed text-[var(--dim)]">
          © Eeshan Garg | Executive Wing FORCE
        </p>
      </div>
    </footer>
  );
}

/* ---------------- Home ---------------- */
function Home({
  onEnterExam,
  onResult,
  onLeaderboard,
}: {
  onEnterExam: (attemptId: number) => void;
  onResult: (attemptId: number) => void;
  onLeaderboard: () => void;
}) {
  const flagship = useQuery({ queryKey: ["flagship"], queryFn: () => api.getFlagshipQuiz({}) });
  const quiz = flagship.data?.quiz ?? null;

  return (
    <main>
      {/* ---------- HERO ---------- */}
      <section className="relative overflow-hidden">
        <div className="relative mx-auto grid w-full min-w-0 max-w-6xl items-center gap-10 px-4 pb-12 pt-12 sm:pt-16 lg:grid-cols-[auto_1fr] lg:gap-14">
          {/* Seal with spinning rings + floating evidence chips */}
          <div className="animate__animated animate__zoomIn relative mx-auto h-48 w-48 sm:h-72 sm:w-72 lg:h-80 lg:w-80">
            <svg viewBox="0 0 100 100" aria-hidden className="anim-spin-slow absolute -inset-4 h-[calc(100%+2rem)] w-[calc(100%+2rem)] text-[var(--accent-deep)]">
              <circle cx="50" cy="50" r="48.5" fill="none" stroke="currentColor" strokeWidth="0.7" strokeDasharray="3 4" />
            </svg>
            <svg viewBox="0 0 100 100" aria-hidden className="anim-spin-rev absolute -inset-1 h-[calc(100%+0.5rem)] w-[calc(100%+0.5rem)] text-[var(--amber)]/60">
              <circle cx="50" cy="50" r="49" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="1 7" />
            </svg>
            <div className="anim-float relative h-full w-full overflow-hidden rounded-full shadow-[0_24px_70px_-18px_rgba(15,118,110,0.55)] ring-1 ring-[var(--accent-deep)]">
              <img src={logoUrl} alt="Seal of the Forensic Organization for Research and Crime Enigma" className="h-full w-full object-cover" />
              <span className="scanline" aria-hidden />
            </div>
            <span aria-hidden className="float-chip -left-2 top-4 h-10 w-10 text-teal-700 sm:-left-8 sm:top-6 sm:h-12 sm:w-12" style={chipStyle("-8deg", "0s")}>
              <Fingerprint className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span aria-hidden className="float-chip -right-2 top-12 h-9 w-9 text-rose-600 sm:-right-7 sm:top-16 sm:h-11 sm:w-11" style={chipStyle("7deg", "0.8s")}>
              <Dna className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <span aria-hidden className="float-chip -bottom-1 left-6 h-9 w-9 text-amber-700 sm:-bottom-2 sm:left-8 sm:h-11 sm:w-11" style={chipStyle("5deg", "1.6s")}>
              <FlaskConical className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <span aria-hidden className="float-chip -right-1 bottom-8 h-9 w-9 text-sky-700 sm:-right-5 sm:bottom-10 sm:h-10 sm:w-10" style={chipStyle("-6deg", "2.3s")}>
              <Microscope className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
          </div>

          <div className="animate__animated animate__fadeInUp min-w-0" style={{ animationDelay: "0.15s" }}>
            <span className="evidence-tag">Forensic science — case file № 277</span>
            <h1 className="grad-text mt-4 max-w-full font-[family-name:var(--font-display)] text-[clamp(3.6rem,17vw,6.2rem)] font-normal uppercase leading-[0.95] tracking-[0.01em] lg:text-[7.6rem] xl:text-[8.6rem]">
              SLEUTH'S
            </h1>
            <p className="mt-4 font-[family-name:var(--font-heading)] text-2xl font-extrabold leading-tight tracking-[-0.02em] sm:text-4xl">
              Thirty questions.{" "}
              <span className="font-[family-name:var(--font-serif)] text-[1.12em] font-semibold italic normal-case tracking-normal text-[var(--accent)]">one crime scene</span>{" "}
              <span className="text-[var(--amber)]">of a quiz.</span>
            </p>
            <div className="mt-6 flex flex-wrap gap-2 font-mono text-xs text-[var(--dim)]">
              <span className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-3 py-1.5">
                <FlaskConical className="h-3.5 w-3.5 text-[var(--accent)]" /> {quiz?.questionCount ?? 30} questions
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-3 py-1.5">
                <Timer className="h-3.5 w-3.5 text-[var(--accent)]" /> {quiz?.durationMinutes ?? 40} minutes
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-3 py-1.5">
                <Trophy className="h-3.5 w-3.5 text-[var(--accent)]" /> {quiz?.totalPoints ?? 30} marks
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-3 py-1.5">
                <Users className="h-3.5 w-3.5 text-[var(--accent)]" /> {quiz?.participantCount ?? 0} investigators in
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-3 py-1.5">
                <Shuffle className="h-3.5 w-3.5 text-[var(--accent)]" /> Fresh paper every attempt — drawn from a {quiz?.bankCount ?? 120}-question bank
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-[var(--amber)]/50 bg-[var(--surface)]/80 px-3 py-1.5 text-[var(--amber)]">
                <ShieldCheck className="h-3.5 w-3.5" /> Integrity Shield active
              </span>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <RippleButton
                type="button"
                onClick={() => scrollToId("enter")}
                className="attn anim-glow flex items-center gap-2 rounded-full bg-[var(--amber)] px-7 py-3.5 text-base font-bold text-black"
              >
                <Play className="h-5 w-5" /> Start the investigation
              </RippleButton>
              <RippleButton
                type="button"
                onClick={onLeaderboard}
                className="attn flex items-center gap-2 rounded-full border border-[var(--accent-deep)] bg-[var(--surface)]/70 px-7 py-3.5 text-base font-semibold text-[var(--accent)]"
              >
                <Trophy className="h-5 w-5" /> Leaderboard
              </RippleButton>
            </div>
            <div className="mt-7 space-y-1.5">
              {REG_LINES.map((line) => (
                <p key={line} className="flex items-center gap-2 font-mono text-[11px] text-[var(--dim)] sm:text-xs">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--green)]" /> {line}
                </p>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Entry desk ---------- */}
      <section id="enter" className="mx-auto max-w-6xl scroll-mt-28 px-4 pb-14">
        <EntryDesk quiz={quiz} loading={flagship.isPending} onEnterExam={onEnterExam} onResult={onResult} />
      </section>

      {/* ---------- Exhibits + Integrity Shield ---------- */}
      <section className="mx-auto max-w-6xl px-4 pb-14">
        <Reveal>
          <span className="evidence-tag">The evidence trail</span>
          <h2 className="mt-3 font-[family-name:var(--font-heading)] text-4xl font-extrabold tracking-[-0.02em] sm:text-5xl">
            Six exhibits,{" "}
            <span className="font-[family-name:var(--font-serif)] text-[1.12em] font-semibold italic text-[var(--accent)]">five questions</span>{" "}
            each
          </h2>
        </Reveal>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOPICS.map((topic, i) => (
            <Reveal key={topic.title} delay={(i % 3) * 110}>
              <article className="group flex h-full items-center gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]/90 p-5 transition-all duration-300 hover:-translate-y-1.5 hover:border-[var(--accent-deep)] hover:shadow-[0_18px_44px_-16px_rgba(13,148,136,0.45)]">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${topic.tint} transition-transform duration-300 group-hover:scale-110 group-hover:rotate-[-6deg]`}>
                  <topic.icon className="h-6 w-6" />
                </span>
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--amber)]">
                    {topic.tag} · 5 drawn fresh
                  </p>
                  <h3 className="mt-1 font-[family-name:var(--font-display)] text-[17px] font-normal uppercase leading-snug tracking-[0.02em]">
                    {topic.title}
                  </h3>
                </div>
              </article>
            </Reveal>
          ))}
        </div>

        <Reveal delay={120}>
          <div className="mt-8 rounded-[var(--radius)] border border-[var(--amber)]/50 bg-[var(--surface)]/90 px-5 py-5">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-[family-name:var(--font-display)] text-xl font-normal uppercase tracking-[0.02em] sm:text-2xl">
              <ShieldCheck className="h-6 w-6 text-[var(--amber)]" /> The Integrity Shield
              <span className="font-mono text-xs normal-case tracking-normal text-[var(--dim)]">
                — {quiz?.maxViolations ?? 3} strikes and the attempt closes
              </span>
            </p>
            <ul className="mt-4 grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {SHIELD_POINTS.map((point) => (
                <li key={point.label} className="flex items-center gap-2.5 text-sm font-medium">
                  <point.icon className="h-4.5 w-4.5 shrink-0 text-[var(--accent)]" />
                  {point.label}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>

    </main>
  );
}

/* ---------------- Entry desk ---------------- */
function EntryDesk({
  quiz,
  loading,
  onEnterExam,
  onResult,
}: {
  quiz: Quiz;
  loading: boolean;
  onEnterExam: (attemptId: number) => void;
  onResult: (attemptId: number) => void;
}) {
  const [name, setName] = useState("");
  const [idLabel, setIdLabel] = useState("");
  const [error, setError] = useState("");
  const [agreed, setAgreed] = useState(false);
  const savedAttempt = quiz ? storedAttempt(quiz.id) : null;

  const startMutation = useMutation({
    mutationFn: async () =>
      await api.startFlagshipAttempt({
        participantName: name.trim(),
        idLabel: idLabel.trim(),
      }),
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't start the attempt."),
    onSuccess: (res) => {
      storeAttempt(res.attempt.quizId, res.attempt.attemptId);
      onEnterExam(res.attempt.attemptId);
    },
  });

  const begin = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Enter your name — it goes on your watermark and the leaderboard.");
      return;
    }
    if (!agreed) {
      setError("Please accept the integrity rules to enter the exam room.");
      return;
    }
    setError("");
    // Request fullscreen inside the tap, before the async start completes.
    document.documentElement.requestFullscreen?.().catch(() => {});
    startMutation.mutate();
  };

  const inputCls =
    "w-full rounded-lg border border-[var(--border)] bg-[var(--bg-2)] px-3.5 py-3 text-[var(--text)] outline-none transition-colors placeholder:text-[var(--dim)]/60 focus:border-[var(--accent)]";

  return (
      <div className="relative overflow-hidden rounded-[var(--radius)] border border-[var(--amber)]/50 bg-[var(--surface)] shadow-[0_24px_60px_-24px_rgba(180,83,9,0.45)]">
        <div className="caution-tape h-2 w-full" aria-hidden />
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-2xl font-normal uppercase tracking-[0.02em] sm:text-3xl">
              <Fingerprint className="h-7 w-7 text-[var(--amber)]" /> The entry desk
            </h2>
            {quiz && (
              <span className="flex items-center gap-1.5 rounded-full bg-[var(--green)]/12 px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[var(--green)]">
                <span className="h-2 w-2 rounded-full bg-[var(--green)]" style={{ animation: "blink-dot 1.6s ease-in-out infinite" }} />
                Live now
              </span>
            )}
          </div>
          {loading ? (
            <p className="mt-6 font-mono text-sm text-[var(--dim)]">Opening the case file…</p>
          ) : !quiz ? (
            <div className="mt-6 rounded-[var(--radius)] border border-dashed border-[var(--border)] px-6 py-10 text-center">
              <Fingerprint className="mx-auto h-10 w-10 text-[var(--accent-deep)]" />
              <p className="mt-3 font-medium">The case file is being sealed.</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-[var(--dim)]">
                SLEUTH'S isn't open at this moment. When FORCE opens the room,
                the entry desk will appear right here.
              </p>
            </div>
          ) : (
            <>
              {savedAttempt !== null && (
                <div className="mt-5">
                  <ResumeButton attemptId={savedAttempt} onResume={onEnterExam} onResult={onResult} />
                </div>
              )}
              <form onSubmit={begin} className="mt-6">
                <p className="font-[family-name:var(--font-display)] text-3xl font-normal uppercase tracking-[0.02em] sm:text-4xl">
                  {quiz.title}
                  <span className="ml-3 align-middle font-mono text-xs normal-case tracking-normal text-[var(--dim)]">
                    the forensic-science quiz
                  </span>
                </p>
                <p className="mt-2 font-mono text-sm text-[var(--dim)]">
                  {quiz.questionCount} questions • {quiz.totalPoints} marks • {quiz.durationMinutes} minutes
                  {` • drawn fresh from a ${quiz.bankCount}-question bank`}
                  {quiz.negativeMarks > 0 ? ` • −${quiz.negativeMarks} per wrong answer` : " • no negative marking"}
                  {` • ${quiz.maxViolations} strikes and you're out`}
                </p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="join-name" className="mb-1.5 block font-mono text-xs font-semibold uppercase tracking-[0.15em] text-[var(--dim)]">
                      Your full name
                    </label>
                    <input id="join-name" {...FIELDS.startFlagshipAttempt.participantName} className={inputCls} value={name}
                      onChange={(e) => setName(e.target.value)} placeholder="As it should appear on the leaderboard" />
                  </div>
                  <div>
                    <label htmlFor="join-id" className="mb-1.5 block font-mono text-xs font-semibold uppercase tracking-[0.15em] text-[var(--dim)]">
                      ID / roll no. / team (optional)
                    </label>
                    <input id="join-id" {...FIELDS.startFlagshipAttempt.idLabel} className={inputCls} value={idLabel}
                      onChange={(e) => setIdLabel(e.target.value)} placeholder="e.g. PU-CSE-042" />
                  </div>
                </div>

                <div className="mt-5 rounded-[var(--radius)] border border-[var(--amber)]/40 bg-[var(--amber)]/6 p-4">
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[var(--amber)]">
                    Integrity rules — read before you enter
                  </p>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--dim)]">
                    <li>Your {quiz.questionCount} questions are drawn at random from a {quiz.bankCount}-question bank — 5 from each exhibit — so no two papers are the same.</li>
                    <li>The exam runs in fullscreen. Leaving fullscreen, switching tabs, or clicking away logs a strike.</li>
                    <li>Copying, pasting, right-click, and developer shortcuts are blocked and logged.</li>
                    <li>Your screen is watermarked with your name and attempt number — a photographed question identifies its source.</li>
                    <li>{quiz.maxViolations} strikes ends the attempt immediately. One attempt per person.</li>
                  </ul>
                  <label className="mt-4 flex min-h-11 items-start gap-2.5 text-sm font-medium">
                    <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-[var(--amber)]" />
                    I understand the rules and will take this quiz on my own, without help from
                    another person, device, or search engine.
                  </label>
                </div>

                {error && <p role="alert" className="mt-4 text-sm text-[var(--red)]">{error}</p>}
                <RippleButton type="submit" disabled={startMutation.isPending}
                  className="attn anim-pulse-ring mt-5 flex items-center gap-2 rounded-full bg-[var(--amber)] px-7 py-3.5 font-bold text-black">
                  <Lock className="h-5 w-5" />
                  {startMutation.isPending ? "Opening the exam room…" : "I agree — begin the exam"}
                </RippleButton>
              </form>
            </>
          )}
        </div>
      </div>
  );
}

function ResumeButton({
  attemptId,
  onResume,
  onResult,
}: {
  attemptId: number;
  onResume: (attemptId: number) => void;
  onResult: (attemptId: number) => void;
}) {
  const q = useQuery({
    queryKey: ["attempt", attemptId],
    queryFn: () => api.getAttempt({ attemptId }),
  });
  const status = q.data?.attempt.status;
  if (!status) return null;
  if (status === "active") {
    return (
      <button type="button" onClick={() => onResume(attemptId)}
        className="animate__animated animate__zoomIn animate__faster flex items-center gap-1.5 rounded-full border border-[var(--amber)] px-4 py-2.5 text-sm font-semibold text-[var(--amber)]">
        <RotateCcw className="h-4 w-4" /> Resume your attempt
      </button>
    );
  }
  return (
    <button type="button" onClick={() => onResult(attemptId)}
      className="animate__animated animate__zoomIn animate__faster flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-semibold">
      <Eye className="h-4 w-4" /> See your result
    </button>
  );
}

/* ---------------- Leaderboard view ---------------- */
function LeaderboardView({ onBack }: { onBack: () => void }) {
  const flagship = useQuery({ queryKey: ["flagship"], queryFn: () => api.getFlagshipQuiz({}) });
  const quizId = flagship.data?.quiz?.id ?? 0;
  const board = useQuery({
    queryKey: ["leaderboard", quizId],
    queryFn: () => api.getLeaderboard({ quizId }),
    enabled: quizId > 0,
    refetchInterval: 8000,
  });
  const entries = board.data?.entries ?? [];
  const medals = ["text-[var(--amber)]", "text-[#8a94a6]", "text-[#cd8f52]"];

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 pb-safe">
      <button type="button" onClick={onBack}
        className="font-mono text-sm font-semibold text-[var(--accent)] transition-transform hover:-translate-x-1">
        ← Back to the case file
      </button>
      <div className="mt-5">
        <span className="evidence-tag">Final standings</span>
      </div>
      <h1 className="mt-3 font-[family-name:var(--font-display)] text-4xl font-normal uppercase tracking-[0.02em] sm:text-5xl">
        {board.data?.quizTitle ?? "SLEUTH'S"}
      </h1>
      {flagship.isPending || board.isPending ? (
        <p className="mt-8 font-mono text-sm text-[var(--dim)]">Tallying the scores…</p>
      ) : entries.length === 0 ? (
        <div className="mt-8 rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)]/80 px-6 py-12 text-center">
          <Trophy className="mx-auto h-10 w-10 text-[var(--accent-deep)]" />
          <p className="mt-3 font-medium">No finished attempts yet.</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--dim)]">
            The board fills in the moment the first investigator submits.
          </p>
        </div>
      ) : (
        <ol className="mt-8 space-y-2.5">
          {entries.map((e, i) => (
            <li key={e.attemptId}
              className={`animate__animated animate__fadeInUp flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius)] border px-4 py-3.5 transition-all duration-300 hover:-translate-y-0.5 ${
                i === 0
                  ? "border-[var(--amber)]/60 bg-[var(--amber)]/8"
                  : "border-[var(--border)] bg-[var(--surface)]"
              }`}
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span className={`font-[family-name:var(--font-display)] text-2xl font-normal ${medals[i] ?? "text-[var(--dim)]"}`}>
                {String(i + 1).padStart(2, "0")}
              </span>
              {i === 0 && <Trophy className="h-5 w-5 text-[var(--amber)]" />}
              <span className="font-semibold">{e.participantName}</span>
              {e.idLabel && <span className="font-mono text-xs text-[var(--dim)]">{e.idLabel}</span>}
              <span className="ml-auto font-mono text-sm">
                <span className="font-bold text-[var(--accent)]">{e.score}</span>
                <span className="text-[var(--dim)]"> / {e.totalPoints}</span>
              </span>
              <span className="font-mono text-xs text-[var(--dim)]">{formatDuration(e.timeUsedSeconds)}</span>
              {e.violationCount > 0 && (
                <span className="rounded-full bg-[var(--amber)]/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--amber)]">
                  {e.violationCount} {e.violationCount === 1 ? "strike" : "strikes"}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
