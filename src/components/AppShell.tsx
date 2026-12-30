"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import type { User } from "@/types";
import { TabPillGlide } from "./MotionPrimitives";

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
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-zinc-950">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-2 font-semibold text-zinc-950 tracking-tight text-sm"
            >
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-zinc-950 text-white text-[11px] font-bold">
                J
              </span>
              <span>JEE Prep Pro</span>
            </Link>
          </div>

          <nav className="hidden lg:flex items-center" aria-label="Primary">
            <TabPillGlide
              items={NAV_ITEMS}
              activeId={activeNavId}
              persistenceKey="main-navbar"
            />
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/reports"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs transition-colors"
              title="Open Student Reports"
            >
              <span className="font-medium text-zinc-900">{user.name}</span>
              <span className="text-zinc-500">· {user.target_exam}</span>
            </Link>
            <Link
              href="/"
              className="px-2.5 py-1 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-700 transition-colors"
            >
              Landing
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            onClick={() => setSidebarOpen(false)}
            className="absolute inset-0 bg-zinc-950/30 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-white border-r border-zinc-200 p-4 flex flex-col justify-between shadow-xl">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <Link
                  href="/"
                  onClick={() => setSidebarOpen(false)}
                  className="inline-flex items-center gap-2 font-semibold text-sm text-zinc-950"
                >
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-zinc-950 text-white text-[11px] font-bold">
                    J
                  </span>
                  <span>JEE Prep Pro</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="p-1.5 rounded-md border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                  aria-label="Close navigation menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`block px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        active
                          ? "bg-zinc-950 text-white"
                          : "text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg bg-zinc-50 border border-zinc-200 p-3 text-xs space-y-0.5">
              <div className="font-semibold text-zinc-900">{user.name}</div>
              <div className="text-zinc-500">{user.target_exam} Aspirant</div>
            </div>
          </aside>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <span>JEE Mains Prep Pro · 2002–2025 PYQ Suite</span>
          <div className="flex items-center gap-4">
            <Link href="/practice" className="hover:text-zinc-900 transition-colors">
              Practice
            </Link>
            <Link href="/mock-test" className="hover:text-zinc-900 transition-colors">
              Mock Tests
            </Link>
            <Link href="/archive" className="hover:text-zinc-900 transition-colors">
              PYQ Archive
            </Link>
            <Link href="/reports" className="hover:text-zinc-900 transition-colors">
              Reports
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
