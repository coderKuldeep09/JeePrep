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

  // Two-step OTP verification state (used for both Student Sign In and Create Account)
  const [otpChallenge, setOtpChallenge] = useState<{
    purpose: "login" | "register";
    challengeToken: string;
    maskedEmail: string;
    expiresInSec: number;
    deliveryMode: "email" | "preview";
    previewCode?: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!otpChallenge) return;
    const interval = window.setInterval(() => {
      setOtpSecondsLeft((s) => Math.max(0, s - 1));
      setResendCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [otpChallenge]);

  useEffect(() => {
    if (tab !== "register") {
      setRegisterOverflowOpen(false);
      return;
    }
    const timer = window.setTimeout(() => setRegisterOverflowOpen(true), 390);
    return () => window.clearTimeout(timer);
  }, [tab]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError(
        tab === "login"
          ? "Please enter your email address or Student ID."
          : "Please enter your email address."
      );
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

      if (data.requiresOtp && data.challengeToken) {
        setOtpChallenge({
          purpose: data.purpose === "register" ? "register" : tab,
          challengeToken: data.challengeToken,
          maskedEmail: data.maskedEmail || trimmedEmail,
          expiresInSec: Number(data.expiresInSec ?? 300),
          deliveryMode: data.deliveryMode === "email" ? "email" : "preview",
          previewCode: data.previewCode,
        });
        setOtpCode("");
        setOtpSecondsLeft(Number(data.expiresInSec ?? 300));
        setResendCooldown(25);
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

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otpChallenge) return;
    const cleaned = otpCode.replace(/[^0-9]/g, "");
    if (cleaned.length !== 6) {
      setError("Please enter the 6-digit OTP code.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          challengeToken: otpChallenge.challengeToken,
          otp: cleaned,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Invalid verification code");
        setLoading(false);
        return;
      }

      const role = data.user?.role === "admin" ? "admin" : "student";
      const dest = nextPath || (role === "admin" ? "/admin" : "/dashboard");
      beginManualHandoff({
        scope: "fullscreen",
        minDurationMs: 1000,
        label:
          otpChallenge.purpose === "register"
            ? "Account verified — loading your workspace..."
            : "OTP verified — loading your workspace...",
      });
      window.location.assign(dest);
    } catch {
      setError("Network error while verifying OTP.");
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (!otpChallenge || resendCooldown > 0 || resending) return;
    setError(null);
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ challengeToken: otpChallenge.challengeToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not resend OTP");
      } else if (data.challengeToken) {
        setOtpChallenge({
          purpose: data.purpose === "register" ? "register" : otpChallenge.purpose,
          challengeToken: data.challengeToken,
          maskedEmail: data.maskedEmail || otpChallenge.maskedEmail,
          expiresInSec: Number(data.expiresInSec ?? 300),
          deliveryMode: data.deliveryMode === "email" ? "email" : "preview",
          previewCode: data.previewCode,
        });
        setOtpCode("");
        setOtpSecondsLeft(Number(data.expiresInSec ?? 300));
        setResendCooldown(25);
      }
    } catch {
      setError("Network error while resending OTP.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#0D0907] text-[#F6EFE6]">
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
          <div className="lg:col-span-6 space-y-5 min-w-0">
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
          <div className="lg:col-span-6 min-w-0">
            <VelocityTiltCard
              intensity={0.3}
              className="gradient-frame-brand p-[2px] rounded-[28px] shadow-2xl"
            >
              <div className="soft-blush-card rounded-[26px] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#F6EFE6]">
                      {otpChallenge
                        ? otpChallenge.purpose === "register"
                          ? "Verify Email to Create Account"
                          : "Verify Login OTP"
                        : tab === "login"
                        ? "Account Sign In"
                        : "Create Student Account"}
                    </h2>
                    <p className="text-xs text-[#AB9884] mt-0.5">
                      {otpChallenge
                        ? `Enter the 6-digit verification code sent to ${otpChallenge.maskedEmail}`
                        : tab === "login"
                        ? "Enter your Email or Student ID and password to continue"
                        : "Enter your details — OTP verification completes account setup"}
                    </p>
                  </div>
                </div>

                {!otpChallenge && (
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
                )}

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

                {otpChallenge ? (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div className="rounded-2xl bg-[#16100B] border border-[#36271C] p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#B8A592]">
                          Target Email:{" "}
                          <strong className="text-[#F6EFE6]">{otpChallenge.maskedEmail}</strong>
                        </span>
                        <span
                          className={`font-mono font-bold ${
                            otpSecondsLeft > 0 ? "text-[#38C993]" : "text-[#EF6B63]"
                          }`}
                        >
                          {otpSecondsLeft > 0
                            ? `${Math.floor(otpSecondsLeft / 60)}:${String(
                                otpSecondsLeft % 60
                              ).padStart(2, "0")}`
                            : "Expired"}
                        </span>
                      </div>

                      {otpChallenge.deliveryMode === "email" ? (
                        <p className="text-[11px] text-[#38C993]">
                          A 6-digit verification code has been emailed to your inbox. Check spam if
                          it takes a moment.
                        </p>
                      ) : (
                        <div className="rounded-xl bg-[#241B14] border border-[#E5A93C]/40 px-3 py-2 text-xs text-[#F6EFE6] flex items-center justify-between gap-2">
                          <span className="text-[#B8A592]">
                            Email OTP preview code (add Resend API key in Admin for live inbox):
                          </span>
                          <span className="font-mono font-extrabold text-sm tracking-widest text-[#F4BE52] select-all">
                            {otpChallenge.previewCode}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-otp-code"
                        className="block text-xs font-bold text-[#D9C7B4]"
                      >
                        6-Digit Verification Code
                      </label>
                      <input
                        id="auth-otp-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        autoFocus
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-4 py-3 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-center font-mono text-2xl font-extrabold tracking-[0.45em] text-[#F6EFE6] placeholder:text-[#5B4D40] outline-none transition-colors"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otpCode.length !== 6}
                      className="w-full gradient-btn-brand py-2.5 rounded-xl font-extrabold text-sm disabled:opacity-60 cursor-pointer active:scale-[0.99]"
                    >
                      {loading
                        ? "Verifying OTP..."
                        : otpChallenge.purpose === "register"
                        ? "Verify OTP & Create Account"
                        : "Verify OTP & Sign In"}
                    </button>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={resendCooldown > 0 || resending}
                        className="font-semibold text-[#F4BE52] hover:underline disabled:text-[#7B6958] disabled:no-underline"
                      >
                        {resending
                          ? "Sending..."
                          : resendCooldown > 0
                          ? `Resend OTP in ${resendCooldown}s`
                          : "Resend OTP"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpChallenge(null);
                          setOtpCode("");
                          setError(null);
                        }}
                        className="font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
                      >
                        {otpChallenge.purpose === "register"
                          ? "Change Registration Details"
                          : "Change Email / ID / Password"}
                      </button>
                    </div>
                  </form>
                ) : (
                <form onSubmit={handleSubmit}>
                  <div
                    aria-hidden={tab !== "register"}
                    className={`grid transition-[grid-template-rows,opacity,margin] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      tab === "register"
                        ? "grid-rows-[1fr] opacity-100 mb-3"
                        : "grid-rows-[0fr] opacity-0 mb-0 pointer-events-none"
                    }`}
                  >
                    <div
                      className={`min-h-0 ${
                        registerOverflowOpen ? "overflow-visible" : "overflow-hidden"
                      }`}
                    >
                      <div
                        className={`grid grid-cols-1 sm:grid-cols-2 gap-3 pb-0.5 transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          tab === "register" ? "translate-y-0" : "-translate-y-2"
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
                            required={tab === "register"}
                            disabled={tab !== "register"}
                            tabIndex={tab === "register" ? 0 : -1}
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
                    </div>
                  </div>

                  <div className="space-y-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-bold text-[#D9C7B4]"
                    >
                      {tab === "login" ? "Email Address or Student ID" : "Email Address"}
                    </label>
                    <input
                      id="auth-email"
                      type={tab === "login" ? "text" : "email"}
                      required
                      autoComplete={tab === "login" ? "username" : "email"}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={tab === "login" ? "you@example.com or JP-123456" : "you@example.com"}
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
                      ? "Sending OTP..."
                      : tab === "login"
                      ? "Sign In with OTP"
                      : "Continue with OTP Verification"}
                  </button>
                  </div>
                </form>
                )}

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
                  <img
                    src="/google-logo.svg"
                    alt=""
                    aria-hidden="true"
                    width={18}
                    height={18}
                    className="h-[18px] w-[18px] shrink-0"
                  />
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
