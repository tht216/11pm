"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { LiquidGlass } from "@/components/ui/liquid-glass";

// Đường cong đồng tâm bán kính 48px ôm sát nút tròn 74px (khe hở đều 11px) kèm bo tiếp tuyến 22px ở hai đầu
const GLASS_CARD_PATH =
  "M 28 0 H 288 A 28 28 0 0 1 316 28 V 250 A 28 28 0 0 1 288 278 H 105.37 A 22 22 0 0 1 83.89 251.29 A 48 48 0 0 0 26.71 194.12 A 22 22 0 0 1 0 172.63 V 28 A 28 28 0 0 1 28 0 Z";

// Dùng SVG mask-image để cắt mượt cả nền kính lẫn hiệu ứng backdrop-blur không bị tràn khung chữ nhật
const GLASS_CARD_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 316 278"><path d="${GLASS_CARD_PATH}" fill="white"/></svg>`,
)}")`;

// Góc bo lõm nối thẻ trắng kem góc dưới-trái mượt vào cạnh đáy khung viền
function BottomFillet({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`h-6 w-6 shrink-0 text-[#faf4ea] ${flip ? "-scale-x-100" : ""}`}
      fill="currentColor"
    >
      <path d="M0 24h24C10.745 24 0 13.255 0 0v24Z" />
    </svg>
  );
}

interface HeroBottomCardsProps {
  ready?: boolean;
}

export function HeroBottomCards({ ready = true }: HeroBottomCardsProps) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const onShare = () => {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col justify-end gap-4 px-3 pb-3 sm:flex-row sm:items-end sm:justify-between sm:px-0 sm:pb-0">
      {/* Thẻ cutout màu kem góc dưới-trái trượt nhẹ từ dưới lên khi cảnh sẵn sàng */}
      <motion.div
        initial={{ opacity: 0, y: 28 }}
        animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
        transition={{ duration: 0.75, delay: 0.25 }}
        className="pointer-events-auto flex items-end sm:pl-14 md:pl-16"
      >
        <div className="hidden sm:block">
          <BottomFillet flip />
        </div>
        <div className="w-full max-w-[300px] rounded-[26px] bg-[#faf4ea] p-5 text-[#2d1b12] shadow-lg shadow-[#2d1b12]/15 sm:rounded-b-none sm:rounded-t-[30px] sm:shadow-none">
          <h2 className="text-base font-bold tracking-tight text-[#2d1b12]">
            Crafted For Slow Mornings
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#2d1b12]/65">
            Small-batch roasted teas brewed fresh daily for your quiet morning ritual.
          </p>

          <div className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-2xl font-extrabold leading-none tracking-tight text-[#2d1b12]">
                12K+
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-[#2d1b12]/55">
                Daily Sippers
              </div>
            </div>

            <div className="flex items-center">
              <div className="flex -space-x-2" aria-hidden="true">
                <span className="h-8 w-8 rounded-full border-2 border-[#faf4ea] bg-gradient-to-br from-[#d99b66] to-[#7c4524]" />
                <span className="h-8 w-8 rounded-full border-2 border-[#faf4ea] bg-gradient-to-br from-[#9db47c] to-[#4c6638]" />
                <span className="h-8 w-8 rounded-full border-2 border-[#faf4ea] bg-gradient-to-br from-[#f0b484] to-[#b55a36]" />
              </div>

              <motion.a
                href="#menu"
                aria-label="Explore the Menu"
                whileHover={{ scale: 1.08, y: -1 }}
                whileTap={{ scale: 0.92 }}
                className="ml-2 flex h-9 w-9 items-center justify-center rounded-full border border-[#2d1b12]/12 bg-white text-sm text-[#2d1b12] shadow-sm transition-colors hover:bg-[#2d1b12] hover:text-[#faf4ea] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
              >
                ↗
              </motion.a>
            </div>
          </div>
        </div>
        <div className="hidden sm:block">
          <BottomFillet />
        </div>
      </motion.div>

      {/* Thẻ kính mờ sáng góc dưới-phải xuất hiện trễ nhẹ tạo nhịp chuyển động đồng bộ */}
      <motion.aside
        initial={{ opacity: 0, y: 32, scale: 0.97 }}
        animate={ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 32, scale: 0.97 }}
        transition={{ duration: 0.8, delay: 0.34 }}
        className="pointer-events-auto relative hidden h-[278px] w-[316px] sm:mr-5 sm:mb-5 md:block"
      >
        {/* Khung thẻ dùng Liquid Glass kết hợp mask-image giữ nguyên đường cắt lõm mềm ở góc dưới-trái */}
        <LiquidGlass
          radius={28}
          scale={32}
          bevelDepth={14}
          aberration={2}
          className="h-full w-full p-5 text-[#2d1b12]"
          style={{
            backgroundColor: "rgb(255 249 240 / 0.56)",
            maskImage: GLASS_CARD_MASK,
            WebkitMaskImage: GLASS_CARD_MASK,
            maskSize: "100% 100%",
            WebkitMaskSize: "100% 100%",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-[#2d1b12]">
                Roasted Oolong
              </h2>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[#2d1b12]/65">
                <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M8 14s4.2-3.3 4.2-6.6a4.2 4.2 0 1 0-8.4 0C3.8 10.7 8 14 8 14Z" />
                  <circle cx="8" cy="7.4" r="1.4" />
                </svg>
                Signature House Brew · 330ml
              </p>
            </div>
            <motion.a
              href="#order"
              aria-label="Order Roasted Oolong"
              whileHover={{ scale: 1.08, y: -1 }}
              whileTap={{ scale: 0.92 }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#faf4ea] text-sm font-semibold text-[#2d1b12] shadow-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
            >
              ↗
            </motion.a>
          </div>

          <p className="mt-2.5 text-[11.5px] leading-[1.45] text-[#2d1b12]/75">
            Silky slow-steeped roasted oolong layered with velvety milk and golden cane sugar for a warm, calming finish.
          </p>

          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[#2d1b12]/10 pt-2.5 text-[11px] font-medium text-[#2d1b12]/80">
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Volume</dt>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <rect x="3" y="3" width="10" height="10" rx="2" />
                <path d="M6 8h4" strokeLinecap="round" />
              </svg>
              <dd>330 ml bottle</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Serve</dt>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <circle cx="8" cy="8" r="3" />
                <path d="M8 2v1.5M8 12.5V14M2 8h1.5M12.5 8H14" strokeLinecap="round" />
              </svg>
              <dd>Iced / Warm</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Origin</dt>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <path d="M3 12.5c1-4.5 4.5-8 10-9-1 5.5-4.5 9-10 9Z" />
              </svg>
              <dd>Roasted Oolong</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Dairy</dt>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <path d="M8 2.5C6 5.5 4.5 7.4 4.5 9.5a3.5 3.5 0 1 0 7 0c0-2.1-1.5-4-3.5-7Z" />
              </svg>
              <dd>Fresh Cream</dd>
            </div>
          </dl>

          {/* 3 nút tròn tương tác có phản hồi lò xo khi chạm */}
          <div className="mt-4 flex items-start justify-end gap-3.5 pr-1">
            <div className="flex flex-col items-center gap-1">
              <motion.button
                type="button"
                onClick={() => setLiked((v) => !v)}
                aria-label="Like Roasted Oolong"
                aria-pressed={liked}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.88 }}
                animate={liked ? { scale: [1, 1.2, 1] } : undefined}
                transition={{ duration: 0.28 }}
                className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] ${
                  liked
                    ? "border-[#9c4624] bg-[#9c4624] text-[#fff8eb]"
                    : "border-[#2d1b12]/18 bg-white/40 text-[#2d1b12] hover:bg-white/75"
                }`}
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M10 16.5s-6-3.8-6-8.2A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.7c0 4.4-6 8.2-6 8.2Z" />
                </svg>
              </motion.button>
              <span className="text-[10px] font-semibold text-[#2d1b12]/70">
                {liked ? "4.9K" : "4.8K"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <motion.button
                type="button"
                onClick={() => setSaved((v) => !v)}
                aria-label="Save Roasted Oolong"
                aria-pressed={saved}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.88 }}
                className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] ${
                  saved
                    ? "border-[#2d1b12] bg-[#2d1b12] text-[#fff8eb]"
                    : "border-[#2d1b12]/18 bg-white/40 text-[#2d1b12] hover:bg-white/75"
                }`}
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M5.5 3.5h9a1 1 0 0 1 1 1v12l-5.5-3.2L4.5 16.5v-12a1 1 0 0 1 1-1Z" />
                </svg>
              </motion.button>
              <span className="text-[10px] font-semibold text-[#2d1b12]/70">
                {saved ? "721" : "720"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <motion.button
                type="button"
                onClick={onShare}
                aria-label="Share Roasted Oolong"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.88 }}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2d1b12]/18 bg-white/40 text-[#2d1b12] transition-colors hover:bg-white/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M12.5 4.5 16.5 8.5l-4 4" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M16.5 8.5H9a4.5 4.5 0 0 0-4.5 4.5v2" strokeLinecap="round" />
                </svg>
              </motion.button>
              <span className="text-[10px] font-semibold text-[#2d1b12]/70">
                {copied ? "Done" : "Share"}
              </span>
            </div>
          </div>
        </LiquidGlass>

        {/* Viền sáng mảnh chạy dọc theo đường cong lõm của thẻ kính mờ */}
        <svg
          aria-hidden="true"
          viewBox="0 0 316 278"
          className="pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
        >
          <path d={GLASS_CARD_PATH} stroke="rgba(255, 250, 240, 0.55)" strokeWidth="1.25" />
        </svg>

        {/* Nút CTA đặt hàng dạng tròn dùng Liquid Glass sắc nâu tối đồng bộ thanh dock */}
        <motion.a
          href="#order"
          aria-label="Order Now"
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.93 }}
          transition={{ type: "spring", stiffness: 360, damping: 22 }}
          className="group absolute bottom-0 left-0 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full text-[#faf4ea] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a]"
        >
          <LiquidGlass
            aria-hidden="true"
            scale={26}
            bevelDepth={10}
            aberration={2}
            style={{ backgroundColor: "rgb(36 21 14 / 0.88)" }}
            className="pointer-events-none absolute inset-0 -z-10 border border-[#fff4e1]/30 shadow-[0_12px_28px_rgba(26,13,7,0.42),inset_0_1px_0_rgba(255,244,225,0.35)] transition-colors group-hover:border-[#fff4e1]/50"
          />
          <span className="text-[11px] font-bold leading-tight tracking-wide">Order</span>
          <span className="flex items-center gap-0.5 text-[10px] font-medium text-[#e9c38a]">
            Now
            <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">↗</span>
          </span>
        </motion.a>
      </motion.aside>
    </div>
  );
}
