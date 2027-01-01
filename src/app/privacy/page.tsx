import Link from "next/link";
import type { Metadata } from "next";
import { BRAND_CONTACT_EMAIL, BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy Policy for ${BRAND_NAME} JEE Main preparation platform and Google Sign-In.`,
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#0D0907] text-[#F6EFE6] px-4 py-10 sm:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="text-lg font-extrabold tracking-tight text-[#F6EFE6] hover:text-[#F4BE52] transition-colors"
          >
            JEE<span className="gradient-text-brand">Prep</span>
          </Link>
          <Link
            href="/login"
            className="px-4 py-2 rounded-xl border border-[#36271C] bg-[#16100B] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#B8A592] hover:text-[#F6EFE6] transition-colors"
          >
            Back to Sign In
          </Link>
        </div>

        <article className="espresso-card rounded-3xl p-6 sm:p-9 space-y-5 text-sm text-[#B8A592] leading-relaxed">
          <div className="space-y-1.5 border-b border-[#36271C] pb-4">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F6EFE6]">Privacy Policy</h1>
            <p className="text-xs text-[#8E7C6A]">Last updated: January 2027 · {BRAND_NAME}</p>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#F6EFE6]">1. Information We Collect</h2>
            <p>
              When you register or sign in with Google OAuth on {BRAND_NAME}, we collect only your
              name, verified email address, and basic profile identifier strictly to create and
              sync your student preparation account. We also store your mock test attempts, accuracy
              reports, bookmarks, and study progress.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#F6EFE6]">2. How We Use Information</h2>
            <p>
              Your Google profile information is used solely for authentication, session continuity,
              personalized practice tracking, and preventing duplicate PYQs across sessions. We do
              not sell, rent, or share your personal information or email address with third-party
              advertisers.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#F6EFE6]">3. Cookies &amp; Sessions</h2>
            <p>
              {BRAND_NAME} uses secure HTTP-only cookies to keep you signed in and validate OAuth
              login state during Google Sign-In.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#F6EFE6]">4. Contact</h2>
            <p>
              For account or privacy inquiries, contact the administrator at{" "}
              <span className="text-[#F4BE52] font-semibold">{BRAND_CONTACT_EMAIL}</span>.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
