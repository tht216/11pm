"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LiquidGlass } from "@/components/ui/liquid-glass";

const BREWS = ["Roasted Oolong", "Uji Matcha", "Peach Jasmine"] as const;
const STYLES = ["Milk Tea", "Fruit Tea", "Cloud Latte"] as const;
const SWEETNESS = ["50% Sugar", "30% Sugar", "70% Sugar"] as const;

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

interface HeroTopBarProps {
  ready?: boolean;
}

export function HeroTopBar({ ready = true }: HeroTopBarProps) {
  const [brewIdx, setBrewIdx] = useState(0);
  const [styleIdx, setStyleIdx] = useState(0);
  const [sweetIdx, setSweetIdx] = useState(0);

  return (
    <>
      {/* Thanh đầu trang cố định khi cuộn với phong cách glassmorphism đồng bộ thanh dock */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start justify-between px-6 pt-5 sm:px-9 sm:pt-7">
        {/* Nút thương hiệu nổi dạng viên thuốc bên trái với hiệu ứng trượt xuất hiện */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: -16 }}
          transition={{ duration: 0.65, delay: 0.1 }}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.96 }}
          className="pointer-events-auto"
        >
          {/* Viên thuốc thương hiệu cố định sử dụng bề mặt khúc xạ Liquid Glass */}
          <LiquidGlass
            tint={0.22}
            scale={28}
            bevelDepth={10}
            aberration={2}
            className="border border-white/65 shadow-[0_10px_30px_rgba(45,27,18,0.14),inset_0_1px_0_rgba(255,255,255,0.8)] transition-colors hover:border-white/85"
          >
            <Link
              href="/"
              className="inline-flex h-11 items-center gap-2.5 px-5 text-sm font-semibold tracking-wide text-[#2d1b12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a]"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-[#c97b3e]" aria-hidden="true" />
              11PM.Cha
            </Link>
          </LiquidGlass>
        </motion.div>

        {/* Khu vực người dùng góc trên-phải gồm Giỏ hàng và Ảnh đại diện */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: -16 }}
          transition={{ duration: 0.65, delay: 0.22 }}
          className="pointer-events-auto"
        >
          <LiquidGlass
            tint={0.22}
            scale={28}
            bevelDepth={10}
            aberration={2}
            className="border border-white/65 shadow-[0_10px_30px_rgba(45,27,18,0.14),inset_0_1px_0_rgba(255,255,255,0.8)]"
            contentClassName="flex h-11 items-center gap-2 p-1.5 pl-3 text-[#2d1b12]"
          >
          <motion.a
            href="#cart"
            aria-label="Shopping cart (2 items)"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            className="relative flex h-8 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-[#2d1b12] transition-colors hover:bg-white/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M5 7h10l-.9 8.5a1.5 1.5 0 0 1-1.5 1.3H7.4a1.5 1.5 0 0 1-1.5-1.3L5 7Z" />
              <path d="M7.5 7V5.5a2.5 2.5 0 0 1 5 0V7" strokeLinecap="round" />
            </svg>
            <span className="flex h-4 min-w-4 items-center justify-center absolute -right-0.5 -top-0.5 rounded-full bg-[#c97b3e] px-1 text-[10px] font-bold text-[#fffaf2]">
              2
            </span>
          </motion.a>

          <span className="h-5 w-px bg-[#2d1b12]/15" aria-hidden="true" />

          <motion.a
            href="#account"
            aria-label="User profile"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            className="flex items-center gap-2 rounded-full pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#c97b3e] to-[#2d1b12] text-[11px] font-bold text-[#fffaf2] shadow-inner">
              K
            </span>
          </motion.a>
          </LiquidGlass>
        </motion.div>
      </header>

      {/* Thanh chọn hương vị dạng khuyết nối liền với mép khung trên của hero */}
      <div className="pointer-events-none absolute inset-x-0 top-2.5 z-20 hidden justify-center sm:top-3.5 lg:flex">
        <motion.div
          initial={{ opacity: 0, y: -24 }}
          animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: -24 }}
          transition={{ duration: 0.7, delay: 0.16 }}
          className="pointer-events-auto flex items-start"
        >
          <ConcaveCorner />
          <div className="flex items-center gap-6 rounded-b-[26px] bg-[#faf4ea] px-7 py-2.5 text-[#2d1b12]">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setBrewIdx((i) => (i + 1) % BREWS.length)}
              className="group flex min-w-[116px] flex-col items-start text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
            >
              <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-[#2d1b12]/55">
                Tea Base
              </span>
              <span className="flex items-center gap-1.5 overflow-hidden text-xs font-semibold text-[#2d1b12] group-hover:text-[#9c5424]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={BREWS[brewIdx]}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    {BREWS[brewIdx]}
                  </motion.span>
                </AnimatePresence>
                <span aria-hidden="true" className="text-[10px] opacity-60">▾</span>
              </span>
            </motion.button>

            <span className="h-6 w-px bg-[#2d1b12]/12" aria-hidden="true" />

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setStyleIdx((i) => (i + 1) % STYLES.length)}
              className="group flex min-w-[82px] flex-col items-start text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
            >
              <span className="text-[10px] font-medium uppercase tracking-wider text-[#2d1b12]/55">
                Craft Style
              </span>
              <span className="flex items-center gap-1.5 overflow-hidden text-xs font-semibold text-[#2d1b12] group-hover:text-[#9c5424]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={STYLES[styleIdx]}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    {STYLES[styleIdx]}
                  </motion.span>
                </AnimatePresence>
                <span aria-hidden="true" className="text-[10px] opacity-60">▾</span>
              </span>
            </motion.button>

            <span className="h-6 w-px bg-[#2d1b12]/12" aria-hidden="true" />

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setSweetIdx((i) => (i + 1) % SWEETNESS.length)}
              className="group flex min-w-[78px] flex-col items-start text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
            >
              <span className="text-[10px] font-medium uppercase tracking-wider text-[#2d1b12]/55">
                Sweetness
              </span>
              <span className="flex items-center gap-1.5 overflow-hidden text-xs font-semibold text-[#2d1b12] group-hover:text-[#9c5424]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={SWEETNESS[sweetIdx]}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    {SWEETNESS[sweetIdx]}
                  </motion.span>
                </AnimatePresence>
                <span aria-hidden="true" className="text-[10px] opacity-60">▾</span>
              </span>
            </motion.button>
          </div>
          <ConcaveCorner flip />
        </motion.div>
      </div>
    </>
  );
}
