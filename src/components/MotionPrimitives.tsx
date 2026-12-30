"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, X } from "lucide-react";

/* -------------------------------------------------------------------------- */
/* Clean Button / Link wrappers (preserving API, removing gimmicky skew)      */
/* -------------------------------------------------------------------------- */
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
  children: React.ReactNode;
}

export function MagneticButton({
  className = "",
  children,
  ...rest
}: MagneticButtonProps) {
  return (
    <button className={className} {...rest}>
      <span className="inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  );
}

interface MagneticLinkProps {
  href: string;
  className?: string;
  strength?: number;
  title?: string;
  children: React.ReactNode;
}

export function MagneticLink({
  href,
  className = "",
  title,
  children,
}: MagneticLinkProps) {
  return (
    <Link href={href} title={title} className={className}>
      <span className="inline-flex items-center justify-center gap-2">{children}</span>
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* Tab Pill Glide (Linear/Vercel segmented control)                           */
/* -------------------------------------------------------------------------- */
export interface GlideTabItem {
  id: string;
  label: string;
  href?: string;
}

const persistentPillBoxes = new Map<string, { left: number; right: number }>();

interface TabPillGlideProps {
  items: GlideTabItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  persistenceKey?: string;
  magneticStrength?: number;
  compact?: boolean;
  className?: string;
  pillClassName?: string;
}

export function TabPillGlide({
  items,
  activeId,
  onSelect,
  persistenceKey,
  compact = false,
  className = "",
  pillClassName = "",
}: TabPillGlideProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const prevBoxRef = useRef<{ left: number; right: number } | null>(
    persistenceKey ? persistentPillBoxes.get(persistenceKey) ?? null : null
  );

  const itemsKey = items.map((i) => `${i.id}:${i.label}`).join("|");

  useLayoutEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    const activeEl = itemRefs.current[activeId];
    if (!container || !pill) return;

    if (!activeEl) {
      pill.style.transition = "opacity 140ms ease";
      pill.style.opacity = "0";
      return;
    }

    const cw = container.clientWidth;
    if (cw === 0 || activeEl.offsetWidth === 0) return;

    const targetLeft = activeEl.offsetLeft;
    const targetRight = Math.max(0, cw - (targetLeft + activeEl.offsetWidth));
    const finalBox = { left: targetLeft, right: targetRight };

    const prev = prevBoxRef.current;
    if (!prev) {
      prevBoxRef.current = finalBox;
      if (persistenceKey) persistentPillBoxes.set(persistenceKey, finalBox);
      pill.style.transition = "none";
      pill.style.left = `${targetLeft}px`;
      pill.style.right = `${targetRight}px`;
      pill.style.opacity = "1";
      return;
    }

    if (
      Math.abs(prev.left - targetLeft) < 0.75 &&
      Math.abs(prev.right - targetRight) < 0.75
    ) {
      if (pill.style.opacity !== "1") {
        pill.style.transition = "opacity 150ms ease";
        pill.style.left = `${targetLeft}px`;
        pill.style.right = `${targetRight}px`;
        pill.style.opacity = "1";
      }
      return;
    }

    if (!pill.style.left || pill.style.opacity === "0") {
      pill.style.transition = "none";
      pill.style.left = `${prev.left}px`;
      pill.style.right = `${prev.right}px`;
      void pill.offsetWidth;
    }

    prevBoxRef.current = finalBox;
    if (persistenceKey) persistentPillBoxes.set(persistenceKey, finalBox);

    pill.style.transition =
      "left 220ms cubic-bezier(0.16, 1, 0.3, 1), right 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 150ms ease";
    pill.style.left = `${targetLeft}px`;
    pill.style.right = `${targetRight}px`;
    pill.style.opacity = "1";
  }, [activeId, itemsKey, persistenceKey]);

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center p-0.5 rounded-lg bg-zinc-100 border border-zinc-200 ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden
        style={{ opacity: 0 }}
        className={`opacity-0 absolute top-0.5 bottom-0.5 rounded-md bg-white shadow-sm border border-zinc-200/80 pointer-events-none ${pillClassName}`}
      />
      {items.map((item) => {
        const isActive = item.id === activeId;
        const innerClass = `relative z-10 font-medium transition-colors duration-150 select-none ${
          compact ? "px-2.5 py-1 rounded-md text-xs" : "px-3 py-1.5 rounded-md text-xs"
        } ${isActive ? "text-zinc-950" : "text-zinc-600 hover:text-zinc-950"}`;

        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              ref={(el) => {
                itemRefs.current[item.id] = el;
              }}
              className={innerClass}
            >
              <span>{item.label}</span>
            </Link>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            ref={(el) => {
              itemRefs.current[item.id] = el;
            }}
            onClick={() => onSelect?.(item.id)}
            className={innerClass}
          >
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Clean Minimal Switch                                                       */
/* -------------------------------------------------------------------------- */
interface ToggleSquashProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  accentLabel?: string;
}

export function ToggleSquash({ checked, onChange, label, accentLabel }: ToggleSquashProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
        checked
          ? "bg-indigo-50/70 border-indigo-200 text-zinc-950"
          : "bg-white border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
      }`}
    >
      <span
        className={`relative inline-flex items-center w-8 h-4.5 rounded-full p-0.5 transition-colors duration-200 ${
          checked ? "bg-indigo-600" : "bg-zinc-200"
        }`}
      >
        <span
          style={{
            transform: checked ? "translateX(14px)" : "translateX(0px)",
            transition: "transform 180ms cubic-bezier(0.16, 1, 0.3, 1)",
          }}
          className="w-3.5 h-3.5 rounded-full bg-white shadow-sm"
        />
      </span>
      {label && <span>{label}</span>}
      {accentLabel && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 font-semibold">
          {accentLabel}
        </span>
      )}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Clean Precision Range Slider                                               */
/* -------------------------------------------------------------------------- */
interface VelocitySliderProps {
  min: number;
  max: number;
  value: number;
  onChange: (val: number) => void;
  unitLabel?: string;
}

export function VelocitySlider({
  min,
  max,
  value,
  onChange,
  unitLabel = "Q",
}: VelocitySliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const safeMax = Math.max(min, max);
  const clamped = Math.min(safeMax, Math.max(min, value));
  const pct = safeMax === min ? 100 : ((clamped - min) / (safeMax - min)) * 100;

  const updateFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
    onChange(Math.round(min + ratio * (safeMax - min)));
  };

  return (
    <div className="pt-6 pb-2 select-none">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-valuemin={min}
        aria-valuemax={safeMax}
        aria-valuenow={clamped}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            onChange(Math.min(safeMax, clamped + 1));
          } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            onChange(Math.max(min, clamped - 1));
          }
        }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          setDragging(true);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        className="relative h-2 rounded-full bg-zinc-200 cursor-pointer touch-none"
      >
        <div
          style={{ width: `${pct}%` }}
          className="h-full rounded-full bg-zinc-900 transition-[width] duration-75"
        />

        <div
          style={{ left: `${pct}%` }}
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
        >
          <div className="absolute left-1/2 -translate-x-1/2 -translate-y-7 px-2 py-0.5 rounded bg-zinc-900 text-white text-[11px] font-mono font-semibold whitespace-nowrap shadow-sm">
            {clamped} {unitLabel}
          </div>
          <div className="w-4 h-4 rounded-full bg-white border-2 border-zinc-900 shadow-sm" />
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Clean Search Input                                                         */
/* -------------------------------------------------------------------------- */
interface SearchExpandInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  collapsedLabel?: string;
  className?: string;
}

export function SearchExpandInput({
  value,
  onChange,
  placeholder = "Search...",
  className = "",
}: SearchExpandInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      className={`relative flex items-center w-full sm:w-64 rounded-lg border border-zinc-200 bg-white focus-within:border-zinc-400 focus-within:ring-2 focus-within:ring-zinc-950/5 transition-all ${className}`}
    >
      <Search className="w-3.5 h-3.5 text-zinc-400 ml-3 shrink-0" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-transparent px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          className="p-1.5 mr-1 text-zinc-400 hover:text-zinc-700"
          aria-label="Clear search"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Progress Action Button                                                     */
/* -------------------------------------------------------------------------- */
interface ProgressActionButtonProps {
  idleLabel: string;
  loading: boolean;
  progressLabel?: string;
  doneLabel?: string;
  disabled?: boolean;
  onClick: () => void | Promise<void>;
  className?: string;
}

export function ProgressActionButton({
  idleLabel,
  loading,
  progressLabel = "Preparing...",
  doneLabel = "Ready",
  disabled = false,
  onClick,
  className = "",
}: ProgressActionButtonProps) {
  const [pct, setPct] = useState(0);
  const [justDone, setJustDone] = useState(false);
  const prevLoading = useRef(false);

  useEffect(() => {
    if (loading) {
      setJustDone(false);
      setPct(15);
      const id = window.setInterval(() => {
        setPct((p) => (p < 88 ? p + Math.max(4, Math.round((90 - p) * 0.25)) : p));
      }, 90);
      prevLoading.current = true;
      return () => window.clearInterval(id);
    } else if (prevLoading.current) {
      prevLoading.current = false;
      setPct(100);
      setJustDone(true);
      const t = window.setTimeout(() => {
        setPct(0);
        setJustDone(false);
      }, 800);
      return () => window.clearTimeout(t);
    }
  }, [loading]);

  const active = loading || justDone;

  return (
    <button
      type="button"
      disabled={disabled || loading}
      onClick={onClick}
      className={`relative overflow-hidden transition-colors duration-150 ${
        active
          ? "bg-zinc-900 text-white"
          : "btn-primary"
      } ${className}`}
    >
      {active && (
        <span
          aria-hidden
          style={{ width: `${pct}%` }}
          className="absolute inset-y-0 left-0 bg-indigo-600/80 transition-[width] duration-150 ease-out"
        />
      )}
      <span className="relative z-10 font-medium">
        {loading ? `${progressLabel} ${pct}%` : justDone ? doneLabel : idleLabel}
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Hold to Confirm Button                                                     */
/* -------------------------------------------------------------------------- */
interface HoldConfirmButtonProps {
  idleLabel: string;
  holdingLabel?: string;
  releasedLabel?: string;
  confirmedLabel?: string;
  holdDurationMs?: number;
  variant?: "danger" | "amber";
  disabled?: boolean;
  onConfirm: () => void | Promise<void>;
  className?: string;
}

export function HoldConfirmButton({
  idleLabel,
  holdingLabel = "Keep holding...",
  releasedLabel = "Released",
  confirmedLabel = "Confirmed",
  holdDurationMs = 800,
  variant = "danger",
  disabled = false,
  onConfirm,
  className = "",
}: HoldConfirmButtonProps) {
  const [progress, setProgress] = useState(0);
  const [state, setState] = useState<"idle" | "holding" | "released" | "confirmed">("idle");
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const stopTimer = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => () => stopTimer(), []);

  const beginHold = () => {
    if (disabled) return;
    stopTimer();
    setState("holding");
    startRef.current = performance.now();

    const tick = (now: number) => {
      const pct = Math.min(100, ((now - startRef.current) / holdDurationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        stopTimer();
        setState("confirmed");
        void onConfirm();
        window.setTimeout(() => {
          setProgress(0);
          setState("idle");
        }, 1000);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const cancelHold = () => {
    if (state !== "holding") return;
    stopTimer();
    setProgress(0);
    setState("released");
    window.setTimeout(() => setState("idle"), 900);
  };

  const fillBg = variant === "danger" ? "bg-rose-600" : "bg-zinc-900";

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={beginHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      className={`relative overflow-hidden select-none touch-none border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
        variant === "danger"
          ? "border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-300"
          : "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-300"
      } ${className}`}
    >
      <span
        aria-hidden
        style={{
          width: `${progress}%`,
          transition: state === "holding" ? "none" : "width 200ms ease",
        }}
        className={`absolute inset-y-0 left-0 ${fillBg}`}
      />
      <span className={`relative z-10 font-medium ${progress > 48 ? "text-white" : ""}`}>
        {state === "holding"
          ? holdingLabel
          : state === "released"
          ? releasedLabel
          : state === "confirmed"
          ? confirmedLabel
          : idleLabel}
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Clean Bookmark Button                                                      */
/* -------------------------------------------------------------------------- */
interface LiquidBookmarkButtonProps {
  active: boolean;
  onToggle: () => void;
  activeText?: string;
  idleText?: string;
  className?: string;
}

export function LiquidBookmarkButton({
  active,
  onToggle,
  activeText = "Saved",
  idleText = "Save",
  className = "",
}: LiquidBookmarkButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
        active
          ? "border-indigo-200 bg-indigo-50 text-indigo-700"
          : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
      } ${className}`}
    >
      {active ? activeText : idleText}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Skeleton Handoff Card                                                      */
/* -------------------------------------------------------------------------- */
export function SkeletonHandoff({ lines = 3 }: { lines?: number }) {
  return (
    <div className="surface-card rounded-xl p-5 space-y-3">
      <div className="h-4 w-1/3 rounded-md skeleton-shimmer" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`h-3.5 rounded-md skeleton-shimmer ${idx === lines - 1 ? "w-2/3" : "w-full"}`}
        />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Static Clean Surface Wrapper (replaces gimmicky 3D tilt)                   */
/* -------------------------------------------------------------------------- */
export function VelocityTiltCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
  perspective?: number;
  intensity?: number;
}) {
  return <div className={className}>{children}</div>;
}

/* -------------------------------------------------------------------------- */
/* Crisp Top Route Transition Bar                                             */
/* -------------------------------------------------------------------------- */
export function RouteTransitionBar() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [widthPct, setWidthPct] = useState(0);
  const trickleRef = useRef<number | null>(null);
  const hideRef = useRef<number | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || anchor.target === "_blank") return;
      const targetPath = href.split("?")[0].split("#")[0];
      if (targetPath === pathname) return;

      if (hideRef.current) window.clearTimeout(hideRef.current);
      if (trickleRef.current) window.clearInterval(trickleRef.current);
      setVisible(true);
      setWidthPct(25);

      trickleRef.current = window.setInterval(() => {
        setWidthPct((prev) => (prev < 84 ? prev + Math.max(2, (86 - prev) * 0.2) : prev));
      }, 80);
    };

    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("click", onDocClick);
      if (trickleRef.current) window.clearInterval(trickleRef.current);
      if (hideRef.current) window.clearTimeout(hideRef.current);
    };
  }, [pathname]);

  useEffect(() => {
    if (!visible) return;
    if (trickleRef.current) window.clearInterval(trickleRef.current);
    setWidthPct(100);
    hideRef.current = window.setTimeout(() => {
      setVisible(false);
      setWidthPct(0);
    }, 220);
  }, [pathname]);

  if (!visible) return null;

  return (
    <div
      aria-hidden
      className="fixed top-0 left-0 right-0 z-[100] h-[2px] pointer-events-none bg-transparent"
    >
      <div
        style={{ width: `${widthPct}%` }}
        className="h-full bg-indigo-600 transition-[width] duration-150 ease-out"
      />
    </div>
  );
}
