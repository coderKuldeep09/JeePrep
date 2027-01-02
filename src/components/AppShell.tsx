"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@/types";
import { useExamLock } from "./ExamLockContext";
import { useNavigationHandoff } from "./NavigationHandoff";
import {
  HoldConfirmButton,
  MagneticButton,
  MagneticLink,
  PortalSkeletonLayout,
  TabPillGlide,
} from "./MotionPrimitives";
import { UserAvatar } from "./UserAvatar";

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
  { id: "profile", href: "/profile", label: "Profile" },
];

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { locked: examLocked, lockReason, setExamLock } = useExamLock();
  const { portalSkeletonActive, registerPortalMount, setNavLocked, beginManualHandoff } =
    useNavigationHandoff();

  useEffect(() => {
    registerPortalMount(true);
    return () => registerPortalMount(false);
  }, [registerPortalMount]);

  useEffect(() => {
    setNavLocked(examLocked);
    return () => setNavLocked(false);
  }, [examLocked, setNavLocked]);

  const navItems =
    user.role === "admin"
      ? [...BASE_NAV_ITEMS, { id: "admin", href: "/admin", label: "Admin" }]
      : BASE_NAV_ITEMS;

  const activeNavId =
    navItems.find((item) => pathname.startsWith(item.href))?.id ?? "overview";

  async function handleLogout() {
    setLoggingOut(true);
    beginManualHandoff({ scope: "fullscreen", label: "Signing out safely..." });
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#0D0907] text-[#F6EFE6]">
      <header className="sticky top-0 z-30 pt-3">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-[#120D09]/[0.97] border border-[#36271C] shadow-[0_14px_36px_-10px_rgba(0,0,0,0.85)] px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 transition-colors duration-200 min-w-0">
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
                className="animate-origin-pop inline-flex items-center gap-2 p-1 pr-1.5 rounded-2xl bg-[#16100B] border border-[#36271C] min-w-0 max-w-full"
              >
                <div className="hidden sm:flex items-end gap-1 h-4 pl-2.5 shrink-0" aria-hidden>
                  {[60, 100, 75].map((h, idx) => (
                    <span
                      key={idx}
                      style={{ height: `${h}%`, animationDelay: `${idx * 180}ms` }}
                      className="w-1 rounded-full bg-[#E5A93C] animate-bar-breathe"
                    />
                  ))}
                </div>
                <HoldConfirmButton
                  idleLabel={`${lockReason || "Exam"} · Unlock`}
                  holdingLabel="Unlocking..."
                  releasedLabel="Still Locked"
                  confirmedLabel="Unlocked!"
                  holdDurationMs={750}
                  variant="amber"
                  onConfirm={() => setExamLock(false)}
                  className="px-2.5 sm:px-4 py-1.5 rounded-xl text-xs whitespace-nowrap"
                />
              </div>
            ) : (
              <nav key="navbar-unlocked" className="hidden lg:flex items-center">
                <TabPillGlide
                  items={navItems}
                  activeId={activeNavId}
                  persistenceKey="main-navbar"
                  magneticStrength={7}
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
                    href={user.role === "admin" ? "/admin" : "/profile"}
                    strength={6}
                    className="hidden sm:inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1 rounded-full bg-[#1E1610] border border-[#36271C] hover:border-[#E5A93C]/50 text-xs transition-colors"
                    title={user.role === "admin" ? "Open Admin Console" : "Open Student Profile"}
                  >
                    <UserAvatar
                      name={user.name}
                      avatarUrl={user.avatar_url}
                      size="xs"
                      className="ring-1 ring-[#E5A93C]/40"
                    />
                    <span className="font-semibold text-[#F6EFE6]">{user.name}</span>
                    {user.role === "admin" ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#E5A93C]/20 text-[#F4BE52] text-[10px] font-extrabold uppercase">
                        Admin
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] font-bold text-[#F4BE52]">
                        · {user.student_uid}
                      </span>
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
            transform: sidebarOpen ? "translate3d(0%, 0, 0)" : "translate3d(-105%, 0, 0)",
            transition: sidebarOpen
              ? "transform 340ms cubic-bezier(0.16, 1, 0.3, 1)"
              : "transform 260ms cubic-bezier(0.4, 0, 1, 1)",
            willChange: "transform",
          }}
          className="relative z-10 w-72 max-w-[82vw] h-full overflow-y-auto bg-[#140E0A] border-r border-[#36271C] p-5 flex flex-col justify-between gap-6 shadow-2xl"
        >
          <div className="space-y-6">
            <div
              style={{
                opacity: sidebarOpen ? 1 : 0,
                transform: sidebarOpen ? "translate3d(0, 0, 0)" : "translate3d(-16px, 0, 0)",
                transition: sidebarOpen
                  ? "transform 360ms cubic-bezier(0.16, 1, 0.3, 1) 70ms, opacity 300ms ease-out 70ms"
                  : "transform 160ms ease-in 0ms, opacity 140ms ease-in 0ms",
              }}
              className="flex items-center justify-between border-b border-[#36271C] pb-4"
            >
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
                const delayMs = sidebarOpen ? 120 + idx * 65 : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    style={{
                      opacity: sidebarOpen ? 1 : 0,
                      transform: sidebarOpen
                        ? "translate3d(0px, 0px, 0) scale(1)"
                        : "translate3d(-26px, 6px, 0) scale(0.96)",
                      transition: sidebarOpen
                        ? `transform 440ms cubic-bezier(0.22, 1.16, 0.36, 1) ${delayMs}ms, opacity 340ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, background-color 200ms ease, color 200ms ease`
                        : "transform 160ms ease-in 0ms, opacity 140ms ease-in 0ms",
                      willChange: "transform, opacity",
                    }}
                    className={`block px-4 py-3 rounded-xl text-sm font-bold ${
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
            <div
              style={{
                opacity: sidebarOpen ? 1 : 0,
                transform: sidebarOpen ? "translate3d(0, 0, 0)" : "translate3d(0, 14px, 0)",
                transition: sidebarOpen
                  ? `transform 420ms cubic-bezier(0.16, 1, 0.3, 1) ${120 + navItems.length * 65 + 30}ms, opacity 340ms ease-out ${120 + navItems.length * 65 + 30}ms`
                  : "transform 160ms ease-in 0ms, opacity 140ms ease-in 0ms",
              }}
              className="rounded-2xl bg-[#1C1510] border border-[#36271C] p-3.5 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar
                    name={user.name}
                    avatarUrl={user.avatar_url}
                    size="sm"
                    className="ring-1 ring-[#E5A93C]/40"
                  />
                  <span className="font-bold text-[#F6EFE6] truncate">{user.name}</span>
                </div>
                {user.role === "admin" && (
                  <span className="px-1.5 py-0.5 rounded bg-[#E5A93C]/20 text-[#F4BE52] text-[10px] font-bold uppercase">
                    Admin
                  </span>
                )}
              </div>
              <div className="text-[#AB9884] truncate">{user.email}</div>
              <div className="font-mono text-[11px] font-bold text-[#F4BE52]">
                ID: {user.student_uid}
              </div>
            </div>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              style={{
                opacity: sidebarOpen ? 1 : 0,
                transform: sidebarOpen ? "translate3d(0, 0, 0)" : "translate3d(0, 14px, 0)",
                transition: sidebarOpen
                  ? `transform 420ms cubic-bezier(0.16, 1, 0.3, 1) ${120 + navItems.length * 65 + 90}ms, opacity 340ms ease-out ${120 + navItems.length * 65 + 90}ms, background-color 200ms ease`
                  : "transform 160ms ease-in 0ms, opacity 140ms ease-in 0ms",
              }}
              className="w-full py-2.5 rounded-xl bg-[#241614] border border-[#EF6B63]/40 text-xs font-bold text-[#FFD0CD] hover:bg-[#321B18]"
            >
              {loggingOut ? "Signing Out..." : "Sign Out"}
            </button>
          </div>
        </aside>
      </div>

      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {portalSkeletonActive ? (
          <PortalSkeletonLayout />
        ) : (
          <div className="animate-handoff-enter min-w-0">{children}</div>
        )}
      </main>
    </div>
  );
}
