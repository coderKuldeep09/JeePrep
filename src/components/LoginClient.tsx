"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MagneticButton,
  MagneticLink,
  OriginSelect,
  TabPillGlide,
  VelocityTiltCard,
} from "./MotionPrimitives";

interface LoginClientProps {
  googleConfigured: boolean;
  initialTab?: "login" | "register";
  oauthError?: string | null;
  nextPath?: string | null;
}

const ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Google OAuth credentials (GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET) are not configured yet on the server.",
  google_cancelled: "Google sign-in was cancelled. You can sign in with email and password below.",
  google_state_invalid: "Security verification expired during Google sign-in. Please try again.",
  google_token_failed: "Google token exchange failed. Verify Client Secret and Redirect URI.",
  google_profile_failed: "Could not read your verified Google profile. Please try again.",
  google_email_unverified: "Your Google account email is not verified.",
  account_deactivated: "Your account has been deactivated by an administrator.",
  google_callback_error: "Something went wrong during Google sign-in. Please try again.",
};

export function LoginClient({
  googleConfigured,
  initialTab = "login",
  oauthError = null,
  nextPath = null,
}: LoginClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "register">(initialTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [targetExam, setTargetExam] = useState("JEE Main 2026");
  const [error, setError] = useState<string | null>(
    oauthError ? ERROR_MESSAGES[oauthError] ?? "Authentication failed." : null
  );
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = tab === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        tab === "login"
          ? { email, password }
          : { name, email, password, target_exam: targetExam };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        setLoading(false);
        return;
      }

      const role = data.user?.role === "admin" ? "admin" : "student";
      const dest = nextPath || (role === "admin" ? "/admin" : "/dashboard");
      router.push(dest);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0907] text-[#F6EFE6]">
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 flex items-center justify-between">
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

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Pitch Card */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#221912] border border-[#E5A93C]/30 text-xs font-bold text-[#F4BE52]">
              Synced Cloud Postgres Portal · Student &amp; Admin Auth
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-[#F6EFE6]">
              Sign in to{" "}
              <span className="gradient-text-brand">sync your mocks</span> &amp; progress
            </h1>

            <p className="text-sm sm:text-base text-[#B8A592] leading-relaxed">
              Every student account tracks unseen 2002–2025 PYQs, NTA CBT mock scores, chapter
              accuracy, bookmarks, and full solution history permanently in the server database.
              Administrators sign in here to unlock the full management panel.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="espresso-card rounded-2xl p-4 space-y-1">
                <div className="text-xs font-bold text-[#F4BE52]">Student Workspace</div>
                <div className="text-xs text-[#AB9884] leading-relaxed">
                  Custom PCM mocks, instant practice studio, split-screen PYQ archive &amp;
                  analytics.
                </div>
              </div>
              <div className="espresso-card rounded-2xl p-4 space-y-1">
                <div className="text-xs font-bold text-[#38C993]">Admin Console</div>
                <div className="text-xs text-[#AB9884] leading-relaxed">
                  Manage 13,444+ questions, shift PDFs, study notes, user accounts &amp; audit logs.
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
              <div className="soft-blush-card rounded-[26px] p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#F6EFE6]">
                      {tab === "login" ? "Account Sign In" : "Create Student Account"}
                    </h2>
                    <p className="text-xs text-[#AB9884] mt-0.5">
                      {tab === "login"
                        ? "Sign in with your student or admin credentials"
                        : "Register a new student account synced to Postgres"}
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
                  className="w-full justify-center"
                />

                {error && (
                  <div className="rounded-xl bg-[#3A1614]/80 border border-[#EF6B63]/50 px-4 py-3 text-xs font-medium text-[#FFD0CD]">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {tab === "register" && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#D9C7B4]">Full Name</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] placeholder:text-[#7B6958] outline-none transition-colors"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#D9C7B4]">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] placeholder:text-[#7B6958] outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#D9C7B4]">Password</label>
                    <input
                      type="password"
                      required
                      minLength={tab === "register" ? 6 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === "register" ? "Min 6 characters" : "Enter password"}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] placeholder:text-[#7B6958] outline-none transition-colors"
                    />
                  </div>

                  {tab === "register" && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#D9C7B4]">Target Exam</label>
                      <OriginSelect
                        value={targetExam}
                        onChange={setTargetExam}
                        options={[
                          { value: "JEE Main 2026", label: "JEE Main 2026" },
                          { value: "JEE Main 2027", label: "JEE Main 2027" },
                          { value: "JEE Advanced 2026", label: "JEE Advanced 2026" },
                        ]}
                      />
                    </div>
                  )}

                  <MagneticButton
                    type="submit"
                    disabled={loading}
                    strength={6}
                    className="w-full gradient-btn-brand py-3 rounded-xl font-extrabold text-sm disabled:opacity-60"
                  >
                    {loading
                      ? "Please wait..."
                      : tab === "login"
                      ? "Sign In to Portal"
                      : "Create Student Account"}
                  </MagneticButton>
                </form>

                <div className="relative flex items-center justify-center">
                  <div className="border-t border-[#36271C] w-full" />
                  <span className="px-3 bg-[#1A130D] text-[11px] font-semibold text-[#8E7C6A] uppercase tracking-wider">
                    or
                  </span>
                  <div className="border-t border-[#36271C] w-full" />
                </div>

                {googleConfigured ? (
                  <a
                    href="/api/auth/google"
                    className="w-full py-2.5 px-4 rounded-xl bg-[#120D09] hover:bg-[#1E1610] border border-[#3E2D20] hover:border-[#E5A93C]/50 text-sm font-bold text-[#F6EFE6] flex items-center justify-center transition-colors"
                  >
                    Continue with Google
                  </a>
                ) : (
                  <div className="rounded-xl bg-[#120D09] border border-[#36271C] px-4 py-2.5 text-[11px] text-[#AB9884] text-center">
                    Google Sign-In is optional — add{" "}
                    <code className="text-[#F4BE52]">GOOGLE_CLIENT_ID</code> &amp;{" "}
                    <code className="text-[#F4BE52]">GOOGLE_CLIENT_SECRET</code> in env to enable.
                  </div>
                )}

                <div className="text-center text-[11px] text-[#AB9884] pt-1">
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
