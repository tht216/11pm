"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { useFavorites } from "@/components/favorites-context";
import { useI18n } from "@/components/i18n-context";
import { pickText } from "@/lib/i18n";
import type { HeroProduct } from "./hero-products";

// Đường cong đồng tâm bán kính 48px ôm sát nút tròn 74px (khe hở đều 11px) kèm bo tiếp tuyến 22px ở hai đầu
const GLASS_CARD_PATH =
  "M 28 0 H 288 A 28 28 0 0 1 316 28 V 250 A 28 28 0 0 1 288 278 H 105.37 A 22 22 0 0 1 83.89 251.29 A 48 48 0 0 0 26.71 194.12 A 22 22 0 0 1 0 172.63 V 28 A 28 28 0 0 1 28 0 Z";

const GLASS_CARD_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 316 278"><path d="${GLASS_CARD_PATH}" fill="white"/></svg>`,
)}")`;

const SAVED_KEY = "11pm-saved-flavors";

function formatCompactCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return String(count);
}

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
  product: HeroProduct;
  products: HeroProduct[];
  productIndex: number;
  onSelectProduct: (idx: number) => void;
}

export function HeroBottomCards({
  ready = true,
  product,
  products,
  productIndex,
  onSelectProduct,
}: HeroBottomCardsProps) {
  const { locale, t, formatPrice } = useI18n();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [shareState, setShareState] = useState<"idle" | "copied" | "shared">("idle");

  useEffect(() => {
    try {
      const rawSaves = window.localStorage.getItem(SAVED_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (rawSaves) setSavedIds(JSON.parse(rawSaves) as string[]);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const liked = isFavorite(product.orderItemId);
  const saved = savedIds.includes(product.id);
  const productName = pickText(product.label, locale);
  const orderHref = `/order?drink=${encodeURIComponent(product.orderItemId)}`;

  const toggleLike = () => {
    toggleFavorite(product.orderItemId);
  };

  const toggleSave = () => {
    setSavedIds((prev) => {
      const next = prev.includes(product.id)
        ? prev.filter((id) => id !== product.id)
        : [...prev, product.id];
      try {
        window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const onShare = async () => {
    const url = `${window.location.origin}${orderHref}`;
    const title = `11PM.Cha — ${productName}`;
    const text = pickText(product.tagline, locale);

    try {
      if (navigator.share) {
        await navigator.share({ title, text, url });
        setShareState("shared");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareState("copied");
      } else {
        setShareState("copied");
      }
    } catch {
      // User cancelled native share sheet
      return;
    }
    window.setTimeout(() => setShareState("idle"), 1600);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center justify-end gap-2 px-4 pb-[68px] sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:px-0 sm:pb-0">
      {/* Lớp chuyển tối mềm ở mép dưới trên mobile đảm bảo tương phản cao trên mọi màu mây */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-52 bg-gradient-to-t from-[#160c07]/85 via-[#160c07]/40 to-transparent sm:hidden"
      />

      {/* Bố cục Mobile (< sm): Phân bổ trái-phải cân đối theo lưới với thanh trên (Trái: vị trà + giá + chấm, Phải: CTA kem-vàng nổi bật) */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
        transition={{ duration: 0.5, delay: 0.16 }}
        className="pointer-events-auto flex w-full items-end justify-between gap-3 px-0.5 sm:hidden"
      >
        {/* Góc dưới-trái: Thông tin vị trà, giá & chấm chỉ báo hương vị */}
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={product.id}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="min-w-0 drop-shadow-[0_2px_10px_rgba(12,6,3,0.85)]"
            >
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[#ffe2b8]/90">
                <span
                  className="h-2 w-2 shrink-0 rounded-full ring-1 ring-[#fff4e1]/60"
                  style={{ backgroundColor: product.swatch }}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {pickText(product.finish, locale)} · {product.volume}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-lg font-extrabold leading-none tabular-nums tracking-tight text-[#fffaf2]">
                  {formatPrice(product.price)}
                </span>
                <span className="truncate text-xs font-medium text-[#ffe6c7]/90">
                  {pickText(product.teaBase, locale)}
                </span>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Chấm chỉ báo hương vị căn trái gọn gàng */}
          <div
            role="tablist"
            aria-label={t.hero.selectFlavorAria}
            className="-ml-1.5 inline-flex items-center"
          >
            {products.map((item, idx) => {
              const isActive = idx === productIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={pickText(item.label, locale)}
                  onClick={() => onSelectProduct(idx)}
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a]"
                >
                  <span
                    className={`rounded-full transition-all duration-300 ${
                      isActive
                        ? "h-1.5 w-4.5 bg-[#f2b574] shadow-[0_0_8px_rgba(242,181,116,0.8)]"
                        : "h-1.5 w-1.5 bg-[#fff4e1]/45"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Góc dưới-phải: Nút CTA kem-vàng ấm có chiều sâu kèm vòng tròn mũi tên espresso */}
        <Link
          href={orderHref}
          aria-label={t.hero.orderFlavorAria(productName)}
          className="group relative inline-flex h-11 shrink-0 items-center gap-2.5 rounded-full bg-gradient-to-br from-[#fff9ef] via-[#f6e5c8] to-[#e7c38e] py-1.5 pr-1.5 pl-4 text-xs font-extrabold tracking-wide text-[#24130a] shadow-[0_12px_28px_-4px_rgba(235,178,108,0.42),0_4px_12px_rgba(12,6,3,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] transition duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a]"
        >
          <span>
            {t.hero.orderNow} {t.hero.orderNowSub}
          </span>
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#24130a] text-sm font-bold text-[#f2b574] shadow-inner transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          >
            ↗
          </span>
        </Link>
      </motion.div>

      {/* Thẻ cutout màu kem góc dưới-trái (Tablet / Desktop >= sm) */}
      <motion.div
        initial={{ opacity: 0, y: 28 }}
        animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
        transition={{ duration: 0.75, delay: 0.25 }}
        className="pointer-events-auto hidden items-end sm:flex sm:pl-14 md:pl-16"
      >
        <div className="hidden sm:block">
          <BottomFillet flip />
        </div>
        <div className="w-full max-w-[320px] rounded-[26px] bg-[#faf4ea] p-5 text-[#2d1b12] shadow-lg shadow-[#2d1b12]/15 sm:max-w-[300px] sm:rounded-b-none sm:rounded-t-[30px] sm:shadow-none">
          <h2 className="text-base font-bold tracking-tight text-[#2d1b12]">
            {t.hero.leftCardTitle}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#2d1b12]/72">
            {t.hero.leftCardBody}
          </p>

          <div className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-2xl font-extrabold leading-none tracking-tight text-[#2d1b12]">
                12K+
              </div>
              <div className="mt-0.5 text-xs font-medium text-[#2d1b12]/65">
                {t.hero.dailySippers}
              </div>
            </div>

            <div className="flex items-center">
              <div className="flex -space-x-2" aria-hidden="true">
                <span className="h-8 w-8 rounded-full border-2 border-[#faf4ea] bg-gradient-to-br from-[#d99b66] to-[#7c4524]" />
                <span className="h-8 w-8 rounded-full border-2 border-[#faf4ea] bg-gradient-to-br from-[#9db47c] to-[#4c6638]" />
                <span className="h-8 w-8 rounded-full border-2 border-[#faf4ea] bg-gradient-to-br from-[#f0b484] to-[#b55a36]" />
              </div>

              <Link
                href={orderHref}
                aria-label={t.hero.exploreMenuAria}
                className="ml-2 flex h-11 w-11 items-center justify-center rounded-full border border-[#2d1b12]/12 bg-white text-sm text-[#2d1b12] shadow-sm transition-all hover:-translate-y-0.5 hover:scale-105 hover:bg-[#2d1b12] hover:text-[#faf4ea] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
              >
                ↗
              </Link>
            </div>
          </div>
        </div>
        <div className="hidden sm:block">
          <BottomFillet />
        </div>
      </motion.div>

      {/* Thẻ kính mờ góc dưới-phải đồng bộ trực tiếp với hương vị đang chọn */}
      <motion.aside
        initial={{ opacity: 0, y: 32, scale: 0.97 }}
        animate={ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 32, scale: 0.97 }}
        transition={{ duration: 0.8, delay: 0.34 }}
        className="pointer-events-auto relative hidden h-[278px] w-[316px] sm:mr-5 sm:mb-5 md:block"
      >
        <LiquidGlass
          radius={28}
          scale={32}
          bevelDepth={14}
          aberration={2}
          className="h-full w-full p-5 text-[#2d1b12]"
          style={{
            backgroundColor: "rgb(255 249 240 / 0.84)",
            maskImage: GLASS_CARD_MASK,
            WebkitMaskImage: GLASS_CARD_MASK,
            maskSize: "100% 100%",
            WebkitMaskSize: "100% 100%",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold tracking-tight text-[#2d1b12]">
                {productName}
              </h2>
              <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#2d1b12]/72">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: product.swatch }}
                  aria-hidden="true"
                />
                {t.hero.signatureBottle}
              </p>
            </div>
            <Link
              href={orderHref}
              aria-label={t.hero.orderFlavorAria(productName)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#faf4ea] text-sm font-semibold text-[#2d1b12] shadow-sm transition-all hover:-translate-y-0.5 hover:scale-105 hover:bg-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
            >
              ↗
            </Link>
          </div>

          <p className="mt-2 line-clamp-2 text-xs leading-[1.45] text-[#2d1b12]/80">
            {pickText(product.tagline, locale)}
          </p>

          <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[#2d1b12]/12 pt-2.5 text-xs font-medium text-[#2d1b12]/85">
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">{t.hero.volumeLabel}</dt>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <rect x="3" y="3" width="10" height="10" rx="2" />
                <path d="M6 8h4" strokeLinecap="round" />
              </svg>
              <dd className="truncate">{product.volume}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">{t.hero.serveLabel}</dt>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <circle cx="8" cy="8" r="3" />
                <path d="M8 2v1.5M8 12.5V14M2 8h1.5M12.5 8H14" strokeLinecap="round" />
              </svg>
              <dd className="truncate">{t.hero.serveValue}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">{t.hero.baseLabel}</dt>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <path d="M3 12.5c1-4.5 4.5-8 10-9-1 5.5-4.5 9-10 9Z" />
              </svg>
              <dd className="truncate">{pickText(product.teaBase, locale)}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">{t.hero.finishLabel}</dt>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <path d="M8 2.5C6 5.5 4.5 7.4 4.5 9.5a3.5 3.5 0 1 0 7 0c0-2.1-1.5-4-3.5-7Z" />
              </svg>
              <dd className="truncate">{pickText(product.finish, locale)}</dd>
            </div>
          </dl>

          {/* 3 nút tròn tương tác (kích thước chạm tối thiểu 40px) */}
          <div className="mt-3 flex items-start justify-end gap-3 pr-1">
            <div className="flex flex-col items-center gap-0.5">
              <motion.button
                type="button"
                onClick={toggleLike}
                aria-label={t.hero.likeAria(productName)}
                aria-pressed={liked}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.88 }}
                animate={liked ? { scale: [1, 1.2, 1] } : undefined}
                transition={{ duration: 0.28 }}
                className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] ${
                  liked
                    ? "border-[#9c4624] bg-[#9c4624] text-[#fff8eb]"
                    : "border-[#2d1b12]/20 bg-white/55 text-[#2d1b12] hover:bg-white/85"
                }`}
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M10 16.5s-6-3.8-6-8.2A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.7c0 4.4-6 8.2-6 8.2Z" />
                </svg>
              </motion.button>
              <span className="text-[11px] font-semibold text-[#2d1b12]/78">
                {formatCompactCount(product.baseLikes + (liked ? 1 : 0))}
              </span>
            </div>

            <div className="flex flex-col items-center gap-0.5">
              <motion.button
                type="button"
                onClick={toggleSave}
                aria-label={t.hero.saveAria(productName)}
                aria-pressed={saved}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.88 }}
                className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] ${
                  saved
                    ? "border-[#2d1b12] bg-[#2d1b12] text-[#fff8eb]"
                    : "border-[#2d1b12]/20 bg-white/55 text-[#2d1b12] hover:bg-white/85"
                }`}
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M5.5 3.5h9a1 1 0 0 1 1 1v12l-5.5-3.2L4.5 16.5v-12a1 1 0 0 1 1-1Z" />
                </svg>
              </motion.button>
              <span className="text-[11px] font-semibold text-[#2d1b12]/78">
                {product.baseSaves + (saved ? 1 : 0)}
              </span>
            </div>

            <div className="flex flex-col items-center gap-0.5">
              <motion.button
                type="button"
                onClick={onShare}
                aria-label={t.hero.shareAria(productName)}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.88 }}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#2d1b12]/20 bg-white/55 text-[#2d1b12] transition-colors hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M12.5 4.5 16.5 8.5l-4 4" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M16.5 8.5H9a4.5 4.5 0 0 0-4.5 4.5v2" strokeLinecap="round" />
                </svg>
              </motion.button>
              <span className="text-[11px] font-semibold text-[#2d1b12]/78" aria-live="polite">
                {shareState === "copied"
                  ? t.hero.copied
                  : shareState === "shared"
                    ? t.hero.shared
                    : t.hero.share}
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
          <path d={GLASS_CARD_PATH} stroke="rgba(255, 250, 240, 0.65)" strokeWidth="1.25" />
        </svg>

        {/* Nút CTA đặt hàng dạng tròn dùng Liquid Glass sắc nâu tối */}
        <Link
          href={orderHref}
          aria-label={t.hero.orderFlavorAria(productName)}
          className="group absolute bottom-0 left-0 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full text-[#faf4ea] transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a]"
        >
          <LiquidGlass
            aria-hidden="true"
            scale={26}
            bevelDepth={10}
            aberration={2}
            style={{ backgroundColor: "rgb(36 21 14 / 0.88)" }}
            className="pointer-events-none absolute inset-0 -z-10 border border-[#fff4e1]/30 shadow-[0_12px_28px_rgba(26,13,7,0.42),inset_0_1px_0_rgba(255,244,225,0.35)] transition-colors group-hover:border-[#fff4e1]/50"
          />
          <span className="text-xs font-bold leading-tight tracking-wide">{t.hero.orderNow}</span>
          <span className="flex items-center gap-0.5 text-[11px] font-medium text-[#e9c38a]">
            {t.hero.orderNowSub}
            <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">↗</span>
          </span>
        </Link>
      </motion.aside>
    </div>
  );
}
