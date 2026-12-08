import type { Metadata } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import { Suspense } from "react";
import { FeedbackButton } from "@/components/feedback-button";
import { SiteHeader, SiteHeaderFallback } from "@/components/site-header";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: {
    default: "Ritmo.ai — hire creative talent by their reels",
    template: "%s · Ritmo.ai",
  },
  description:
    "A reel-first hiring marketplace for video editors, motion designers, animators, illustrators and 3D artists worldwide.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${manrope.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-bg text-text font-sans">
        <Suspense fallback={<SiteHeaderFallback />}>
          <SiteHeader />
        </Suspense>
        {children}
        <FeedbackButton />
      </body>
    </html>
  );
}
