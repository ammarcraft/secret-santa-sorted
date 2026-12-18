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
          >
            <div
              className="aurora-orb aurora-orb-a absolute -left-[14%] -top-[18%] h-[680px] w-[680px]"
              style={{
                background:
                  "radial-gradient(circle at center, var(--orb-1) 0%, transparent 68%)",
              }}
            />
            <div
              className="aurora-orb aurora-orb-b absolute -right-[14%] top-[4%] h-[740px] w-[740px]"
              style={{
                background:
                  "radial-gradient(circle at center, var(--orb-2) 0%, transparent 68%)",
              }}
            />
            <div
              className="aurora-orb aurora-orb-c absolute -bottom-[22%] left-[18%] h-[680px] w-[680px]"
              style={{
                background:
                  "radial-gradient(circle at center, var(--orb-3) 0%, transparent 68%)",
              }}
            />
            <div
              className="aurora-orb aurora-orb-b absolute bottom-[8%] right-[14%] h-[520px] w-[520px]"
              style={{
                background:
                  "radial-gradient(circle at center, var(--orb-4) 0%, transparent 70%)",
                animationDelay: "-9s",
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
