"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { useCart } from "@/components/cart-context";
import { useI18n } from "@/components/i18n-context";

// Góc bo lõm SVG giúp phần notch giữa hòa liền mạch vào khung viền kem phía trên
function ConcaveCorner({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`h-6 w-6 shrink-0 text-[#faf4ea] ${flip ? "-scale-x-100" : ""}`}
      fill="currentColor"
    >
      <path d="M24 0H0c13.255 0 24 10.745 24 24V0Z" />
    </svg>
  );
}

function MobileNavIcon({ id }: { id: "home" | "order" | "contact" }) {
  if (id === "home") {
    return (
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 9.5 10 3.5l7 6" />
        <path d="M5.5 8.5V16a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V8.5" />
      </svg>
    );
  }
  if (id === "order") {
    return (
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 7h10l-.9 8.5a1.5 1.5 0 0 1-1.5 1.3H7.4a1.5 1.5 0 0 1-1.5-1.3L5 7Z" />
        <path d="M7.5 7V5.5a2.5 2.5 0 0 1 5 0V7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5h12a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 16 14.5H8.5L4.5 17v-2.5H4A1.5 1.5 0 0 1 2.5 13V7A1.5 1.5 0 0 1 4 5.5Z" />
    </svg>
  );
}

interface HeroTopBarProps {
  ready?: boolean;
}

export function HeroTopBar({ ready = true }: HeroTopBarProps) {
  const pathname = usePathname();
  const { totalCount, orders, openDrawer } = useCart();
  const { locale, toggleLocale, t } = useI18n();
  const gooFilterId = `gooey-nav-${useId().replace(/:/g, "")}`;
  const navListRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [pillRect, setPillRect] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const navItems = useMemo(
    () =>
      [
        { id: "home", label: t.nav.home, href: "/" },
        { id: "order", label: t.nav.order, href: "/order" },
        { id: "contact", label: t.nav.contact, href: "/contact" },
      ] as const,
    [t.nav.home, t.nav.order, t.nav.contact],
  );

  const activeId =
    navItems.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href),
    )?.id ?? "home";

  // Trang Order có nền tối nên chuyển viên thuốc góc trên sang obsidian glass chữ sáng để đạt chuẩn tương phản WCAG AA
  const isDarkSurface = pathname.startsWith("/order");

  // Đo lại vị trí tab đang chọn khi đổi route hoặc đổi ngôn ngữ
  useEffect(() => {
    const measure = () => {
      const el = itemRefs.current[activeId];
      if (!el) return;
      setPillRect((prev) =>
        prev.left === el.offsetLeft && prev.width === el.offsetWidth
          ? prev
          : { left: el.offsetLeft, width: el.offsetWidth },
      );
    };
    const raf = window.requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    if (navListRef.current) ro.observe(navListRef.current);
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [activeId, locale]);

  const pillSurfaceStyle = isDarkSurface
    ? { backgroundColor: "rgba(26, 15, 9, 0.78)" }
    : { backgroundColor: "rgba(250, 244, 234, 0.82)" };

  const pillClassName = isDarkSurface
    ? "border border-[#ffe2b8]/30 shadow-[0_10px_30px_rgba(0,0,0,0.36),inset_0_1px_0_rgba(255,244,225,0.22)] transition-colors hover:border-[#ffe2b8]/50"
    : "border border-white/75 shadow-[0_10px_30px_rgba(45,27,18,0.14),inset_0_1px_0_rgba(255,255,255,0.85)] transition-colors hover:border-white";

  const pillTextClass = isDarkSurface ? "text-[#fffaf2]" : "text-[#2d1b12]";

  return (
    <>
      {/* Thanh đầu trang cố định với bề mặt Liquid Glass thích ứng tương phản sáng/tối theo trang */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start justify-between px-4 pt-4 sm:px-9 sm:pt-7">
        {/* Nút thương hiệu nổi dạng viên thuốc bên trái */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: -16 }}
          transition={{ duration: 0.65, delay: 0.1 }}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.96 }}
          className="pointer-events-auto"
        >
          <LiquidGlass
            tint={isDarkSurface ? 0.08 : 0.32}
            scale={24}
            bevelDepth={10}
            aberration={1.5}
            style={pillSurfaceStyle}
            className={pillClassName}
          >
            <Link
              href="/"
              className={`inline-flex h-9 items-center gap-2 px-3.5 text-xs font-semibold tracking-wide focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a] sm:h-11 sm:gap-2.5 sm:px-5 sm:text-sm ${pillTextClass}`}
            >
              <span className="inline-block h-2 w-2 rounded-full bg-[#c97b3e]" aria-hidden="true" />
              11PM.Cha
            </Link>
          </LiquidGlass>
        </motion.div>

        {/* Khu vực góc trên-phải gồm Chuyển ngôn ngữ (VI/EN) và Giỏ hàng */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: -16 }}
          transition={{ duration: 0.65, delay: 0.22 }}
          className="pointer-events-auto"
        >
          <LiquidGlass
            tint={isDarkSurface ? 0.08 : 0.32}
            scale={24}
            bevelDepth={10}
            aberration={1.5}
            style={pillSurfaceStyle}
            className={pillClassName}
            contentClassName={`flex h-9 items-center gap-0.5 px-1 sm:h-11 sm:gap-1 sm:px-1.5 ${pillTextClass}`}
          >
            <motion.button
              type="button"
              onClick={toggleLocale}
              aria-label={t.switchLangAria}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              className={`flex h-7 min-w-8 cursor-pointer items-center justify-center rounded-full px-2 text-[11px] font-bold tracking-wider transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] sm:h-9 sm:min-w-10 sm:px-2.5 sm:text-xs ${
                isDarkSurface
                  ? "text-[#ffe6c7] hover:bg-white/12"
                  : "text-[#2d1b12] hover:bg-[#2d1b12]/8"
              }`}
            >
              {locale === "vi" ? "VI" : "EN"}
            </motion.button>

            <span
              className={`h-4 w-px sm:h-5 ${isDarkSurface ? "bg-[#ffe2b8]/22" : "bg-[#2d1b12]/15"}`}
              aria-hidden="true"
            />

            <motion.button
              type="button"
              onClick={() => openDrawer("history")}
              aria-label={t.nav.historyAria(orders.length)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              className={`relative flex h-7 min-w-8 cursor-pointer items-center justify-center rounded-full px-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] sm:h-9 sm:min-w-9 sm:px-2 ${
                isDarkSurface
                  ? "text-[#ffe6c7] hover:bg-white/12"
                  : "text-[#2d1b12] hover:bg-[#2d1b12]/8"
              }`}
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="10" cy="10" r="6.8" />
                <path d="M10 6.5V10l2.4 1.5" />
              </svg>
              {orders.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[#c97b3e]"
                />
              )}
            </motion.button>

            <span
              className={`h-4 w-px sm:h-5 ${isDarkSurface ? "bg-[#ffe2b8]/22" : "bg-[#2d1b12]/15"}`}
              aria-hidden="true"
            />

            <motion.button
              type="button"
              onClick={() => openDrawer("bag")}
              aria-label={t.nav.cartAria(totalCount)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              className={`relative flex h-7 min-w-8 cursor-pointer items-center justify-center gap-1 rounded-full px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] sm:h-9 sm:min-w-10 sm:gap-1.5 sm:px-2.5 ${
                isDarkSurface
                  ? "text-[#fffaf2] hover:bg-white/12"
                  : "text-[#2d1b12] hover:bg-[#2d1b12]/8"
              }`}
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                <path d="M5 7h10l-.9 8.5a1.5 1.5 0 0 1-1.5 1.3H7.4a1.5 1.5 0 0 1-1.5-1.3L5 7Z" />
                <path d="M7.5 7V5.5a2.5 2.5 0 0 1 5 0V7" strokeLinecap="round" />
              </svg>
              {totalCount > 0 && (
                <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#c97b3e] px-1 text-[10px] font-bold tabular-nums text-[#fffaf2] sm:h-5 sm:min-w-5 sm:px-1.5 sm:text-[11px]">
                  {totalCount}
                </span>
              )}
            </motion.button>
          </LiquidGlass>
        </motion.div>
      </header>

      {/* Bộ lọc SVG tạo hiệu ứng gooey (giọt chất lỏng kéo dính) riêng cho lớp pill nền */}
      <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
        <defs>
          <filter id={gooFilterId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      {/* Thanh điều hướng dạng khuyết nối liền với mép khung trên (Desktop / Tablet >= 640px) */}
      <nav
        aria-label={t.nav.primaryAria}
        className="pointer-events-none absolute inset-x-0 top-2.5 z-30 hidden justify-center sm:top-3.5 sm:flex"
      >
        <motion.div
          initial={{ opacity: 0, y: -24 }}
          animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: -24 }}
          transition={{ duration: 0.7, delay: 0.16 }}
          className="pointer-events-auto flex items-start"
        >
          <ConcaveCorner />
          <div className="rounded-b-[26px] bg-[#faf4ea] px-5 py-2.5 text-[#2d1b12]">
            <div ref={navListRef} className="relative flex items-center gap-1.5">
              {/* Lớp pill gooey nằm riêng phía sau chữ để chữ luôn sắc nét không bị nhòe */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 overflow-visible"
                style={{ filter: `url(#${gooFilterId})` }}
              >
                <motion.span
                  initial={false}
                  animate={{
                    x: pillRect.left + 8,
                    width: pillRect.width,
                    opacity: pillRect.width > 0 ? 1 : 0,
                  }}
                  transition={{ type: "spring", stiffness: 430, damping: 28, mass: 0.7 }}
                  className="absolute top-2 bottom-2 left-0 rounded-full bg-[#2d1b12]"
                />
                <motion.span
                  initial={false}
                  animate={{
                    x: pillRect.left + 12,
                    width: Math.max(0, pillRect.width - 8),
                    opacity: pillRect.width > 0 ? 1 : 0,
                  }}
                  transition={{ type: "spring", stiffness: 200, damping: 23, mass: 1.15 }}
                  className="absolute top-2.5 bottom-2.5 left-0 rounded-full bg-[#2d1b12]"
                />
              </div>

              {navItems.map((item) => {
                const isActive = item.id === activeId;
                return (
                  <Link
                    key={item.id}
                    ref={(el) => {
                      itemRefs.current[item.id] = el;
                    }}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative z-10 rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide transition-colors duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] ${
                      isActive
                        ? "text-[#faf4ea]"
                        : "text-[#2d1b12]/78 hover:text-[#2d1b12]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
          <ConcaveCorner flip />
        </motion.div>
      </nav>

      {/* Thanh điều hướng mảnh gọn cố định dưới cùng cho di động (< 640px) kèm hiệu ứng pill trượt lò xo */}
      <motion.nav
        aria-label={t.nav.mobileAria}
        initial={{ opacity: 0, y: 24 }}
        animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
        transition={{ type: "spring", stiffness: 360, damping: 28, delay: 0.16 }}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(12px,env(safe-area-inset-bottom))] sm:hidden"
      >
        <div
          style={{
            background:
              "linear-gradient(135deg, rgba(28, 16, 10, 0.72) 0%, rgba(16, 9, 5, 0.84) 100%)",
            backdropFilter: "blur(20px) saturate(170%)",
            WebkitBackdropFilter: "blur(20px) saturate(170%)",
            boxShadow:
              "0 12px 28px -6px rgba(10, 4, 2, 0.52), 0 0 0 1px rgba(255, 226, 184, 0.24), inset 0 1px 0 rgba(255, 248, 236, 0.28)",
          }}
          className="pointer-events-auto relative flex items-center gap-0.5 rounded-full p-1"
        >
          {navItems.map((item) => {
            const isActive = item.id === activeId;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative z-10 inline-flex h-8.5 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold tracking-wide transition-colors duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a] ${
                  isActive
                    ? "text-[#24150d]"
                    : "text-[#fff4e1]/80 hover:text-[#fffaf2]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-active-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 30, mass: 0.75 }}
                    className="absolute inset-0 -z-10 rounded-full bg-[#faf4ea] shadow-[0_3px_10px_rgba(0,0,0,0.28)]"
                  />
                )}
                <motion.span
                  animate={{ scale: isActive ? 1.06 : 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 26 }}
                  className="flex items-center [&>svg]:h-3.5 [&>svg]:w-3.5"
                >
                  <MobileNavIcon id={item.id} />
                </motion.span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </motion.nav>
    </>
  );
}
