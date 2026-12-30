"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, BookOpen, CheckCircle2, FileText, Layers } from "lucide-react";

interface LandingPageProps {
  qCount: number;
  pCount: number;
}

export function LandingPage({ qCount, pCount }: LandingPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-zinc-950">
      {/* Clean Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-semibold text-zinc-950 tracking-tight text-sm"
          >
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-zinc-950 text-white text-[11px] font-bold">
              J
            </span>
            <span>JEE Prep Pro</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-600">
            <Link href="/practice" className="hover:text-zinc-950 transition-colors">
              Practice
            </Link>
            <Link href="/mock-test" className="hover:text-zinc-950 transition-colors">
              Mock Tests
            </Link>
            <Link href="/archive" className="hover:text-zinc-950 transition-colors">
              PYQ Archive
            </Link>
            <Link href="/reports" className="hover:text-zinc-950 transition-colors">
              Reports
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/dashboard"
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors"
            >
              Dashboard
            </Link>
            <Link
              href="/mock-test"
              className="px-3.5 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-xs font-medium text-white transition-colors"
            >
              Start Mock Test
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-zinc-200 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-600">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                <span>2002–2025 JEE Main &amp; AIEEE PYQ Corpus · Free Access</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.08] text-zinc-950">
                Focused practice for JEE Main rank mastery.
              </h1>

              <p className="text-zinc-600 text-base sm:text-lg leading-relaxed max-w-xl">
                Build custom drills or full NTA CBT mock tests across{" "}
                <span className="font-semibold text-zinc-900">{qCount.toLocaleString()}+ solved PYQs</span>{" "}
                and <span className="font-semibold text-zinc-900">{pCount} official shift papers</span>{" "}
                with KaTeX step-by-step solutions and chapter-level analytics.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/mock-test"
                  className="btn-primary px-5 py-2.5 rounded-lg text-sm inline-flex items-center gap-2"
                >
                  <span>Start Mock Test</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/practice"
                  className="btn-secondary px-5 py-2.5 rounded-lg text-sm inline-flex items-center"
                >
                  Custom Practice
                </Link>
                <Link
                  href="/dashboard"
                  className="px-3 py-2.5 text-sm font-medium text-zinc-600 hover:text-zinc-950 transition-colors"
                >
                  Open Overview →
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-zinc-500 border-t border-zinc-100">
                <span>{qCount.toLocaleString()}+ Verified Questions</span>
                <span>Zero-Repeat Question Allocator</span>
                <span>+4 / -1 NTA Marking</span>
              </div>
            </div>

            {/* Clean Product Workspace Preview */}
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-900">NTA CBT Simulator</span>
                  <span className="font-mono text-zinc-500">03:00:00 · +4 / -1</span>
                </div>

                <div className="p-5 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-500">Physics · Electrostatics</span>
                      <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 font-mono text-[11px]">
                        JEE Main 2024
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-800 leading-relaxed">
                      Filter by Physics, Chemistry, or Mathematics units, drill specific chapters,
                      and review step-by-step derivations immediately after submission.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5">
                      <div className="text-[11px] text-zinc-500">Questions</div>
                      <div className="text-sm font-semibold font-mono text-zinc-950 mt-0.5">
                        {qCount.toLocaleString()}+
                      </div>
                    </div>
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5">
                      <div className="text-[11px] text-zinc-500">Shift PDFs</div>
                      <div className="text-sm font-semibold font-mono text-zinc-950 mt-0.5">
                        {pCount}
                      </div>
                    </div>
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5">
                      <div className="text-[11px] text-zinc-500">Engine</div>
                      <div className="text-sm font-semibold text-emerald-700 mt-0.5">
                        Zero-Repeat
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-xs">
                    <span className="text-zinc-500">All attempts saved to Reports</span>
                    <Link
                      href="/archive"
                      className="font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      Browse {pCount} PDFs →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quick Modules Strip */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                href: "/practice",
                icon: BookOpen,
                title: "Practice Studio",
                desc: "Topic, unit, and chapter drills with instant solutions.",
              },
              {
                href: "/mock-test",
                icon: Layers,
                title: "NTA Mock CBT",
                desc: "Timed 3-hour or custom mocks with zero-repeat selection.",
              },
              {
                href: "/archive",
                icon: FileText,
                title: `${pCount} Official PDFs`,
                desc: "Split-screen shift papers paired with interactive OMR.",
              },
              {
                href: "/reports",
                icon: BarChart3,
                title: "Deep Reports",
                desc: "Accuracy trends, time spent, and weak-chapter detection.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="surface-card surface-card-interactive rounded-xl p-5 flex flex-col gap-2.5"
                >
                  <div className="w-8 h-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-700">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-sm font-semibold text-zinc-950">{item.title}</div>
                  <p className="text-xs text-zinc-500 leading-relaxed">{item.desc}</p>
                </Link>
              );
            })}
          </div>

          {/* How It Works */}
          <section id="how-it-works" className="space-y-6">
            <div className="max-w-xl space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Workflow
              </span>
              <h2 className="text-2xl font-bold text-zinc-950 tracking-tight">
                From syllabus selection to rank analytics in three steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  step: "01",
                  title: "Configure Parameters",
                  desc: "Select Physics, Chemistry, or Maths, syllabus units, specific chapters, exam years (2002–2025), difficulty, and question count.",
                },
                {
                  step: "02",
                  title: "Solve in Practice or CBT Mode",
                  desc: "Practice with formula hints and step-by-step derivations, or run timed NTA CBT mocks with unseen question allocation.",
                },
                {
                  step: "03",
                  title: "Review Weak Chapters",
                  desc: "Filter historical tests by mode, subject, and difficulty. Spot low-accuracy topics and bookmark tricky problems for revision.",
                },
              ].map((item) => (
                <div key={item.step} className="surface-card rounded-xl p-6 space-y-2.5">
                  <span className="inline-block font-mono text-xs font-semibold text-indigo-600">
                    {item.step}
                  </span>
                  <h3 className="text-sm font-semibold text-zinc-950">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Core Capabilities */}
          <section id="features" className="space-y-6">
            <div className="max-w-xl space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Capabilities
              </span>
              <h2 className="text-2xl font-bold text-zinc-950 tracking-tight">
                Built for focused JEE Main preparation
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: `${qCount.toLocaleString()}+ Interactive PYQs (2002–2025)`,
                  desc: "Filter by any single exam year or the full 24-year corpus with KaTeX math rendering, MCQ & numerical inputs, and full explanations.",
                },
                {
                  title: `Split-Screen OMR for ${pCount} Official Shift PDFs`,
                  desc: "Open any original JEE Main or AIEEE shift paper beside a live OMR sheet and timer, auto-grade against official keys, and save to Reports.",
                },
                {
                  title: "Unit-Wise & Chapter-Wise Customizer",
                  desc: "Select entire units like Electromagnetism, Calculus, or Organic Chemistry in one click or drill individual chapters with +4/-1 marking.",
                },
                {
                  title: "Zero-Friction Access & Saved History",
                  desc: "Start practicing immediately with no sign-up wall while every attempt, per-question timing, and bookmark is persisted automatically.",
                },
              ].map((feat) => (
                <div key={feat.title} className="surface-card rounded-xl p-6 space-y-1.5">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-zinc-950">{feat.title}</h3>
                      <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">{feat.desc}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* FAQ */}
          <section id="faq" className="space-y-6">
            <div className="max-w-xl space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                FAQ
              </span>
              <h2 className="text-2xl font-bold text-zinc-950 tracking-tight">
                Common questions
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  q: "Do I need an account to start practicing?",
                  a: `No. All ${qCount.toLocaleString()}+ questions, Practice Studio, NTA Mock Tests, Reports, and ${pCount} PYQ PDFs are accessible immediately.`,
                },
                {
                  q: "Do Mock Tests repeat the same questions?",
                  a: "No. The allocator tracks previously seen questions and prioritizes unseen PYQs so repeated mock sessions stay fresh.",
                },
                {
                  q: "Can I practice a single subject or unit?",
                  a: "Yes. Both Practice Studio and Mock Test let you select 1, 2, or 3 subjects and filter down to specific syllabus units or chapters.",
                },
                {
                  q: "Are solutions and reports saved automatically?",
                  a: "Every submitted answer, time per question, score, accuracy, and step-by-step solution is stored under Reports.",
                },
              ].map((item) => (
                <div key={item.q} className="surface-card rounded-xl p-5 space-y-1.5">
                  <h3 className="text-sm font-semibold text-zinc-950">{item.q}</h3>
                  <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Clean Bottom CTA */}
          <section className="surface-card rounded-xl px-6 py-8 sm:px-10 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-1 text-center md:text-left">
              <h2 className="text-xl font-bold text-zinc-950 tracking-tight">
                Ready for your next JEE Main mock test?
              </h2>
              <p className="text-sm text-zinc-600">
                Jump into {qCount.toLocaleString()}+ solved PYQs and {pCount} official shift papers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link href="/archive" className="btn-secondary px-4 py-2 rounded-lg text-xs">
                Explore {pCount} Shifts
              </Link>
              <Link href="/mock-test" className="btn-primary px-5 py-2 rounded-lg text-xs">
                Launch Mock Test
              </Link>
            </div>
          </section>
        </section>
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <span>JEE Mains Prep Pro · 2002–2025 PYQ Suite</span>
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="hover:text-zinc-900 transition-colors">
              Overview
            </Link>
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
