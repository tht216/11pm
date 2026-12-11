import type { Metadata } from "next";
import { Suspense } from "react";
import { Anton, Be_Vietnam_Pro } from "next/font/google";
import { I18nProvider } from "@/components/i18n-context";
import { FavoritesProvider } from "@/components/favorites-context";
import { SplashScreen } from "@/components/splash-screen";
import { MotionProvider } from "@/components/motion-provider";
import { CustomScrollbar } from "@/components/custom-scrollbar";
import { CartProvider } from "@/components/cart-context";
import { HeroTopBar } from "@/components/hero/HeroTopBar";
import { SiteShell } from "@/components/site-shell";
import "./globals.css";

const sans = Be_Vietnam_Pro({
  variable: "--font-sans-brand",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
});

const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: "11PM.Cha — Thưởng Trà Chậm",
  description: "Trà sữa, trà trái cây và trà rang ủ thủ công tươi mới mỗi ngày cho buổi sáng dịu êm.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${sans.variable} ${anton.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#faf4ea] font-sans text-[#2d1b12]">
        <I18nProvider>
          <FavoritesProvider>
            <SplashScreen variant="v2" />
            <MotionProvider>
              <CartProvider>
                {/* Khung viền kem, 2 viên thuốc Liquid Glass và thanh điều hướng dùng chung cho toàn bộ các trang */}
                <div className="relative min-h-dvh w-full bg-[#faf4ea] p-2.5 sm:p-3.5">
                  {/* Separate boundaries so React hydrates the top bar and the page shell as separate tasks */}
                  <Suspense fallback={null}>
                    <HeroTopBar />
                  </Suspense>
                  <Suspense fallback={null}>
                    <SiteShell>{children}</SiteShell>
                  </Suspense>
                </div>
              </CartProvider>
              <CustomScrollbar />
            </MotionProvider>
          </FavoritesProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
