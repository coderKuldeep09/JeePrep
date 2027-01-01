"use client";

import React, { useEffect, useRef, useState } from "react";

interface MorphCursorProps {
  children: React.ReactNode;
  className?: string;
}

const INTERACTIVE_SELECTOR =
  'a, button:not(:disabled), [role="button"], [role="option"], [role="switch"]';

/**
 * Zero-reflow morph highlight that preserves the instant native OS hardware cursor (0ms input lag)
 * and only illuminates interactive targets cleanly on pointerover without per-frame layout thrash.
 */
export function MorphCursor({ children, className = "" }: MorphCursorProps) {
  const [enabled, setEnabled] = useState(false);
  const ringRef = useRef<HTMLDivElement>(null);
  const hoverElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(pointer: fine)");
    const update = () => setEnabled(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const hideRing = () => {
      hoverElRef.current = null;
      const ring = ringRef.current;
      if (ring) ring.style.opacity = "0";
    };

    const showFor = (target: HTMLElement) => {
      const ring = ringRef.current;
      if (!ring) return;
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || rect.width > 420 || rect.height > 120) {
        hideRing();
        return;
      }
      const w = Math.round(rect.width + 6);
      const h = Math.round(rect.height + 6);
      const cx = Math.round(rect.left + rect.width / 2 - w / 2);
      const cy = Math.round(rect.top + rect.height / 2 - h / 2);

      ring.style.width = `${w}px`;
      ring.style.height = `${h}px`;
      ring.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      ring.style.opacity = "1";
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      const raw = e.target instanceof HTMLElement ? e.target : null;
      const interactive = raw?.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (!interactive) {
        if (hoverElRef.current) hideRing();
        return;
      }
      if (interactive === hoverElRef.current) return;
      hoverElRef.current = interactive;
      showFor(interactive);
    };

    const onPointerOut = (e: PointerEvent) => {
      const related = e.relatedTarget instanceof HTMLElement ? e.relatedTarget : null;
      if (!related || !hoverElRef.current || !hoverElRef.current.contains(related)) {
        const nextInteractive = related?.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
        if (!nextInteractive) hideRing();
      }
    };

    window.addEventListener("pointerover", onPointerOver, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("scroll", hideRing, { passive: true });
    document.addEventListener("mouseleave", hideRing);

    return () => {
      window.removeEventListener("pointerover", onPointerOver);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("scroll", hideRing);
      document.removeEventListener("mouseleave", hideRing);
    };
  }, [enabled]);

  return (
    <div className={className}>
      {children}
      {enabled && (
        <div
          ref={ringRef}
          aria-hidden
          style={{ opacity: 0, willChange: "transform, opacity" }}
          className="fixed top-0 left-0 z-[120] pointer-events-none rounded-2xl border border-[#F4BE52]/45 bg-[#E5A93C]/[0.06] transition-[transform,opacity] duration-150 ease-out"
        />
      )}
    </div>
  );
}
