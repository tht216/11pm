"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
} from "motion/react";
import { BottleVisual } from "./BottleVisual";
import { FOR_YOU_PRODUCTS, type ProductItem } from "./products";
import { CometCard } from "@/components/ui/comet-card";

const CARD_W = 244;
const CARD_GAP = 24;
const STEP_PX = CARD_W + CARD_GAP; // 268px cố định đồng nhất mọi màn hình để vòng lặp không bao giờ lệch bước
const LEFT_BUFFER = STEP_PX * 2; // Đệm 2 thẻ ngoài mép trái để thẻ chỉ bọc vòng khi đã khuất hoàn toàn khỏi màn hình

// Ghi nhớ từng thẻ để việc cập nhật chỉ số activeIndex không làm render lại toàn bộ 20 thẻ khi trượt nhanh
const SliderProductCard = memo(function SliderProductCard({
  product,
  showAll,
  disabled,
  onQuickAdd,
}: {
  product: ProductItem;
  showAll: boolean;
  disabled: boolean;
  onQuickAdd: (product: ProductItem) => void;
}) {
  return (
    <CometCard
      rotateDepth={14}
      translateDepth={14}
      disabled={disabled}
      className={showAll ? "w-full" : "w-[244px] shrink-0"}
    >
      <article className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-[#2d1b12]/8 bg-[#fffdf9]">
        {/* Khung sản phẩm với nhãn kính mờ (frosted glass pill) đồng bộ phong cách Hero */}
        <div
          className="relative flex h-[196px] w-full items-center justify-center overflow-hidden rounded-t-2xl"
          style={{ background: product.imageBg }}
        >
          <span className="absolute top-3.5 left-3.5 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-[#fffdf9]/95 px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#2d1b12] shadow-xs">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: product.badgeColor }}
              aria-hidden="true"
            />
            {product.badgeLabel}
          </span>

          <BottleVisual product={product} />
        </div>

        {/* Phần chân thẻ trắng kem hiển thị tên, giá và nút tròn tối thêm nhanh vào giỏ */}
        <div className="flex items-center justify-between gap-2 px-4 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-extrabold tracking-tight text-[#2d1b12]">
              {product.name}
            </h3>
            <p className="mt-0.5 text-xs font-semibold text-[#c86631]">
              ${product.price.toFixed(2)}{" "}
              <span className="font-medium text-[#2d1b12]/45">· {product.unitLabel}</span>
            </p>
          </div>

          <motion.button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onQuickAdd(product)}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.88 }}
            aria-label={`Add ${product.name} to cart`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#24150e] text-sm font-bold text-[#faf4ea] shadow-sm transition-colors hover:bg-[#c86631] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c86631]"
          >
            +
          </motion.button>
        </div>
      </article>
    </CometCard>
  );
});

// Mỗi thẻ tự bọc vòng vị trí x riêng ở vùng khuất ngoài khung nhìn để các thẻ đang hiển thị không bao giờ nhảy tọa độ
const WrappedSliderCard = memo(function WrappedSliderCard({
  index,
  rawX,
  wrapWidth,
  product,
  disabled,
  onQuickAdd,
}: {
  index: number;
  rawX: MotionValue<number>;
  wrapWidth: number;
  product: ProductItem;
  disabled: boolean;
  onQuickAdd: (product: ProductItem) => void;
}) {
  const cardX = useTransform(rawX, (v) => {
    const pos = index * STEP_PX + v;
    return ((((pos + LEFT_BUFFER) % wrapWidth) + wrapWidth) % wrapWidth) - LEFT_BUFFER;
  });

  return (
    <motion.div style={{ x: cardX }} className="absolute top-0 left-0 will-change-transform">
      <SliderProductCard product={product} showAll={false} disabled={disabled} onQuickAdd={onQuickAdd} />
    </motion.div>
  );
});

export function ForYouSection() {
  const total = FOR_YOU_PRODUCTS.length;

  // Chỉ cần 2 bộ sản phẩm (10 thẻ, chu kỳ 2680px) là đủ phủ kín mọi màn hình rộng mà không cần nhảy cả thanh trượt
  const loopedProducts = useMemo(
    () => [...FOR_YOU_PRODUCTS, ...FOR_YOU_PRODUCTS],
    [],
  );
  const wrapWidth = loopedProducts.length * STEP_PX;

  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovering, setHovering] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isSliding, setIsSliding] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stepIndexRef = useRef(0);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startRawX: number;
    lastX: number;
    lastTime: number;
    vx: number;
  } | null>(null);

  const prefersReducedMotion = useReducedMotion();
  // rawX chạy liên tục vô hạn, từng thẻ tự tính tọa độ bọc vòng riêng bên ngoài khung nhìn
  const rawX = useMotionValue(0);

  const activeIndex = ((stepIndex % total) + total) % total;

  const slideTo = useCallback(
    (nextStep: number) => {
      stepIndexRef.current = nextStep;
      setStepIndex(nextStep);
      setIsSliding(true);
      animRef.current?.stop();
      animRef.current = animate(
        rawX,
        -nextStep * STEP_PX,
        {
          ...(prefersReducedMotion
            ? { duration: 0.15 }
            : { type: "spring", stiffness: 250, damping: 30, mass: 0.85 }),
          onComplete: () => setIsSliding(false),
        },
      );
    },
    [rawX, prefersReducedMotion],
  );

  useEffect(() => {
    return () => {
      animRef.current?.stop();
    };
  }, []);

  const handleNext = useCallback(() => {
    slideTo(stepIndexRef.current + 1);
  }, [slideTo]);

  const handlePrev = useCallback(() => {
    slideTo(stepIndexRef.current - 1);
  }, [slideTo]);

  // Tự động trượt khi người dùng không rê chuột hoặc đang kéo thanh trượt
  useEffect(() => {
    if (!playing || showAll || hovering || isDragging || prefersReducedMotion) return;
    const id = window.setInterval(handleNext, 4500);
    return () => window.clearInterval(id);
  }, [playing, showAll, hovering, isDragging, prefersReducedMotion, handleNext]);

  // Kéo trực tiếp cập nhật rawX (không xung đột với hiệu ứng xoay 3D của CometCard)
  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (showAll) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if ((e.target as HTMLElement).closest("button")) return;
      animRef.current?.stop();
      e.currentTarget.setPointerCapture(e.pointerId);
      const now = performance.now();
      dragRef.current = {
        id: e.pointerId,
        startX: e.clientX,
        startRawX: rawX.get(),
        lastX: e.clientX,
        lastTime: now,
        vx: 0,
      };
      setIsDragging(true);
    },
    [showAll, rawX],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== e.pointerId) return;
      const now = performance.now();
      const dt = Math.max(1, now - drag.lastTime);
      drag.vx = ((e.clientX - drag.lastX) / dt) * 1000;
      drag.lastX = e.clientX;
      drag.lastTime = now;
      rawX.set(drag.startRawX + (e.clientX - drag.startX));
    },
    [rawX],
  );

  const onPointerEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== e.pointerId) return;
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsDragging(false);

      // Dự phóng vị trí theo vận tốc vẩy tay và hút mượt về thẻ gần nhất
      const projected = rawX.get() + Math.max(-900, Math.min(900, drag.vx)) * 0.16;
      const targetStep = Math.round(-projected / STEP_PX);
      slideTo(targetStep);
    },
    [rawX, slideTo],
  );

  const handleQuickAdd = useCallback((product: ProductItem) => {
    setToast(`Added ${product.name} · $${product.price.toFixed(2)}`);
    window.setTimeout(() => setToast(null), 1800);
  }, []);

  return (
    <section
      id="menu"
      aria-labelledby="for-you-heading"
      className="relative w-full overflow-x-clip py-16 sm:py-24"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div className="mx-auto flex w-full max-w-[1380px] flex-col gap-10 pl-5 sm:pl-10 lg:flex-row lg:items-center lg:gap-6">
        {/* Cột trái: tiêu đề đồng bộ font thương hiệu 11PM.Cha + cụm điều khiển thanh trượt */}
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.7 }}
          className="relative z-10 flex shrink-0 flex-col items-start pr-5 lg:w-[340px] lg:pr-4 xl:w-[380px]"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-[#2d1b12]/10 bg-[#fffdf9] px-3 py-1 text-[11px] font-bold tracking-widest uppercase text-[#9c5424] shadow-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-[#c86631]" aria-hidden="true" />
            Slow-Steeped Daily
          </span>

          <h2
            id="for-you-heading"
            className="mt-3 font-display text-5xl leading-[0.98] tracking-wide uppercase text-[#2d1b12] sm:text-6xl"
          >
            For <span className="text-[#c86631]">You</span>
          </h2>

          <p className="mt-3.5 max-w-[300px] text-xs leading-relaxed text-[#2d1b12]/65 sm:text-[13.5px]">
            Handcrafted small-batch milk teas, ceremonial Uji matcha, and fruit infusions steeped
            daily for your quiet ritual.
          </p>

          {/* Cụm điều khiển trượt mượt: thanh tiến độ lò xo 1 — 5, nút < >, và nút lưới xem tất cả */}
          <div className="mt-7 flex items-center gap-2.5">
            <div className="flex h-11 items-center gap-3 rounded-full border border-[#2d1b12]/8 bg-[#fffdf9] px-4 text-xs font-bold text-[#2d1b12] shadow-[0_8px_24px_rgba(45,27,18,0.07)]">
              <span className="tabular-nums text-[#2d1b12]">{activeIndex + 1}</span>
              <span className="relative h-[2.5px] w-11 overflow-hidden rounded-full bg-[#2d1b12]/12">
                <motion.span
                  className="absolute inset-0 origin-left rounded-full bg-[#c86631]"
                  animate={{ scaleX: (activeIndex + 1) / total }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.1 }
                      : { type: "spring", stiffness: 280, damping: 30 }
                  }
                />
              </span>
              <span className="tabular-nums text-[#2d1b12]/45">{total}</span>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? "Pause autoplay" : "Play autoplay"}
                className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] text-[#2d1b12]/70 transition hover:bg-[#2d1b12]/8 hover:text-[#2d1b12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c86631]"
              >
                {playing ? "❚❚" : "▶"}
              </button>
            </div>

            <motion.button
              type="button"
              onClick={handlePrev}
              whileTap={{ scale: 0.92 }}
              aria-label="Previous drink"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2d1b12]/8 bg-[#fffdf9] text-base font-bold text-[#2d1b12] shadow-[0_8px_24px_rgba(45,27,18,0.07)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c86631]"
            >
              ‹
            </motion.button>

            <motion.button
              type="button"
              onClick={handleNext}
              whileTap={{ scale: 0.92 }}
              aria-label="Next drink"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2d1b12]/8 bg-[#fffdf9] text-base font-bold text-[#2d1b12] shadow-[0_8px_24px_rgba(45,27,18,0.07)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c86631]"
            >
              ›
            </motion.button>

            <motion.button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              whileTap={{ scale: 0.92 }}
              aria-label={showAll ? "Switch to slider view" : "View all drinks"}
              aria-pressed={showAll}
              className={`flex h-11 w-11 items-center justify-center rounded-full shadow-[0_10px_24px_rgba(36,21,14,0.22)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c86631] ${
                showAll ? "bg-[#c86631] text-white" : "bg-[#24150e] text-[#faf4ea] hover:bg-[#3a2216]"
              }`}
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <rect x="3.5" y="3.5" width="5" height="5" rx="1" />
                <rect x="11.5" y="3.5" width="5" height="5" rx="1" />
                <rect x="3.5" y="11.5" width="5" height="5" rx="1" />
                <rect x="11.5" y="11.5" width="5" height="5" rx="1" />
              </svg>
            </motion.button>
          </div>

          <p className="mt-3 hidden text-[11px] font-medium text-[#2d1b12]/45 sm:block">
            Drag or flick cards left &amp; right to browse
          </p>

          {/* Linh vật 11PM.Cha đứng sát mép dải màu bình minh */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, y: 16, rotate: -12 }}
            whileInView={{ opacity: 1, y: 0, rotate: -6 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ type: "spring", stiffness: 220, damping: 20, delay: 0.2 }}
            className="pointer-events-none absolute -right-7 -bottom-10 hidden h-28 w-28 items-center justify-center lg:flex"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo-cup.svg"
              alt=""
              className="h-24 w-24 object-contain drop-shadow-[0_10px_18px_rgba(45,27,18,0.18)]"
            />
          </motion.div>
        </motion.div>

        {/* Cột phải: dải màu bình minh caramel bo góc trái tràn mép phải + thanh trượt vòng lặp vô hạn không giật */}
        <motion.div
          initial={{ opacity: 0, x: 32 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.75, delay: 0.1 }}
          className="relative min-w-0 flex-1 pb-10"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -right-[50vw] bottom-14 rounded-l-[56px] border-y border-l border-white/45 bg-gradient-to-r from-[#e9c38a] via-[#cf8047] to-[#5d301c] shadow-[0_22px_54px_rgba(93,48,28,0.18)] sm:rounded-l-[72px]"
          />

          {/* Vùng trượt mở rộng tới mép phải màn hình (-mr-[50vw]) và bắt kéo trực tiếp trên rawX */}
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            className={`relative z-10 overflow-x-clip py-12 pl-6 sm:pl-12 ${
              showAll
                ? "pr-5"
                : "-mr-[50vw] cursor-grab pr-[50vw] touch-pan-y select-none active:cursor-grabbing"
            }`}
          >
            {showAll ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {FOR_YOU_PRODUCTS.map((product) => (
                  <SliderProductCard
                    key={product.id}
                    product={product}
                    showAll
                    disabled={false}
                    onQuickAdd={handleQuickAdd}
                  />
                ))}
              </div>
            ) : (
              <div className="relative h-[274px]">
                {loopedProducts.map((product, i) => (
                  <WrappedSliderCard
                    key={`${product.id}-${i}`}
                    index={i}
                    rawX={rawX}
                    wrapWidth={wrapWidth}
                    product={product}
                    disabled={isDragging || isSliding}
                    onQuickAdd={handleQuickAdd}
                  />
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Thông báo thêm vào giỏ xuất hiện & biến mất mượt bằng AnimatePresence */}
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="fixed right-6 bottom-6 z-40 rounded-full bg-[#24150e] px-4 py-2.5 text-xs font-semibold text-[#faf4ea] shadow-lg shadow-[#2d1b12]/25"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
