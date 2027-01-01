import Link from "next/link";
import type { Metadata } from "next";
import { BRAND_CONTACT_EMAIL, BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `Comprehensive Terms of Service covering acceptable use, account rules, intellectual property, disclaimers, payments, and liability on ${BRAND_NAME}.`,
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#0D0907] text-[#F6EFE6] px-4 py-10 sm:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="text-lg font-extrabold tracking-tight text-[#F6EFE6] hover:text-[#F4BE52] transition-colors"
          >
            JEE<span className="gradient-text-brand">Prep</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/privacy"
              className="px-3.5 py-2 rounded-xl border border-[#36271C] bg-[#16100B] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#B8A592] hover:text-[#F6EFE6] transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl border border-[#36271C] bg-[#16100B] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#F4BE52] hover:text-[#F6EFE6] transition-colors"
            >
              Sign In
            </Link>
          </div>
        </header>

        <article className="espresso-card rounded-3xl p-6 sm:p-10 space-y-7 text-sm text-[#B8A592] leading-relaxed">
          <div className="space-y-2 border-b border-[#36271C] pb-5">
            <span className="inline-block px-3 py-1 rounded-full bg-[#221912] border border-[#E5A93C]/30 text-[11px] font-bold text-[#F4BE52]">
              {BRAND_NAME} Terms &amp; Conditions
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F6EFE6]">Terms of Service</h1>
            <p className="text-xs text-[#8E7C6A]">
              Effective &amp; Last Updated: January 2027 · Governing usage of {BRAND_NAME}
            </p>
          </div>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              1. Acceptance &amp; Educational Purpose
            </h2>
            <p>
              By creating an account or accessing {BRAND_NAME}, you agree to be bound by these Terms
              of Service and our{" "}
              <Link href="/privacy" className="text-[#F4BE52] hover:underline font-semibold">
                Privacy Policy
              </Link>
              . {BRAND_NAME} provides JEE Main and AIEEE previous year question banks, split-screen
              CBT OMR paper practice, study notes, and performance analytics strictly for personal,
              non-commercial exam preparation unless explicitly authorized in writing.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              2. User Responsibilities &amp; Acceptable Usage
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Provide accurate registration details and keep your login password and active
                browser sessions secure. You are responsible for activity performed under your
                account.
              </li>
              <li>
                Use practice sessions, mock tests, PDF archives, and custom question tools fairly
                for individual study. Do not share credentials across multiple unrelated users or
                impersonate another student or administrator.
              </li>
              <li>
                Custom questions or study entries you submit must be lawful, relevant to JEE
                preparation, and free of infringing, offensive, or malicious content.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              3. Restrictions Against Unauthorized Access, Scraping &amp; Misuse
            </h2>
            <p>You agree not to, directly or indirectly:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Use bots, headless browsers, automated scripts, or crawlers to scrape, bulk-export,
                or mirror the question database, solutions, PDF streams, or diagrams without written
                permission.
              </li>
              <li>
                Attempt unauthorized access to administrative endpoints (
                <code className="text-[#F4BE52]">/admin</code>,{" "}
                <code className="text-[#F4BE52]">/api/admin/*</code>), probe server infrastructure,
                bypass authentication checks, or forge session/OAuth tokens.
              </li>
              <li>
                Flood APIs with excessive automated traffic, upload malformed payloads, or degrade
                platform availability for other students.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              4. Account Suspension &amp; Termination Conditions
            </h2>
            <p>
              {BRAND_NAME} administrators reserve the right to deactivate (
              <code className="text-[#F4BE52]">is_active = false</code>), restrict, or permanently
              delete any account without prior notice if we detect automated scraping, credential
              abuse, security probing, repeated policy violations, or deceptive conduct.
              Administrative actions are logged for security review. You may also stop using the
              platform or request permanent account deletion at any time by contacting us.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              5. Intellectual Property &amp; Copyright Ownership
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                The {BRAND_NAME} web application, UI design, CBT simulator code, analytics workflows,
                and curated metadata remain the intellectual property of {BRAND_NAME} and its
                maintainers.
              </li>
              <li>
                Historical JEE Main / AIEEE examination questions and official shift papers belong
                to the National Testing Agency (NTA) or respective original examining authorities
                and are surfaced here strictly for educational practice, commentary, and archival
                reference.
              </li>
              <li>
                If you believe any third-party content hosted or linked on the platform infringes
                valid copyright, contact{" "}
                <span className="text-[#F4BE52] font-semibold">{BRAND_CONTACT_EMAIL}</span> with
                details for prompt review and removal.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              6. Educational Content Accuracy &amp; Disclaimers
            </h2>
            <p>
              While we verify official answer keys, KaTeX equations, numerical tolerances, and
              step-by-step explanations carefully, human, OCR, or official key-revision discrepancies
              can occasionally occur. {BRAND_NAME} is an independent educational tool and is{" "}
              <strong className="text-[#F6EFE6]">
                not affiliated with, endorsed by, or officially connected to the National Testing
                Agency (NTA) or IITs/NITs
              </strong>
              . Analytics, mock scores, and accuracy metrics are informational study indicators only
              and do not guarantee actual examination results. All content and software are
              provided strictly on an &ldquo;AS IS&rdquo; and &ldquo;AS AVAILABLE&rdquo; basis.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              7. Service Availability &amp; Modification Rights
            </h2>
            <p>
              {BRAND_NAME} may update question banks, official shift archives, study notes, UI
              features, or rate/session limits, or suspend specific services temporarily for
              maintenance, security upgrades, or database migrations at any time without liability.
              External assets (such as Google Sign-In or Drive-hosted study PDFs) depend on their
              respective providers&apos; uptime.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              8. Payments, Subscriptions &amp; Refund Policy
            </h2>
            <p>
              Standard student access on {BRAND_NAME} is currently provided free of charge, and the
              platform does not collect online card, UPI, or subscription payments directly inside
              the app. If paid batches, test-series plans, or commercial tiers are introduced in the
              future, exact pricing, billing intervals, cancellation terms, and refund eligibility
              rules will be clearly disclosed before any payment is collected.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">9. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by applicable law, {BRAND_NAME} and its maintainers
              shall not be liable for any indirect, incidental, special, consequential, or punitive
              damages—including loss of test history, study interruptions, or examination outcomes—arising
              from your use of or inability to use the platform or third-party infrastructure
              outages.
            </p>
          </section>

          <section className="space-y-2 pt-2 border-t border-[#36271C]">
            <h2 className="text-base font-bold text-[#F6EFE6]">10. Contact Information</h2>
            <p>
              For legal notices, copyright concerns, account questions, or support inquiries, contact{" "}
              <span className="text-[#F4BE52] font-semibold">{BRAND_CONTACT_EMAIL}</span>.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
