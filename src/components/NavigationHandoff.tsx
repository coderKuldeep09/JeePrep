"use client";

import React, {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { PortalSkeletonLayout } from "./MotionPrimitives";

type HandoffScope = "portal" | "fullscreen";

interface HandoffOptions {
  minDurationMs?: number;
  scope?: HandoffScope;
  label?: string;
}

interface HandoffContextValue {
  portalSkeletonActive: boolean;
  fullscreenSkeletonActive: boolean;
  navLocked: boolean;
  setNavLocked: (locked: boolean) => void;
  registerPortalMount: (mounted: boolean) => void;
  navigate: (href: string, options?: HandoffOptions) => void;
  beginManualHandoff: (options?: HandoffOptions) => void;
  endManualHandoff: () => void;
}

const HandoffContext = createContext<HandoffContextValue>({
  portalSkeletonActive: false,
  fullscreenSkeletonActive: false,
  navLocked: false,
  setNavLocked: () => {},
  registerPortalMount: () => {},
  navigate: () => {},
  beginManualHandoff: () => {},
  endManualHandoff: () => {},
});

export function useNavigationHandoff() {
  return useContext(HandoffContext);
}

const PORTAL_PREFIXES = [
  "/dashboard",
  "/practice",
  "/mock-test",
  "/reports",
  "/archive",
  "/profile",
  "/admin",
  "/session/",
  "/papers/",
];

function isPortalRoute(href: string): boolean {
  const path = href.split("?")[0].split("#")[0];
  return PORTAL_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? path.startsWith(prefix) : path === prefix || path.startsWith(`${prefix}/`)
  );
}

export function NavigationHandoffProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const currentUrl =
    typeof window !== "undefined" && window.location.search
      ? `${pathname}${window.location.search}`
      : pathname;

  const [handoff, setHandoff] = useState<{
    active: boolean;
    scope: HandoffScope;
    label?: string;
  }>({ active: false, scope: "portal" });

  const portalMountedRef = useRef(false);
  const navLockedRef = useRef(false);
  const [navLocked, setNavLockedState] = useState(false);

  const startedAtRef = useRef(0);
  const startUrlRef = useRef(currentUrl);
  const minDurationRef = useRef(1000);
  const manualModeRef = useRef(false);
  const clearTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (clearTimerRef.current) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const setNavLocked = useCallback((locked: boolean) => {
    navLockedRef.current = locked;
    setNavLockedState(locked);
  }, []);

  const registerPortalMount = useCallback((mounted: boolean) => {
    portalMountedRef.current = mounted;
  }, []);

  const finishSoon = useCallback(
    (delayMs: number) => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => {
        clearTimerRef.current = null;
        manualModeRef.current = false;
        startTransition(() => {
          setHandoff((prev) => (prev.active ? { active: false, scope: prev.scope } : prev));
        });
      }, Math.max(0, delayMs));
    },
    []
  );

  const startSkeleton = useCallback(
    (scope: HandoffScope, minDurationMs: number, label?: string, isManual = false) => {
      clearTimers();
      startedAtRef.current = performance.now();
      startUrlRef.current = currentUrl;
      minDurationRef.current = minDurationMs;
      manualModeRef.current = isManual;
      setHandoff({ active: true, scope, label });
      safetyTimerRef.current = window.setTimeout(() => {
        manualModeRef.current = false;
        setHandoff((prev) => (prev.active ? { active: false, scope: prev.scope } : prev));
      }, 8000);
    },
    [clearTimers, currentUrl]
  );

  const navigate = useCallback(
    (href: string, options?: HandoffOptions) => {
      if (!href || href === currentUrl) return;
      const scope: HandoffScope =
        options?.scope ??
        (portalMountedRef.current && isPortalRoute(href) ? "portal" : "fullscreen");
      const minDurationMs = options?.minDurationMs ?? (scope === "portal" ? 1000 : 850);
      const targetPath = href.split("?")[0].split("#")[0];
      const samePathname = targetPath === pathname;

      startSkeleton(scope, minDurationMs, options?.label, false);

      // Paint skeleton & GPU pill glide on Frame 1, then start Next.js backend load on Frame 2
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        startTransition(() => {
          router.push(href);
        });
        if (samePathname) {
          finishSoon(minDurationMs);
        }
      });
    },
    [currentUrl, finishSoon, pathname, router, startSkeleton]
  );

  const beginManualHandoff = useCallback(
    (options?: HandoffOptions) => {
      const scope: HandoffScope = options?.scope ?? "fullscreen";
      const minDurationMs = options?.minDurationMs ?? 1000;
      startSkeleton(scope, minDurationMs, options?.label, true);
    },
    [startSkeleton]
  );

  const endManualHandoff = useCallback(() => {
    const elapsed = performance.now() - startedAtRef.current;
    finishSoon(Math.max(0, minDurationRef.current - elapsed));
  }, [finishSoon]);

  // Complete handoff smoothly once the new backend route renders
  useEffect(() => {
    if (!handoff.active) return;
    if (manualModeRef.current && currentUrl === startUrlRef.current) return;
    if (currentUrl === startUrlRef.current) return;
    if (safetyTimerRef.current) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    const elapsed = performance.now() - startedAtRef.current;
    finishSoon(Math.max(0, minDurationRef.current - elapsed));
  }, [currentUrl, finishSoon, handoff.active]);

  const handleClickCapture = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (navLockedRef.current) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//") || href.startsWith("/api/")) {
        return;
      }
      const cleanHref = href.split("#")[0];
      if (!cleanHref || cleanHref === currentUrl) return;

      // Prevent synchronous Next.js Link navigation on click frame so skeleton + GPU pill
      // animate cleanly at 120fps first, then router.push loads the new page in the next frame.
      e.preventDefault();
      navigate(href);
    },
    [currentUrl, navigate]
  );

  const portalSkeletonActive = handoff.active && handoff.scope === "portal";
  const fullscreenSkeletonActive = handoff.active && handoff.scope === "fullscreen";
  const [overlayMounted, setOverlayMounted] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(false);

  useEffect(() => {
    if (fullscreenSkeletonActive) {
      setOverlayMounted(true);
      const id = requestAnimationFrame(() => setOverlayVisible(true));
      return () => cancelAnimationFrame(id);
    }
    setOverlayVisible(false);
    const t = window.setTimeout(() => setOverlayMounted(false), 220);
    return () => window.clearTimeout(t);
  }, [fullscreenSkeletonActive]);

  const contextValue = useMemo(
    () => ({
      portalSkeletonActive,
      fullscreenSkeletonActive,
      navLocked,
      setNavLocked,
      registerPortalMount,
      navigate,
      beginManualHandoff,
      endManualHandoff,
    }),
    [
      portalSkeletonActive,
      fullscreenSkeletonActive,
      navLocked,
      setNavLocked,
      registerPortalMount,
      navigate,
      beginManualHandoff,
      endManualHandoff,
    ]
  );

  return (
    <HandoffContext.Provider value={contextValue}>
      <div onClickCapture={handleClickCapture} className="min-h-screen w-full max-w-full overflow-x-clip">
        {/* Lightweight GPU progress indicator */}
        {handoff.active && (
          <div
            aria-hidden
            className="fixed top-0 left-0 right-0 z-[110] h-[3px] pointer-events-none bg-transparent overflow-hidden"
          >
            <div className="h-full w-full origin-left bg-gradient-to-r from-[#CF6D28] via-[#E5A93C] to-[#F7CA63] shadow-[0_0_12px_rgba(244,190,82,0.75)] animate-route-progress" />
          </div>
        )}

        {children}

        {/* Full-screen skeleton handoff with smooth 220ms fade-in/out crossfade */}
        {overlayMounted && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed inset-0 z-[95] bg-[#0D0907] overflow-y-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 transition-opacity duration-200 ease-out ${
              overlayVisible ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
            }`}
          >
            <div className="max-w-7xl mx-auto space-y-6">
              <div className="rounded-2xl bg-[#120D09] border border-[#36271C] px-5 h-16 flex items-center justify-between">
                <div className="font-bold text-[#F6EFE6] tracking-tight text-sm sm:text-base">
                  JEE<span className="gradient-text-brand">Prep</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-7 w-24 rounded-xl skeleton-shimmer" />
                  <div className="h-7 w-20 rounded-xl skeleton-shimmer" />
                </div>
              </div>
              <PortalSkeletonLayout label={handoff.label || "Loading Workspace..."} />
            </div>
          </div>
        )}
      </div>
    </HandoffContext.Provider>
  );
}
