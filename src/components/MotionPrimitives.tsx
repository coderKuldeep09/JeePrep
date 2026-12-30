"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/* -------------------------------------------------------------------------- */
/* 6. Magnetic Button / Link ("button leans, label leans more")               */
/* -------------------------------------------------------------------------- */
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
  children: React.ReactNode;
}

export function MagneticButton({
  strength = 10,
  className = "",
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = ref.current;
    const labelEl = labelRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
      const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
      const x = Math.max(-1, Math.min(1, relX)) * strength;
      const y = Math.max(-1, Math.min(1, relY)) * (strength * 0.65);
      el.style.transition = "transform 110ms ease-out";
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (labelEl) {
        labelEl.style.transition = "transform 110ms ease-out";
        labelEl.style.transform = `translate3d(${x * 0.38}px, ${y * 0.38}px, 0)`;
      }
    }
    onMouseMove?.(e);
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = ref.current;
    const labelEl = labelRef.current;
    if (el) {
      el.style.transition = "transform 420ms cubic-bezier(0.22, 1.32, 0.36, 1)";
      el.style.transform = "translate3d(0px, 0px, 0)";
    }
    if (labelEl) {
      labelEl.style.transition = "transform 460ms cubic-bezier(0.22, 1.32, 0.36, 1)";
      labelEl.style.transform = "translate3d(0px, 0px, 0)";
    }
    onMouseLeave?.(e);
  };

  return (
    <button
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={className}
      {...rest}
    >
      <span
        ref={labelRef}
        className="inline-flex items-center justify-center gap-2 pointer-events-none"
      >
        {children}
      </span>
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
  strength = 10,
  title,
  children,
}: MagneticLinkProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  const handleMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const el = ref.current;
    const labelEl = labelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
    const x = Math.max(-1, Math.min(1, relX)) * strength;
    const y = Math.max(-1, Math.min(1, relY)) * (strength * 0.65);
    el.style.transition = "transform 110ms ease-out";
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (labelEl) {
      labelEl.style.transition = "transform 110ms ease-out";
      labelEl.style.transform = `translate3d(${x * 0.4}px, ${y * 0.4}px, 0)`;
    }
  };

  const handleLeave = () => {
    const el = ref.current;
    const labelEl = labelRef.current;
    if (el) {
      el.style.transition = "transform 420ms cubic-bezier(0.22, 1.32, 0.36, 1)";
      el.style.transform = "translate3d(0px, 0px, 0)";
    }
    if (labelEl) {
      labelEl.style.transition = "transform 460ms cubic-bezier(0.22, 1.32, 0.36, 1)";
      labelEl.style.transform = "translate3d(0px, 0px, 0)";
    }
  };

  return (
    <Link
      ref={ref}
      href={href}
      title={title}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={className}
    >
      <span
        ref={labelRef}
        className="inline-flex items-center justify-center gap-2 pointer-events-none"
      >
        {children}
      </span>
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Tab Pill Glide ("front edge first, back edge later")                    */
/* -------------------------------------------------------------------------- */
export interface GlideTabItem {
  id: string;
  label: string;
  href?: string;
}

// Preserves previous pill position across Next.js route changes so the navbar pill
// glides smoothly from the previous page's active tab to the new one.
const persistentPillBoxes = new Map<string, { left: number; width: number }>();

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
  magneticStrength = 7,
  compact = false,
  className = "",
  pillClassName = "",
}: TabPillGlideProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const activeAnimRef = useRef<Animation | null>(null);
  const prevBoxRef = useRef<{ left: number; width: number } | null>(
    persistenceKey ? persistentPillBoxes.get(persistenceKey) ?? null : null
  );

  // Stable primitive key so inline `.map(...)` arrays in parents never cancel an active glide
  const itemsKey = items.map((i) => `${i.id}:${i.label}`).join("|");

  useLayoutEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    const activeEl = itemRefs.current[activeId];
    if (!container || !pill) return;

    if (!activeEl) {
      activeAnimRef.current?.cancel();
      activeAnimRef.current = null;
      pill.style.opacity = "0";
      return;
    }

    const cRect = container.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    const targetLeft = aRect.left - cRect.left;
    const targetWidth = aRect.width;
    if (targetWidth === 0) return;

    const finalBox = { left: targetLeft, width: targetWidth };

    // Snapshot current mid-flight pill rect if already animating
    let startBox = prevBoxRef.current;
    if (activeAnimRef.current && pill.style.opacity !== "0") {
      const pRect = pill.getBoundingClientRect();
      if (pRect.width > 0) {
        startBox = { left: pRect.left - cRect.left, width: pRect.width };
      }
      activeAnimRef.current.cancel();
      activeAnimRef.current = null;
    }

    const applyFinalBox = () => {
      pill.style.width = `${targetWidth}px`;
      pill.style.transform = `translate3d(${targetLeft}px, 0, 0) scaleX(1)`;
      pill.style.opacity = "1";
    };

    if (!startBox) {
      prevBoxRef.current = finalBox;
      if (persistenceKey) persistentPillBoxes.set(persistenceKey, finalBox);
      applyFinalBox();
      return;
    }

    if (
      Math.abs(startBox.left - targetLeft) < 0.75 &&
      Math.abs(startBox.width - targetWidth) < 0.75
    ) {
      prevBoxRef.current = finalBox;
      if (persistenceKey) persistentPillBoxes.set(persistenceKey, finalBox);
      applyFinalBox();
      return;
    }

    prevBoxRef.current = finalBox;
    if (persistenceKey) persistentPillBoxes.set(persistenceKey, finalBox);

    // Pure GPU-compositor animation: set target width once, then animate transform ONLY
    const dist = targetLeft - startBox.left;
    const startScaleX = Math.max(0.25, startBox.width / targetWidth);
    const stretchBonus = Math.min(0.18, Math.abs(dist) / Math.max(140, targetWidth * 3.2));
    const midScaleX = startScaleX + (1 - startScaleX) * 0.42 + stretchBonus;
    const movingRight = dist >= 0;
    const midLeft = movingRight
      ? startBox.left + dist * 0.36
      : startBox.left + dist * 0.44 - targetWidth * stretchBonus * 0.3;

    pill.style.width = `${targetWidth}px`;
    pill.style.opacity = "1";

    if (typeof pill.animate === "function") {
      const anim = pill.animate(
        [
          {
            transform: `translate3d(${startBox.left}px, 0, 0) scaleX(${startScaleX})`,
          },
          {
            transform: `translate3d(${midLeft}px, 0, 0) scaleX(${midScaleX})`,
            offset: 0.36,
          },
          {
            transform: `translate3d(${targetLeft}px, 0, 0) scaleX(1)`,
          },
        ],
        {
          duration: 340,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        }
      );
      activeAnimRef.current = anim;
      anim.onfinish = () => {
        if (activeAnimRef.current === anim) {
          activeAnimRef.current = null;
          applyFinalBox();
          anim.cancel();
        }
      };
    } else {
      applyFinalBox();
    }
  }, [activeId, itemsKey, persistenceKey]);

  const handleItemMove = (id: string, e: React.MouseEvent<HTMLElement>) => {
    const el = itemRefs.current[id];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
    const dx = Math.max(-1, Math.min(1, relX)) * magneticStrength;
    const dy = Math.max(-1, Math.min(1, relY)) * (magneticStrength * 0.65);

    el.style.transition = "transform 110ms ease-out, color 260ms ease";
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    const labelEl = el.firstElementChild as HTMLElement | null;
    if (labelEl) {
      labelEl.style.transition = "transform 110ms ease-out";
      labelEl.style.transform = `translate3d(${dx * 0.42}px, ${dy * 0.42}px, 0)`;
    }
  };

  const handleItemLeave = (id: string) => {
    const el = itemRefs.current[id];
    if (!el) return;
    el.style.transition = "transform 420ms cubic-bezier(0.22, 1.32, 0.36, 1), color 260ms ease";
    el.style.transform = "translate3d(0px, 0px, 0)";
    const labelEl = el.firstElementChild as HTMLElement | null;
    if (labelEl) {
      labelEl.style.transition = "transform 460ms cubic-bezier(0.22, 1.32, 0.36, 1)";
      labelEl.style.transform = "translate3d(0px, 0px, 0)";
    }
  };

  return (
    <div
      ref={containerRef}
      style={{ transform: "translateZ(0)" }}
      className={`relative inline-flex items-center p-1 rounded-2xl bg-[#16100B] border border-[#36271C] ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden
        style={{
          transformOrigin: "left center",
          willChange: "transform",
        }}
        className={`opacity-0 absolute top-1 bottom-1 left-0 rounded-xl bg-gradient-to-r from-[#F2BE54] to-[#E0982E] shadow-sm pointer-events-none ${pillClassName}`}
      />
      {items.map((item) => {
        const isActive = item.id === activeId;
        const innerClass = `relative z-10 ${
          compact
            ? "px-2.5 py-1.5 rounded-lg text-xs"
            : "px-3.5 py-2 rounded-xl text-xs sm:text-sm"
        } font-semibold whitespace-nowrap inline-flex items-center justify-center transition-colors duration-300 ${
          isActive ? "text-[#261709]" : "text-[#B8A592] hover:text-[#F6EFE6]"
        }`;

        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              ref={(el) => {
                itemRefs.current[item.id] = el;
              }}
              onMouseMove={(e) => handleItemMove(item.id, e)}
              onMouseLeave={() => handleItemLeave(item.id)}
              className={innerClass}
            >
              <span className="pointer-events-none">{item.label}</span>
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
            onMouseMove={(e) => handleItemMove(item.id, e)}
            onMouseLeave={() => handleItemLeave(item.id)}
            onClick={() => onSelect?.(item.id)}
            className={innerClass}
          >
            <span className="pointer-events-none">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Toggle Squash ("stretches, then lands round")                           */
/* -------------------------------------------------------------------------- */
interface ToggleSquashProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  accentLabel?: string;
}

export function ToggleSquash({ checked, onChange, label, accentLabel }: ToggleSquashProps) {
  const [squashing, setSquashing] = useState(false);

  const handleToggle = () => {
    setSquashing(true);
    onChange(!checked);
    window.setTimeout(() => setSquashing(false), 380);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      role="switch"
      aria-checked={checked}
      className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all duration-200 ${
        checked
          ? "bg-[#261C14] border-[#E5A93C]/55 text-[#F6EFE6] shadow-[0_6px_18px_-8px_rgba(229,169,60,0.45)]"
          : "bg-[#17110C] border-[#36271C] text-[#A89582] hover:border-[#E5A93C]/35 hover:text-[#F6EFE6]"
      }`}
    >
      <span
        className={`relative inline-flex items-center w-10 h-5 rounded-full p-0.5 transition-colors duration-300 ${
          checked ? "bg-[#E5A93C]" : "bg-[#2E2218]"
        }`}
      >
        <span
          style={{
            transform: checked ? "translateX(20px)" : "translateX(0px)",
            transition: "transform 340ms cubic-bezier(0.22, 1.35, 0.36, 1)",
          }}
          className={`w-4 h-4 rounded-full shadow-sm ${
            checked ? "bg-[#140D07]" : "bg-[#F6EFE6]"
          } ${squashing ? "animate-toggle-squash" : ""}`}
        />
      </span>
      {label && <span>{label}</span>}
      {accentLabel && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E5A93C]/15 text-[#F2BE54] font-bold">
          {accentLabel}
        </span>
      )}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. Velocity Tilt Animated Range Slider ("faster drag, bigger swing")       */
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
  const lastClientX = useRef<number | null>(null);
  const lastTime = useRef<number>(0);
  const decayTimer = useRef<number | null>(null);

  const [dragging, setDragging] = useState(false);
  const [tiltDeg, setTiltDeg] = useState(0);

  const safeMax = Math.max(min, max);
  const clamped = Math.min(safeMax, Math.max(min, value));
  const pct = safeMax === min ? 100 : ((clamped - min) / (safeMax - min)) * 100;

  const updateFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
    const nextVal = Math.round(min + ratio * (safeMax - min));
    onChange(nextVal);

    const now = performance.now();
    if (lastClientX.current !== null) {
      const dt = Math.max(8, now - lastTime.current);
      const vx = (clientX - lastClientX.current) / dt; // px per ms
      const computedTilt = Math.max(-18, Math.min(18, vx * 14));
      setTiltDeg(computedTilt);
    }
    lastClientX.current = clientX;
    lastTime.current = now;

    if (decayTimer.current) window.clearTimeout(decayTimer.current);
    decayTimer.current = window.setTimeout(() => setTiltDeg(0), 110);
  };

  useEffect(() => {
    return () => {
      if (decayTimer.current) window.clearTimeout(decayTimer.current);
    };
  }, []);

  return (
    <div className="pt-7 pb-2 select-none">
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
          lastClientX.current = e.clientX;
          lastTime.current = performance.now();
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          setDragging(false);
          setTiltDeg(0);
          lastClientX.current = null;
        }}
        onPointerCancel={() => {
          setDragging(false);
          setTiltDeg(0);
          lastClientX.current = null;
        }}
        className="relative h-3.5 rounded-full bg-[#2A1F16] border border-[#3E2D20] cursor-pointer touch-none"
      >
        {/* Amber Liquid Fill Track */}
        <div
          style={{
            width: `${pct}%`,
            transition: dragging ? "none" : "width 240ms cubic-bezier(0.22, 1.32, 0.36, 1)",
          }}
          className="h-full rounded-full bg-gradient-to-r from-[#CF6D28] via-[#E5A93C] to-[#F7CA63] shadow-[0_0_16px_rgba(229,169,60,0.45)]"
        />

        {/* Velocity-Tilting Thumb & Floating Badge */}
        <div
          style={{
            left: `${pct}%`,
            transition: dragging ? "none" : "left 240ms cubic-bezier(0.22, 1.32, 0.36, 1)",
          }}
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
        >
          {/* Floating velocity-tilted count badge */}
          <div
            style={{
              transform: `translate(-50%, ${dragging ? "-42px" : "-36px"}) rotate(${tiltDeg}deg) scale(${
                dragging ? 1.1 : 1
              })`,
              transition: dragging
                ? "transform 85ms ease-out"
                : "transform 340ms cubic-bezier(0.22, 1.4, 0.36, 1)",
            }}
            className="absolute left-1/2 px-2.5 py-0.5 rounded-lg bg-[#E5A93C] text-[#140D07] text-[11px] font-extrabold shadow-[0_6px_16px_rgba(0,0,0,0.5)] whitespace-nowrap"
          >
            {clamped} {unitLabel}
          </div>

          {/* Rubber Squash Thumb */}
          <div
            style={{
              transform: `scale(${dragging ? 1.24 : 1}, ${dragging ? 0.88 : 1}) rotate(${
                tiltDeg * 0.45
              }deg)`,
              transition: dragging
                ? "transform 90ms ease-out"
                : "transform 360ms cubic-bezier(0.22, 1.4, 0.36, 1)",
            }}
            className="w-6 h-6 rounded-full bg-[#F6EFE6] border-[3px] border-[#E5A93C] shadow-[0_4px_14px_rgba(0,0,0,0.65)]"
          />
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Search Expand ("trigger expands into full search field")                */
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
  collapsedLabel = "Search",
  className = "",
}: SearchExpandInputProps) {
  const [expanded, setExpanded] = useState(Boolean(value));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (value) setExpanded(true);
  }, [value]);

  const openSearch = () => {
    setExpanded(true);
    window.setTimeout(() => inputRef.current?.focus(), 40);
  };

  return (
    <div
      className={`relative flex items-center overflow-hidden rounded-xl border transition-all duration-300 ease-[cubic-bezier(0.22,1.28,0.36,1)] ${
        expanded
          ? "w-full sm:w-72 border-[#E5A93C]/65 bg-[#19120D] shadow-[0_0_20px_-6px_rgba(229,169,60,0.4)]"
          : "w-28 border-[#36271C] bg-[#16100B] hover:border-[#E5A93C]/45 cursor-pointer"
      } ${className}`}
      onClick={() => {
        if (!expanded) openSearch();
      }}
    >
      {!expanded ? (
        <span className="w-full py-2 px-3 text-center text-xs font-bold text-[#E5A93C] select-none">
          {collapsedLabel}
        </span>
      ) : (
        <div className="flex items-center w-full">
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              if (!value.trim()) setExpanded(false);
            }}
            placeholder={placeholder}
            className="w-full bg-transparent px-3.5 py-2 text-xs text-[#F6EFE6] placeholder:text-[#8E7C69] focus:outline-none"
          />
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                inputRef.current?.focus();
              }}
              className="px-2.5 text-[11px] font-bold text-[#AB9884] hover:text-[#F6EFE6]"
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Button to Progress ("same button, three jobs")                          */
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
      setPct(12);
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
      }, 900);
      return () => window.clearTimeout(t);
    }
  }, [loading]);

  const active = loading || justDone;

  return (
    <MagneticButton
      type="button"
      disabled={disabled || loading}
      onClick={onClick}
      className={`relative overflow-hidden transition-all duration-300 ${
        active
          ? "bg-[#221912] border border-[#E5A93C]/50 text-[#F6EFE6]"
          : "gradient-btn-brand"
      } ${className}`}
    >
      {active && (
        <span
          aria-hidden
          style={{ width: `${pct}%` }}
          className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#CF6D28] via-[#E5A93C] to-[#F4BE52] transition-[width] duration-150 ease-out"
        />
      )}
      <span
        className={`relative z-10 font-bold ${
          active && pct > 45 ? "text-[#140D07]" : active ? "text-[#F6EFE6]" : ""
        }`}
      >
        {loading ? `${progressLabel} ${pct}%` : justDone ? doneLabel : idleLabel}
      </span>
    </MagneticButton>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. Hold to Confirm ("let go early, it drains back")                        */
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
  releasedLabel = "Released · Safe",
  confirmedLabel = "Confirmed",
  holdDurationMs = 900,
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
        }, 1200);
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
    window.setTimeout(() => setState("idle"), 1100);
  };

  const fillBg =
    variant === "danger"
      ? "bg-gradient-to-r from-[#A63528] to-[#D94E3E]"
      : "bg-gradient-to-r from-[#C87624] via-[#E5A93C] to-[#F2BE54]";

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={beginHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      className={`relative overflow-hidden select-none touch-none border transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
        variant === "danger"
          ? "border-[#D94E3E]/40 bg-[#231412] text-[#F7C5BE] hover:border-[#D94E3E]/80"
          : "border-[#E5A93C]/50 bg-[#211811] text-[#F6EFE6] hover:border-[#E5A93C]/85 hover:shadow-[0_10px_24px_-10px_rgba(229,169,60,0.45)]"
      } ${className}`}
    >
      <span
        aria-hidden
        style={{
          width: `${progress}%`,
          transition: state === "holding" ? "none" : "width 300ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className={`absolute inset-y-0 left-0 ${fillBg}`}
      />
      <span
        className={`relative z-10 font-medium tracking-wide ${
          variant === "amber" && progress > 55 ? "text-[#261709] font-semibold" : ""
        }`}
      >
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
/* 10. Liquid Bookmark Button ("fills, sloshes, settles")                     */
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
  idleText = "Save Q",
  className = "",
}: LiquidBookmarkButtonProps) {
  const [sloshing, setSloshing] = useState(false);

  const handleClick = () => {
    setSloshing(true);
    onToggle();
    window.setTimeout(() => setSloshing(false), 680);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`relative overflow-hidden px-3 py-1.5 rounded-xl border text-xs font-bold transition-all duration-300 ${
        active
          ? "border-[#E5A93C] text-[#140D07]"
          : "border-[#36271C] bg-[#18120D] text-[#B8A592] hover:border-[#E5A93C]/50 hover:text-[#F6EFE6]"
      } ${className}`}
    >
      <span
        aria-hidden
        style={{
          transform: active ? "translateY(0%)" : "translateY(115%)",
          transition: "transform 460ms cubic-bezier(0.22, 1.32, 0.36, 1)",
        }}
        className={`absolute inset-0 bg-gradient-to-t from-[#D48A24] via-[#E5A93C] to-[#F7CA63] ${
          sloshing ? "animate-liquid-slosh" : ""
        }`}
      />
      <span className="relative z-10">{active ? activeText : idleText}</span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Skeleton Handoff Card ("the shine leaves the real content behind")      */
/* -------------------------------------------------------------------------- */
export function SkeletonHandoff({ lines = 3 }: { lines?: number }) {
  return (
    <div className="espresso-card rounded-2xl p-5 space-y-3">
      <div className="h-4 w-1/3 rounded-lg skeleton-shimmer" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`h-3.5 rounded-lg skeleton-shimmer ${idx === lines - 1 ? "w-2/3" : "w-full"}`}
        />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8b. Velocity Tilt Interactive Card                                         */
/* -------------------------------------------------------------------------- */
export function VelocityTiltCard({
  children,
  className = "",
  perspective = 900,
  intensity = 1,
}: {
  children: React.ReactNode;
  className?: string;
  perspective?: number;
  intensity?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const lastX = useRef<number | null>(null);
  const touchActive = useRef(false);
  const decayTimer = useRef<number | null>(null);
  const rafPending = useRef<number | null>(null);
  const latestTilt = useRef({ rx: 0, ry: 0, skew: 0 });

  useEffect(() => {
    return () => {
      if (decayTimer.current) window.clearTimeout(decayTimer.current);
      if (rafPending.current) cancelAnimationFrame(rafPending.current);
    };
  }, []);

  const applyTransform = (transition: string) => {
    const el = ref.current;
    if (!el) return;
    const { rx, ry, skew } = latestTilt.current;
    el.style.transition = transition;
    el.style.transform = `perspective(${perspective}px) rotateX(${rx}deg) rotateY(${ry}deg) skewX(${skew}deg)`;
  };

  const updateTilt = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, (clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1)));
    const ny = Math.max(-1, Math.min(1, (clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1)));
    const dx = lastX.current !== null ? Math.max(-22, Math.min(22, clientX - lastX.current)) : 0;
    lastX.current = clientX;

    latestTilt.current = {
      rx: -ny * 4 * intensity,
      ry: nx * 5 * intensity,
      skew: dx * 0.14 * intensity,
    };

    if (!rafPending.current) {
      rafPending.current = requestAnimationFrame(() => {
        rafPending.current = null;
        applyTransform("transform 120ms ease-out");
      });
    }

    if (decayTimer.current) window.clearTimeout(decayTimer.current);
    decayTimer.current = window.setTimeout(() => {
      latestTilt.current = { ...latestTilt.current, skew: 0 };
      applyTransform("transform 180ms ease-out");
    }, 130);
  };

  const resetTilt = () => {
    lastX.current = null;
    touchActive.current = false;
    if (decayTimer.current) window.clearTimeout(decayTimer.current);
    if (rafPending.current) {
      cancelAnimationFrame(rafPending.current);
      rafPending.current = null;
    }
    latestTilt.current = { rx: 0, ry: 0, skew: 0 };
    applyTransform("transform 480ms cubic-bezier(0.22, 1.32, 0.36, 1)");
  };

  return (
    <div
      ref={ref}
      onMouseMove={(e) => updateTilt(e.clientX, e.clientY)}
      onMouseLeave={resetTilt}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse") {
          touchActive.current = true;
          updateTilt(e.clientX, e.clientY);
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" && touchActive.current) {
          updateTilt(e.clientX, e.clientY);
        }
      }}
      onPointerUp={resetTilt}
      onPointerCancel={resetTilt}
      style={{
        touchAction: "pan-y",
        willChange: "transform",
      }}
      className={className}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Smooth Top Route Transition Bar across Next.js page changes                */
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
      setWidthPct(22);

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
    }, 260);
  }, [pathname]);

  if (!visible) return null;

  return (
    <div
      aria-hidden
      className="fixed top-0 left-0 right-0 z-[100] h-[3px] pointer-events-none bg-transparent"
    >
      <div
        style={{ width: `${widthPct}%` }}
        className="h-full bg-gradient-to-r from-[#CF6D28] via-[#E5A93C] to-[#F7CA63] shadow-[0_0_14px_rgba(244,190,82,0.85)] transition-[width] duration-200 ease-out"
      />
    </div>
  );
}
