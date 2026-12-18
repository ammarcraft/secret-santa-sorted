import type { Metadata } from "next";
import { Archivo_Black, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { SnowCanvas } from "@/components/SnowCanvas";

const archivoBlack = Archivo_Black({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Secret Santa, Sorted — Zero-Leak Blind Draw",
  description:
    "Constrained Secret Santa matching, O(1) dropout cycle repair, and ice-sealed unwrap UX.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="crimson-frost"
      className={`${archivoBlack.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen antialiased selection:bg-amber-400/30 selection:text-white">
        <ThemeProvider>
          {/* Ambient Blurred Light Orbs so Frosted Glass Visibly Pops */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            <div
              className="ambient-orb absolute -left-24 -top-20 h-[440px] w-[440px] rounded-full opacity-75 blur-[120px]"
              style={{ background: "var(--orb-1)" }}
            />
            <div
              className="ambient-orb absolute right-[-10%] top-[12%] h-[500px] w-[500px] rounded-full opacity-60 blur-[135px]"
              style={{ background: "var(--orb-2)", animationDelay: "-5s" }}
            />
            <div
              className="ambient-orb absolute bottom-[-14%] left-[28%] h-[460px] w-[460px] rounded-full opacity-50 blur-[140px]"
              style={{ background: "var(--orb-3)", animationDelay: "-9s" }}
            />
          </div>

          <SnowCanvas />

          <div className="relative z-10 min-h-screen flex flex-col">
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
