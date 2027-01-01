import type { Metadata } from "next";
import { RouteTransitionBar } from "@/components/MotionPrimitives";
import { MorphCursor } from "@/components/ui/morph-cursor";
import "./globals.css";

export const metadata: Metadata = {
  title: "JEE Mains Prep Pro — Practice, Custom Mock Tests & Analytics",
  description:
    "Full-stack JEE Main preparation platform with customizable practice, NTA-style mock tests, step-by-step solutions, analytics reports, and 192 PYQ papers.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased bg-[#0D0907] text-[#F6EFE6] font-sans selection:bg-[#E5A93C] selection:text-[#140D07]">
        <MorphCursor className="min-h-screen">
          <RouteTransitionBar />
          {children}
        </MorphCursor>
      </body>
    </html>
  );
}
