"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** Longest card motion plus its stagger, with room to spare; after this the card rests on its finished drawing. */
const PLAY_MS = 2200;

/**
 * One "How it works" card (D-067). Plays its line-art motion once, softly, when it scrolls into view; hovering replays
 * it (pure CSS, see `.step-card` in globals.css). Before hydration, without IntersectionObserver, or under reduced
 * motion it never arms, so the drawing just sits there complete.
 */
export function StepCard({ index, className, children }: { index: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLLIElement>(null);
  const [motion, setMotion] = useState<"armed" | "play" | "done" | undefined>(undefined);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setMotion("armed");
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        setMotion("play");
        timer = setTimeout(() => setMotion("done"), PLAY_MS);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <li
      ref={ref}
      data-motion={motion}
      style={{ "--card": `${index * 140}ms` } as CSSProperties}
      className={`step-card ${className ?? ""}`}
    >
      {children}
    </li>
  );
}
