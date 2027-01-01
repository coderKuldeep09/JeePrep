"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@/types";
import { useExamLock } from "./ExamLockContext";
import {
  HoldConfirmButton,
  MagneticButton,
  MagneticLink,
  PortalSkeletonLayout,
  TabPillGlide,
} from "./MotionPrimitives";

interface AppShellProps {
  user: User;
  children: React.ReactNode;
}

const BASE_NAV_ITEMS = [
  { id: "overview", href: "/dashboard", label: "Overview" },
  { id: "practice", href: "/practice", label: "Practice" },
  { id: "mock-test", href: "/mock-test", label: "Mock Tests" },
  { id: "reports", href: "/reports", label: "Reports" },
  { id: "archive", href: "/archive", label: "PYQ Archive" },
];

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [navPending, setNavPending] = useState(false);
  const navStartedAtRef = useRef<number>(0);
  const clickedFromPathRef = useRef<string>(pathname);
  const clearNavTimerRef = useRef<number | null>(null);
  const safetyNavTimerRef = useRef<number | null>(null);
  const { locked: examLocked, lockReason, setExamLock } = useExamLock();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (examLocked) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      const targetPath = href.split("?")[0].split("#")[0];
      if (targetPath === pathname) return;

      if (clearNavTimerRef.current) window.clearTimeout(clearNavTimerRef.current);
      if (safetyNavTimerRef.current) window.clearTimeout(safetyNavTimerRef.current);
      navStartedAtRef.current = performance.now();
      clickedFromPathRef.current = pathname;
      setNavPending(true);
      safetyNavTimerRef.current = window.setTimeout(() => {
        setNavPending(false);
      }, 6000);
    };

    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("click", onDocClick);
      if (clearNavTimerRef.current) window.clearTimeout(clearNavTimerRef.current);
      if (safetyNavTimerRef.current) window.clearTimeout(safetyNavTimerRef.current);
    };
  }, [pathname, examLocked]);

  useEffect(() => {
    if (!navPending || pathname === clickedFromPathRef.current) return;
    if (safetyNavTimerRef.current) window.clearTimeout(safetyNavTimerRef.current);
    const elapsed = performance.now() - navStartedAtRef.current;
    const remaining = Math.max(0, 100 - elapsed);
    clearNavTimerRef.current = window.setTimeout(() => {
      clearNavTimerRef.current = null;
      setNavPending(false);
    }, remaining);
    return () => {
      if (clearNavTimerRef.current) window.clearTimeout(clearNavTimerRef.current);
    };
  }, [pathname, navPending]);

  const navItems =
    user.role === "admin"
      ? [...BASE_NAV_ITEMS, { id: "admin", href: "/admin", label: "Admin" }]
      : BASE_NAV_ITEMS;

  const activeNavId =
    navItems.find((item) => pathname.startsWith(item.href))?.id ?? "overview";

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0907] text-[#F6EFE6]">
      <header className="sticky top-0 z-30 pt-3">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-[#120D09]/92 backdrop-blur-md border border-[#36271C] shadow-[0_14px_36px_-10px_rgba(0,0,0,0.85)] px-4 sm:px-6 h-16 flex items-center justify-between gap-4 transition-colors duration-200">
            <div className="flex items-center gap-3">
              {!examLocked && (
                <MagneticButton
                  type="button"
                  strength={7}
                  onClick={() => setSidebarOpen(true)}
                  className="lg:hidden px-3.5 py-1.5 rounded-xl border border-[#36271C] bg-[#1E1610] text-xs font-semibold text-[#F6EFE6] hover:border-[#E5A93C]/60 active:scale-95"
                  aria-label="Open navigation sidebar"
                >
                  Menu
                </MagneticButton>
              )}
              {examLocked ? (
                <span className="font-bold text-[#F6EFE6] tracking-tight text-sm sm:text-base px-2 py-1 select-none">
                  JEE<span className="gradient-text-brand">Prep</span>
                </span>
              ) : (
                <MagneticLink
                  href="/"
                  strength={7}
                  className="font-bold text-[#F6EFE6] tracking-tight text-sm sm:text-base px-2 py-1 rounded-xl hover:bg-[#1E1610]/70"
                >
                  <span>
                    JEE<span className="gradient-text-brand">Prep</span>
                  </span>
                </MagneticLink>
              )}
            </div>

            {examLocked ? (
              <div
                key="navbar-locked"
                className="animate-origin-pop inline-flex items-center gap-2.5 p-1 pr-1.5 rounded-2xl bg-[#16100B] border border-[#36271C]"
              >
                <div className="hidden sm:flex items-end gap-1 h-4 pl-2.5" aria-hidden>
                  {[60, 100, 75].map((h, idx) => (
                    <span
                      key={idx}
                      style={{ height: `${h}%`, animationDelay: `${idx * 180}ms` }}
                      className="w-1 rounded-full bg-[#E5A93C] animate-bar-breathe"
                    />
                  ))}
                </div>
                <HoldConfirmButton
                  idleLabel={`${lockReason || "Exam Active"} · Hold to Unlock`}
                  holdingLabel="Unlocking Navbar..."
                  releasedLabel="Still Locked · Safe"
                  confirmedLabel="Unlocked!"
                  holdDurationMs={750}
                  variant="amber"
                  onConfirm={() => setExamLock(false)}
                  className="px-4 py-1.5 rounded-xl text-xs"
                />
              </div>
            ) : (
              <nav key="navbar-unlocked" className="hidden lg:flex items-center animate-origin-pop">
                <TabPillGlide
                  items={navItems}
                  activeId={activeNavId}
                  persistenceKey="main-navbar"
                  magneticStrength={8}
                />
              </nav>
            )}

            <div className="flex items-center gap-2">
              {examLocked ? (
                <div
                  aria-hidden
                  className="hidden sm:flex items-center gap-2 invisible pointer-events-none select-none"
                >
                  <span className="px-3.5 py-1.5 rounded-full text-xs">
                    {user.name} · {user.target_exam}
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full text-xs">Sign Out</span>
                </div>
              ) : (
                <>
                  <MagneticLink
                    href={user.role === "admin" ? "/admin" : "/reports"}
                    strength={6}
                    className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1E1610] border border-[#36271C] hover:border-[#E5A93C]/50 text-xs transition-colors"
                    title={user.role === "admin" ? "Open Admin Console" : "Open Student Reports"}
                  >
                    <span className="font-semibold text-[#F6EFE6]">{user.name}</span>
                    {user.role === "admin" ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#E5A93C]/20 text-[#F4BE52] text-[10px] font-extrabold uppercase">
                        Admin
                      </span>
                    ) : (
                      <span className="text-[#AB9884]">· {user.target_exam}</span>
                    )}
                  </MagneticLink>
                  <MagneticButton
                    type="button"
                    disabled={loggingOut}
                    onClick={handleLogout}
                    strength={7}
                    className="px-3.5 py-1.5 rounded-full border border-[#36271C] bg-[#1E1610] hover:border-[#EF6B63]/60 hover:text-[#FFD0CD] text-xs font-semibold text-[#F6EFE6] transition-colors disabled:opacity-60"
                    title="Sign out of your account"
                  >
                    {loggingOut ? "..." : "Sign Out"}
                  </MagneticButton>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Smooth Animated Slide-In Sidebar (for mobile / quick switcher) */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-opacity duration-300 ${
          !examLocked && sidebarOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        <div
          onClick={() => setSidebarOpen(false)}
          className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        />
        <aside
          style={{
            transform: sidebarOpen ? "translateX(0%)" : "translateX(-105%)",
            transition: "transform 360ms cubic-bezier(0.22, 1.24, 0.36, 1)",
          }}
          className="relative z-10 w-72 max-w-[82vw] h-full bg-[#140E0A] border-r border-[#36271C] p-5 flex flex-col justify-between shadow-2xl"
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-[#36271C] pb-4">
              <MagneticLink
                href="/"
                strength={6}
                className="font-extrabold text-base tracking-tight text-[#F6EFE6]"
              >
                <span>
                  JEE<span className="gradient-text-brand">Prep</span>
                </span>
              </MagneticLink>
              <MagneticButton
                type="button"
                strength={6}
                onClick={() => setSidebarOpen(false)}
                className="px-3 py-1 rounded-lg border border-[#36271C] bg-[#1E1610] text-xs font-bold text-[#AB9884] hover:text-[#F6EFE6]"
              >
                Close
              </MagneticButton>
            </div>

            <div className="space-y-1.5">
              {navItems.map((item, idx) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    style={{
                      transitionDelay: sidebarOpen ? `${idx * 45}ms` : "0ms",
                    }}
                    className={`block px-4 py-3 rounded-xl text-sm font-bold transition-all duration-300 ${
                      sidebarOpen ? "translate-x-0 opacity-100" : "-translate-x-4 opacity-0"
                    } ${
                      active
                        ? "bg-gradient-to-r from-[#F2BE54] to-[#E0982E] text-[#140D07] shadow-[0_6px_18px_-4px_rgba(229,169,60,0.45)]"
                        : "text-[#AB9884] hover:text-[#F6EFE6] hover:bg-[#1E1610]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl bg-[#1C1510] border border-[#36271C] p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#F6EFE6] truncate">{user.name}</span>
                {user.role === "admin" && (
                  <span className="px-1.5 py-0.5 rounded bg-[#E5A93C]/20 text-[#F4BE52] text-[10px] font-bold uppercase">
                    Admin
                  </span>
                )}
              </div>
              <div className="text-[#AB9884] truncate">{user.email}</div>
            </div>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="w-full py-2.5 rounded-xl bg-[#241614] border border-[#EF6B63]/40 text-xs font-bold text-[#FFD0CD] hover:bg-[#321B18]"
            >
              {loggingOut ? "Signing Out..." : "Sign Out"}
            </button>
          </div>
        </aside>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {navPending ? (
          <PortalSkeletonLayout />
        ) : (
          <div className="animate-handoff-enter">{children}</div>
        )}
      </main>
    </div>
  );
}
