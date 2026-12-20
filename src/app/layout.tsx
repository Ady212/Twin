import type { Metadata, Viewport } from "next";
import { Bagel_Fat_One, Fredoka } from "next/font/google";
import "./globals.css";

const bagel = Bagel_Fat_One({ weight: "400", subsets: ["latin"], variable: "--font-head" });
const fredoka = Fredoka({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Twin: lock in and clean your room",
  description: "Your twin watches you clean, ticks off each zone, and hypes you up.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FFF6E9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bagel.variable} ${fredoka.variable}`}>
      <body>{children}</body>
    </html>
  );
}
