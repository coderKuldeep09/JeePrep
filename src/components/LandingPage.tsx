"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  FileArchive,
  Layers,
  ShieldCheck,
  Sliders,
  Sparkles,
  Timer,
} from "lucide-react";

interface LandingPageProps {
  qCount: number;
  pCount: number;
  isLoggedIn: boolean;
}

export function GoogleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function LandingPage({ qCount, pCount, isLoggedIn }: LandingPageProps) {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Floating SaaS Navigation */}
      <header className="sticky top-0 z-30 pt-4 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto rounded-2xl bg-white/85 backdrop-blur-md border border-white/90 shadow-[0_8px_30px_rgb(20,20,31,0.05)] px-4 sm:px-7 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-[#14141F] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <Sparkles className="w-4 h-4 text-[#FF8659]" />
            </div>
            <span className="font-extrabold text-[#14141F] tracking-tight text-base">
              JEE<span className="gradient-text-brand">Prep</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <a href="#how-it-works" className="hover:text-[#14141F] transition-colors">
              How it works
            </a>
            <a href="#features" className="hover:text-[#14141F] transition-colors">
              Features
            </a>
            <a href="#pyq-bank" className="hover:text-[#14141F] transition-colors">
              PYQ Bank
            </a>
            <a href="#faq" className="hover:text-[#14141F] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isLoggedIn ? (
              <Link
                href="/"
                className="gradient-btn-brand text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                Open Dashboard <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#14141F] text-xs sm:text-sm font-semibold transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/login?tab=register"
                  className="gradient-btn-brand text-white px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  Start Free <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-16">
        {/* Framed SaaS Hero Section matching reference layout */}
        <section className="gradient-frame-brand p-2 sm:p-2.5 rounded-[36px] shadow-[0_24px_65px_-18px_rgba(110,69,255,0.28)]">
          <div className="soft-blush-card rounded-[28px] overflow-hidden border border-white/80">
            <div className="px-7 py-10 sm:px-12 sm:py-14 lg:px-16 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              {/* Hero Left Copy */}
              <div className="lg:col-span-7 space-y-7">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-rose-100 text-xs font-bold text-[#14141F] shadow-sm">
                  <Sparkles className="w-3.5 h-3.5 text-[#6E45FF]" />
                  2002–2025 JEE Main &amp; AIEEE Complete PYQ Suite
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-extrabold tracking-[-0.035em] leading-[1.06] text-[#14141F]">
                  <span className="gradient-text-brand">Smart practice</span>
                  <br />
                  for JEE Main
                  <br />
                  rank mastery
                </h1>

                <p className="text-slate-600 text-base sm:text-lg leading-relaxed max-w-xl">
                  Customize subjects, syllabus units, chapters, difficulty, and timer across{" "}
                  <strong className="text-[#14141F]">{qCount.toLocaleString()}+ solved PYQs</strong>{" "}
                  plus all <strong className="text-[#14141F]">{pCount} Official Shift PDFs</strong>{" "}
                  in real NTA CBT mock mode with step-by-step solutions.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <a
                    href={isLoggedIn ? "/" : "/api/auth/google"}
                    className="bg-white hover:bg-slate-50 border border-slate-200 text-[#14141F] px-6 py-3.5 rounded-2xl font-bold text-sm inline-flex items-center gap-2.5 shadow-sm transition-all"
                  >
                    <GoogleIcon className="w-4 h-4" />
                    Continue with Google
                  </a>

                  <Link
                    href={isLoggedIn ? "/mock-test" : "/login?tab=register"}
                    className="gradient-btn-brand text-white px-7 py-3.5 rounded-2xl font-semibold text-sm inline-flex items-center gap-2 transition-all"
                  >
                    {isLoggedIn ? "Launch Mock Test" : "Start Free with Email"}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-500 pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    {qCount.toLocaleString()}+ Verified Questions
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Zero-Repeat Mock Engine
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Full Reports &amp; Solutions
                  </span>
                </div>
              </div>

              {/* Hero Right Interactive Showcase Card */}
              <div className="lg:col-span-5 flex justify-center lg:justify-end">
                <div className="w-full max-w-[360px] rounded-[30px] bg-[#0B0C10] text-white p-6 shadow-[0_28px_60px_-15px_rgba(11,12,16,0.45)] border border-slate-800 space-y-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-semibold text-white">NTA CBT Simulator</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] text-rose-300 font-semibold">
                      +4 / -1 Marking
                    </span>
                  </div>

                  {/* Mock Performance Bars */}
                  <div className="rounded-2xl bg-[#14161D] border border-slate-800/80 p-4">
                    <div className="flex items-end justify-between h-14 gap-1.5">
                      {[42, 68, 55, 86, 72, 94, 64, 84, 92, 58, 80, 90].map((h, i) => (
                        <span
                          key={i}
                          style={{ height: `${h}%` }}
                          className={`flex-1 rounded-full ${
                            i % 3 === 0
                              ? "bg-[#6E45FF]"
                              : i % 3 === 1
                              ? "bg-[#FF8259]"
                              : "bg-slate-600"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between mt-3.5 text-xs text-slate-400">
                      <span className="flex items-center gap-1.5 font-mono text-white">
                        <Clock className="w-3.5 h-3.5 text-[#FF8259]" /> 03:00:00
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                        <Sparkles className="w-3.5 h-3.5" /> Auto-Synced
                      </span>
                    </div>
                  </div>

                  {/* Floating Inner Card */}
                  <div className="bg-white text-[#14141F] rounded-2xl p-4 shadow-md space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">PCM Chapter Filter</span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#6E45FF] font-bold text-[10px]">
                        2002–2025
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Pick Organic Chemistry, Mechanics, or Calculus units and get instant KaTeX
                      step-by-step solutions after every attempt.
                    </p>
                  </div>

                  {/* Bottom Stats */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#14161D] px-3.5 py-2.5">
                      <div className="text-slate-400 text-[11px]">Question Bank</div>
                      <div className="text-white font-bold text-sm mt-0.5">
                        {qCount.toLocaleString()}+ Qs
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#14161D] px-3.5 py-2.5">
                      <div className="text-slate-400 text-[11px]">Official Shifts</div>
                      <div className="text-emerald-400 font-bold text-sm mt-0.5">
                        {pCount} Papers
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Strip Inside Hero Frame */}
            <div
              id="pyq-bank"
              className="bg-white/95 border-t border-rose-100/80 px-7 sm:px-12 py-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600">
                <span>
                  Every session saves your answers, marks, time spent, and full chapter analytics.
                </span>
                <Link
                  href={isLoggedIn ? "/" : "/login"}
                  className="text-[#D45B5B] hover:underline font-semibold inline-flex items-center gap-1"
                >
                  Sign in to track progress <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="py-2.5 px-3 rounded-xl bg-rose-50/40 border border-rose-100/70">
                  <div className="text-sm font-extrabold text-[#14141F]">Physics</div>
                  <div className="text-xs text-slate-500 mt-0.5">Mechanics · EM · Modern</div>
                </div>
                <div className="py-2.5 px-3 rounded-xl bg-rose-50/40 border border-rose-100/70">
                  <div className="text-sm font-extrabold text-[#14141F]">Chemistry</div>
                  <div className="text-xs text-slate-500 mt-0.5">Organic · Inorganic · Physical</div>
                </div>
                <div className="py-2.5 px-3 rounded-xl bg-rose-50/40 border border-rose-100/70">
                  <div className="text-sm font-extrabold text-[#14141F]">Mathematics</div>
                  <div className="text-xs text-slate-500 mt-0.5">Calculus · Algebra · 3D</div>
                </div>
                <div className="py-2.5 px-3 rounded-xl bg-rose-50/40 border border-rose-100/70">
                  <div className="text-sm font-extrabold text-[#14141F]">{pCount} Official PDFs</div>
                  <div className="text-xs text-slate-500 mt-0.5">Split-Screen CBT OMR Mode</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#6E45FF]">
              How It Works
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#14141F] tracking-tight">
              From syllabus selection to detailed rank analytics in 3 steps
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                step: "01",
                title: "Customize Every Parameter",
                desc: "Choose Physics, Chemistry, Maths, whole units like Organic Chemistry, specific chapters, year (2002–2025), difficulty, and exact question count.",
                icon: Sliders,
              },
              {
                step: "02",
                title: "Solve in Practice or NTA Mock Mode",
                desc: "Practice with instant formula hints and step-by-step solutions, or run timed NTA CBT mocks where questions never repeat across sessions.",
                icon: Timer,
              },
              {
                step: "03",
                title: "Inspect Deep Reports & Weak Chapters",
                desc: "Filter historical tests by mode, subject, difficulty, and date range. Spot low-accuracy chapters and bookmark tricky questions for revision.",
                icon: BarChart3,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="bg-white/95 rounded-3xl border border-white p-7 shadow-[0_10px_35px_rgb(20,20,31,0.04)] space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-[#6E45FF] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-extrabold text-slate-300">{item.step}</span>
                  </div>
                  <h3 className="text-base font-bold text-[#14141F]">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Core Features Grid */}
        <section id="features" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#FF8259]">
              Built for Serious Aspirants
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#14141F] tracking-tight">
              Everything required to master JEE Main PYQs
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              {
                title: `${qCount.toLocaleString()}+ Interactive PYQs (2002–2025)`,
                desc: "Filter by any single exam year or full 24-year corpus with clean LaTeX math, MCQ & numerical types, and complete step-by-step explanations.",
                icon: BookOpenCheck,
              },
              {
                title: `Split-Screen CBT OMR for ${pCount} Shift PDFs`,
                desc: "Open any original JEE Main / AIEEE shift paper beside an interactive OMR + countdown timer, verify against official keys, and save scores to Reports.",
                icon: FileArchive,
              },
              {
                title: "Unit-Wise & Chapter-Wise Customizer",
                desc: "Select entire units like Electromagnetism, Calculus, or Organic Chemistry in one click or drill individual chapters with custom +4/-1 marking.",
                icon: Layers,
              },
              {
                title: "Google Sign-In & Persistent History",
                desc: "Sign in securely with Google or email/password so every test attempt, accuracy trend, bookmarked question, and custom question stays saved to your profile.",
                icon: ShieldCheck,
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="bg-white/95 rounded-3xl border border-white p-7 shadow-[0_10px_35px_rgb(20,20,31,0.04)] flex items-start gap-4"
                >
                  <div className="w-11 h-11 rounded-2xl bg-[#14141F] text-white flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-[#FF8659]" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-[#14141F]">{feat.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#6E45FF]">FAQ</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#14141F] tracking-tight">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                q: "Can I sign in with my Google account?",
                a: "Yes! Click Continue with Google on the landing or login page to sign in using Google OAuth 2.0, or create an email/password account.",
              },
              {
                q: "Do Mock Tests repeat the same questions every time?",
                a: "No. Our mock allocator tracks every question you have seen and prioritizes unseen PYQs plus fresh parameter variations so repeated mocks stay unique.",
              },
              {
                q: "Can I practice single subjects like only Organic Chemistry?",
                a: "Yes. Both Practice Studio and Custom Mock Test let you pick 1, 2, or 3 subjects and filter by main syllabus units or individual chapters.",
              },
              {
                q: "Are solutions and historical reports saved in the database?",
                a: "Every submitted answer, timing per question, score, accuracy percentage, and step-by-step solution stays stored in your account reports.",
              },
            ].map((item) => (
              <div
                key={item.q}
                className="bg-white/95 rounded-2xl border border-slate-200/80 p-6 space-y-2"
              >
                <h3 className="text-sm font-bold text-[#14141F]">{item.q}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final Bottom CTA */}
        <section className="gradient-frame-brand p-1.5 rounded-[30px] shadow-md">
          <div className="soft-blush-card rounded-[24px] px-7 py-10 sm:px-12 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 text-center md:text-left">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#14141F] tracking-tight">
                Ready to start your next <span className="gradient-text-brand">JEE mock test?</span>
              </h2>
              <p className="text-sm text-slate-600">
                Sign in with Google or email to unlock all {qCount.toLocaleString()}+ PYQs and{" "}
                {pCount} official shift papers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={isLoggedIn ? "/" : "/api/auth/google"}
                className="bg-white hover:bg-slate-50 border border-slate-200 text-[#14141F] px-5 py-3 rounded-2xl font-bold text-sm inline-flex items-center gap-2 shadow-sm"
              >
                <GoogleIcon className="w-4 h-4" />
                Continue with Google
              </a>
              <Link
                href={isLoggedIn ? "/mock-test" : "/login"}
                className="gradient-btn-brand text-white px-6 py-3 rounded-2xl font-semibold text-sm inline-flex items-center gap-2"
              >
                {isLoggedIn ? "Go to Mock Test" : "Sign In"} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
