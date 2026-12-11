import type { Metadata } from "next";
import { Anton, Be_Vietnam_Pro } from "next/font/google";
import { SplashScreen } from "@/components/splash-screen";
import { MotionProvider } from "@/components/motion-provider";
import { CustomScrollbar } from "@/components/custom-scrollbar";
import "./globals.css";

const sans = Be_Vietnam_Pro({
  variable: "--font-sans-brand",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["300", "400", "500", "600"],
  display: "swap",
});

const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: "11PM.Cha — Sip Slow",
  description: "Warm, handcrafted milk tea, fruit tea, and matcha for cozy mornings.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${anton.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <SplashScreen variant="v2" />
        <MotionProvider>
          {children}
          <CustomScrollbar />
        </MotionProvider>
      </body>
    </html>
  );
}
