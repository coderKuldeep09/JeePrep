import Link from "next/link";
import type { Metadata } from "next";
import { BRAND_CONTACT_EMAIL, BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Detailed Privacy Policy explaining data collection, storage, retention, cookies, security, and deletion practices on ${BRAND_NAME}.`,
};

export default function PrivacyPage() {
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
              href="/terms"
              className="px-3.5 py-2 rounded-xl border border-[#36271C] bg-[#16100B] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#B8A592] hover:text-[#F6EFE6] transition-colors"
            >
              Terms of Service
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
              {BRAND_NAME} Legal &amp; Privacy
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F6EFE6]">Privacy Policy</h1>
            <p className="text-xs text-[#8E7C6A]">
              Effective &amp; Last Updated: January 2027 · Applies to all features of {BRAND_NAME}
            </p>
          </div>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">1. Personal Information We Collect</h2>
            <p>
              {BRAND_NAME} collects only the information necessary to authenticate your account,
              run practice/mock exams, and persist your study progress:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong className="text-[#F6EFE6]">Account &amp; Profile Details:</strong> Full name,
                email address, account role (<code className="text-[#F4BE52]">student</code> or{" "}
                <code className="text-[#F4BE52]">admin</code>), and target examination year
                collected during registration. If you register with a password, we store only a
                cryptographic password hash—never your plaintext password.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Google OAuth Information:</strong> When you
                choose &ldquo;Continue with Google&rdquo;, we request only the{" "}
                <code className="text-[#F4BE52]">openid</code>,{" "}
                <code className="text-[#F4BE52]">email</code>, and{" "}
                <code className="text-[#F4BE52]">profile</code> scopes to retrieve your verified
                email address and display name. We do not access your Google Drive files, contacts,
                calendar, or Gmail messages.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Exam &amp; Study Activity Data:</strong> Test
                sessions (<code className="text-[#F4BE52]">test_sessions</code>), per-question
                answers, correctness flags, scores, accuracy metrics, time spent per question,
                review flags (<code className="text-[#F4BE52]">session_attempts</code>), saved
                bookmarks, and any custom questions you choose to author.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Security &amp; Sign-In Metadata:</strong>{" "}
                Authentication events recorded in{" "}
                <code className="text-[#F4BE52]">user_logins</code>, including sign-in timestamp,
                login method (<code className="text-[#F4BE52]">password</code> or{" "}
                <code className="text-[#F4BE52]">google</code>), IP address from request headers,
                and browser user-agent string for account security and audit visibility.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              2. How User Information Is Stored and Processed
            </h2>
            <p>
              Your account, sessions, attempts, and bookmarks are stored in a managed PostgreSQL
              database schema (<code className="text-[#F4BE52]">jeeprep</code>) and processed on
              serverless API routes strictly to:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Authenticate requests and maintain your active signed-in session.</li>
              <li>
                Compute test scores, chapter-wise accuracy analytics, and zero-repeat question
                allocation by excluding previously seen questions.
              </li>
              <li>Prevent unauthorized access, abuse, and duplicate account fraud.</li>
            </ul>
            <p>
              In addition, your browser&apos;s <code className="text-[#F4BE52]">localStorage</code>{" "}
              and <code className="text-[#F4BE52]">sessionStorage</code> are used strictly on your
              own device to keep an offline JSON backup of your test records, save in-progress OMR
              PDF selections, and preload Question 1 cleanly when launching a session.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              3. Cookies, Analytics &amp; Tracking Technologies
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong className="text-[#F6EFE6]">Essential Authentication Cookies:</strong>{" "}
                <code className="text-[#F4BE52]">jee_session</code> (keeps you signed in for up to 7
                days) and <code className="text-[#F4BE52]">jee_google_state</code> (10-minute
                anti-CSRF state token during Google Sign-In). Both cookies are configured as{" "}
                <code className="text-[#F4BE52]">HttpOnly</code> and{" "}
                <code className="text-[#F4BE52]">SameSite=Lax</code>, with{" "}
                <code className="text-[#F4BE52]">Secure</code> enabled over HTTPS.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">No Advertising Trackers:</strong> {BRAND_NAME}{" "}
                does not deploy third-party advertising pixels, behavioral ad networks, or cross-site
                marketing trackers, and we never sell or rent user data.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Study Analytics:</strong> Performance charts and
                weak-chapter statistics shown in your Reports dashboard are computed solely from
                your own submitted exam history.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              4. Third-Party Services &amp; Infrastructure Providers
            </h2>
            <p>
              To deliver {BRAND_NAME} reliably, the following third-party providers process limited
              technical or authentication data on our behalf:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong className="text-[#F6EFE6]">Vercel:</strong> Application hosting, edge
                routing, and serverless API execution (handling standard HTTP request metadata).
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Supabase (PostgreSQL):</strong> Cloud database
                hosting storing user profiles, sessions, bookmarks, and login records.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Google Identity / OAuth 2.0:</strong> Used only
                when you initiate &ldquo;Continue with Google&rdquo; to verify your email identity.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Asset Hosts (GitHub / Google Drive / Educational Image CDNs):</strong>{" "}
                Used to retrieve official PYQ shift PDFs, study notes, and embedded question
                diagrams. Only your server-proxied or standard browser asset request reaches those
                endpoints—your test history is never shared with them.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              5. Data Retention Periods &amp; Account Deletion Procedures
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong className="text-[#F6EFE6]">Active Accounts:</strong> Profile data, test
                sessions, attempts, bookmarks, and login history are retained for as long as your
                account remains active so your multi-year progress and unseen-question history stay
                intact.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Student-Removed Reports:</strong> Deleting a test
                report from your student Reports page immediately hides it from your personal portal
                (<code className="text-[#F4BE52]">user_deleted = 1</code>), while the underlying
                record remains preserved for platform integrity and administrative audit records
                until permanent account deletion.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Permanent Account Deletion:</strong> When an
                account is permanently deleted, cascading database rules remove the user record along
                with associated <code className="text-[#F4BE52]">test_sessions</code>,{" "}
                <code className="text-[#F4BE52]">session_attempts</code>,{" "}
                <code className="text-[#F4BE52]">bookmarks</code>, and{" "}
                <code className="text-[#F4BE52]">user_logins</code> rows. Public custom questions
                submitted to the shared bank retain{" "}
                <code className="text-[#F4BE52]">created_by = NULL</code> unless deletion is
                explicitly requested.
              </li>
              <li>
                <strong className="text-[#F6EFE6]">Local Browser Storage:</strong> Backups stored
                in <code className="text-[#F4BE52]">localStorage</code> stay on your device until you
                clear your browser site data.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              6. Requesting Correction, Export, or Deletion of Your Data
            </h2>
            <p>
              You may download a JSON backup of your test history anytime from the Reports page. To
              request correction of inaccurate account details, password reset assistance, or full
              permanent deletion of your {BRAND_NAME} account and personal records, email{" "}
              <span className="text-[#F4BE52] font-semibold">{BRAND_CONTACT_EMAIL}</span> from your
              registered email address. Verified requests are typically completed within 7 business
              days.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F6EFE6]">
              7. Security Measures Used to Protect Your Information
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Passwords are salted with cryptographically random 16-byte salts and hashed via{" "}
                <code className="text-[#F4BE52]">scrypt</code> before storage, verified using
                constant-time comparison (<code className="text-[#F4BE52]">timingSafeEqual</code>).
              </li>
              <li>
                Session tokens and OAuth state tokens are signed using HMAC-SHA256 secrets and
                validated server-side on every protected page and API request.
              </li>
              <li>
                All database operations use parameterized queries to protect against SQL injection,
                and administrative endpoints enforce strict role checks and audit logging.
              </li>
            </ul>
          </section>

          <section className="space-y-2 pt-2 border-t border-[#36271C]">
            <h2 className="text-base font-bold text-[#F6EFE6]">8. Policy Changes &amp; Contact</h2>
            <p>
              We may update this Privacy Policy as platform features evolve; the updated effective
              date will appear at the top of this page. For questions or privacy requests, contact{" "}
              <span className="text-[#F4BE52] font-semibold">{BRAND_CONTACT_EMAIL}</span>.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
