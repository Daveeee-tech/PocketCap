"use client";

import { useEffect, useMemo, useRef, useState } from "react";

interface PixelDissolveProps {
  children: React.ReactNode;
  className?: string;
  /** Number of columns in the dissolve grid (default 10). */
  cols?: number;
  /** Number of rows in the dissolve grid (default 12). */
  rows?: number;
  /** Base tile color palette matching the surface. */
  tone?: "light" | "denim";
  /** Change this key to replay the pixel dissolve transition (e.g. on scene change). */
  triggerKey?: string | number;
  /** Trigger immediately on mount instead of waiting for scroll intersection. */
  immediate?: boolean;
}

/** Deterministic PRNG so server and client render identical tile delays (zero hydration mismatch). */
function seededOrder(index: number, seed: number): number {
  const x = Math.sin(index * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function PixelDissolve({
  children,
  className = "",
  cols = 10,
  rows = 12,
  tone = "light",
  triggerKey = 0,
  immediate = false,
}: PixelDissolveProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [dissolved, setDissolved] = useState(false);
  const [done, setDone] = useState(false);

  const tiles = useMemo(() => {
    const total = cols * rows;
    const seed = typeof triggerKey === "number" ? triggerKey + 1 : triggerKey.length + 7;
    return Array.from({ length: total }, (_, i) => {
      const rand = seededOrder(i + 1, seed);
      const delayMs = Math.round(rand * 460);
      const isGoldAccent = rand > 0.91;
      return { id: i, delayMs, isGoldAccent };
    });
  }, [cols, rows, triggerKey]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setDissolved(true);
      setDone(true);
      return;
    }

    setDissolved(false);
    setDone(false);

    let finishTimer: ReturnType<typeof setTimeout> | null = null;
    const startDissolve = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setDissolved(true);
          finishTimer = setTimeout(() => setDone(true), 860);
        });
      });
    };

    if (immediate) {
      startDissolve();
      return () => {
        if (finishTimer) clearTimeout(finishTimer);
      };
    }

    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          startDissolve();
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [triggerKey, immediate]);

  const baseColor = tone === "denim" ? "#1d2c69" : "#f3f5fa";
  const accentColor = tone === "denim" ? "#f5b32e" : "#24367f";

  return (
    <div ref={ref} className={`relative ${className}`}>
      {children}
      {!done && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 grid overflow-hidden rounded-[inherit]"
          style={{
            gridTemplateColumns: `repeat(${cols}, 1fr)`,
            gridTemplateRows: `repeat(${rows}, 1fr)`,
          }}
        >
          {tiles.map((tile) => (
            <span
              key={tile.id}
              style={{
                backgroundColor: tile.isGoldAccent ? accentColor : baseColor,
                opacity: dissolved ? 0 : 1,
                transform: dissolved ? "scale(0.45)" : "scale(1.03)",
                transitionProperty: "opacity, transform",
                transitionDuration: "320ms",
                transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
                transitionDelay: `${tile.delayMs}ms`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
