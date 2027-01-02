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
  const ringPosRef = useRef({ x: -100, y: -100, w: 30, h: 30, r: 999, scale: 1 });
  const targetRef = useRef<{
    kind: "default" | "interactive" | "text" | "hidden";
    rect: DOMRect | null;
    radius: number;
  }>({ kind: "default", rect: null, radius: 999 });
  const hoverElRef = useRef<HTMLElement | null>(null);
  const scrollDirtyRef = useRef(false);
  const lastAppliedKindRef = useRef<string>("");
  const lastDimsRef = useRef({ w: 0, h: 0, r: -1 });
  const rafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number>(0);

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

    const resolveTarget = (rawTarget: EventTarget | null, forceRefreshRect = false) => {
      const el = rawTarget instanceof HTMLElement ? rawTarget : null;
      if (!el) {
        hoverElRef.current = null;
        targetRef.current = { kind: "default", rect: null, radius: 999 };
        return;
      }

      if (el.tagName === "IFRAME") {
        hoverElRef.current = el;
        targetRef.current = { kind: "hidden", rect: null, radius: 999 };
        return;
      }

      const textEl = el.closest(TEXT_SELECTOR) as HTMLElement | null;
      if (textEl) {
        if (textEl === hoverElRef.current && !forceRefreshRect) return;
        hoverElRef.current = textEl;
        targetRef.current = { kind: "text", rect: textEl.getBoundingClientRect(), radius: 4 };
        return;
      }

      const interactive = el.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (interactive) {
        if (interactive === hoverElRef.current && !forceRefreshRect) return;
        const rect = interactive.getBoundingClientRect();
        const maxW = Math.min(760, window.innerWidth * 0.92);
        if (rect.width > 0 && rect.height > 0 && rect.width <= maxW && rect.height <= 140) {
          const parsedR = parseFloat(window.getComputedStyle(interactive).borderRadius) || 12;
          hoverElRef.current = interactive;
          targetRef.current = { kind: "interactive", rect, radius: parsedR };
          return;
        }
      }

      hoverElRef.current = null;
      targetRef.current = { kind: "default", rect: null, radius: 999 };
    };

    const tick = (now: number) => {
      rafRef.current = null;
      const dt = lastFrameTsRef.current
        ? Math.min(0.05, Math.max(0.001, (now - lastFrameTsRef.current) / 1000))
        : 1 / 60;
      lastFrameTsRef.current = now;

      const m = mouseRef.current;
      const dot = dotRef.current;
      const ring = ringRef.current;

      if (!dot || !ring) return;

      if (!m.visible) {
        dot.style.opacity = "0";
        ring.style.opacity = "0";
        lastFrameTsRef.current = 0;
        return;
      }

      // Drop stale detached elements cleanly
      if (hoverElRef.current && !hoverElRef.current.isConnected) {
        hoverElRef.current = null;
        targetRef.current = { kind: "default", rect: null, radius: 999 };
      }

      // Re-hit-test stationary cursor once per scroll frame so ring never clings to scrolled-away targets
      if (scrollDirtyRef.current) {
        scrollDirtyRef.current = false;
        const under = document.elementFromPoint(m.x, m.y);
        resolveTarget(under, true);
      }

      const t = targetRef.current;
      if (t.kind === "hidden") {
        dot.style.opacity = "0";
        ring.style.opacity = "0";
        lastFrameTsRef.current = 0;
        return;
      }

      // Precision inner dot follows pointer immediately; stays subtly visible inside wrapped targets
      dot.style.opacity = t.kind === "text" ? "0" : t.kind === "interactive" ? "0.75" : "1";
      dot.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) translate(-50%, -50%) scale(${
        m.pressed ? 0.78 : 1
      })`;

      let goalX = m.x;
      let goalY = m.y;
      let goalW = 30;
      let goalH = 30;
      let goalR = 999;

      if (t.kind === "interactive" && t.rect) {
        const cx = t.rect.left + t.rect.width / 2;
        const cy = t.rect.top + t.rect.height / 2;
        goalX = cx + (m.x - cx) * 0.1;
        goalY = cy + (m.y - cy) * 0.1;
        goalW = t.rect.width + 8;
        goalH = t.rect.height + 6;
        goalR = Math.min(24, t.radius + 3);
      } else if (t.kind === "text") {
        goalX = m.x;
        goalY = m.y;
        goalW = 2.5;
        goalH = 22;
        goalR = 4;
      }

      // Framerate-independent exponential smoothing for silky glide on 60Hz–144Hz displays
      const posAlpha = 1 - Math.exp(-20 * dt);
      const sizeAlpha = 1 - Math.exp(-16 * dt);
      const scaleAlpha = 1 - Math.exp(-22 * dt);

      const cur = ringPosRef.current;
      cur.x += (goalX - cur.x) * posAlpha;
      cur.y += (goalY - cur.y) * posAlpha;
      cur.w += (goalW - cur.w) * sizeAlpha;
      cur.h += (goalH - cur.h) * sizeAlpha;
      cur.r += (goalR - cur.r) * sizeAlpha;

      const goalScale = m.pressed ? (t.kind === "interactive" ? 0.96 : 0.86) : 1;
      cur.scale += (goalScale - cur.scale) * scaleAlpha;

      ring.style.opacity = "1";
      const rw = Math.round(cur.w);
      const rh = Math.round(cur.h);
      const rr = Math.round(cur.r);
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

      ring.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0) translate(-50%, -50%) scale(${cur.scale.toFixed(3)})`;

      if (lastAppliedKindRef.current !== t.kind) {
        lastAppliedKindRef.current = t.kind;
        if (t.kind === "interactive") {
          ring.style.backgroundColor = "rgba(229, 169, 60, 0.11)";
          ring.style.borderColor = "rgba(244, 190, 82, 0.7)";
          ring.style.boxShadow = "0 0 20px -4px rgba(229, 169, 60, 0.32)";
        } else if (t.kind === "text") {
          ring.style.backgroundColor = "rgba(244, 190, 82, 0.92)";
          ring.style.borderColor = "rgba(244, 190, 82, 0.95)";
          ring.style.boxShadow = "0 0 12px rgba(244, 190, 82, 0.5)";
        } else {
          ring.style.backgroundColor = "rgba(229, 169, 60, 0.05)";
          ring.style.borderColor = "rgba(244, 190, 82, 0.65)";
          ring.style.boxShadow = "0 0 14px -4px rgba(229, 169, 60, 0.22)";
        }
      }

      // Converge smoothly to rest at 0% idle CPU
      const settled =
        !scrollDirtyRef.current &&
        Math.abs(goalX - cur.x) < 0.15 &&
        Math.abs(goalY - cur.y) < 0.15 &&
        Math.abs(goalW - cur.w) < 0.2 &&
        Math.abs(goalH - cur.h) < 0.2 &&
        Math.abs(goalScale - cur.scale) < 0.005;

      if (!settled) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        lastFrameTsRef.current = 0;
      }
    };

    const scheduleTick = () => {
      if (rafRef.current === null) {
        lastFrameTsRef.current = performance.now();
        rafRef.current = requestAnimationFrame(tick);
      }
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
      targetRef.current = { kind: "default", rect: null, radius: 999 };
      scheduleTick();
    };

    const onScroll = () => {
      if (!mouseRef.current.visible) return;
      scrollDirtyRef.current = true;
      scheduleTick();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    document.addEventListener("mouseleave", onLeaveDoc);

    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("mouseleave", onLeaveDoc);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [enabled]);

  return (
    <div className={`w-full max-w-full overflow-x-clip ${enabled ? "morph-cursor-active" : ""} ${className}`}>
      {children}
      {enabled && (
        <>
          <div
            ref={ringRef}
            aria-hidden
            style={{ opacity: 0, willChange: "transform, width, height, border-radius" }}
            className="fixed top-0 left-0 z-[120] pointer-events-none border-[1.5px] transition-[opacity,background-color,border-color] duration-150"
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
