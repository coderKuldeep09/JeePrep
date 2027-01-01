import type { Metadata } from "next";
import { NavigationHandoffProvider } from "@/components/NavigationHandoff";
import { MorphCursor } from "@/components/ui/morph-cursor";
import { BRAND_DESCRIPTION, BRAND_NAME } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${BRAND_NAME} — Practice, Custom Mock Tests & Analytics`,
    template: `%s | ${BRAND_NAME}`,
  },
  description: BRAND_DESCRIPTION,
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
          <NavigationHandoffProvider>{children}</NavigationHandoffProvider>
        </MorphCursor>
      </body>
    </html>
  );
}
