"use client";

import React, { useState } from "react";

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

/** Password field with a pure-CSS show/hide eye icon toggle (no SVG or icon fonts). */
export function PasswordInput({
  className = "",
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? "text" : "password"}
        disabled={disabled}
        className={`pr-10 ${className}`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
        className={`absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
          disabled
            ? "cursor-not-allowed opacity-40 text-[#7B6958]"
            : visible
            ? "cursor-pointer text-[#F4BE52] hover:bg-[#241B14]"
            : "cursor-pointer text-[#AB9884] hover:text-[#F6EFE6] hover:bg-[#241B14]"
        }`}
      >
        <span aria-hidden="true" className="relative flex h-4 w-5 items-center justify-center">
          <span className="h-3.5 w-3.5 rotate-45 rounded-[75%_0_75%_0] border-[1.75px] border-current transition-transform duration-200" />
          <span
            className={`absolute h-1.5 w-1.5 rounded-full bg-current transition-transform duration-200 ${
              visible ? "scale-100" : "scale-75 opacity-80"
            }`}
          />
          <span
            className={`pointer-events-none absolute h-[1.75px] w-5 -rotate-45 rounded-full bg-current shadow-[0_0_0_1.5px_#120D09] transition-all duration-200 ${
              visible ? "scale-x-0 opacity-0" : "scale-x-100 opacity-100"
            }`}
          />
        </span>
      </button>
    </div>
  );
}
