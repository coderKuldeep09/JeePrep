"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

interface ExamLockContextValue {
  locked: boolean;
  lockReason: string;
  setExamLock: (locked: boolean, reason?: string) => void;
}

const ExamLockContext = createContext<ExamLockContextValue>({
  locked: false,
  lockReason: "",
  setExamLock: () => {},
});

export function useExamLock() {
  return useContext(ExamLockContext);
}

export function ExamLockProvider({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  const [lockReason, setLockReason] = useState("");
  const [warningNotice, setWarningNotice] = useState<string | null>(null);

  const setExamLock = useCallback((nextLocked: boolean, reason = "Exam Active") => {
    setLocked(nextLocked);
    setLockReason(nextLocked ? reason : "");
    if (!nextLocked) setWarningNotice(null);
  }, []);

  // Block accidental tab close / refresh and browser Back button while an exam is active
  useEffect(() => {
    if (!locked) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    try {
      window.history.pushState({ examLocked: true }, "", window.location.href);
    } catch {}

    const handlePopState = () => {
      try {
        window.history.pushState({ examLocked: true }, "", window.location.href);
      } catch {}
      setWarningNotice("Exam locked — please click Hold & Exit or Submit Test to leave.");
      window.setTimeout(() => setWarningNotice(null), 3200);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [locked]);

  return (
    <ExamLockContext.Provider value={{ locked, lockReason, setExamLock }}>
      {children}
      {warningNotice && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[90] px-4 py-2.5 rounded-xl bg-[#2A1412] border border-[#D94E3E]/60 text-[#F7C5BE] text-xs font-semibold shadow-2xl animate-origin-pop">
          {warningNotice}
        </div>
      )}
    </ExamLockContext.Provider>
  );
}
