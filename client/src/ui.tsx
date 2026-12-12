// Shared visual effects: custom cursor, hero particle field, scroll reveals,
// ripple buttons, and small formatting helpers used across the site.

import {
useEffect,
useRef,
useState,
type ButtonHTMLAttributes,
type ReactNode,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/* ---------------- Custom cursor: dot + trailing ring ---------------- */
export function CursorFX() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;
    let mx = -100;
    let my = -100;
    let rx = -100;
    let ry = -100;
    let raf = 0;
    let hovering = false;
    let down = false;

    const onMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      const t = e.target as HTMLElement | null;
      hovering = Boolean(
        t?.closest("a, button, [role='button'], input, select, textarea, label, [data-hover]"),
      );
    };
    const onDown = () => {
      down = true;
    };
    const onUp = () => {
      down = false;
    };
    const loop = () => {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      dot.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%) scale(${down ? 0.6 : 1})`;
      const s = down ? 0.75 : hovering ? 1.9 : 1;
      ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%) scale(${s})`;
      ring.style.borderColor = hovering ? "rgba(244,63,94,0.9)" : "rgba(13,148,136,0.75)";
      raf = requestAnimationFrame(loop);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);
    raf = requestAnimationFrame(loop);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[200] hidden [@media(pointer:fine)]:block">
      <div
        ref={ringRef}
        className="fixed left-0 top-0 h-9 w-9 rounded-full border-2 transition-[border-color] duration-200"
        style={{ borderColor: "rgba(13,148,136,0.75)" }}
      />
      <div ref={dotRef} className="fixed left-0 top-0 h-1.5 w-1.5 rounded-full bg-[var(--amber)]" />
    </div>
  );
}

/* ---------------- Hero particle / evidence-dust field ---------------- */
export function ParticleField({ density = 60 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    let w = 0;
    let h = 0;
    let raf = 0;
    const mouse = { x: -9999, y: -9999 };
    type P = { x: number; y: number; vx: number; vy: number; r: number; c: string };
    let parts: P[] = [];
    const PALETTE = ["13,148,136", "217,119,6", "244,63,94"];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.max(1, Math.floor(w * window.devicePixelRatio));
      canvas.height = Math.max(1, Math.floor(h * window.devicePixelRatio));
      ctx2d.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
      parts = Array.from({ length: density }, (_, i) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.8 + 0.4,
        c: PALETTE[i % PALETTE.length] ?? "13,148,136",
      }));
    };
    const onMouse = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };
    const step = () => {
      ctx2d.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;
        const dxm = p.x - mouse.x;
        const dym = p.y - mouse.y;
        const dm = Math.hypot(dxm, dym);
        if (dm < 110 && dm > 0.01) {
          p.x += (dxm / dm) * 0.7;
          p.y += (dym / dm) * 0.7;
        }
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx2d.fillStyle = `rgba(${p.c},0.45)`;
        ctx2d.fill();
      }
      for (let i = 0; i < parts.length; i++) {
        const a = parts[i];
        if (!a) continue;
        for (let j = i + 1; j < parts.length; j++) {
          const b = parts[j];
          if (!b) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 120) {
            ctx2d.beginPath();
            ctx2d.moveTo(a.x, a.y);
            ctx2d.lineTo(b.x, b.y);
            ctx2d.strokeStyle = `rgba(13,148,136,${0.13 * (1 - d / 120)})`;
            ctx2d.lineWidth = 1;
            ctx2d.stroke();
          }
        }
      }
      raf = requestAnimationFrame(step);
    };
    resize();
    step();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouse, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouse);
    };
  }, [density]);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}

/* ---------------- Scroll reveal wrapper (GSAP ScrollTrigger) ---------------- */
export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(el, { opacity: 1, y: 0, scale: 1 });
      return;
    }
    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 36, scale: 0.97 },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.9,
        delay: delay / 1000,
        ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 92%", once: true },
      },
    );
    // Safety net: content must never stay hidden if the trigger is delayed.
    const fallback = window.setTimeout(() => gsap.set(el, { opacity: 1, y: 0, scale: 1 }), 2600);
    return () => {
      window.clearTimeout(fallback);
      tween.scrollTrigger?.kill();
      tween.kill();
    };
  }, [delay]);
  return (
    <div ref={ref} className={className} style={{ opacity: 0 }}>
      {children}
    </div>
  );
}

/* ---------------- Button with click ripple + press physics ---------------- */
export function RippleButton({
  children,
  className = "",
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const ref = useRef<HTMLButtonElement>(null);
  const spawn = (e: React.MouseEvent<HTMLButtonElement>) => {
    const btn = ref.current;
    if (btn) {
      const rect = btn.getBoundingClientRect();
      const ink = document.createElement("span");
      const size = Math.max(rect.width, rect.height);
      ink.className = "ripple-ink";
      ink.style.width = ink.style.height = `${size}px`;
      ink.style.left = `${e.clientX - rect.left - size / 2}px`;
      ink.style.top = `${e.clientY - rect.top - size / 2}px`;
      btn.appendChild(ink);
      window.setTimeout(() => ink.remove(), 700);
    }
    onClick?.(e);
  };
  return (
    <button
      ref={ref}
      {...rest}
      onClick={spawn}
      className={`ripple-host transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

/* ---------------- Animated counter (GSAP tween on scroll into view) ---------------- */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const [shown, setShown] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const counter = { v: 0 };
    const tween = gsap.to(counter, {
      v: value,
      duration: 1.4,
      ease: "power2.out",
      scrollTrigger: { trigger: el, start: "top 94%", once: true },
      onUpdate: () => setShown(Math.round(counter.v)),
      onComplete: () => setShown(value),
    });
    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
    };
  }, [value]);
  return (
    <span ref={ref}>
      {shown.toLocaleString("en-IN")}
      {suffix}
    </span>
  );
}

/* ---------------- Formatting helpers ---------------- */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest ? `${m}m ${rest}s` : `${m}m`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export const VIOLATION_LABELS: Record<string, string> = {
  tab_switch: "Switched tab / app",
  window_blur: "Window lost focus",
  fullscreen_exit: "Left fullscreen",
  copy_attempt: "Tried to copy",
  cut_attempt: "Tried to cut",
  paste_attempt: "Tried to paste",
  context_menu: "Opened right-click menu",
  shortcut_attempt: "Used a blocked shortcut",
  devtools_suspected: "DevTools suspected open",
  organizer_disqualified: "Disqualified by organizer",
};

export function violationLabel(type: string): string {
  return VIOLATION_LABELS[type] ?? type.replaceAll("_", " ");
}
