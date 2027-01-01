import React from "react";

export default function PortalTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-handoff-enter">{children}</div>;
}
