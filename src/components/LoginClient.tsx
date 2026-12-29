"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  Mail,
  Sparkles,
  User,
} from "lucide-react";
import { GoogleIcon } from "./LandingPage";

interface LoginClientProps {
  googleConfigured: boolean;
  initialTab?: "login" | "register";
  oauthError?: string | null;
  callbackOriginHint?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Google OAuth credentials (GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET) are not configured yet on this server.",
  google_cancelled: "Google sign-in was cancelled. You can try again or sign in with email below.",
  google_state_invalid: "Security verification expired during Google sign-in. Please try again.",
  google_token_failed: "Google token exchange failed. Check your Client Secret and Redirect URI.",
  google_profile_failed: "Could not read your verified Google profile. Please try again.",
  google_email_unverified: "Your Google account email is not verified.",
  google_callback_error: "Something went wrong during Google sign-in. Please try again.",
};

export function LoginClient({
  googleConfigured,
  initialTab = "login",
  oauthError = null,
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
  const [showGoogleSetupHelp, setShowGoogleSetupHelp] = useState(
    oauthError === "google_not_configured"
  );
  const [loading, setLoading] = useState(false);

  async function submitAuth(e: React.FormEvent) {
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
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aspirant@jeeprep.in",
          password: "jee2026",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Demo login failed");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  function handleGoogleClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!googleConfigured) {
      e.preventDefault();
      setShowGoogleSetupHelp(true);
      setError(ERROR_MESSAGES.google_not_configured);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-10">
      <div className="max-w-5xl w-full mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#14141F] px-3.5 py-2 rounded-xl bg-white/80 border border-slate-200/80 shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Landing Page
          </Link>
          <div className="flex items-center gap-2 font-extrabold text-[#14141F] text-sm">
            <div className="w-8 h-8 rounded-xl bg-[#14141F] text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-[#FF8659]" />
            </div>
            JEE<span className="gradient-text-brand">Prep</span>
          </div>
        </div>

        <div className="gradient-frame-brand p-1.5 sm:p-2 rounded-[34px] shadow-[0_24px_60px_-18px_rgba(110,69,255,0.28)]">
          <div className="soft-blush-card rounded-[28px] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Highlights */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-rose-100 text-xs font-bold text-[#14141F]">
                <Sparkles className="w-3.5 h-3.5 text-[#6E45FF]" />
                Student Portal &amp; Progress Sync
              </div>

              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#14141F] leading-tight">
                Sign in to unlock <span className="gradient-text-brand">12,252+ PYQs</span>
              </h1>

              <p className="text-sm text-slate-600 leading-relaxed">
                Keep your custom mock tests, solved paper scores, accuracy trends, and bookmarked
                problems synced across every session.
              </p>

              <div className="space-y-3 text-xs font-semibold text-slate-700">
                {[
                  "Google OAuth 2.0 & Email/Password sign-in",
                  "Zero-repeat NTA CBT Mock Test simulator",
                  "All 173 Official Shift PDFs (2002–2025) with OMR",
                  "Deep chapter-wise analytics & KaTeX solutions",
                ].map((txt) => (
                  <div key={txt} className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{txt}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Auth Card */}
            <div className="lg:col-span-7 bg-white rounded-3xl border border-rose-100/80 p-6 sm:p-8 shadow-sm space-y-5">
              {/* Continue with Google Button */}
              <a
                href="/api/auth/google"
                onClick={handleGoogleClick}
                className="w-full py-3 px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-[#14141F] font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-all"
              >
                <GoogleIcon className="w-4 h-4" />
                Continue with Google
              </a>

              {showGoogleSetupHelp && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    Google OAuth Setup Required in Environment Variables
                  </div>
                  <p className="text-amber-800 leading-relaxed">
                    Google Cloud Console me OAuth Client ID banakar{" "}
                    <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">.env.local</code>{" "}
                    (local) ya Vercel Environment Variables me add karein:
                  </p>
                  <pre className="p-2.5 rounded-xl bg-white border border-amber-200 font-mono text-[11px] overflow-x-auto text-slate-800">
{`GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret`}
                  </pre>
                  <p className="text-[11px] text-amber-800">
                    Authorized Redirect URI:{" "}
                    <code className="font-mono font-bold">
                      {typeof window !== "undefined"
                        ? `${window.location.origin}/api/auth/google/callback`
                        : "http://localhost:3000/api/auth/google/callback"}
                    </code>
                  </p>
                </div>
              )}

              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 shrink-0">
                  or with email
                </span>
                <div className="border-t border-slate-200 w-full" />
              </div>

              {/* Login / Register Toggle */}
              <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setTab("login");
                    setError(null);
                  }}
                  className={`py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                    tab === "login"
                      ? "bg-white text-[#14141F] shadow-sm"
                      : "text-slate-600 hover:text-[#14141F]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("register");
                    setError(null);
                  }}
                  className={`py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                    tab === "register"
                      ? "bg-white text-[#14141F] shadow-sm"
                      : "text-slate-600 hover:text-[#14141F]"
                  }`}
                >
                  Create Account
                </button>
              </div>

              {error && !showGoogleSetupHelp && (
                <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={submitAuth} className="space-y-4">
                {tab === "register" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Aarav Sharma"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6E45FF]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6E45FF]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6E45FF]"
                    />
                  </div>
                </div>

                {tab === "register" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Target Exam
                    </label>
                    <select
                      value={targetExam}
                      onChange={(e) => setTargetExam(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#6E45FF]"
                    >
                      <option value="JEE Main 2026">JEE Main 2026</option>
                      <option value="JEE Main 2027">JEE Main 2027</option>
                      <option value="JEE Main + Advanced">JEE Main + Advanced</option>
                    </select>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="gradient-btn-brand w-full py-3 px-4 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {loading
                    ? "Please wait..."
                    : tab === "login"
                    ? "Sign In to Dashboard"
                    : "Create Account & Start"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100 text-[#6E45FF] font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  1-Click Demo Aspirant Login (aspirant@jeeprep.in)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
