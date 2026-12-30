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
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  style,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0, pressed: false });

  const computeOffset = (clientX: number, clientY: number, pressed: boolean) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
    const relY = (clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
    setOffset({
      x: Math.max(-1, Math.min(1, relX)) * strength,
      y: Math.max(-1, Math.min(1, relY)) * (strength * 0.65),
      pressed,
    });
  };

  const resetOffset = () => setOffset({ x: 0, y: 0, pressed: false });

  return (
    <button
      ref={ref}
      onMouseMove={(e) => {
        computeOffset(e.clientX, e.clientY, offset.pressed);
        onMouseMove?.(e);
      }}
      onMouseLeave={(e) => {
        resetOffset();
        onMouseLeave?.(e);
      }}
      onPointerDown={(e) => {
        computeOffset(e.clientX, e.clientY, true);
        onPointerDown?.(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" && offset.pressed) {
          computeOffset(e.clientX, e.clientY, true);
        }
        onPointerMove?.(e);
      }}
      onPointerUp={(e) => {
        resetOffset();
        onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        resetOffset();
        onPointerCancel?.(e);
      }}
      style={{
        ...style,
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${
          offset.pressed ? 0.96 : 1
        })`,
        transition:
          offset.x === 0 && offset.y === 0 && !offset.pressed
            ? "transform 420ms cubic-bezier(0.22, 1.32, 0.36, 1)"
            : "transform 110ms ease-out",
      }}
      className={className}
      {...rest}
    >
      <span
        className="inline-flex items-center justify-center gap-2 pointer-events-none"
        style={{
          transform: `translate3d(${offset.x * 0.38}px, ${offset.y * 0.38}px, 0)`,
          transition:
            offset.x === 0 && offset.y === 0 && !offset.pressed
              ? "transform 460ms cubic-bezier(0.22, 1.32, 0.36, 1)"
              : "transform 110ms ease-out",
        }}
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
  const [offset, setOffset] = useState({ x: 0, y: 0, pressed: false });

  const computeOffset = (clientX: number, clientY: number, pressed: boolean) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
    const relY = (clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
    setOffset({
      x: Math.max(-1, Math.min(1, relX)) * strength,
      y: Math.max(-1, Math.min(1, relY)) * (strength * 0.65),
      pressed,
    });
  };

  const resetOffset = () => setOffset({ x: 0, y: 0, pressed: false });

  return (
    <Link
      ref={ref}
      href={href}
      title={title}
      onMouseMove={(e) => computeOffset(e.clientX, e.clientY, offset.pressed)}
      onMouseLeave={resetOffset}
      onPointerDown={(e) => computeOffset(e.clientX, e.clientY, true)}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" && offset.pressed) {
          computeOffset(e.clientX, e.clientY, true);
        }
      }}
      onPointerUp={resetOffset}
      onPointerCancel={resetOffset}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${
          offset.pressed ? 0.96 : 1
        })`,
        transition:
          offset.x === 0 && offset.y === 0 && !offset.pressed
            ? "transform 420ms cubic-bezier(0.22, 1.32, 0.36, 1)"
            : "transform 110ms ease-out",
      }}
      className={className}
    >
      <span
        className="inline-flex items-center justify-center gap-2 pointer-events-none"
        style={{
          transform: `translate3d(${offset.x * 0.4}px, ${offset.y * 0.4}px, 0)`,
          transition:
            offset.x === 0 && offset.y === 0 && !offset.pressed
              ? "transform 460ms cubic-bezier(0.22, 1.32, 0.36, 1)"
              : "transform 110ms ease-out",
        }}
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
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const prevBoxRef = useRef<{ left: number; width: number } | null>(
    persistenceKey ? persistentPillBoxes.get(persistenceKey) ?? null : null
  );
  const [hoverOffsets, setHoverOffsets] = useState<Record<string, { x: number; y: number }>>({});

  const [pillStyle, setPillStyle] = useState<{
    left: number;
    width: number;
    transition: string;
    opacity: number;
  }>(() => {
    const cached = persistenceKey ? persistentPillBoxes.get(persistenceKey) : undefined;
    if (cached) {
      return {
        left: cached.left,
        width: cached.width,
        transition: "none",
        opacity: 1,
      };
    }
    return {
      left: 0,
      width: 0,
      transition: "none",
      opacity: 0,
    };
  });

  useLayoutEffect(() => {
    const scrollWrap = scrollWrapRef.current;
    const container = containerRef.current;
    const activeEl = itemRefs.current[activeId];
    if (!container || !activeEl) {
      setPillStyle((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
      return;
    }

    const measure = () => {
      const cRect = container.getBoundingClientRect();
      const aRect = activeEl.getBoundingClientRect();
      if (aRect.width === 0 || cRect.width === 0) return null;
      return {
        left: aRect.left - cRect.left,
        width: aRect.width,
      };
    };

    const measured = measure();
    if (!measured) return;

    const { left: targetLeft, width: targetWidth } = measured;

    // Keep active tab centered horizontally when bar overflows on narrow phones
    if (scrollWrap && scrollWrap.scrollWidth > scrollWrap.clientWidth + 2) {
      const idealScroll = Math.max(
        0,
        targetLeft - scrollWrap.clientWidth / 2 + targetWidth / 2
      );
      if (Math.abs(scrollWrap.scrollLeft - idealScroll) > 12) {
        scrollWrap.scrollTo({ left: idealScroll, behavior: "smooth" });
      }
    }

    const prev = prevBoxRef.current;
    if (!prev) {
      const nextBox = { left: targetLeft, width: targetWidth };
      prevBoxRef.current = nextBox;
      if (persistenceKey) persistentPillBoxes.set(persistenceKey, nextBox);
      setPillStyle({
        left: targetLeft,
        width: targetWidth,
        transition: "none",
        opacity: 1,
      });
      return;
    }

    if (Math.abs(prev.left - targetLeft) < 1 && Math.abs(prev.width - targetWidth) < 1) {
      setPillStyle({
        left: targetLeft,
        width: targetWidth,
        transition: "none",
        opacity: 1,
      });
      return;
    }

    const finalBox = { left: targetLeft, width: targetWidth };
    const movingRight = targetLeft > prev.left;
    const stretchWidth = movingRight
      ? Math.max(targetWidth, targetLeft + targetWidth - prev.left)
      : Math.max(targetWidth, prev.left + prev.width - targetLeft);
    const stretchLeft = movingRight ? prev.left : targetLeft;

    prevBoxRef.current = finalBox;
    if (persistenceKey) persistentPillBoxes.set(persistenceKey, finalBox);

    // Phase 1: front edge glides forward smoothly
    setPillStyle({
      left: stretchLeft,
      width: stretchWidth,
      transition:
        "transform 340ms cubic-bezier(0.16, 1, 0.3, 1), width 340ms cubic-bezier(0.16, 1, 0.3, 1), opacity 220ms ease",
      opacity: 1,
    });

    // Phase 2: trailing edge catches up cleanly at a relaxed pace
    const t = window.setTimeout(() => {
      setPillStyle({
        left: targetLeft,
        width: targetWidth,
        transition:
          "transform 500ms cubic-bezier(0.22, 1.16, 0.36, 1), width 500ms cubic-bezier(0.22, 1.16, 0.36, 1), opacity 220ms ease",
        opacity: 1,
      });
    }, 175);

    return () => window.clearTimeout(t);
  }, [activeId, items, persistenceKey]);

  // Re-align pill cleanly if phone/tablet rotates or breakpoint width changes
  useEffect(() => {
    const scrollWrap = scrollWrapRef.current;
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const activeEl = itemRefs.current[activeId];
      if (!activeEl) return;
      const cRect = container.getBoundingClientRect();
      const aRect = activeEl.getBoundingClientRect();
      if (aRect.width === 0 || cRect.width === 0) return;
      const nextBox = {
        left: aRect.left - cRect.left,
        width: aRect.width,
      };
      prevBoxRef.current = nextBox;
      if (persistenceKey) persistentPillBoxes.set(persistenceKey, nextBox);
      setPillStyle({
        left: nextBox.left,
        width: nextBox.width,
        transition: "none",
        opacity: 1,
      });
    });
    observer.observe(container);
    if (scrollWrap) observer.observe(scrollWrap);
    return () => observer.disconnect();
  }, [activeId, persistenceKey]);

  const handleItemMove = (id: string, clientX: number, clientY: number) => {
    const el = itemRefs.current[id];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
    const relY = (clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
    setHoverOffsets((prev) => ({
      ...prev,
      [id]: {
        x: Math.max(-1, Math.min(1, relX)) * magneticStrength,
        y: Math.max(-1, Math.min(1, relY)) * (magneticStrength * 0.65),
      },
    }));
  };

  const handleItemLeave = (id: string) => {
    setHoverOffsets((prev) => {
      if (!prev[id] || (prev[id].x === 0 && prev[id].y === 0)) return prev;
      return { ...prev, [id]: { x: 0, y: 0 } };
    });
  };

  return (
    <div
      ref={scrollWrapRef}
      className={`inline-flex max-w-full overflow-x-auto no-scrollbar rounded-2xl bg-[#16100B] border border-[#36271C] ${className}`}
    >
      <div ref={containerRef} className="relative inline-flex items-center p-1">
        <span
          aria-hidden
          style={{
            transform: `translate3d(${pillStyle.left}px, 0, 0)`,
            width: `${pillStyle.width}px`,
            opacity: pillStyle.opacity,
            transition: pillStyle.transition,
          }}
          className={`absolute top-1 bottom-1 left-0 rounded-xl bg-gradient-to-r from-[#F2BE54] to-[#E0982E] shadow-[0_6px_18px_-4px_rgba(229,169,60,0.5)] pointer-events-none ${pillClassName}`}
        />
      {items.map((item) => {
        const isActive = item.id === activeId;
        const off = hoverOffsets[item.id] ?? { x: 0, y: 0 };
        const isIdle = off.x === 0 && off.y === 0;
        const innerClass = `relative z-10 shrink-0 ${
          compact
            ? "px-2.5 py-1.5 rounded-lg text-xs"
            : "px-3.5 py-2 rounded-xl text-xs sm:text-sm"
        } font-semibold whitespace-nowrap inline-flex items-center justify-center ${
          isActive ? "text-[#261709]" : "text-[#B8A592] hover:text-[#F6EFE6]"
        }`;

        const buttonStyle: React.CSSProperties = {
          transform: `translate3d(${off.x}px, ${off.y}px, 0)`,
          transition: isIdle
            ? "transform 420ms cubic-bezier(0.22, 1.32, 0.36, 1), color 340ms ease"
            : "transform 110ms ease-out, color 340ms ease",
        };

        const labelStyle: React.CSSProperties = {
          transform: `translate3d(${off.x * 0.42}px, ${off.y * 0.42}px, 0)`,
          transition: isIdle
            ? "transform 460ms cubic-bezier(0.22, 1.32, 0.36, 1)"
            : "transform 110ms ease-out",
        };

        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              ref={(el) => {
                itemRefs.current[item.id] = el;
              }}
              onMouseMove={(e) => handleItemMove(item.id, e.clientX, e.clientY)}
              onMouseLeave={() => handleItemLeave(item.id)}
              onPointerDown={(e) => handleItemMove(item.id, e.clientX, e.clientY)}
              onPointerUp={() => handleItemLeave(item.id)}
              onPointerCancel={() => handleItemLeave(item.id)}
              style={buttonStyle}
              className={innerClass}
            >
              <span style={labelStyle} className="pointer-events-none">
                {item.label}
              </span>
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
            onMouseMove={(e) => handleItemMove(item.id, e.clientX, e.clientY)}
            onMouseLeave={() => handleItemLeave(item.id)}
            onPointerDown={(e) => handleItemMove(item.id, e.clientX, e.clientY)}
            onPointerUp={() => handleItemLeave(item.id)}
            onPointerCancel={() => handleItemLeave(item.id)}
            onClick={() => onSelect?.(item.id)}
            style={buttonStyle}
            className={innerClass}
          >
            <span style={labelStyle} className="pointer-events-none">
              {item.label}
            </span>
          </button>
        );
      })}
      </div>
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
        transform: state === "holding" ? "scale(0.98)" : "scale(1)",
      }}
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
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, skew: 0 });

  useEffect(() => {
    return () => {
      if (decayTimer.current) window.clearTimeout(decayTimer.current);
    };
  }, []);

  const updateTilt = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, (clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1)));
    const ny = Math.max(-1, Math.min(1, (clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1)));
    const dx = lastX.current !== null ? Math.max(-22, Math.min(22, clientX - lastX.current)) : 0;
    lastX.current = clientX;

    setTilt({
      rx: -ny * 4 * intensity,
      ry: nx * 5 * intensity,
      skew: dx * 0.14 * intensity,
    });

    if (decayTimer.current) window.clearTimeout(decayTimer.current);
    decayTimer.current = window.setTimeout(() => {
      setTilt((prev) => ({ ...prev, skew: 0 }));
    }, 130);
  };

  const resetTilt = () => {
    lastX.current = null;
    touchActive.current = false;
    if (decayTimer.current) window.clearTimeout(decayTimer.current);
    setTilt({ rx: 0, ry: 0, skew: 0 });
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
        transform: `perspective(${perspective}px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) skewX(${tilt.skew}deg)`,
        transition:
          tilt.rx === 0 && tilt.ry === 0
            ? "transform 520ms cubic-bezier(0.22, 1.32, 0.36, 1)"
            : "transform 120ms ease-out",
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
