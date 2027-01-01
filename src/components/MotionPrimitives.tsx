"use client";

import React, { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  const rectRef = useRef<DOMRect | null>(null);

  const handleEnter = () => {
    if (ref.current) rectRef.current = ref.current.getBoundingClientRect();
  };

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = ref.current;
    const labelEl = labelRef.current;
    if (el) {
      const rect = rectRef.current ?? el.getBoundingClientRect();
      rectRef.current = rect;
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
    rectRef.current = null;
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
      onMouseEnter={handleEnter}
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
  const rectRef = useRef<DOMRect | null>(null);

  const handleEnter = () => {
    if (ref.current) rectRef.current = ref.current.getBoundingClientRect();
  };

  const handleMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const el = ref.current;
    const labelEl = labelRef.current;
    if (!el) return;
    const rect = rectRef.current ?? el.getBoundingClientRect();
    rectRef.current = rect;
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
    rectRef.current = null;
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
      onMouseEnter={handleEnter}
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

// Preserves previous pill edges across route changes so the navbar pill
// glides smoothly on the GPU compositor from the previous active tab to the new one.
const persistentPillBoxes = new Map<string, { left: number; width: number }>();

interface TabPillGlideProps {
  items: GlideTabItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  persistenceKey?: string;
  magneticStrength?: number;
  compact?: boolean;
  fullWidth?: boolean;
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
  fullWidth = false,
  className = "",
  pillClassName = "",
}: TabPillGlideProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const pillAnimRef = useRef<Animation | null>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const prevBoxRef = useRef<{ left: number; width: number } | null>(
    persistenceKey ? persistentPillBoxes.get(persistenceKey) ?? null : null
  );

  useEffect(() => {
    setPendingId(null);
  }, [activeId]);

  const effectiveActiveId = pendingId ?? activeId;
  const activeIdRef = useRef(effectiveActiveId);
  activeIdRef.current = effectiveActiveId;

  // Stable primitive key so inline `.map(...)` arrays in parents never cancel an active glide
  const itemsKey = items.map((i) => `${i.id}:${i.label}`).join("|");

  // Keep pill snapped accurately if container resizes (without triggering a glide)
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const pill = pillRef.current;
      const activeEl = itemRefs.current[activeIdRef.current];
      if (!pill || !activeEl || activeEl.offsetWidth === 0) return;
      if (pillAnimRef.current && pillAnimRef.current.playState === "running") return;
      const box = { left: activeEl.offsetLeft, width: activeEl.offsetWidth };
      prevBoxRef.current = box;
      if (persistenceKey) persistentPillBoxes.set(persistenceKey, box);
      pill.style.left = `${box.left}px`;
      pill.style.width = `${box.width}px`;
      pill.style.transform = "translate3d(0px, 0, 0) scaleX(1)";
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [persistenceKey]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    const activeEl = itemRefs.current[effectiveActiveId];
    if (!container || !pill) return;

    if (!activeEl) {
      pillAnimRef.current?.cancel();
      pillAnimRef.current = null;
      pill.style.opacity = "0";
      return;
    }

    const cw = container.clientWidth;
    if (cw === 0 || activeEl.offsetWidth === 0) return;

    const targetLeft = activeEl.offsetLeft;
    const targetWidth = activeEl.offsetWidth;
    const finalBox = { left: targetLeft, width: targetWidth };

    // Capture live mid-flight visual position BEFORE cancelling active animation
    let liveStart: { left: number; width: number } | null = null;
    if (pillAnimRef.current && pillAnimRef.current.playState === "running") {
      const cRect = container.getBoundingClientRect();
      const pRect = pill.getBoundingClientRect();
      if (pRect.width > 0) {
        liveStart = { left: pRect.left - cRect.left, width: pRect.width };
      }
    }

    const prev = liveStart ?? prevBoxRef.current;
    pillAnimRef.current?.cancel();
    pillAnimRef.current = null;

    if (!prev) {
      prevBoxRef.current = finalBox;
      if (persistenceKey) persistentPillBoxes.set(persistenceKey, finalBox);
      pill.style.left = `${targetLeft}px`;
      pill.style.width = `${targetWidth}px`;
      pill.style.transform = "translate3d(0px, 0, 0) scaleX(1)";
      pill.style.opacity = "1";
      return;
    }

    if (
      !liveStart &&
      Math.abs(prev.left - targetLeft) < 0.75 &&
      Math.abs(prev.width - targetWidth) < 0.75
    ) {
      pill.style.left = `${targetLeft}px`;
      pill.style.width = `${targetWidth}px`;
      pill.style.transform = "translate3d(0px, 0, 0) scaleX(1)";
      pill.style.opacity = "1";
      return;
    }

    // Place pill statically at destination; animate 100% on GPU compositor via transform only
    pill.style.left = `${targetLeft}px`;
    pill.style.width = `${targetWidth}px`;
    pill.style.opacity = "1";

    prevBoxRef.current = finalBox;
    if (persistenceKey) persistentPillBoxes.set(persistenceKey, finalBox);

    const startLeft = prev.left;
    const startRight = prev.left + prev.width;
    const targetRight = targetLeft + targetWidth;
    const movingRight = targetLeft >= startLeft;

    const tx0 = startLeft - targetLeft;
    const sx0 = Math.max(0.25, prev.width / targetWidth);

    // Front edge leads ahead while back edge trails cleanly so liquid stretch is clearly visible
    const stretchLeft = movingRight
      ? startLeft + (targetLeft - startLeft) * 0.18
      : startLeft + (targetLeft - startLeft) * 0.92;
    const stretchRight = movingRight
      ? startRight + (targetRight - startRight) * 0.92
      : startRight + (targetRight - startRight) * 0.18;
    const txStretch = stretchLeft - targetLeft;
    const sxStretch = Math.max(0.25, (stretchRight - stretchLeft) / targetWidth);

    const catchLeft = movingRight
      ? startLeft + (targetLeft - startLeft) * 0.68
      : targetLeft;
    const catchRight = movingRight
      ? targetRight
      : startRight + (targetRight - startRight) * 0.68;
    const txCatch = catchLeft - targetLeft;
    const sxCatch = Math.max(0.25, (catchRight - catchLeft) / targetWidth);

    if (typeof pill.animate === "function") {
      const anim = pill.animate(
        [
          {
            transform: `translate3d(${tx0}px, 0, 0) scaleX(${sx0}) scaleY(1)`,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
          {
            offset: 0.32,
            transform: `translate3d(${txStretch}px, 0, 0) scaleX(${sxStretch}) scaleY(0.95)`,
            easing: "cubic-bezier(0.25, 0.85, 0.35, 1)",
          },
          {
            offset: 0.64,
            transform: `translate3d(${txCatch}px, 0, 0) scaleX(${sxCatch}) scaleY(0.985)`,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
          {
            transform: "translate3d(0px, 0, 0) scaleX(1) scaleY(1)",
          },
        ],
        {
          duration: 780,
          easing: "linear",
          fill: "both",
        }
      );
      pillAnimRef.current = anim;
      anim.onfinish = () => {
        if (pillAnimRef.current === anim) {
          pillAnimRef.current = null;
          pill.style.transform = "translate3d(0px, 0, 0) scaleX(1) scaleY(1)";
        }
      };
    } else {
      pill.style.transform = "translate3d(0px, 0, 0) scaleX(1) scaleY(1)";
    }
  }, [effectiveActiveId, itemsKey, persistenceKey]);

  const itemRectsRef = useRef<Record<string, DOMRect | null>>({});

  const handleItemEnter = (id: string) => {
    const el = itemRefs.current[id];
    if (el) itemRectsRef.current[id] = el.getBoundingClientRect();
  };

  const handleItemMove = (id: string, e: React.MouseEvent<HTMLElement>) => {
    const el = itemRefs.current[id];
    if (!el) return;
    const rect = itemRectsRef.current[id] ?? el.getBoundingClientRect();
    itemRectsRef.current[id] = rect;
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
    const dx = Math.max(-1, Math.min(1, relX)) * (magneticStrength * 0.55);
    const dy = Math.max(-1, Math.min(1, relY)) * (magneticStrength * 0.4);

    // Move inner label smoothly while keeping outer slot aligned cleanly with the GPU pill
    const labelEl = el.firstElementChild as HTMLElement | null;
    if (labelEl) {
      labelEl.style.transition = "transform 130ms ease-out";
      labelEl.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
  };

  const handleItemLeave = (id: string) => {
    itemRectsRef.current[id] = null;
    const el = itemRefs.current[id];
    if (!el) return;
    const labelEl = el.firstElementChild as HTMLElement | null;
    if (labelEl) {
      labelEl.style.transition = "transform 440ms cubic-bezier(0.22, 1.32, 0.36, 1)";
      labelEl.style.transform = "translate3d(0px, 0px, 0)";
    }
  };

  return (
    <div
      ref={containerRef}
      style={{ isolation: "isolate", contain: "layout style" }}
      className={`relative ${
        fullWidth ? "flex w-full gap-2 p-1.5" : "inline-flex items-center gap-1 p-1"
      } rounded-2xl bg-[#16100B] border border-[#36271C] ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden
        style={{
          left: "4px",
          width: "0px",
          transformOrigin: "left center",
          willChange: "transform, opacity",
        }}
        className={`opacity-0 absolute left-0 ${
          fullWidth ? "top-1.5 bottom-1.5" : "top-1 bottom-1"
        } rounded-xl bg-gradient-to-r from-[#F2BE54] to-[#E0982E] shadow-sm pointer-events-none ${pillClassName}`}
      />
      {items.map((item) => {
        const isActive = item.id === effectiveActiveId;
        const innerClass = `relative z-10 ${fullWidth ? "flex-1 " : ""}${
          compact
            ? "px-2.5 py-1.5 rounded-lg text-xs"
            : "px-4 py-2 rounded-xl text-xs sm:text-sm"
        } font-semibold whitespace-nowrap inline-flex items-center justify-center transition-colors duration-700 ${
          isActive ? "text-[#261709]" : "text-[#B8A592] hover:text-[#F6EFE6]"
        }`;

        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              prefetch={true}
              ref={(el) => {
                itemRefs.current[item.id] = el;
              }}
              onClick={() => setPendingId(item.id)}
              onMouseEnter={() => handleItemEnter(item.id)}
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
            onMouseEnter={() => handleItemEnter(item.id)}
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
  const draggingRef = useRef(false);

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
    <div className="pt-6 pb-1 select-none">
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
          if (e.pointerType === "mouse" && e.button !== 0) return;
          try {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {}
          draggingRef.current = true;
          setDragging(true);
          lastClientX.current = e.clientX;
          lastTime.current = performance.now();
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
          setDragging(false);
          setTiltDeg(0);
          lastClientX.current = null;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
          setDragging(false);
          setTiltDeg(0);
          lastClientX.current = null;
        }}
        onContextMenu={(e) => e.preventDefault()}
        style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", touchAction: "none" }}
        className="relative py-3.5 cursor-pointer touch-none"
      >
        <div className="relative h-3.5 rounded-full bg-[#2A1F16] border border-[#3E2D20]">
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
  expandedWidthClass?: string;
  onExpandChange?: (expanded: boolean) => void;
  className?: string;
}

export function SearchExpandInput({
  value,
  onChange,
  placeholder = "Search...",
  collapsedLabel = "Search",
  expandedWidthClass = "w-full sm:w-64",
  onExpandChange,
  className = "",
}: SearchExpandInputProps) {
  const [expanded, setExpanded] = useState(Boolean(value));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (value) {
      setExpanded(true);
      onExpandChange?.(true);
    }
  }, [value, onExpandChange]);

  const openSearch = () => {
    setExpanded(true);
    onExpandChange?.(true);
    window.setTimeout(() => inputRef.current?.focus(), 40);
  };

  const closeIfEmpty = () => {
    if (!value.trim()) {
      setExpanded(false);
      onExpandChange?.(false);
    }
  };

  return (
    <div
      className={`relative flex items-center max-w-full min-w-0 overflow-hidden rounded-xl border transition-all duration-300 ease-[cubic-bezier(0.22,1.28,0.36,1)] ${
        expanded
          ? `${expandedWidthClass} border-[#E5A93C]/65 bg-[#19120D] shadow-[0_0_20px_-6px_rgba(229,169,60,0.4)]`
          : "w-28 border-[#36271C] bg-[#16100B] hover:border-[#E5A93C]/45 cursor-pointer"
      } ${className}`}
      onClick={() => {
        if (!expanded) openSearch();
      }}
    >
      {!expanded ? (
        <span className="w-full py-2 px-3 text-center text-xs font-bold text-[#E5A93C] whitespace-nowrap truncate select-none">
          {collapsedLabel}
        </span>
      ) : (
        <div className="flex items-center w-full min-w-0">
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={closeIfEmpty}
            placeholder={placeholder}
            className="w-full min-w-0 bg-transparent px-3.5 py-2 text-xs text-[#F6EFE6] placeholder:text-[#8E7C69] focus:outline-none"
          />
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                inputRef.current?.focus();
              }}
              className="px-2.5 shrink-0 text-[11px] font-bold text-[#AB9884] hover:text-[#F6EFE6]"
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
/* 5. Origin-Aware Menu Dropdown ("grows from your click")                    */
/* -------------------------------------------------------------------------- */
export interface OriginSelectOption {
  value: string;
  label: string;
}

interface OriginSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: OriginSelectOption[];
  placeholder?: string;
  title?: string;
  className?: string;
  menuAlign?: "left" | "right";
}

export function OriginSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  title,
  className = "",
  menuAlign = "left",
}: OriginSelectProps) {
  const [open, setOpen] = useState(false);
  const [originPct, setOriginPct] = useState(50);
  const wrapRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(12, Math.min(88, ((e.clientX - rect.left) / (rect.width || 1)) * 100));
    if (!Number.isNaN(pct)) setOriginPct(Math.round(pct));
    setOpen((v) => !v);
  };

  return (
    <div ref={wrapRef} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleToggle}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all duration-200 ${
          open
            ? "border-[#E5A93C] bg-[#1C140E] text-[#F6EFE6] shadow-[0_0_18px_-6px_rgba(229,169,60,0.45)]"
            : "border-[#36271C] bg-[#140E0A] text-[#F6EFE6] hover:border-[#E5A93C]/55"
        }`}
      >
        <span className="truncate text-left">{selected?.label ?? placeholder}</span>
        <span
          aria-hidden
          style={{
            transform: open ? "rotate(-135deg) translateY(-1px)" : "rotate(45deg) translateY(-1px)",
          }}
          className="shrink-0 inline-block w-2 h-2 border-r-[1.5px] border-b-[1.5px] border-[#E5A93C] transition-transform duration-200"
        />
      </button>

      {open && (
        <div
          role="listbox"
          style={{ transformOrigin: `${originPct}% top` }}
          className={`animate-origin-pop absolute top-full mt-1.5 z-50 min-w-full w-max max-w-[260px] max-h-60 overflow-y-auto rounded-2xl border border-[#3E2D20] bg-[#17110C] p-1.5 shadow-[0_20px_48px_-12px_rgba(0,0,0,0.9)] ${
            menuAlign === "right" ? "right-0" : "left-0"
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs text-left transition-colors ${
                  active
                    ? "bg-[#E5A93C]/20 text-[#F4BE52] font-bold"
                    : "text-[#D7C7B5] font-medium hover:bg-[#241B14] hover:text-[#F6EFE6]"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F2BE54] shrink-0" />
                )}
              </button>
            );
          })}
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
  const holdingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);

  const stopTimer = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => () => stopTimer(), []);

  const beginHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
      pointerIdRef.current = e.pointerId;
    } catch {}
    stopTimer();
    holdingRef.current = true;
    setState("holding");
    startRef.current = performance.now();

    const tick = (now: number) => {
      if (!holdingRef.current) return;
      const pct = Math.min(100, ((now - startRef.current) / holdDurationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        holdingRef.current = false;
        pointerIdRef.current = null;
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

  const cancelHold = (e?: React.PointerEvent<HTMLButtonElement>) => {
    if (!holdingRef.current) return;
    if (
      e?.type === "pointerleave" &&
      pointerIdRef.current !== null &&
      e.currentTarget.hasPointerCapture?.(pointerIdRef.current)
    ) {
      return;
    }
    holdingRef.current = false;
    pointerIdRef.current = null;
    stopTimer();
    setProgress(0);
    setState("released");
    window.setTimeout(() => setState("idle"), 1100);
  };

  const fillBg =
    variant === "danger"
      ? "bg-gradient-to-r from-[#A63528] to-[#D94E3E]"
      : "bg-gradient-to-r from-[#C87624] via-[#E5A93C] to-[#F2BE54]";

  const currentLabel =
    state === "holding"
      ? holdingLabel
      : state === "released"
      ? releasedLabel
      : state === "confirmed"
      ? confirmedLabel
      : idleLabel;

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={beginHold}
      onPointerUp={(e) => cancelHold(e)}
      onPointerLeave={(e) => cancelHold(e)}
      onPointerCancel={(e) => cancelHold(e)}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        WebkitTouchCallout: "none",
        WebkitUserSelect: "none",
        touchAction: "none",
      }}
      className={`relative inline-flex items-center justify-center overflow-hidden select-none touch-none border transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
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
      <span className="relative z-10 inline-grid place-items-center whitespace-nowrap font-semibold tracking-wide">
        <span aria-hidden className="invisible pointer-events-none col-start-1 row-start-1">
          {idleLabel}
        </span>
        <span aria-hidden className="invisible pointer-events-none col-start-1 row-start-1">
          {holdingLabel}
        </span>
        <span aria-hidden className="invisible pointer-events-none col-start-1 row-start-1">
          {releasedLabel}
        </span>
        <span aria-hidden className="invisible pointer-events-none col-start-1 row-start-1">
          {confirmedLabel}
        </span>
        <span
          className={`col-start-1 row-start-1 transition-colors duration-150 ${
            variant === "amber" && progress > 55 ? "text-[#261709]" : ""
          }`}
        >
          {currentLabel}
        </span>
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
/* 2. Skeleton Handoff Card & Hook (0.1s smooth tab / route handoff)          */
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

export function PortalSkeletonLayout({
  label,
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <div className="space-y-5 py-1 animate-handoff-enter" role="status" aria-live="polite">
      {!compact && (
        <div className="espresso-card rounded-3xl p-6 sm:p-8 space-y-4">
          {label ? (
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E5A93C]">
              <span className="h-2 w-2 rounded-full bg-[#E5A93C] animate-pulse" />
              <span>{label}</span>
            </div>
          ) : (
            <div className="h-3.5 w-36 rounded-lg skeleton-shimmer" />
          )}
          <div className="h-7 w-2/3 max-w-md rounded-xl skeleton-shimmer" />
          <div className="h-4 w-full max-w-xl rounded-lg skeleton-shimmer" />
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SkeletonHandoff lines={3} />
        <SkeletonHandoff lines={3} />
        <SkeletonHandoff lines={3} />
      </div>
      {!compact && (
        <div className="espresso-card rounded-3xl p-6 space-y-3">
          <div className="h-5 w-48 rounded-lg skeleton-shimmer" />
          <div className="h-4 w-full rounded-lg skeleton-shimmer" />
          <div className="h-4 w-5/6 rounded-lg skeleton-shimmer" />
        </div>
      )}
    </div>
  );
}

/**
 * Triggers a 1000ms (1s) skeleton handoff on tab switch so TabPillGlide slides cleanly
 * while avoiding main-thread contention from synchronous heavy panel mounts.
 */
export function useTabHandoff<T>(initialTab: T, durationMs = 1000) {
  const [tab, setTab] = useState<T>(initialTab);
  const [handingOff, setHandingOff] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const switchTab = useCallback(
    (nextTab: T) => {
      setTab((prev) => {
        if (prev === nextTab) return prev;
        if (timerRef.current) window.clearTimeout(timerRef.current);
        setHandingOff(true);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          startTransition(() => {
            setHandingOff(false);
          });
        }, durationMs);
        return nextTab;
      });
    },
    [durationMs]
  );

  return [tab, handingOff, switchTab] as const;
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
  const rectRef = useRef<DOMRect | null>(null);
  const touchActive = useRef(false);
  const rafPending = useRef<number | null>(null);
  const latestTilt = useRef({ rx: 0, ry: 0 });

  useEffect(() => {
    return () => {
      if (rafPending.current) cancelAnimationFrame(rafPending.current);
    };
  }, []);

  const applyTransform = (transition: string) => {
    const el = ref.current;
    if (!el) return;
    const { rx, ry } = latestTilt.current;
    el.style.transition = transition;
    el.style.transform = `perspective(${perspective}px) rotateX(${rx}deg) rotateY(${ry}deg)`;
  };

  const updateTilt = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = rectRef.current ?? el.getBoundingClientRect();
    rectRef.current = rect;
    const nx = Math.max(-1, Math.min(1, (clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1)));
    const ny = Math.max(-1, Math.min(1, (clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1)));

    latestTilt.current = {
      rx: -ny * 3.5 * intensity,
      ry: nx * 4.5 * intensity,
    };

    if (!rafPending.current) {
      rafPending.current = requestAnimationFrame(() => {
        rafPending.current = null;
        applyTransform("transform 110ms ease-out");
      });
    }
  };

  const resetTilt = () => {
    rectRef.current = null;
    touchActive.current = false;
    if (rafPending.current) {
      cancelAnimationFrame(rafPending.current);
      rafPending.current = null;
    }
    latestTilt.current = { rx: 0, ry: 0 };
    applyTransform("transform 360ms cubic-bezier(0.22, 1.32, 0.36, 1)");
  };

  return (
    <div
      ref={ref}
      onMouseEnter={() => {
        if (ref.current) rectRef.current = ref.current.getBoundingClientRect();
      }}
      onMouseMove={(e) => updateTilt(e.clientX, e.clientY)}
      onMouseLeave={resetTilt}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse") {
          if (ref.current) rectRef.current = ref.current.getBoundingClientRect();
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
  const [phase, setPhase] = useState<"idle" | "progress" | "complete">("idle");
  const hideRef = useRef<number | null>(null);
  const startPathRef = useRef(pathname);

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
      startPathRef.current = pathname;
      setPhase("progress");
      hideRef.current = window.setTimeout(() => {
        setPhase("idle");
      }, 6000);
    };

    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("click", onDocClick);
      if (hideRef.current) window.clearTimeout(hideRef.current);
    };
  }, [pathname]);

  useEffect(() => {
    if (phase === "idle" || pathname === startPathRef.current) return;
    if (hideRef.current) window.clearTimeout(hideRef.current);
    setPhase("complete");
    hideRef.current = window.setTimeout(() => {
      setPhase("idle");
    }, 240);
  }, [pathname, phase]);

  if (phase === "idle") return null;

  return (
    <div
      aria-hidden
      className="fixed top-0 left-0 right-0 z-[100] h-[3px] pointer-events-none bg-transparent overflow-hidden"
    >
      <div
        style={{
          transformOrigin: "left center",
          transform: phase === "complete" ? "scaleX(1)" : "scaleX(0.84)",
          transition:
            phase === "complete"
              ? "transform 200ms ease-out"
              : "transform 900ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="h-full w-full bg-gradient-to-r from-[#CF6D28] via-[#E5A93C] to-[#F7CA63] shadow-[0_0_12px_rgba(244,190,82,0.75)]"
      />
    </div>
  );
}
