"use client";

import React, { useEffect, useRef, useState } from "react";

interface MorphCursorProps {
  children: React.ReactNode;
  className?: string;
}

const INTERACTIVE_SELECTOR =
  'a, button:not(:disabled), [role="button"], [role="option"], [role="switch"], summary';
const TEXT_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]';

export function MorphCursor({ children, className = "" }: MorphCursorProps) {
  const [enabled, setEnabled] = useState(false);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  const mouseRef = useRef({ x: -100, y: -100, visible: false, pressed: false });
  const ringPosRef = useRef({ x: -100, y: -100, w: 24, h: 24, r: 999 });
  const targetRef = useRef<{
    kind: "default" | "interactive" | "text" | "hidden";
    rect: DOMRect | null;
    radius: number;
  }>({ kind: "default", rect: null, radius: 999 });
  const hoverElRef = useRef<HTMLElement | null>(null);
  const lastAppliedKindRef = useRef<string>("");
  const lastDimsRef = useRef({ w: 0, h: 0, r: -1 });
  const rafRef = useRef<number | null>(null);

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

    const tick = () => {
      rafRef.current = null;
      const m = mouseRef.current;
      const dot = dotRef.current;
      const ring = ringRef.current;
      const t = targetRef.current;

      if (!dot || !ring) return;

      if (!m.visible || t.kind === "hidden") {
        dot.style.opacity = "0";
        ring.style.opacity = "0";
        return;
      }

      dot.style.opacity = t.kind === "interactive" ? "0.45" : t.kind === "text" ? "0" : "1";
      dot.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) translate(-50%, -50%) scale(${
        m.pressed ? 0.75 : 1
      })`;

      let goalX = m.x;
      let goalY = m.y;
      let goalW = 24;
      let goalH = 24;
      let goalR = 999;

      if (t.kind === "interactive" && t.rect) {
        const cx = t.rect.left + t.rect.width / 2;
        const cy = t.rect.top + t.rect.height / 2;
        goalX = cx + (m.x - cx) * 0.14;
        goalY = cy + (m.y - cy) * 0.14;
        goalW = t.rect.width + 8;
        goalH = t.rect.height + 6;
        goalR = Math.min(24, t.radius + 3);
      } else if (t.kind === "text") {
        goalX = m.x;
        goalY = m.y;
        goalW = 3;
        goalH = 22;
        goalR = 4;
      }

      const cur = ringPosRef.current;
      const lerp = 0.28;
      cur.x += (goalX - cur.x) * lerp;
      cur.y += (goalY - cur.y) * lerp;
      cur.w += (goalW - cur.w) * lerp;
      cur.h += (goalH - cur.h) * lerp;
      cur.r += (goalR - cur.r) * lerp;

      const pressScale = m.pressed ? (t.kind === "interactive" ? 0.96 : 0.85) : 1;

      ring.style.opacity = "1";
      const rw = Math.round(cur.w * 10) / 10;
      const rh = Math.round(cur.h * 10) / 10;
      const rr = Math.round(cur.r * 10) / 10;
      if (lastDimsRef.current.w !== rw) {
        ring.style.width = `${rw}px`;
        lastDimsRef.current.w = rw;
      }
      if (lastDimsRef.current.h !== rh) {
        ring.style.height = `${rh}px`;
        lastDimsRef.current.h = rh;
      }
      if (lastDimsRef.current.r !== rr) {
        ring.style.borderRadius = `${rr}px`;
        lastDimsRef.current.r = rr;
      }

      ring.style.transform = `translate3d(${cur.x.toFixed(1)}px, ${cur.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${pressScale})`;

      if (lastAppliedKindRef.current !== t.kind) {
        lastAppliedKindRef.current = t.kind;
        if (t.kind === "interactive") {
          ring.style.backgroundColor = "rgba(229, 169, 60, 0.12)";
          ring.style.borderColor = "rgba(244, 190, 82, 0.65)";
          ring.style.boxShadow = "0 0 20px -4px rgba(229, 169, 60, 0.35)";
        } else if (t.kind === "text") {
          ring.style.backgroundColor = "rgba(244, 190, 82, 0.9)";
          ring.style.borderColor = "rgba(244, 190, 82, 0.95)";
          ring.style.boxShadow = "0 0 12px rgba(244, 190, 82, 0.55)";
        } else {
          ring.style.backgroundColor = "rgba(229, 169, 60, 0.05)";
          ring.style.borderColor = "rgba(229, 169, 60, 0.55)";
          ring.style.boxShadow = "none";
        }
      }

      // Stop animation loop cleanly when converged so CPU rests at 0%
      const settled =
        Math.abs(goalX - cur.x) < 0.2 &&
        Math.abs(goalY - cur.y) < 0.2 &&
        Math.abs(goalW - cur.w) < 0.2 &&
        Math.abs(goalH - cur.h) < 0.2;
      if (!settled) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    const resolveTarget = (rawTarget: EventTarget | null) => {
      const el = rawTarget instanceof HTMLElement ? rawTarget : null;
      if (!el) {
        hoverElRef.current = null;
        targetRef.current = { kind: "default", rect: null, radius: 999 };
        return;
      }
      if (el === hoverElRef.current) return;

      if (el.tagName === "IFRAME") {
        hoverElRef.current = el;
        targetRef.current = { kind: "hidden", rect: null, radius: 999 };
        return;
      }

      const textEl = el.closest(TEXT_SELECTOR) as HTMLElement | null;
      if (textEl) {
        if (textEl === hoverElRef.current) return;
        hoverElRef.current = textEl;
        targetRef.current = { kind: "text", rect: textEl.getBoundingClientRect(), radius: 4 };
        return;
      }

      const interactive = el.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (interactive) {
        if (interactive === hoverElRef.current) return;
        const rect = interactive.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.width <= 420 && rect.height <= 120) {
          const parsedR = parseFloat(window.getComputedStyle(interactive).borderRadius) || 12;
          hoverElRef.current = interactive;
          targetRef.current = { kind: "interactive", rect, radius: parsedR };
          return;
        }
      }

      hoverElRef.current = null;
      targetRef.current = { kind: "default", rect: null, radius: 999 };
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      if (!mouseRef.current.visible) {
        ringPosRef.current.x = e.clientX;
        ringPosRef.current.y = e.clientY;
      }
      mouseRef.current.x = e.clientX;
      mouseRef.current.y = e.clientY;
      mouseRef.current.visible = true;
      resolveTarget(e.target);
      scheduleTick();
    };

    const onDown = () => {
      mouseRef.current.pressed = true;
      scheduleTick();
    };

    const onUp = () => {
      mouseRef.current.pressed = false;
      scheduleTick();
    };

    const onLeaveDoc = () => {
      mouseRef.current.visible = false;
      hoverElRef.current = null;
      scheduleTick();
    };

    const onScroll = () => {
      if (hoverElRef.current && targetRef.current.kind === "interactive") {
        targetRef.current.rect = hoverElRef.current.getBoundingClientRect();
        scheduleTick();
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mouseleave", onLeaveDoc);

    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseleave", onLeaveDoc);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [enabled]);

  return (
    <div className={`${enabled ? "morph-cursor-active" : ""} ${className}`}>
      {children}
      {enabled && (
        <>
          <div
            ref={ringRef}
            aria-hidden
            style={{ opacity: 0, willChange: "transform, width, height, border-radius" }}
            className="fixed top-0 left-0 z-[120] pointer-events-none border-[1.5px] transition-opacity duration-150"
          />
          <div
            ref={dotRef}
            aria-hidden
            style={{ opacity: 0, willChange: "transform" }}
            className="fixed top-0 left-0 z-[121] w-1.5 h-1.5 rounded-full bg-[#F4BE52] pointer-events-none transition-opacity duration-100"
          />
        </>
      )}
    </div>
  );
}
