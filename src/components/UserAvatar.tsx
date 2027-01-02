"use client";

import React, { useEffect, useState } from "react";

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "h-6 w-6 rounded-full text-[11px] font-extrabold",
  sm: "h-8 w-8 rounded-xl text-xs font-extrabold",
  md: "h-12 w-12 rounded-2xl text-lg font-extrabold",
  lg: "h-16 w-16 sm:h-20 sm:w-20 rounded-2xl text-2xl font-black",
};

export function UserAvatar({
  name,
  avatarUrl,
  size = "md",
  className = "",
  alt,
}: UserAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const initial = (name || "U").trim().slice(0, 1).toUpperCase();
  const hasValidUrl = Boolean(avatarUrl && avatarUrl.trim().length > 0 && !imgError);

  return (
    <div
      className={`${SIZE_CLASSES[size]} bg-gradient-to-br from-[#F2BE54] to-[#CF6D28] text-[#1A1008] flex items-center justify-center shrink-0 overflow-hidden select-none ${className}`}
    >
      {hasValidUrl ? (
        <img
          src={avatarUrl as string}
          alt={alt || `${name} avatar`}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}
