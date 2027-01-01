"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useNavigationHandoff } from "./NavigationHandoff";
import {
  MagneticLink,
  OriginSelect,
  TabPillGlide,
  VelocityTiltCard,
} from "./MotionPrimitives";
import { PasswordInput } from "./PasswordInput";

import { BASELINE_PLATFORM_STATS } from "@/lib/platform-stats-shared";

interface LoginClientProps {
  googleConfigured: boolean;
  initialTab?: "login" | "register";
  oauthError?: string | null;
  nextPath?: string | null;
  qCount?: number;
  pCount?: number;
}

const ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Google OAuth credentials are not saved yet. Admin can add Google Client ID & Secret in Admin Console -> Overview (or Vercel Env Vars) with callback /api/auth/google/callback.",
  google_cancelled: "Google sign-in was cancelled. You can sign in with email and password below.",
  google_state_invalid: "Security verification expired during Google sign-in. Please try again.",
  google_token_failed: "Google token exchange failed. Verify Client Secret and Redirect URI.",
  google_profile_failed: "Could not read your verified Google profile. Please try again.",
  google_email_unverified: "Your Google account email is not verified.",
  account_deactivated: "Your account has been deactivated by an administrator.",
  google_callback_error: "Something went wrong during Google sign-in. Please try again.",
};

function formatDestinationLabel(nextPath: string | null): string | null {
  if (!nextPath) return null;
  const base = nextPath.split("?")[0];
  if (base.startsWith("/mock-test")) return "NTA Mock Test Builder";
  if (base.startsWith("/practice")) return "Practice Studio";
  if (base.startsWith("/archive")) return "PYQ Archive & Official Shift PDFs";
  if (base.startsWith("/reports")) return "Reports & Analytics";
  if (base.startsWith("/admin")) return "Admin Console";
  if (base.startsWith("/papers")) return "Split-Screen CBT Paper";
  if (base.startsWith("/session")) return "Your Test Session";
  if (base.startsWith("/dashboard")) return "Student Overview";
  return "JEEPrep Portal";
}

export function LoginClient({
  googleConfigured,
  initialTab = "login",
  oauthError = null,
  nextPath = null,
  qCount = BASELINE_PLATFORM_STATS.totalQuestions,
  pCount = BASELINE_PLATFORM_STATS.totalPapers,
}: LoginClientProps) {
  const { beginManualHandoff } = useNavigationHandoff();
  const [tab, setTab] = useState<"login" | "register">(initialTab);
  const [registerOverflowOpen, setRegisterOverflowOpen] = useState(initialTab === "register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [targetExam, setTargetExam] = useState("JEE Main 2027");
  const [error, setError] = useState<string | null>(
    oauthError ? ERROR_MESSAGES[oauthError] ?? "Authentication failed." : null
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (tab !== "register") {
      setRegisterOverflowOpen(false);
      return;
    }
    const timer = window.setTimeout(() => setRegisterOverflowOpen(true), 270);
    return () => window.clearTimeout(timer);
  }, [tab]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (tab === "register") {
      const trimmedName = name.trim();
      if (trimmedName.length < 2) {
        setError("Full name must be at least 2 characters.");
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
    } else if (!password) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);

    try {
      const endpoint = tab === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        tab === "login"
          ? { email: trimmedEmail, password }
          : { name: name.trim(), email: trimmedEmail, password, target_exam: targetExam };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        setLoading(false);
        return;
      }

      const role = data.user?.role === "admin" ? "admin" : "student";
      const dest = nextPath || (role === "admin" ? "/admin" : "/dashboard");
      beginManualHandoff({
        scope: "fullscreen",
        minDurationMs: 1000,
        label: "Signing in & loading workspace...",
      });
      window.location.assign(dest);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0907] text-[#F6EFE6]">
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 flex items-center justify-between">
        <MagneticLink
          href="/"
          strength={7}
          className="font-extrabold text-lg tracking-tight text-[#F6EFE6] px-3 py-1.5 rounded-xl bg-[#16100B] border border-[#36271C] hover:border-[#E5A93C]/50"
        >
          <span>
            JEE<span className="gradient-text-brand">Prep</span>
          </span>
        </MagneticLink>

        <MagneticLink
          href="/"
          strength={6}
          className="px-4 py-2 rounded-xl border border-[#36271C] bg-[#16100B] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6] transition-colors"
        >
          Back to Home
        </MagneticLink>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-3 sm:py-5">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* Left Pitch Card */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#221912] border border-[#E5A93C]/30 text-xs font-bold text-[#F4BE52]">
              2002–2026 JEE Main &amp; AIEEE PYQ Suite
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-[#F6EFE6]">
              Sign in to{" "}
              <span className="gradient-text-brand">track your mocks</span> &amp; progress
            </h1>

            <p className="text-sm sm:text-base text-[#B8A592] leading-relaxed">
              Practice 2002–2026 solved PYQs, run timed NTA CBT mock tests, track chapter-wise
              accuracy, and review step-by-step solutions across every attempt.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="espresso-card espresso-card-interactive cursor-default rounded-2xl p-4 space-y-1">
                <div className="text-xs font-bold text-[#F4BE52]">Practice &amp; Mock Studio</div>
                <div className="text-xs text-[#AB9884] leading-relaxed">
                  Custom PCM mocks, unit &amp; chapter drills, split-screen PYQ archive &amp;
                  analytics.
                </div>
              </div>
              <div className="espresso-card espresso-card-interactive cursor-default rounded-2xl p-4 space-y-1">
                <div className="text-xs font-bold text-[#38C993]">Zero-Repeat PYQ Bank</div>
                <div className="text-xs text-[#AB9884] leading-relaxed">
                  {qCount.toLocaleString()}+ solved questions, {pCount} shift PDFs, and saved
                  bookmarks in your profile.
                </div>
              </div>
            </div>
          </div>

          {/* Right Auth Form Card */}
          <div className="lg:col-span-6">
            <VelocityTiltCard
              intensity={0.3}
              className="gradient-frame-brand p-[2px] rounded-[28px] shadow-2xl"
            >
              <div className="soft-blush-card rounded-[26px] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#F6EFE6]">
                      {tab === "login" ? "Account Sign In" : "Create Student Account"}
                    </h2>
                    <p className="text-xs text-[#AB9884] mt-0.5">
                      {tab === "login"
                        ? "Enter your account credentials to continue"
                        : "Create your free student account to get started"}
                    </p>
                  </div>
                </div>

                <TabPillGlide
                  items={[
                    { id: "login", label: "Sign In" },
                    { id: "register", label: "Create Account" },
                  ]}
                  activeId={tab}
                  onSelect={(id) => {
                    setTab(id as "login" | "register");
                    setError(null);
                  }}
                  persistenceKey="auth-tabs"
                  fullWidth
                />

                {nextPath && (
                  <div className="rounded-xl bg-[#241B14] border border-[#E5A93C]/35 px-4 py-2.5 text-xs text-[#F6EFE6]">
                    <span className="font-bold text-[#F4BE52]">Sign in required:</span>{" "}
                    Sign in or create a free account to continue to{" "}
                    <strong className="text-[#F6EFE6]">{formatDestinationLabel(nextPath)}</strong>.
                  </div>
                )}

                {error && (
                  <div className="rounded-xl bg-[#3A1614]/80 border border-[#EF6B63]/50 px-4 py-2.5 text-xs font-medium text-[#FFD0CD]">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3">
                  {tab === "register" && (
                    <div
                      className={`grid grid-cols-1 sm:grid-cols-2 gap-3 pb-0.5 animate-register-expand ${
                        registerOverflowOpen ? "overflow-visible" : "overflow-hidden"
                      }`}
                    >
                      <div className="space-y-1">
                        <label
                          htmlFor="register-full-name"
                          className="block text-xs font-bold text-[#D9C7B4]"
                        >
                          Full Name
                        </label>
                        <input
                          id="register-full-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          autoComplete="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Aarav Sharma"
                          className="w-full px-3.5 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] placeholder:text-[#7B6958] outline-none transition-colors"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-[#D9C7B4]">Target Exam</label>
                        <OriginSelect
                          value={targetExam}
                          onChange={setTargetExam}
                          options={[
                            { value: "JEE Main 2027", label: "JEE Main 2027" },
                            { value: "JEE Advanced 2027", label: "JEE Advanced 2027" },
                            { value: "JEE Main 2028", label: "JEE Main 2028" },
                          ]}
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-bold text-[#D9C7B4]"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] placeholder:text-[#7B6958] outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-bold text-[#D9C7B4]"
                    >
                      Password
                    </label>
                    <PasswordInput
                      id="auth-password"
                      required
                      minLength={tab === "register" ? 6 : 1}
                      autoComplete={tab === "register" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === "register" ? "Min 6 characters" : "Enter password"}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] placeholder:text-[#7B6958] outline-none transition-colors"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full gradient-btn-brand py-2.5 rounded-xl font-extrabold text-sm disabled:opacity-60 mt-1 cursor-pointer active:scale-[0.99]"
                  >
                    {loading
                      ? "Please wait..."
                      : tab === "login"
                      ? "Sign In to Portal"
                      : "Create Student Account"}
                  </button>
                </form>

                <div className="relative flex items-center justify-center">
                  <div className="border-t border-[#36271C] w-full" />
                  <span className="px-3 bg-[#1A130D] text-[11px] font-semibold text-[#8E7C6A] uppercase tracking-wider">
                    or
                  </span>
                  <div className="border-t border-[#36271C] w-full" />
                </div>

                <a
                  href={
                    nextPath
                      ? `/api/auth/google?next=${encodeURIComponent(nextPath)}`
                      : "/api/auth/google"
                  }
                  className="w-full py-2.5 px-4 rounded-xl bg-[#120D09] hover:bg-[#1E1610] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-sm font-bold text-[#F6EFE6] flex items-center justify-center gap-2.5 transition-all"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#120D09] text-xs font-black tracking-tighter"
                  >
                    G
                  </span>
                  <span>Continue with Google</span>
                  {!googleConfigured && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#2B1F16] text-[#AB9884]">
                      Setup needed
                    </span>
                  )}
                </a>

                <div className="text-center text-[11px] text-[#AB9884]">
                  Want to explore features first?{" "}
                  <Link href="/" className="text-[#F4BE52] hover:underline font-semibold">
                    View overview
                  </Link>
                </div>
              </div>
            </VelocityTiltCard>
          </div>
        </div>
      </main>
    </div>
  );
}
