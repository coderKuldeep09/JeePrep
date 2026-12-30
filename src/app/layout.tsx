import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { RouteTransitionBar } from "@/components/MotionPrimitives";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "JEE Mains Prep Pro — Practice, Custom Mock Tests & Analytics",
  description:
    "Minimalist JEE Main preparation platform with customizable practice, NTA-style mock tests, step-by-step solutions, analytics reports, and 173 PYQ papers.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen antialiased bg-[#FAFAFA] text-zinc-950 font-sans selection:bg-indigo-100 selection:text-indigo-950">
        <RouteTransitionBar />
        {children}
      </body>
    </html>
  );
}
