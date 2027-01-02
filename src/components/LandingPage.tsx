"use client";

import React from "react";
import Link from "next/link";
import type { User } from "@/types";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { MagneticLink, VelocityTiltCard } from "./MotionPrimitives";

interface LandingPageProps {
  qCount: number;
  pCount: number;
  currentUser?: User | null;
}

export function LandingPage({ qCount, pCount, currentUser }: LandingPageProps) {
  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#0D0907] text-[#F6EFE6]">
      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-16">
        {/* Framed Espresso & Amber Hero Section (Navbar hidden per preference) */}
        <section className="animate-reveal">
          <VelocityTiltCard
            perspective={1350}
            intensity={0.78}
            className="gradient-frame-brand p-[2px] rounded-[36px] shadow-2xl"
          >
          <div className="soft-blush-card rounded-[34px] overflow-hidden">
            <div className="px-7 py-10 sm:px-12 sm:py-14 lg:px-16 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              {/* Hero Left Copy */}
              <div className="lg:col-span-7 space-y-7 min-w-0">
                <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-[#221912] border border-[#E5A93C]/30 text-xs font-bold text-[#F4BE52] shadow-sm animate-reveal">
                  2002–2026 JEE Main &amp; AIEEE PYQ Suite · Solved Exam Archive
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-extrabold tracking-[-0.035em] leading-[1.06] text-[#F6EFE6] animate-reveal-delay-1">
                  <span className="gradient-text-brand">Smart practice</span>
                  <br />
                  for JEE Main
                  <br />
                  rank mastery
                </h1>

                <p className="text-[#B8A592] text-base sm:text-lg leading-relaxed max-w-xl animate-reveal-delay-2">
                  Customize subjects, syllabus units, chapters, difficulty, and timer across{" "}
                  <strong className="text-[#F6EFE6]">{qCount.toLocaleString()}+ solved PYQs</strong>{" "}
                  plus all <strong className="text-[#F6EFE6]">{pCount} Official Shift PDFs</strong>{" "}
                  in real NTA CBT mock mode with step-by-step solutions.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1 animate-reveal-delay-3">
                  {currentUser ? (
                    <>
                      <MagneticLink
                        href="/mock-test"
                        className="gradient-btn-brand px-7 py-3.5 rounded-2xl font-extrabold text-sm inline-flex items-center"
                      >
                        Start Mock Test
                      </MagneticLink>
                      <MagneticLink
                        href="/dashboard"
                        className="bg-[#211811] hover:bg-[#2B2017] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-[#F6EFE6] px-6 py-3.5 rounded-2xl font-bold text-sm inline-flex items-center shadow-sm transition-colors"
                      >
                        Open Dashboard
                      </MagneticLink>
                      {currentUser.role === "admin" && (
                        <MagneticLink
                          href="/admin"
                          strength={7}
                          className="px-5 py-3.5 rounded-2xl bg-[#E5A93C]/15 border border-[#E5A93C]/40 text-[#F4BE52] hover:bg-[#E5A93C]/25 font-bold text-sm inline-flex items-center transition-colors"
                        >
                          Admin Panel
                        </MagneticLink>
                      )}
                    </>
                  ) : (
                    <>
                      <MagneticLink
                        href="/login"
                        className="gradient-btn-brand px-7 py-3.5 rounded-2xl font-extrabold text-sm inline-flex items-center"
                      >
                        Sign In to Portal
                      </MagneticLink>
                      <MagneticLink
                        href="/login?tab=register"
                        className="bg-[#211811] hover:bg-[#2B2017] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-[#F6EFE6] px-6 py-3.5 rounded-2xl font-bold text-sm inline-flex items-center shadow-sm transition-colors"
                      >
                        Create Student Account
                      </MagneticLink>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-[#AB9884] pt-1">
                  <span>{qCount.toLocaleString()}+ Verified Questions</span>
                  <span>Zero-Repeat Mock Engine</span>
                  <span>Saved Progress &amp; Reports</span>
                </div>
              </div>

              {/* Hero Right Velocity-Tilt Showcase Card */}
              <div className="lg:col-span-5 flex justify-center lg:justify-end animate-reveal-delay-2 min-w-0">
                <VelocityTiltCard
                  intensity={0.55}
                  className="w-full max-w-[360px] rounded-[30px] bg-[#120D09] text-[#F6EFE6] p-6 shadow-[0_30px_70px_-15px_rgba(0,0,0,0.85)] border border-[#3E2D20] space-y-5"
                >
                  <div className="flex items-center justify-between text-xs text-[#AB9884]">
                    <span className="font-bold text-[#F6EFE6]">NTA CBT Simulator</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#241B14] border border-[#E5A93C]/30 text-[11px] text-[#F4BE52] font-bold">
                      +4 / -1 Marking
                    </span>
                  </div>

                  {/* Animated Performance Bars */}
                  <div className="rounded-2xl bg-[#1A130D] border border-[#36271C] p-4">
                    <div className="flex items-end justify-between h-14 gap-1.5">
                      {[42, 68, 55, 86, 72, 94, 64, 84, 92, 58, 80, 90].map((h, i) => (
                        <span
                          key={i}
                          style={{
                            height: `${h}%`,
                            animationDelay: `${i * 160}ms`,
                          }}
                          className={`flex-1 rounded-full animate-bar-breathe ${
                            i % 3 === 0
                              ? "bg-[#E5A93C]"
                              : i % 3 === 1
                              ? "bg-[#CF6D28]"
                              : "bg-[#4A382A]"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between mt-3.5 text-xs text-[#AB9884]">
                      <span className="font-mono text-[#F6EFE6]">03:00:00</span>
                      <span className="text-[#38C993] font-semibold">Zero-Repeat</span>
                    </div>
                  </div>

                  {/* Inner Card */}
                  <div className="bg-[#211811] text-[#F6EFE6] rounded-2xl p-4 border border-[#3E2D20] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">PCM Chapter Filter</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#E5A93C]/15 text-[#F4BE52] font-bold text-[10px]">
                        2002–2026
                      </span>
                    </div>
                    <p className="text-xs text-[#B8A592] leading-relaxed">
                      Pick Organic Chemistry, Mechanics, or Calculus units and get instant
                      step-by-step solutions after every attempt.
                    </p>
                  </div>

                  {/* Bottom Stats */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#1A130D] border border-[#36271C] px-3.5 py-2.5">
                      <div className="text-[#AB9884] text-[11px]">Question Bank</div>
                      <div className="text-[#F6EFE6] font-bold text-sm mt-0.5">
                        {qCount.toLocaleString()}+ Qs
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#1A130D] border border-[#36271C] px-3.5 py-2.5">
                      <div className="text-[#AB9884] text-[11px]">Official Shifts</div>
                      <div className="text-[#38C993] font-bold text-sm mt-0.5">
                        {pCount} Papers
                      </div>
                    </div>
                  </div>
                </VelocityTiltCard>
              </div>
            </div>

            {/* Bottom Strip Inside Hero Frame */}
            <div
              id="pyq-bank"
              className="bg-[#120D09]/95 border-t border-[#36271C] px-7 sm:px-12 py-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#AB9884]">
                <span>
                  {currentUser
                    ? "Every session saves your answers, marks, time spent, and full chapter analytics."
                    : "Free student account required — sign in once to launch tests and save chapter analytics."}
                </span>
                <Link
                  href={currentUser ? "/reports" : "/login?next=%2Freports"}
                  className="text-[#F4BE52] hover:underline font-semibold"
                >
                  {currentUser ? "Open Reports & Analytics" : "Sign in for Reports & Analytics"}
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                {[
                  { href: "/practice", title: "Practice Studio", sub: "Topic & Unit Drills" },
                  { href: "/mock-test", title: "NTA Mock CBT", sub: "Custom & 2002–2026 PYQs" },
                  { href: "/reports", title: "Deep Reports", sub: "Filterable Analytics" },
                  { href: "/archive", title: `${pCount} Official PDFs`, sub: "Split-Screen CBT OMR" },
                ].map((tile) => {
                  const targetHref = currentUser
                    ? tile.href
                    : `/login?next=${encodeURIComponent(tile.href)}`;
                  return (
                    <Link
                      key={tile.href}
                      href={targetHref}
                      className="py-3 px-3 rounded-xl bg-[#1A130D] hover:bg-[#241B14] border border-[#36271C] hover:border-[#E5A93C]/50 transition-all duration-200 hover:-translate-y-0.5 flex flex-col items-center justify-between gap-1.5"
                    >
                      <div>
                        <div className="text-sm font-extrabold text-[#F6EFE6]">{tile.title}</div>
                        <div className="text-xs text-[#AB9884] mt-0.5">{tile.sub}</div>
                      </div>
                      {!currentUser && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#241B14] border border-[#E5A93C]/25 text-[#F4BE52]">
                          Sign in required
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
          </VelocityTiltCard>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#E5A93C]">
              How It Works
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F6EFE6] tracking-tight">
              From syllabus selection to detailed rank analytics in 3 steps
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                step: "01",
                title: "Customize Every Parameter",
                desc: "Choose Physics, Chemistry, Maths, whole units like Organic Chemistry, specific chapters, year (2002–2026), difficulty, and exact question count.",
              },
              {
                step: "02",
                title: "Solve in Practice or NTA Mock Mode",
                desc: "Practice with instant formula hints and step-by-step solutions, or run timed NTA CBT mocks where questions never repeat across sessions.",
              },
              {
                step: "03",
                title: "Inspect Deep Reports & Weak Chapters",
                desc: "Filter historical tests by mode, subject, difficulty, and date range. Spot low-accuracy chapters and bookmark tricky questions for revision.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="espresso-card espresso-card-interactive rounded-3xl p-7 space-y-3"
              >
                <span className="inline-block px-2.5 py-1 rounded-lg bg-[#E5A93C]/15 border border-[#E5A93C]/30 text-[#F4BE52] text-xs font-extrabold">
                  Step {item.step}
                </span>
                <h3 className="text-base font-bold text-[#F6EFE6]">{item.title}</h3>
                <p className="text-sm text-[#B8A592] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Core Features Grid */}
        <section id="features" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#E47838]">
              Built for Serious Aspirants
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F6EFE6] tracking-tight">
              Everything required to master JEE Main PYQs
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              {
                title: `${qCount.toLocaleString()}+ Interactive PYQs (2002–2026)`,
                desc: "Filter by any single exam year or full 25-year corpus with clean math rendering, MCQ & numerical types, and complete step-by-step explanations.",
              },
              {
                title: `Split-Screen CBT OMR for ${pCount} Shift PDFs`,
                desc: "Open any original JEE Main / AIEEE shift paper beside an interactive OMR + countdown timer, verify against official keys, and save scores to Reports.",
              },
              {
                title: "Unit-Wise & Chapter-Wise Customizer",
                desc: "Select entire units like Electromagnetism, Calculus, or Organic Chemistry in one click or drill individual chapters with custom +4/-1 marking.",
              },
              {
                title: "Account-Synced Progress & Analytics",
                desc: "Sign in so every mock test attempt, accuracy trend, bookmark, and solution history stays saved to your personal profile.",
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="espresso-card espresso-card-interactive rounded-3xl p-7 space-y-1.5"
              >
                <h3 className="text-base font-bold text-[#F6EFE6]">{feat.title}</h3>
                <p className="text-sm text-[#B8A592] leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#E5A93C]">FAQ</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F6EFE6] tracking-tight">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                q: "How are my test records and mock analytics stored?",
                a: "Every student signs in with a secure account, and all mock attempts, chapter accuracy, and bookmarks stay saved safely in your personal profile.",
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
                a: "Every submitted answer, timing per question, score, accuracy percentage, and step-by-step solution stays stored in the database under Reports.",
              },
            ].map((item) => (
              <div
                key={item.q}
                className="espresso-card espresso-card-interactive rounded-2xl p-6 space-y-2"
              >
                <h3 className="text-sm font-bold text-[#F6EFE6]">{item.q}</h3>
                <p className="text-xs sm:text-sm text-[#B8A592] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final Bottom CTA */}
        <section className="gradient-frame-brand p-[2px] rounded-[30px] shadow-md">
          <div className="soft-blush-card rounded-[28px] px-7 py-10 sm:px-12 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 text-center md:text-left">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F6EFE6] tracking-tight">
                Ready to start your next{" "}
                <span className="gradient-text-brand">JEE mock test?</span>
              </h2>
              <p className="text-sm text-[#B8A592]">
                {currentUser
                  ? `Jump right into all ${qCount.toLocaleString()}+ solved PYQs and ${pCount} official shift papers immediately.`
                  : `Sign in or create a free student account to unlock all ${qCount.toLocaleString()}+ solved PYQs and ${pCount} official shift papers.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {currentUser ? (
                <>
                  <MagneticLink
                    href="/archive"
                    className="bg-[#211811] hover:bg-[#2B2017] border border-[#3E2D20] hover:border-[#E5A93C]/50 text-[#F6EFE6] px-5 py-3 rounded-2xl font-bold text-sm inline-flex items-center shadow-sm"
                  >
                    Explore {pCount} Shifts
                  </MagneticLink>
                  <MagneticLink
                    href="/mock-test"
                    className="gradient-btn-brand px-6 py-3 rounded-2xl font-extrabold text-sm inline-flex items-center"
                  >
                    Launch Mock Test
                  </MagneticLink>
                </>
              ) : (
                <>
                  <MagneticLink
                    href="/login?next=%2Farchive"
                    className="bg-[#211811] hover:bg-[#2B2017] border border-[#3E2D20] hover:border-[#E5A93C]/50 text-[#F6EFE6] px-5 py-3 rounded-2xl font-bold text-sm inline-flex items-center shadow-sm"
                  >
                    Sign In for {pCount} Shifts
                  </MagneticLink>
                  <MagneticLink
                    href="/login?tab=register&next=%2Fmock-test"
                    className="gradient-btn-brand px-6 py-3 rounded-2xl font-extrabold text-sm inline-flex items-center"
                  >
                    Create Free Account to Start
                  </MagneticLink>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 pt-2 border-t border-[#36271C]/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[#8E7C6A]">
        <span>
          {BRAND_NAME} — {BRAND_TAGLINE}
        </span>
        <div className="flex items-center gap-4">
          <Link href="/privacy" className="hover:text-[#F4BE52] transition-colors">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-[#F4BE52] transition-colors">
            Terms of Service
          </Link>
        </div>
      </footer>
    </div>
  );
}
