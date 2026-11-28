import type { Metadata } from "next";
import "@fontsource-variable/el-messiri";
import "@fontsource-variable/outfit";
import "@fontsource-variable/jetbrains-mono";
import { MotionRoot } from "@/components/motion/motion-root";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "QuantumHost — Deploy Beyond Limits",
    template: "%s | QuantumHost",
  },
  description:
    "Deploy Beyond Limits. Drag-and-drop frontend hosting, isolated static builds, immutable artifact delivery, custom DNS verification, and AI failure diagnostics.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0b0907] font-sans text-[#f7f3ec] antialiased selection:bg-[#f4ba4a]/25 selection:text-[#f7f3ec]">
        <MotionRoot>
          <ToastProvider>{children}</ToastProvider>
        </MotionRoot>
      </body>
    </html>
  );
}
