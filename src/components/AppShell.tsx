"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@/types";
import { MagneticButton, MagneticLink, TabPillGlide } from "./MotionPrimitives";

interface AppShellProps {
  user: User;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { id: "overview", href: "/dashboard", label: "Overview" },
  { id: "practice", href: "/practice", label: "Practice" },
  { id: "mock-test", href: "/mock-test", label: "Mock Tests" },
  { id: "reports", href: "/reports", label: "Reports" },
  { id: "archive", href: "/archive", label: "PYQ Archive" },
];

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const activeNavId =
    NAV_ITEMS.find((item) => pathname.startsWith(item.href))?.id ?? "overview";

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0907] text-[#F6EFE6]">
      <header className="sticky top-0 z-30 pt-3">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-[#16100B]/92 backdrop-blur-xl border border-[#36271C] shadow-[0_14px_36px_-10px_rgba(0,0,0,0.75)]">
            <div className="px-4 sm:px-6 h-14 lg:h-16 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <MagneticButton
                  type="button"
                  strength={7}
                  onClick={() => setSidebarOpen(true)}
                  className="lg:hidden px-3 py-1.5 rounded-xl border border-[#36271C] bg-[#1E1610] text-xs font-semibold text-[#F6EFE6] hover:border-[#E5A93C]/60"
                  aria-label="Open navigation sidebar"
                >
                  Menu
                </MagneticButton>
                <MagneticLink
                  href="/"
                  strength={7}
                  className="font-bold text-[#F6EFE6] tracking-tight text-sm sm:text-base px-2 py-1 rounded-xl hover:bg-[#1E1610]/70"
                >
                  <span>
                    JEE<span className="gradient-text-brand">Prep</span>
                  </span>
                </MagneticLink>
              </div>

              <nav className="hidden lg:flex items-center">
                <TabPillGlide
                  items={NAV_ITEMS}
                  activeId={activeNavId}
                  persistenceKey="main-navbar"
                  magneticStrength={8}
                />
              </nav>

              <div className="flex items-center gap-2">
                <MagneticLink
                  href="/reports"
                  strength={6}
                  className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1E1610] border border-[#36271C] hover:border-[#E5A93C]/50 text-xs transition-colors"
                  title="Open Student Reports"
                >
                  <span className="font-semibold text-[#F6EFE6]">{user.name}</span>
                  <span className="text-[#AB9884]">· {user.target_exam}</span>
                </MagneticLink>
                <MagneticLink
                  href="/"
                  strength={7}
                  className="px-3.5 py-1.5 rounded-full border border-[#36271C] bg-[#1E1610] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#F6EFE6] transition-colors"
                  title="Home / Landing Page"
                >
                  Home
                </MagneticLink>
              </div>
            </div>

            {/* Phone & Tablet live TabPillGlide navigation bar */}
            <nav className="lg:hidden border-t border-[#36271C]/70 px-3 py-2 flex justify-center">
              <TabPillGlide
                compact
                items={NAV_ITEMS}
                activeId={activeNavId}
                persistenceKey="main-navbar-mobile"
                magneticStrength={6}
              />
            </nav>
          </div>
        </div>
      </header>

      {/* Smooth Animated Slide-In Sidebar (for mobile / quick switcher) */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-opacity duration-300 ${
          sidebarOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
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
              {NAV_ITEMS.map((item, idx) => {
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

          <div className="rounded-2xl bg-[#1C1510] border border-[#36271C] p-3.5 text-xs space-y-1">
            <div className="font-bold text-[#F6EFE6]">{user.name}</div>
            <div className="text-[#AB9884]">{user.target_exam} Aspirant</div>
          </div>
        </aside>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {children}
      </main>
    </div>
  );
}
