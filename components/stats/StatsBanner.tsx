"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";

interface StatItem {
  id: string;
  target: number;
  suffix: string;
  label: string;
  featured?: boolean;
}

const STATS: StatItem[] = [
  { id: "stores", target: 120, suffix: "+", label: "Handcrafted Brews" },
  { id: "cups", target: 1200000, suffix: "+", label: "Cups Brewed Slow", featured: true },
  { id: "standards", target: 700, suffix: "+", label: "Quality Checks" },
];

// Đường vẽ hình khối cánh cong bất đối xứng giống mẫu (bo lớn góc dưới-trái & trên-phải, lõm giữa ôm thẻ trắng trung tâm)
const WING_PATH =
  "M 28 24 H 286 C 306 24 314 54 334 54 H 626 C 646 54 654 24 674 24 H 874 A 86 86 0 0 1 960 110 V 140 A 24 24 0 0 1 936 164 H 86 A 86 86 0 0 1 0 78 V 52 A 28 28 0 0 1 28 24 Z";

function formatNumber(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function StatsBanner() {
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [counts, setCounts] = useState<number[]>(() => STATS.map(() => 0));

  // Kích hoạt hiệu ứng đếm số mượt mà một lần khi người dùng cuộn tới banner
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCounts(STATS.map((s) => s.target));
      return;
    }

    let raf = 0;
    const start = performance.now();
    const duration = 1200;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      // Ease-out cubic giúp số tăng nhanh lúc đầu rồi chậm dần tự nhiên
      const eased = 1 - Math.pow(1 - p, 3);
      setCounts(STATS.map((s) => s.target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  return (
    <section
      id="stats"
      ref={sectionRef}
      aria-label="11PM.Cha milestones"
      className="relative mx-auto w-full max-w-6xl overflow-hidden px-4 pt-12 pb-6 sm:px-8 sm:pt-16"
    >

      {/* Phiên bản desktop: khối cánh liền mạch tông cát ấm + thẻ trắng kem nổi với hiệu ứng whileInView */}
      <motion.div
        initial={{ opacity: 0, y: 28, scale: 0.97 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.75 }}
        className="relative mx-auto hidden max-w-[960px] md:block"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 960 176"
          preserveAspectRatio="none"
          className="h-[176px] w-full drop-shadow-[0_18px_38px_rgba(45,27,18,0.08)]"
        >
          <defs>
            <linearGradient id="wing-fill-light" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ebe2d4" />
              <stop offset="50%" stopColor="#e3d7c6" />
              <stop offset="100%" stopColor="#dfd1be" />
            </linearGradient>
          </defs>
          <path
            d={WING_PATH}
            fill="url(#wing-fill-light)"
            stroke="rgba(255, 255, 255, 0.75)"
            strokeWidth="1.5"
          />
        </svg>

        {/* 3 cột thông số phủ khớp lên cánh trái, thẻ trắng nổi giữa và cánh phải */}
        <div className="absolute inset-0 grid grid-cols-[1fr_1.28fr_1fr] items-center pt-5 pb-3">
          {/* Cánh trái */}
          <div className="flex flex-col items-center justify-center px-6 text-center">
            <div className="text-3xl font-extrabold tracking-wider text-[#2d1b12] tabular-nums lg:text-[34px]">
              {formatNumber(counts[0])}
              <span className="text-[#c86631]">{STATS[0].suffix}</span>
            </div>
            <p className="mt-1 text-xs font-medium tracking-wide text-[#2d1b12]/60">
              {STATS[0].label}
            </p>
          </div>

          {/* Thẻ trắng sáng nổi bật nằm lọt trong phần khuyết lõm */}
          <div className="flex h-full items-center justify-center px-2 pt-3">
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.94 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ type: "spring", stiffness: 260, damping: 24, delay: 0.12 }}
              whileHover={{ y: -3 }}
              className="flex h-[118px] w-full flex-col items-center justify-center rounded-[28px] border border-white bg-[#fffdf9] px-6 text-center shadow-[0_12px_30px_rgba(45,27,18,0.08)]"
            >
              <div className="text-3xl font-black tracking-wider text-[#2d1b12] tabular-nums lg:text-[38px]">
                {formatNumber(counts[1])}
                <span className="text-[#c86631]">{STATS[1].suffix}</span>
              </div>
              <p className="mt-1 text-xs font-medium tracking-wide text-[#2d1b12]/55">
                {STATS[1].label}
              </p>
            </motion.div>
          </div>

          {/* Cánh phải */}
          <div className="flex flex-col items-center justify-center px-6 text-center">
            <div className="text-3xl font-extrabold tracking-wider text-[#2d1b12] tabular-nums lg:text-[34px]">
              {formatNumber(counts[2])}
              <span className="text-[#c86631]">{STATS[2].suffix}</span>
            </div>
            <p className="mt-1 text-xs font-medium tracking-wide text-[#2d1b12]/60">
              {STATS[2].label}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Phiên bản di động: 3 thẻ sáng xuất hiện tuần tự khi cuộn tới */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {STATS.map((stat, idx) => (
          <motion.div
            key={stat.id}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, delay: idx * 0.08 }}
            className={`flex flex-col items-center justify-center rounded-[24px] px-5 py-5 text-center ${
              stat.featured
                ? "border border-white bg-[#fffdf9] shadow-md shadow-[#2d1b12]/8"
                : "border border-[#2d1b12]/6 bg-[#efe7da]"
            }`}
          >
            <div className="text-3xl font-extrabold tracking-wider text-[#2d1b12] tabular-nums">
              {formatNumber(counts[idx])}
              <span className="text-[#c86631]">{stat.suffix}</span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#2d1b12]/60">{stat.label}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
