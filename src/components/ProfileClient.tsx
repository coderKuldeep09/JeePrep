"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@/types";
import {
  MagneticButton,
  OriginSelect,
  PortalSkeletonLayout,
  TabPillGlide,
  ToggleSquash,
  useTabHandoff,
} from "./MotionPrimitives";
import { PasswordInput } from "./PasswordInput";
import { PeerReportLookup } from "./PeerReportLookup";
import { UserAvatar } from "./UserAvatar";

const ALLOWED_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

async function compressAvatarFile(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
    throw new Error("Please select a PNG, JPG, WebP, or GIF image.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image file is too large. Maximum raw size is 5 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode the selected image."));
      el.src = objectUrl;
    });

    const side = Math.min(img.width, img.height);
    if (!side || side <= 0) {
      throw new Error("Invalid image dimensions.");
    }

    const targetSize = 256;
    const canvas = document.createElement("canvas");
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas image processing is unavailable.");
    }

    const sx = Math.floor((img.width - side) / 2);
    const sy = Math.floor((img.height - side) / 2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

    let dataUrl = canvas.toDataURL("image/webp", 0.85);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    }
    if (dataUrl.length > 320_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    }
    if (dataUrl.length > 350_000) {
      throw new Error("Compressed photo is still too large. Please try another image.");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface ProfileStats {
  totalSessions: number;
  completedSessions: number;
  totalAttempted: number;
  totalCorrect: number;
  totalWrong: number;
  overallAccuracy: number;
  totalTimeSec: number;
  bookmarksCount: number;
}

interface RecentLoginRow {
  id: number;
  method: string;
  logged_in_at: string;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function ProfileClient({ initialUser }: { initialUser: User }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, tabHandingOff, switchTab] = useTabHandoff<"overview" | "lookup">("overview", 1000);
  const [user, setUser] = useState<User>(initialUser);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [recentLogins, setRecentLogins] = useState<RecentLoginRow[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);

  const [name, setName] = useState(initialUser.name);
  const [targetExam, setTargetExam] = useState(initialUser.target_exam || "JEE Main 2027");
  const [shareReports, setShareReports] = useState(initialUser.share_reports);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwStatus, setPwStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  function showToast(kind: "ok" | "err", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.user) {
          setUser(data.user);
          setName(data.user.name);
          setTargetExam(data.user.target_exam);
          setShareReports(Boolean(data.user.share_reports));
        }
        if (data.stats) setStats(data.stats);
        if (Array.isArray(data.recentLogins)) setRecentLogins(data.recentLogins);
      })
      .finally(() => {
        if (!cancelled) setLoadingStats(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(user.student_uid);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("ok", `Your Unique Student ID is ${user.student_uid}`);
    }
  }

  async function saveProfileChanges(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          target_exam: targetExam,
          share_reports: shareReports,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data.error || "Unable to save profile updates");
        return;
      }
      if (data.user) setUser(data.user);
      router.refresh();
      showToast("ok", "Profile & sharing preferences updated.");
    } catch {
      showToast("err", "Network error while saving profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setSavingAvatar(true);
    try {
      const dataUrl = await compressAvatarFile(file);
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: dataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data.error || "Unable to upload profile image");
        return;
      }
      if (data.user) setUser(data.user);
      router.refresh();
      showToast("ok", "Profile photo updated.");
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not process selected photo."
      );
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setSavingAvatar(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data.error || "Unable to remove profile photo");
        return;
      }
      if (data.user) setUser(data.user);
      router.refresh();
      showToast("ok", "Profile photo removed.");
    } catch {
      showToast("err", "Network error while removing profile photo.");
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleShareToggle(next: boolean) {
    const previous = shareReports;
    setShareReports(next);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ share_reports: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.user) {
        setUser(data.user);
        setShareReports(Boolean(data.user.share_reports));
        showToast(
          "ok",
          next
            ? `Report sharing enabled for ID ${data.user.student_uid}.`
            : "Peer report lookup disabled — others cannot view your reports."
        );
      } else {
        setShareReports(previous);
        showToast("err", data.error || "Unable to update Public ID setting.");
      }
    } catch {
      setShareReports(previous);
      showToast("err", "Network error while updating Public ID setting.");
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwStatus(null);
    if (!currentPassword) {
      const msg = "Please enter your current password.";
      setPwStatus({ kind: "err", text: msg });
      showToast("err", msg);
      return;
    }
    if (newPassword.length < 6) {
      const msg = "New password must be at least 6 characters.";
      setPwStatus({ kind: "err", text: msg });
      showToast("err", msg);
      return;
    }
    setSavingPw(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || "Failed to update password";
        setPwStatus({ kind: "err", text: msg });
        showToast("err", msg);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPwStatus({ kind: "ok", text: "Password updated cleanly." });
      showToast("ok", "Password changed cleanly.");
    } catch {
      const msg = "Network error while updating password.";
      setPwStatus({ kind: "err", text: msg });
      showToast("err", msg);
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="space-y-6 animate-reveal w-full min-w-0">
      {/* Identity Hero */}
      <div className="gradient-frame-brand p-[2px] rounded-[28px] shadow-[0_22px_60px_-18px_rgba(229,169,60,0.22)]">
        <div className="soft-blush-card rounded-[26px] p-5 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4 sm:gap-5 min-w-0">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <UserAvatar
                name={user.name}
                avatarUrl={user.avatar_url}
                size="lg"
                className="ring-2 ring-[#E5A93C]/40 shadow-lg"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleAvatarSelect}
                className="hidden"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-[#1E1610] border border-[#E5A93C]/40 hover:border-[#E5A93C] text-[10px] font-bold text-[#F4BE52] transition-colors disabled:opacity-50"
                >
                  {savingAvatar ? "Saving..." : user.avatar_url ? "Change" : "Add Photo"}
                </button>
                {user.avatar_url && (
                  <button
                    type="button"
                    disabled={savingAvatar}
                    onClick={handleRemoveAvatar}
                    className="px-2 py-1 rounded-lg bg-[#2A1412] border border-[#EF6B63]/40 hover:border-[#EF6B63] text-[10px] font-bold text-[#FFD0CD] transition-colors disabled:opacity-50"
                    title="Remove profile photo"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F6EFE6]">
                  {user.name}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-[#241B14] border border-[#E5A93C]/35 text-[11px] font-bold text-[#F4BE52] uppercase">
                  {user.role}
                </span>
              </div>
              <div className="text-xs sm:text-sm text-[#B8A592] truncate">
                {user.email} · {user.target_exam}
              </div>
              <div className="text-[11px] text-[#8E7C6A]">
                Member since{" "}
                {new Date(user.created_at).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </div>
            </div>
          </div>

          {/* Unique Student ID Card */}
          <div className="rounded-2xl bg-[#120D09] border border-[#E5A93C]/45 px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4 max-w-full min-w-0">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#AB9884]">
                Unique Student ID
              </div>
              <div className="font-mono text-xl sm:text-2xl font-black tracking-wider text-[#F4BE52] mt-0.5 select-all break-all">
                {user.student_uid}
              </div>
              <div className="text-[11px] text-[#8E7C6A] mt-0.5">
                Share this ID to let peers view your reports
              </div>
            </div>
            <MagneticButton
              type="button"
              strength={6}
              onClick={handleCopyId}
              className="gradient-btn-brand px-4 py-2 rounded-xl text-xs font-extrabold shrink-0"
            >
              {copied ? "Copied ID!" : "Copy ID"}
            </MagneticButton>
          </div>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold border ${
            toast.kind === "ok"
              ? "bg-[#132920] border-[#38C993]/50 text-[#9CF2CF]"
              : "bg-[#3A1614] border-[#EF6B63]/50 text-[#FFD0CD]"
          }`}
        >
          {toast.text}
        </div>
      )}

      <TabPillGlide
        items={[
          { id: "overview", label: "My Profile & Settings" },
          { id: "lookup", label: "Check Student Reports (By ID)" },
        ]}
        activeId={tab}
        onSelect={(id) => switchTab(id as "overview" | "lookup")}
        persistenceKey="profile-tabs"
      />

      {tabHandingOff && <PortalSkeletonLayout compact />}

      {!tabHandingOff && tab === "overview" && (
        <div className="space-y-6">
          {/* Stats Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              {
                label: "Completed Tests",
                val: loadingStats ? "..." : String(stats?.completedSessions ?? 0),
                sub: loadingStats ? "" : `${stats?.totalSessions ?? 0} total sessions`,
              },
              {
                label: "Overall Accuracy",
                val: loadingStats ? "..." : `${stats?.overallAccuracy ?? 0}%`,
                sub: loadingStats
                  ? ""
                  : `${stats?.totalCorrect ?? 0} right · ${stats?.totalWrong ?? 0} wrong`,
              },
              {
                label: "Study Time",
                val: loadingStats ? "..." : formatDuration(stats?.totalTimeSec ?? 0),
                sub: "Tracked across portal",
              },
              {
                label: "Saved Bookmarks",
                val: loadingStats ? "..." : String(stats?.bookmarksCount ?? 0),
                sub: "Revision queue",
              },
            ].map((item) => (
              <div key={item.label} className="espresso-card rounded-2xl p-4 space-y-1">
                <div className="text-[11px] font-semibold text-[#AB9884]">{item.label}</div>
                <div className="text-xl font-extrabold text-[#F6EFE6]">{item.val}</div>
                <div className="text-[11px] text-[#8E7C6A]">{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Edit Profile & Privacy */}
            <form
              onSubmit={saveProfileChanges}
              className="lg:col-span-7 espresso-card rounded-3xl p-6 space-y-5"
            >
              <div>
                <h2 className="text-base font-extrabold text-[#F6EFE6]">
                  Profile Details &amp; Report Privacy
                </h2>
                <p className="text-xs text-[#AB9884] mt-0.5">
                  Update your display name, target exam, and whether friends can view your reports
                  using <strong className="text-[#F4BE52]">{user.student_uid}</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#D9C7B4]">Full Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] outline-none"
                  />
                </div>
                <div className="space-y-1.5">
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

              <div className="rounded-2xl bg-[#140E0A] border border-[#2F2117] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#F6EFE6]">
                    Allow Report Lookup by Unique ID
                  </div>
                  <div className="text-[11px] text-[#AB9884] mt-0.5 leading-relaxed">
                    When enabled, anyone signed in with your ID ({user.student_uid}) can inspect
                    your scores &amp; accuracy (your email remains private).
                  </div>
                </div>
                <ToggleSquash
                  checked={shareReports}
                  onChange={handleShareToggle}
                  accentLabel={shareReports ? "Public ID On" : "Private"}
                />
              </div>

              <div className="flex justify-end">
                <MagneticButton
                  type="submit"
                  disabled={savingProfile}
                  strength={6}
                  className="gradient-btn-brand px-6 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-60"
                >
                  {savingProfile ? "Saving..." : "Save Profile"}
                </MagneticButton>
              </div>
            </form>

            {/* Change Password + Recent Activity */}
            <div className="lg:col-span-5 space-y-6">
              <form
                noValidate
                onSubmit={handleChangePassword}
                className="espresso-card rounded-3xl p-6 space-y-4"
              >
                <h2 className="text-base font-extrabold text-[#F6EFE6]">Security &amp; Password</h2>
                {pwStatus && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                      pwStatus.kind === "ok"
                        ? "bg-[#132920] border-[#38C993]/50 text-[#9CF2CF]"
                        : "bg-[#3A1614] border-[#EF6B63]/50 text-[#FFD0CD]"
                    }`}
                  >
                    {pwStatus.text}
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#D9C7B4]">Current Password</label>
                  <PasswordInput
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (pwStatus) setPwStatus(null);
                    }}
                    placeholder="Enter current password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#D9C7B4]">New Password</label>
                  <PasswordInput
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (pwStatus) setPwStatus(null);
                    }}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm text-[#F6EFE6] outline-none"
                  />
                </div>
                <MagneticButton
                  type="submit"
                  disabled={savingPw}
                  strength={6}
                  className="w-full py-2.5 rounded-xl bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6] disabled:opacity-60 cursor-pointer"
                >
                  {savingPw ? "Updating..." : "Update Password"}
                </MagneticButton>
              </form>

              <div className="espresso-card rounded-3xl p-6 space-y-3">
                <h2 className="text-sm font-extrabold text-[#F6EFE6]">Recent Sign-Ins</h2>
                {recentLogins.length === 0 ? (
                  <p className="text-xs text-[#8E7C6A]">No recent sign-in logs recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {recentLogins.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between text-xs rounded-xl bg-[#140E0A] border border-[#2B1F16] px-3 py-2"
                      >
                        <span className="font-semibold text-[#F4BE52] uppercase text-[10px]">
                          {l.method.replace(/_/g, " ")}
                        </span>
                        <span className="text-[#AB9884]">
                          {new Date(l.logged_in_at).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {!tabHandingOff && tab === "lookup" && (
        <PeerReportLookup currentUserUid={user.student_uid} />
      )}
    </div>
  );
}
