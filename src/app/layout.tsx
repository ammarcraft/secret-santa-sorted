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
          {/* Living GPU-Accelerated Radial Aurora Backdrop (independent of Snow toggle) */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
            style={{ width: "100vw", height: "100dvh" }}
          >
            <div
              className="aurora-orb aurora-orb-a absolute left-[-6%] top-[-10%] h-[760px] w-[760px]"
              style={{
                background:
                  "radial-gradient(circle at center, var(--orb-1) 0%, transparent 64%)",
              }}
            />
            <div
              className="aurora-orb aurora-orb-b absolute right-[-6%] top-[6%] h-[780px] w-[780px]"
              style={{
                background:
                  "radial-gradient(circle at center, var(--orb-2) 0%, transparent 65%)",
              }}
            />
            <div
              className="aurora-orb aurora-orb-c absolute bottom-[-14%] left-[14%] h-[760px] w-[760px]"
              style={{
                background:
                  "radial-gradient(circle at center, var(--orb-3) 0%, transparent 65%)",
              }}
            />
            <div
              className="aurora-orb aurora-orb-d absolute bottom-[8%] right-[8%] h-[620px] w-[620px]"
              style={{
                background:
                  "radial-gradient(circle at center, var(--orb-4) 0%, transparent 68%)",
              }}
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
