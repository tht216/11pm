"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useCart } from "@/components/cart-context";
import { useFavorites } from "@/components/favorites-context";
import { useI18n } from "@/components/i18n-context";
import { useRouteTransition } from "@/components/site-shell";
import { CometCard } from "@/components/ui/comet-card";
import { GlassScrollArea } from "@/components/ui/glass-scroll-area";
import { GooeyInput } from "@/components/ui/gooey-input";
import { Modal, ModalBody, ModalContent } from "@/components/ui/animated-modal";
import { pickText } from "@/lib/i18n";
import {
  EXTRA_TOPPINGS,
  ORDER_MENU,
  SWEETNESS_OPTIONS,
  type MenuCategory,
  type MenuItem,
} from "./menu-data";
import {
  OrderBottleModal3D,
  OrderMarbleBackdrop,
  preloadMobileBottleAssets,
} from "./OrderBottle3D";
import {
  SpatialDrinkCustomizer,
  type ToppingQuantities,
} from "./SpatialDrinkCustomizer";

type FilterValue = "all" | "favorites" | MenuCategory;

const FILTER_IDS: FilterValue[] = ["all", "favorites", "milk-tea", "fruit-tea", "topping"];

// Đường cắt khuyết võng mềm ở chính giữa mép trên thẻ
const SMALL_CARD_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 310" preserveAspectRatio="none"><path d="M 28 0 H 78 C 94 0 98 15 114 15 H 126 C 142 15 146 0 162 0 H 212 A 28 28 0 0 1 240 28 V 282 A 28 28 0 0 1 212 310 H 28 A 28 28 0 0 1 0 282 V 28 A 28 28 0 0 1 28 0 Z" fill="white"/></svg>`,
)}")`;

const FEATURE_CARD_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 680" preserveAspectRatio="none"><path d="M 34 0 H 146 C 170 0 178 24 202 24 H 218 C 242 24 250 0 274 0 H 386 A 34 34 0 0 1 420 34 V 646 A 34 34 0 0 1 386 680 H 34 A 34 34 0 0 1 0 646 V 34 A 34 34 0 0 1 34 0 Z" fill="white"/></svg>`,
)}")`;

const FEATURED_FAN = [
  "lg:-rotate-2 lg:translate-y-1",
  "lg:-ml-5 lg:translate-y-2",
  "lg:-ml-5 lg:-rotate-3 lg:-translate-y-2",
  "lg:-ml-5 lg:rotate-2 lg:translate-y-2",
];

export function OrderDashboard() {
  const searchParams = useSearchParams();
  const { addItem } = useCart();
  const { favoriteIds, favoriteCount, isFavorite, toggleFavorite } = useFavorites();
  const { locale, t, formatPrice } = useI18n();
  const { fromPath, shellRef, bottleControllerRef, setOrderSlot, setOrderLiquid } =
    useRouteTransition();
  const fromHome = fromPath === "/";
  const customizerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const filterTabId = useId();
  const activeMenuRowId = useId();

  const initialDrinkId = useMemo(() => {
    const param = searchParams.get("drink");
    if (param && ORDER_MENU.some((item) => item.id === param)) {
      return param;
    }
    return ORDER_MENU[0].id;
  }, [searchParams]);

  const initialFilter = useMemo<FilterValue>(() => {
    const param = searchParams.get("filter");
    if (param && FILTER_IDS.includes(param as FilterValue)) {
      return param as FilterValue;
    }
    return "all";
  }, [searchParams]);

  const [selectedId, setSelectedId] = useState<string>(initialDrinkId);
  const [filter, setFilter] = useState<FilterValue>(initialFilter);
  const [query, setQuery] = useState("");
  const [sweetness, setSweetness] = useState<(typeof SWEETNESS_OPTIONS)[number]["id"]>("less");
  const [toppingQuantities, setToppingQuantities] = useState<ToppingQuantities>({});
  const [qty, setQty] = useState(1);
  const [qtyDraft, setQtyDraft] = useState<string | null>(null);
  const [addedFlash, setAddedFlash] = useState(false);
  const [quickAddedId, setQuickAddedId] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [mobileModalOpen, setMobileModalOpen] = useState(false);

  useEffect(() => {
    const drinkParam = searchParams.get("drink");
    if (drinkParam && ORDER_MENU.some((item) => item.id === drinkParam)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedId(drinkParam);
    }
    const filterParam = searchParams.get("filter");
    if (filterParam && FILTER_IDS.includes(filterParam as FilterValue)) {
      setFilter(filterParam as FilterValue);
    }
  }, [searchParams]);

  const selectedItem: MenuItem =
    ORDER_MENU.find((item) => item.id === selectedId) ?? ORDER_MENU[0];
  const isStandaloneTopping = selectedItem.category === "topping";

  // Preload nhẹ tài nguyên chai 3D trên mobile để popup mở ra tức thì không khựng
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      preloadMobileBottleAssets();
    }
  }, []);

  // Đồng bộ màu nước của chai 3D dùng chung từ Home theo món đang chọn trên Order
  useEffect(() => {
    setOrderLiquid(selectedItem.liquid);
  }, [selectedItem.liquid, setOrderLiquid]);

  // Đo chính xác tọa độ khung thẻ phải (desktop) để chai 3D của Home bay vào đúng giữa phần trên thẻ
  useEffect(() => {
    const syncSlot = () => {
      const card = customizerRef.current;
      const shell = shellRef.current;
      if (!card || !shell) return;
      const cardRect = card.getBoundingClientRect();
      const shellRect = shell.getBoundingClientRect();
      if (cardRect.width <= 0 || cardRect.height <= 0 || shellRect.width <= 0 || shellRect.height <= 0) {
        return;
      }

      const cx = cardRect.left - shellRect.left + cardRect.width * 0.5;
      const cy = cardRect.top - shellRect.top + cardRect.height * 0.48;
      const ndcX = (cx / shellRect.width) * 2 - 1;
      const ndcY = 1 - (cy / shellRect.height) * 2;
      const scale = Math.min(0.95, Math.max(0.74, (cardRect.height / shellRect.height) * 1.06));
      setOrderSlot({ ndcX, ndcY, scale });
    };

    syncSlot();
    const raf = window.requestAnimationFrame(syncSlot);
    const ro = new ResizeObserver(syncSlot);
    if (customizerRef.current) ro.observe(customizerRef.current);
    if (shellRef.current) ro.observe(shellRef.current);
    window.addEventListener("resize", syncSlot, { passive: true });
    window.addEventListener("scroll", syncSlot, { passive: true });

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", syncSlot);
      window.removeEventListener("scroll", syncSlot);
    };
  }, [shellRef, setOrderSlot]);

  // Chuyển thao tác kéo xoay trên thẻ phải trực tiếp vào chai 3D dùng chung của Home
  const onBottlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      bottleControllerRef.current?.startDrag();
    },
    [bottleControllerRef],
  );

  const onBottlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      bottleControllerRef.current?.dragBy(dx, dy);
    },
    [bottleControllerRef],
  );

  const onBottlePointerEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== e.pointerId) return;
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      bottleControllerRef.current?.endDrag();
    },
    [bottleControllerRef],
  );

  const onBottleDoubleClick = useCallback(() => {
    bottleControllerRef.current?.resetRotation();
  }, [bottleControllerRef]);

  const featuredItems = useMemo(
    () => ORDER_MENU.filter((item) => item.featured),
    [],
  );

  const filteredMenu = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ORDER_MENU.filter((item) => {
      if (filter === "favorites") {
        if (!favoriteIds.includes(item.id)) return false;
      } else if (filter !== "all" && item.category !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.subtitle.vi.toLowerCase().includes(q) ||
        item.subtitle.en.toLowerCase().includes(q) ||
        item.categoryLabel.vi.toLowerCase().includes(q) ||
        item.categoryLabel.en.toLowerCase().includes(q)
      );
    });
  }, [filter, query, favoriteIds]);

  const handleToggleFavorite = (item: MenuItem) => {
    const added = toggleFavorite(item.id);
    setLiveAnnouncement(
      added ? t.order.favoriteAdded(item.name) : t.order.favoriteRemoved(item.name),
    );
  };

  const toppingsTotal = useMemo(
    () =>
      Object.entries(toppingQuantities).reduce((sum, [id, count]) => {
        const topping = EXTRA_TOPPINGS.find((x) => x.id === id);
        return sum + (topping?.price ?? 0) * count;
      }, 0),
    [toppingQuantities],
  );

  const totalPrice = (selectedItem.price + (isStandaloneTopping ? 0 : toppingsTotal)) * qty;

  const selectDrink = (item: MenuItem) => {
    setSelectedId(item.id);
    setToppingQuantities({});
    setQty(1);
    setQtyDraft(null);
    // Trên màn hình nhỏ (< lg), mở popup Animated Modal để tùy chỉnh thay vì cuộn xuống cuối trang
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileModalOpen(true);
    }
  };

  const handleQuickAdd = (item: MenuItem) => {
    const isTopping = item.category === "topping";
    addItem({
      drinkId: item.id,
      name: item.name,
      subtitle: pickText(item.subtitle, locale),
      swatch: item.swatch,
      sweetness: isTopping
        ? t.cart.portionUnit
        : sweetness === "less"
          ? t.cart.sugar50
          : t.cart.sugar100,
      toppings: [],
      unitPrice: item.price,
      qty: 1,
    });
    setQuickAddedId(item.id);
    setLiveAnnouncement(`${item.name} — ${t.order.addedToBag}`);
    window.setTimeout(() => setQuickAddedId((cur) => (cur === item.id ? null : cur)), 1100);
  };

  const handleAddToCart = () => {
    const toppingNames = isStandaloneTopping
      ? []
      : EXTRA_TOPPINGS.flatMap((topping) => {
          const count = toppingQuantities[topping.id] ?? 0;
          if (count <= 0) return [];
          return [count > 1 ? `${topping.name} ×${count}` : topping.name];
        });
    addItem({
      drinkId: selectedItem.id,
      name: selectedItem.name,
      subtitle: pickText(selectedItem.subtitle, locale),
      swatch: selectedItem.swatch,
      sweetness: isStandaloneTopping
        ? t.cart.portionUnit
        : sweetness === "less"
          ? t.cart.sugar50
          : t.cart.sugar100,
      toppings: toppingNames,
      unitPrice: selectedItem.price + (isStandaloneTopping ? 0 : toppingsTotal),
      qty,
    });
    setAddedFlash(true);
    setLiveAnnouncement(`${selectedItem.name} ×${qty} — ${t.order.addedToBag}`);
    window.setTimeout(() => {
      setAddedFlash(false);
      setMobileModalOpen(false);
    }, 850);
  };

  return (
    <div className="relative h-full w-full">
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Nền không gian khí quyển đồng bộ màu hương vị đang chọn */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#1a100a] transition-colors duration-700"
      >
        <div
          className="absolute -top-24 -left-24 h-[520px] w-[520px] rounded-full opacity-55 blur-[110px] transition-colors duration-700"
          style={{ backgroundColor: selectedItem.liquid.glow }}
        />
        <div
          className="absolute top-1/3 left-[38%] h-[460px] w-[460px] -translate-x-1/2 rounded-full opacity-40 blur-[120px] transition-colors duration-700"
          style={{ backgroundColor: selectedItem.liquid.color }}
        />
        <div
          className="absolute -right-20 -bottom-24 h-[540px] w-[540px] rounded-full opacity-45 blur-[120px] transition-colors duration-700"
          style={{ backgroundColor: selectedItem.liquid.sheenColor }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(255,240,218,0.08),transparent_52%),linear-gradient(180deg,rgba(18,10,6,0.28)_0%,rgba(14,8,4,0.58)_100%)]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-[1380px] flex-col px-4 pt-20 pb-24 sm:px-7 sm:pt-22 sm:pb-6 lg:h-full lg:overflow-hidden lg:pb-5">
        {/* Thanh thông tin giao hàng kính mờ đồng bộ nền tối */}
        <div className="relative z-10 mb-3.5 flex shrink-0 flex-wrap items-center justify-between gap-2">
          <span
            style={{
              background:
                "linear-gradient(135deg, rgba(255, 246, 232, 0.14) 0%, rgba(255, 232, 204, 0.06) 100%)",
              backdropFilter: "blur(24px) saturate(180%)",
              WebkitBackdropFilter: "blur(24px) saturate(180%)",
              boxShadow:
                "0 10px 24px -8px rgba(10, 4, 2, 0.45), 0 0 0 1px rgba(255, 232, 204, 0.22), inset 0 1px 0 rgba(255, 248, 236, 0.34)",
            }}
            className="relative inline-flex items-center gap-2 overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#fffaf2]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#ffe2b8]/70 to-transparent"
            />
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-[#f2b574] opacity-65 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#f2b574]" />
            </span>
            {t.order.freeDelivery}
          </span>
          <a
            href="tel:+84908679722"
            style={{
              background:
                "linear-gradient(135deg, rgba(255, 246, 232, 0.12) 0%, rgba(255, 232, 204, 0.05) 100%)",
              backdropFilter: "blur(24px) saturate(180%)",
              WebkitBackdropFilter: "blur(24px) saturate(180%)",
              boxShadow:
                "0 10px 24px -8px rgba(10, 4, 2, 0.42), 0 0 0 1px rgba(255, 232, 204, 0.2), inset 0 1px 0 rgba(255, 248, 236, 0.3)",
            }}
            className="relative inline-flex min-h-9 items-center gap-1.5 overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#fffaf2] transition hover:bg-[#fff4e1]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-[#ffe2b8]/65 to-transparent"
            />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#f2b574]">
              {t.order.preorder}
            </span>
            <span className="tabular-nums text-[#fff6e8]">(+84) 0908 679 722</span>
          </a>
        </div>

        {/* Bố cục 2 cột */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(360px,1fr)]">
          {/* CỘT TRÁI */}
          <motion.div
            initial={fromHome ? { opacity: 0, x: -24 } : false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.48, delay: fromHome ? 0.08 : 0, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex min-h-0 flex-col gap-5"
          >
            {/* Phần trên: For You dùng CometCard 3D */}
            <section aria-labelledby="order-for-you-heading" className="shrink-0">
              <div className="mb-3 flex items-end justify-between gap-2">
                <div>
                  <h1
                    id="order-for-you-heading"
                    className="text-xl font-extrabold tracking-tight text-[#fffaf2] sm:text-2xl"
                  >
                    {t.order.forYou}
                  </h1>
                  <p className="text-xs text-[#ffe6c7]/75">{t.order.forYouSub}</p>
                </div>
                <span className="hidden items-center gap-1.5 rounded-full border border-[#ffe2b8]/22 bg-[#fff4e1]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#ffe6c7] backdrop-blur-md sm:inline-flex">
                  <span>{t.order.tapToCustomize}</span>
                  <span aria-hidden="true" className="text-[#f2b574]">→</span>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5 py-1 sm:grid-cols-4 lg:flex lg:items-center lg:gap-0 lg:py-2">
                {featuredItems.map((item, idx) => {
                  const isSelected = item.id === selectedItem.id;
                  const isQuickAdded = quickAddedId === item.id;
                  const itemSubtitle = pickText(item.subtitle, locale);
                  const badgeText = item.badge
                    ? pickText(item.badge, locale)
                    : pickText(item.categoryLabel, locale);

                  return (
                    <motion.div
                      key={item.id}
                      animate={{
                        y: isSelected ? -6 : 0,
                        scale: isSelected ? 1.02 : 1,
                      }}
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className={`relative w-full hover:z-30 lg:w-[27.5%] ${
                        FEATURED_FAN[idx] ?? ""
                      } ${isSelected ? "z-20" : "z-10"}`}
                    >
                      <CometCard rotateDepth={13} translateDepth={12} className="w-full">
                        <div
                          style={{
                            maskImage: SMALL_CARD_MASK,
                            WebkitMaskImage: SMALL_CARD_MASK,
                            maskSize: "100% 100%",
                            WebkitMaskSize: "100% 100%",
                            maskRepeat: "no-repeat",
                            WebkitMaskRepeat: "no-repeat",
                          }}
                          className={`group relative flex aspect-[3/3.85] w-full flex-col justify-between overflow-hidden bg-[#24150d] text-left transition-shadow duration-300 ease-out ${
                            isSelected
                              ? "shadow-[0_22px_46px_rgba(45,27,18,0.34)]"
                              : "shadow-[0_12px_30px_rgba(45,27,18,0.14)]"
                          }`}
                        >
                          {/* Nút chọn thẻ phủ toàn bộ thẻ (không lồng nút '+' bên trong để đúng chuẩn HTML/ARIA) */}
                          <button
                            type="button"
                            onClick={() => selectDrink(item)}
                            aria-pressed={isSelected}
                            aria-label={`${item.name} — ${itemSubtitle} (${formatPrice(item.price)})`}
                            className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#f2b574]"
                          />

                          {item.image && (
                            <Image
                              src={item.image}
                              alt=""
                              fill
                              sizes="(max-width: 1024px) 45vw, 240px"
                              className="pointer-events-none object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          )}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#160c07]/45 via-[#160c07]/15 to-[#120905]/92"
                          />
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-[#c97b3e]/24 via-transparent to-transparent transition-opacity duration-300 ease-out ${
                              isSelected ? "opacity-100" : "opacity-0"
                            }`}
                          />

                          <div className="pointer-events-none relative z-20 flex items-center justify-between px-3 pt-4">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-md transition-[background-color,color,border-color,box-shadow] duration-300 ease-out ${
                                isSelected
                                  ? "border-[#ffe2b8]/45 bg-[#1b0f09]/85 text-[#fff6e8] shadow-[0_4px_12px_rgba(0,0,0,0.3)]"
                                  : "border-white/50 bg-[#fffaf2]/90 text-[#2d1b12]"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`rounded-full bg-[#f2b574] shadow-[0_0_6px_rgba(242,181,116,0.9)] transition-all duration-300 ease-out ${
                                  isSelected
                                    ? "mr-1.5 h-1.5 w-1.5 scale-100 opacity-100"
                                    : "mr-0 h-1.5 w-0 scale-0 opacity-0"
                                }`}
                              />
                              {isSelected ? t.order.active : badgeText}
                            </span>
                            <button
                              type="button"
                              aria-label={
                                isFavorite(item.id)
                                  ? t.order.favoriteRemoveAria(item.name)
                                  : t.order.favoriteAddAria(item.name)
                              }
                              aria-pressed={isFavorite(item.id)}
                              onClick={() => handleToggleFavorite(item)}
                              className={`pointer-events-auto flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition hover:scale-110 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574] ${
                                isFavorite(item.id)
                                  ? "border-[#f28482]/60 bg-[#9c3228]/85 text-[#fffaf2] shadow-[0_0_12px_rgba(242,132,130,0.5)]"
                                  : "border-white/30 bg-[#1a0f09]/55 text-[#fff4e1]/85 hover:bg-[#1a0f09]/80"
                              }`}
                            >
                              <svg
                                viewBox="0 0 20 20"
                                className="h-3.5 w-3.5"
                                fill={isFavorite(item.id) ? "currentColor" : "none"}
                                stroke="currentColor"
                                strokeWidth="1.8"
                                aria-hidden="true"
                              >
                                <path d="M10 16.5s-6-3.8-6-8.2A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.7c0 4.4-6 8.2-6 8.2Z" />
                              </svg>
                            </button>
                          </div>

                          <div className="pointer-events-none relative z-20 p-3 text-[#fffaf2]">
                            <div className="text-sm font-extrabold leading-tight tracking-tight drop-shadow-xs">
                              {item.name}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[#fffaf2]/85">
                              {itemSubtitle}
                            </div>
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <span className="rounded-full border border-[#ffe2b8]/30 bg-[#1a0f09]/80 px-2.5 py-1 text-[11px] font-extrabold tabular-nums text-[#fff6e8] backdrop-blur-md">
                                {formatPrice(item.price)}
                              </span>
                              <button
                                type="button"
                                aria-label={t.order.quickAddAria(item.name)}
                                onClick={() => handleQuickAdd(item)}
                                className={`pointer-events-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-sm font-extrabold shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)] transition hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff6e8] ${
                                  isQuickAdded
                                    ? "bg-gradient-to-br from-[#6ee7b7] to-[#2e9d68] text-[#0c291b] shadow-[0_0_14px_rgba(110,231,183,0.7)]"
                                    : "bg-gradient-to-br from-[#f2b574] to-[#c2682a] text-[#24130a] shadow-[0_0_12px_rgba(224,146,76,0.55)]"
                                }`}
                              >
                                {isQuickAdded ? "✓" : "+"}
                              </button>
                            </div>
                          </div>
                        </div>
                      </CometCard>
                    </motion.div>
                  );
                })}
              </div>
            </section>

            {/* Phần dưới: Menu + Bộ lọc kính mờ */}
            <section
              aria-labelledby="order-menu-heading"
              style={{ overflowAnchor: "none" }}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <h2
                    id="order-menu-heading"
                    className="text-xl font-extrabold tracking-tight text-[#fffaf2] sm:text-2xl"
                  >
                    {t.order.menu}
                  </h2>
                  <span
                    aria-live="polite"
                    className="rounded-full border border-[#ffe2b8]/22 bg-[#fff4e1]/10 px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#ffe6c7] backdrop-blur-md"
                  >
                    {t.order.itemCount(filteredMenu.length)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <GooeyInput
                    placeholder={t.order.searchPlaceholder}
                    ariaLabel={t.order.searchAria}
                    value={query}
                    onValueChange={setQuery}
                    collapsedWidth={112}
                    expandedWidth={190}
                    expandedOffset={44}
                    classNames={{
                      filterWrap: "h-9",
                      buttonRow: "h-9",
                      trigger:
                        "h-9 bg-[#1f120b]/68 px-3.5 text-xs text-[#fffaf2] ring-[#ffe2b8]/32 backdrop-blur-xl",
                      input:
                        "text-xs text-[#fffaf2] placeholder:text-[#ffe6c7]/80 dark:placeholder:text-[#ffe6c7]/80",
                      bubble: "size-9",
                      bubbleSurface:
                        "size-9 bg-[#1f120b]/68 text-[#f2b574] ring-[#ffe2b8]/32 backdrop-blur-xl",
                    }}
                  />

                  <div
                    role="tablist"
                    aria-label={t.order.filterAria}
                    style={{
                      background:
                        "linear-gradient(135deg, rgba(28, 16, 10, 0.72) 0%, rgba(18, 10, 6, 0.82) 100%)",
                      backdropFilter: "blur(24px) saturate(180%)",
                      WebkitBackdropFilter: "blur(24px) saturate(180%)",
                      boxShadow:
                        "0 12px 26px -8px rgba(10, 4, 2, 0.45), 0 0 0 1px rgba(255, 232, 204, 0.26), inset 0 1px 0 rgba(255, 248, 236, 0.34)",
                    }}
                    className="relative flex flex-wrap items-center gap-0.5 overflow-hidden rounded-full p-1"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#ffe2b8]/70 to-transparent"
                    />
                    {FILTER_IDS.map((tabId) => {
                      const active = filter === tabId;
                      return (
                        <button
                          key={tabId}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setFilter(tabId)}
                          className={`relative z-10 inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574] ${
                            active
                              ? "text-[#24150d]"
                              : "text-[#ffe6c7]/85 hover:text-[#fffaf2]"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId={filterTabId}
                              transition={{ type: "spring", stiffness: 420, damping: 32 }}
                              className="absolute inset-0 -z-10 rounded-full bg-[#fff6e8] shadow-[0_3px_12px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.9)]"
                            />
                          )}
                          {tabId === "favorites" && (
                            <svg
                              viewBox="0 0 20 20"
                              className={`h-3.5 w-3.5 ${active ? "text-[#b83b32]" : "text-[#f28482]"}`}
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <path d="M10 16.5s-6-3.8-6-8.2A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.7c0 4.4-6 8.2-6 8.2Z" />
                            </svg>
                          )}
                          <span>{t.order.filters[tabId]}</span>
                          {tabId === "favorites" && favoriteCount > 0 && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none ${
                                active
                                  ? "bg-[#24150d]/12 text-[#24150d]"
                                  : "bg-[#f28482]/25 text-[#ffd6d6]"
                              }`}
                            >
                              {favoriteCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Khung bảng Menu kính tối tương phản cao; giữ chiều cao ổn định trên mobile để đổi tab không làm nhảy vị trí cuộn */}
              <div
                style={{
                  background:
                    "linear-gradient(155deg, rgba(28, 16, 10, 0.66) 0%, rgba(20, 11, 6, 0.78) 55%, rgba(14, 8, 4, 0.86) 100%)",
                  backdropFilter: "blur(32px) saturate(185%)",
                  WebkitBackdropFilter: "blur(32px) saturate(185%)",
                  boxShadow:
                    "0 24px 56px -14px rgba(8, 3, 1, 0.55), 0 0 0 1px rgba(255, 232, 204, 0.24), inset 0 1px 0 rgba(255, 250, 242, 0.32), inset 0 -1px 0 rgba(255, 240, 218, 0.08)",
                }}
                className="relative flex h-[430px] flex-col overflow-hidden rounded-[26px] text-[#fffaf2] sm:h-[460px] lg:h-auto lg:min-h-0 lg:flex-1"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 top-0 z-20 h-px bg-gradient-to-r from-transparent via-[#fff0d8]/85 to-transparent"
                />

                <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-[#fff4e1]/16 bg-[#fff4e1]/[0.05] px-4 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-[#ffe6c7]/85 sm:grid-cols-[minmax(0,1.7fr)_minmax(0,0.85fr)_72px_126px] sm:gap-0 sm:px-5">
                  <span>{t.order.table.item}</span>
                  <span className="hidden sm:inline">{t.order.table.category}</span>
                  <span className="hidden text-right sm:inline">{t.order.table.size}</span>
                  <span className="text-right">{t.order.table.price}</span>
                </div>

                <GlassScrollArea viewportClassName="divide-y divide-[#fff4e1]/8 pr-2">
                  {filteredMenu.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2.5 px-5 py-12 text-center">
                      <p className="max-w-[260px] text-sm font-medium text-[#ffe6c7]/85">
                        {filter === "favorites" && !query.trim()
                          ? t.order.noFavorites
                          : t.order.noResults}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          setFilter("all");
                        }}
                        className="min-h-9 cursor-pointer rounded-full bg-[#fff6e8] px-4 py-1.5 text-xs font-extrabold text-[#24150d] shadow-[0_4px_12px_rgba(0,0,0,0.3)] transition hover:bg-[#ffe8c8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574]"
                      >
                        {t.order.resetFilters}
                      </button>
                    </div>
                  ) : (
                    <AnimatePresence mode="popLayout" initial={false}>
                      {filteredMenu.map((item) => {
                        const isSelected = item.id === selectedItem.id;
                        const isQuickAdded = quickAddedId === item.id;
                        const itemSubtitle = pickText(item.subtitle, locale);

                        return (
                          <motion.div
                            key={item.id}
                            layout="position"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.97 }}
                            transition={{ type: "spring", stiffness: 420, damping: 34 }}
                            className="group relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left transition-colors duration-200 hover:bg-[#fff4e1]/[0.06] sm:grid-cols-[minmax(0,1.7fr)_minmax(0,0.85fr)_72px_126px] sm:gap-0 sm:px-5"
                          >
                            {/* Nút chọn dòng phủ toàn bộ hàng, tách biệt với nút '+' ở z-20 */}
                            <button
                              type="button"
                              onClick={() => selectDrink(item)}
                              aria-pressed={isSelected}
                              aria-label={`${item.name} — ${itemSubtitle} (${formatPrice(item.price)})`}
                              className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#f2b574]"
                            />

                            {isSelected && (
                              <motion.div
                                layoutId={activeMenuRowId}
                                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#e0924c]/[0.24] via-[#c97b3e]/[0.1] to-transparent"
                              >
                                <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-gradient-to-b from-[#f2b574] to-[#c2682a] shadow-[0_0_12px_rgba(242,181,116,0.85)]" />
                              </motion.div>
                            )}

                            <div className="pointer-events-none relative z-10 flex items-center gap-3 pr-2">
                              {item.image ? (
                                <span
                                  className={`relative h-10 w-10 shrink-0 overflow-hidden rounded-full border shadow-xs transition-[border-color,box-shadow,transform] duration-300 ease-out group-hover:scale-105 ${
                                    isSelected
                                      ? "border-[#f2b574] ring-2 ring-[#f2b574]/30"
                                      : "border-[#fff4e1]/20 ring-0 ring-transparent"
                                  }`}
                                >
                                  <Image
                                    src={item.image}
                                    alt=""
                                    fill
                                    sizes="40px"
                                    className="object-cover"
                                  />
                                </span>
                              ) : (
                                <span
                                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border shadow-inner transition-[border-color,box-shadow,transform] duration-300 ease-out group-hover:scale-105 ${
                                    isSelected
                                      ? "border-[#f2b574] ring-2 ring-[#f2b574]/30"
                                      : "border-[#fff4e1]/22 ring-0 ring-transparent"
                                  }`}
                                  style={{
                                    background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.55) 0%, ${item.swatch} 48%, rgba(20,10,5,0.45) 100%)`,
                                  }}
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-sm font-extrabold text-[#fffaf2]">
                                    {item.name}
                                  </span>
                                  {isSelected && (
                                    <span className="hidden items-center gap-1 rounded-full bg-[#fff6e8] px-2 py-0.5 text-[10px] font-extrabold text-[#24150d] shadow-[0_2px_8px_rgba(0,0,0,0.3)] sm:inline-flex">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[#c97b3e]" />
                                      {t.order.customizing}
                                    </span>
                                  )}
                                </div>
                                <div className="truncate text-xs text-[#ffe6c7]/85">
                                  {itemSubtitle}
                                </div>
                              </div>
                            </div>

                            <div className="pointer-events-none relative z-10 hidden sm:block">
                              <span className="inline-flex rounded-full border border-[#fff4e1]/20 bg-[#fff4e1]/[0.09] px-2.5 py-0.5 text-[11px] font-semibold text-[#ffe6c7]">
                                {pickText(item.categoryLabel, locale)}
                              </span>
                            </div>

                            <div className="pointer-events-none relative z-10 hidden text-right text-xs font-semibold tabular-nums text-[#ffe6c7]/85 sm:block">
                              {pickText(item.volume, locale)}
                            </div>

                            <div className="relative z-20 flex items-center justify-end gap-1.5">
                              <span className="pointer-events-none mr-0.5 text-xs font-extrabold tabular-nums text-[#fff6e8] sm:text-sm">
                                {formatPrice(item.price)}
                              </span>
                              <button
                                type="button"
                                aria-label={
                                  isFavorite(item.id)
                                    ? t.order.favoriteRemoveAria(item.name)
                                    : t.order.favoriteAddAria(item.name)
                                }
                                aria-pressed={isFavorite(item.id)}
                                onClick={() => handleToggleFavorite(item)}
                                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition hover:scale-110 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574] ${
                                  isFavorite(item.id)
                                    ? "bg-[#9c3228]/75 text-[#ffd6d6]"
                                    : "text-[#ffe6c7]/55 hover:bg-[#fff4e1]/10 hover:text-[#ffe6c7]"
                                }`}
                              >
                                <svg
                                  viewBox="0 0 20 20"
                                  className="h-3.5 w-3.5"
                                  fill={isFavorite(item.id) ? "currentColor" : "none"}
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                  aria-hidden="true"
                                >
                                  <path d="M10 16.5s-6-3.8-6-8.2A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.7c0 4.4-6 8.2-6 8.2Z" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                aria-label={t.order.quickAddAria(item.name)}
                                onClick={() => handleQuickAdd(item)}
                                className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm font-extrabold transition hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574] ${
                                  isQuickAdded
                                    ? "bg-gradient-to-br from-[#6ee7b7] to-[#2e9d68] text-[#0c291b] shadow-[0_0_12px_rgba(110,231,183,0.65)]"
                                    : "border border-[#ffe2b8]/32 bg-[#fff4e1]/10 text-[#fff6e8] group-hover:border-transparent group-hover:bg-gradient-to-br group-hover:from-[#f2b574] group-hover:to-[#c2682a] group-hover:text-[#24130a] group-hover:shadow-[0_0_12px_rgba(242,181,116,0.55)]"
                                }`}
                              >
                                {isQuickAdded ? "✓" : "+"}
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  )}
                </GlassScrollArea>
              </div>
            </section>
          </motion.div>

          {/* CỘT PHẢI (Desktop >= lg): Tách lớp nền (z-10) và lớp UI đáy (z-25) để chai 3D dùng chung từ Home (z-15) bay thẳng vào giữa hai lớp */}
          <div
            ref={customizerRef}
            aria-label={t.order.customizeAria}
            className="relative hidden min-h-[560px] lg:block lg:h-full lg:min-h-0"
          >
            {/* Lớp nền lụa lỏng GLSL cắt khuyết đỉnh (z-10) */}
            <motion.div
              initial={fromHome ? { opacity: 0, scale: 0.97 } : false}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
              style={{
                maskImage: FEATURE_CARD_MASK,
                WebkitMaskImage: FEATURE_CARD_MASK,
                maskSize: "100% 100%",
                WebkitMaskSize: "100% 100%",
                maskRepeat: "no-repeat",
                WebkitMaskRepeat: "no-repeat",
              }}
              className="absolute inset-0 z-10 overflow-hidden bg-[#2d1b12] shadow-[0_24px_60px_rgba(45,27,18,0.16)]"
            >
              <OrderMarbleBackdrop liquid={selectedItem.liquid} />
            </motion.div>

            {/* Lớp phủ tương tác (z-25, nằm trên chai 3D) */}
            <div className="pointer-events-none absolute inset-0 z-[25] flex flex-col justify-end">
              {isStandaloneTopping ? (
                /* Khi chọn topping bán lẻ, che lớp chai 3D bằng thẻ minh họa ly topping riêng để tránh gây hiểu nhầm */
                <div
                  style={{
                    maskImage: FEATURE_CARD_MASK,
                    WebkitMaskImage: FEATURE_CARD_MASK,
                    maskSize: "100% 100%",
                    WebkitMaskSize: "100% 100%",
                    maskRepeat: "no-repeat",
                    WebkitMaskRepeat: "no-repeat",
                  }}
                  className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#1e120b]/82 px-8 pb-44 text-center backdrop-blur-xl"
                >
                  <div
                    className="flex h-28 w-28 items-center justify-center rounded-full border border-[#ffe2b8]/35 shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
                    style={{
                      background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.55) 0%, ${selectedItem.swatch} 52%, rgba(20,10,5,0.6) 100%)`,
                    }}
                    aria-hidden="true"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-11 w-11 text-[#fffaf2] drop-shadow-sm"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 9h14l-1.5 9.5a2 2 0 0 1-2 1.5h-7a2 2 0 0 1-2-1.5L5 9Z" />
                      <path d="M4 9h16" />
                      <path d="M8.5 9a3.5 3.5 0 0 1 7 0" />
                    </svg>
                  </div>
                  <p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-[#f2b574]">
                    {t.order.standaloneTopping}
                  </p>
                  <p className="mt-1.5 max-w-[240px] text-xs leading-relaxed text-[#ffe6c7]/80">
                    {t.order.standaloneVisualNote}
                  </p>
                </div>
              ) : (
                /* Vùng kéo xoay chai 3D trong suốt phía trên */
                <div
                  role="img"
                  aria-label={t.order.dragBottleAria}
                  onPointerDown={onBottlePointerDown}
                  onPointerMove={onBottlePointerMove}
                  onPointerUp={onBottlePointerEnd}
                  onPointerCancel={onBottlePointerEnd}
                  onDoubleClick={onBottleDoubleClick}
                  className="pointer-events-auto flex-1 touch-none select-none cursor-grab active:cursor-grabbing"
                />
              )}

              {/* Lớp chuyển tối mềm ở chân thẻ */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] rounded-b-[34px] bg-gradient-to-t from-[#1f120b]/90 via-[#1f120b]/50 to-transparent"
              />

              {/* VÙNG ĐÁY THỐNG NHẤT */}
              <div className="pointer-events-none relative z-10 flex flex-col gap-2.5 p-5">
                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0 text-[#fffaf2]">
                    <div className="mb-1 flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: selectedItem.swatch }}
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#fffaf2]/85">
                        {pickText(selectedItem.categoryLabel, locale)} · {pickText(selectedItem.volume, locale)}
                      </span>
                    </div>
                    <h2 className="truncate text-2xl font-extrabold leading-tight tracking-tight drop-shadow-[0_2px_8px_rgba(20,10,5,0.45)]">
                      {selectedItem.name}
                    </h2>
                    <p className="mt-0.5 truncate text-xs font-medium text-[#fffaf2]/88">
                      {pickText(selectedItem.subtitle, locale)}
                      {toppingsTotal > 0
                        ? ` · ${t.order.toppingsSummary(formatPrice(toppingsTotal))}`
                        : ""}
                    </p>
                  </div>
                  <div className="pointer-events-auto flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      aria-label={
                        isFavorite(selectedItem.id)
                          ? t.order.favoriteRemoveAria(selectedItem.name)
                          : t.order.favoriteAddAria(selectedItem.name)
                      }
                      aria-pressed={isFavorite(selectedItem.id)}
                      onClick={() => handleToggleFavorite(selectedItem)}
                      className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition hover:scale-105 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574] ${
                        isFavorite(selectedItem.id)
                          ? "border-[#f28482]/60 bg-[#9c3228]/85 text-[#fffaf2]"
                          : "border-[#ffe2b8]/28 bg-[#1b100a]/65 text-[#fff4e1]/85 hover:bg-[#1b100a]/85"
                      }`}
                    >
                      <svg
                        viewBox="0 0 20 20"
                        className="h-4 w-4"
                        fill={isFavorite(selectedItem.id) ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="1.8"
                        aria-hidden="true"
                      >
                        <path d="M10 16.5s-6-3.8-6-8.2A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.7c0 4.4-6 8.2-6 8.2Z" />
                      </svg>
                    </button>
                    <span className="text-base font-extrabold tabular-nums text-[#fffaf2] drop-shadow-xs">
                      {formatPrice(selectedItem.price)}
                    </span>
                  </div>
                </div>

                {isStandaloneTopping ? (
                  <div
                    style={{
                      background:
                        "linear-gradient(135deg, rgba(34, 20, 13, 0.78) 0%, rgba(18, 10, 6, 0.88) 100%)",
                      backdropFilter: "blur(26px) saturate(180%)",
                      WebkitBackdropFilter: "blur(26px) saturate(180%)",
                      boxShadow:
                        "0 16px 36px -10px rgba(10, 4, 2, 0.65), 0 0 0 1px rgba(255, 226, 184, 0.28), inset 0 1px 0 rgba(255, 244, 225, 0.36)",
                    }}
                    className="pointer-events-auto relative flex items-center justify-between overflow-hidden rounded-full px-4 py-2.5 text-xs font-semibold text-[#fff8ee]"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#ffe2b8]/70 to-transparent"
                    />
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#f2b574] shadow-[0_0_8px_rgba(242,181,116,0.85)]" />
                      <span>{t.order.standaloneTopping}</span>
                    </span>
                    <span className="text-[11px] text-[#ffe6c7]/80">
                      {t.order.servedSeparately} · {pickText(selectedItem.volume, locale)}
                    </span>
                  </div>
                ) : (
                  <SpatialDrinkCustomizer
                    sweetness={sweetness}
                    onSweetnessChange={setSweetness}
                    toppingQuantities={toppingQuantities}
                    onToppingsChange={setToppingQuantities}
                  />
                )}

                {/* Hàng hành động: Bộ đếm số lượng + Add to Cart */}
                <div className="pointer-events-auto flex items-center gap-2">
                  <div
                    onPointerMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
                      e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
                    }}
                    style={{
                      background:
                        "linear-gradient(135deg, rgba(34, 20, 13, 0.78) 0%, rgba(18, 10, 6, 0.88) 100%)",
                      backdropFilter: "blur(26px) saturate(180%)",
                      WebkitBackdropFilter: "blur(26px) saturate(180%)",
                      boxShadow:
                        "0 16px 36px -10px rgba(10, 4, 2, 0.65), 0 0 0 1px rgba(255, 226, 184, 0.28), inset 0 1px 0 rgba(255, 244, 225, 0.36)",
                    }}
                    className="group/qty relative flex h-11 items-center gap-0.5 overflow-hidden rounded-full p-1 transition-shadow duration-300 focus-within:shadow-[0_18px_40px_-8px_rgba(201,123,62,0.5),0_0_0_1px_rgba(255,224,178,0.6),inset_0_1px_0_rgba(255,248,236,0.48)] hover:shadow-[0_18px_40px_-8px_rgba(201,123,62,0.42),0_0_0_1px_rgba(255,224,178,0.46),inset_0_1px_0_rgba(255,248,236,0.46)]"
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        background:
                          "radial-gradient(90px circle at var(--mx, 50%) var(--my, 50%), rgba(242, 179, 114, 0.3), transparent 72%)",
                      }}
                      className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/qty:opacity-100"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-[#ffe2b8]/70 to-transparent"
                    />
                    <button
                      type="button"
                      aria-label={t.order.decreaseQtyAria}
                      disabled={qty <= 1}
                      onClick={() => {
                        setQtyDraft(null);
                        setQty((q) => Math.max(1, q - 1));
                      }}
                      className="relative z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#fff4e1]/10 text-sm font-bold text-[#fff8ee] transition hover:bg-[#fff4e1]/20 active:scale-90 focus-visible:outline-2 focus-visible:outline-[#f2b574] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      −
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label={t.order.productQtyAria}
                      value={qtyDraft ?? String(qty)}
                      onFocus={(e) => {
                        setQtyDraft(String(qty));
                        e.currentTarget.select();
                      }}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                        setQtyDraft(digits);
                        if (digits !== "") {
                          const parsed = Math.max(1, Math.min(99, Number(digits)));
                          setQty(parsed);
                        }
                      }}
                      onBlur={() => {
                        if (qtyDraft !== null) {
                          const parsed = Number(qtyDraft);
                          setQty(Number.isFinite(parsed) && parsed >= 1 ? Math.min(99, parsed) : 1);
                        }
                        setQtyDraft(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault();
                          const next = Math.min(99, qty + 1);
                          setQty(next);
                          setQtyDraft(String(next));
                        } else if (e.key === "ArrowDown") {
                          e.preventDefault();
                          const next = Math.max(1, qty - 1);
                          setQty(next);
                          setQtyDraft(String(next));
                        }
                      }}
                      className="relative z-10 h-8 w-9 rounded-full bg-transparent text-center text-xs font-extrabold tabular-nums text-[#fffaf2] outline-none selection:bg-[#f2b574]/70 selection:text-[#24130a] focus:bg-[#fff4e1]/12"
                    />
                    <button
                      type="button"
                      aria-label={t.order.increaseQtyAria}
                      disabled={qty >= 99}
                      onClick={() => {
                        setQtyDraft(null);
                        setQty((q) => Math.min(99, q + 1));
                      }}
                      className="relative z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#fff4e1]/10 text-sm font-bold text-[#fff8ee] transition hover:bg-[#fff4e1]/20 active:scale-90 focus-visible:outline-2 focus-visible:outline-[#f2b574] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      +
                    </button>
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.012 }}
                    whileTap={{ scale: 0.975 }}
                    onPointerMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
                      e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
                    }}
                    onClick={handleAddToCart}
                    style={
                      addedFlash
                        ? {
                            background:
                              "linear-gradient(135deg, rgba(32, 108, 72, 0.88) 0%, rgba(18, 66, 44, 0.94) 100%)",
                            backdropFilter: "blur(26px) saturate(180%)",
                            WebkitBackdropFilter: "blur(26px) saturate(180%)",
                            boxShadow:
                              "0 16px 36px -8px rgba(34, 128, 84, 0.55), inset 0 1px 0 rgba(200, 255, 224, 0.45)",
                          }
                        : {
                            background:
                              "linear-gradient(135deg, rgba(34, 20, 13, 0.78) 0%, rgba(18, 10, 6, 0.88) 100%)",
                            backdropFilter: "blur(26px) saturate(180%)",
                            WebkitBackdropFilter: "blur(26px) saturate(180%)",
                            boxShadow:
                              "0 16px 36px -10px rgba(10, 4, 2, 0.65), 0 0 0 1px rgba(255, 226, 184, 0.28), inset 0 1px 0 rgba(255, 244, 225, 0.36)",
                          }
                    }
                    className="group relative flex h-11 flex-1 cursor-pointer items-center justify-between overflow-hidden rounded-full pr-1.5 pl-1.5 text-xs font-bold tracking-wide text-[#fffaf2] transition-shadow duration-300 hover:shadow-[0_18px_40px_-8px_rgba(201,123,62,0.52),0_0_0_1px_rgba(255,224,178,0.5),inset_0_1px_0_rgba(255,248,236,0.48)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574]"
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        background:
                          "radial-gradient(120px circle at var(--mx, 50%) var(--my, 50%), rgba(242, 179, 114, 0.36), transparent 72%)",
                      }}
                      className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    />

                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#ffe2b8]/75 to-transparent"
                    />

                    <span className="relative z-10 flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`relative flex h-8 w-8 items-center justify-center rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)] transition-all duration-300 ${
                          addedFlash
                            ? "bg-gradient-to-br from-[#6ee7b7] to-[#2e9d68] text-[#0c291b] shadow-[0_0_16px_rgba(110,231,183,0.65)]"
                            : "bg-gradient-to-br from-[#f2b574] to-[#c2682a] text-[#24130a] shadow-[0_0_14px_rgba(224,146,76,0.5)] group-hover:scale-105 group-hover:shadow-[0_0_20px_rgba(242,181,116,0.75)]"
                        }`}
                      >
                        {addedFlash ? (
                          <svg
                            viewBox="0 0 16 16"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M3.2 8.4 6.4 11.6 12.8 4.8" />
                          </svg>
                        ) : (
                          <svg
                            viewBox="0 0 20 20"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M4.5 7h11l-.9 9.2a1.6 1.6 0 0 1-1.6 1.4H7a1.6 1.6 0 0 1-1.6-1.4L4.5 7Z" />
                            <path d="M7.5 7V5.5a2.5 2.5 0 0 1 5 0V7" />
                          </svg>
                        )}
                      </span>
                      <span className="flex flex-col text-left leading-none">
                        <span className="text-xs font-bold tracking-wide text-[#fffaf2]">
                          {addedFlash ? t.order.addedToBag : t.order.addToCart}
                        </span>
                        <span className="mt-0.5 text-[11px] font-medium text-[#ffe6c7]/75">
                          {addedFlash
                            ? t.order.readyInBag
                            : isStandaloneTopping
                              ? t.order.portionsSeparate(qty)
                              : t.order.cupsWithSugar(qty, sweetness === "less" ? "50%" : "100%")}
                        </span>
                      </span>
                    </span>

                    <motion.span
                      key={totalPrice}
                      initial={{ scale: 0.92, opacity: 0.8 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 450, damping: 28 }}
                      className="relative z-10 flex h-8 items-center gap-1 rounded-full bg-[#fff6e8] px-3 text-xs font-extrabold tabular-nums text-[#24150d] shadow-[0_4px_14px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]"
                    >
                      <span>{formatPrice(totalPrice)}</span>
                      <svg
                        viewBox="0 0 16 16"
                        className="h-3 w-3 text-[#b56228] transition-transform duration-200 group-hover:translate-x-0.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3.5 8h9" />
                        <path d="M8.5 4.5 12 8l-3.5 3.5" />
                      </svg>
                    </motion.span>
                  </motion.button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Popup tùy chỉnh đồ uống cho màn hình di động / máy tính bảng (< lg) dùng hiệu ứng Aceternity Animated Modal + chai 3D khép kín bên trong */}
      <Modal open={mobileModalOpen} onOpenChange={setMobileModalOpen}>
        <ModalBody
          className="mx-3 min-h-0 max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[440px] overflow-visible rounded-[28px] border border-[#ffe2b8]/25 bg-[#1b100a] text-[#fffaf2] shadow-[0_28px_70px_rgba(0,0,0,0.68)] md:max-w-[440px] md:rounded-[28px]"
          closeIconClassName="top-3.5 right-3.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#ffe2b8]/28 bg-[#1b100a]/75 text-[#fffaf2] backdrop-blur-md transition hover:bg-[#2d1b12]"
        >
          <ModalContent className="p-0 md:p-0">
            {/* Khung sân khấu 3D nằm trực tiếp trong nửa trên popup: bị cắt gọn trong bo góc và di chuyển cùng modal */}
            <div className="relative h-60 w-full shrink-0 overflow-hidden rounded-t-[28px] bg-[#24150d]">
              {isStandaloneTopping ? (
                <>
                  <OrderMarbleBackdrop liquid={selectedItem.liquid} />
                  <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
                    <div
                      className="flex h-24 w-24 items-center justify-center rounded-full border border-[#ffe2b8]/35 shadow-[0_14px_30px_rgba(0,0,0,0.45)]"
                      style={{
                        background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.55) 0%, ${selectedItem.swatch} 52%, rgba(20,10,5,0.6) 100%)`,
                      }}
                      aria-hidden="true"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-9 w-9 text-[#fffaf2]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 9h14l-1.5 9.5a2 2 0 0 1-2 1.5h-7a2 2 0 0 1-2-1.5L5 9Z" />
                        <path d="M4 9h16" />
                        <path d="M8.5 9a3.5 3.5 0 0 1 7 0" />
                      </svg>
                    </div>
                    <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-[#f2b574]">
                      {t.order.standaloneTopping}
                    </p>
                  </div>
                </>
              ) : (
                <OrderBottleModal3D
                  liquid={selectedItem.liquid}
                  ariaLabel={t.order.dragBottleAria}
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#1b100a] to-transparent"
              />
            </div>

            {/* Thông tin món & bộ tùy chỉnh ở nửa dưới popup */}
            <div className="flex flex-col gap-3 px-5 pt-2 pb-5">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0 text-[#fffaf2]">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: selectedItem.swatch }}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#ffe6c7]/80">
                      {pickText(selectedItem.categoryLabel, locale)} · {pickText(selectedItem.volume, locale)}
                    </span>
                  </div>
                  <h2 className="mt-0.5 truncate text-xl font-extrabold tracking-tight">
                    {selectedItem.name}
                  </h2>
                  <p className="truncate text-xs text-[#ffe6c7]/80">
                    {pickText(selectedItem.subtitle, locale)}
                    {toppingsTotal > 0
                      ? ` · ${t.order.toppingsSummary(formatPrice(toppingsTotal))}`
                      : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label={
                      isFavorite(selectedItem.id)
                        ? t.order.favoriteRemoveAria(selectedItem.name)
                        : t.order.favoriteAddAria(selectedItem.name)
                    }
                    aria-pressed={isFavorite(selectedItem.id)}
                    onClick={() => handleToggleFavorite(selectedItem)}
                    className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574] ${
                      isFavorite(selectedItem.id)
                        ? "border-[#f28482]/60 bg-[#9c3228]/85 text-[#fffaf2]"
                        : "border-[#ffe2b8]/28 bg-[#fff4e1]/[0.07] text-[#ffe6c7]/85"
                    }`}
                  >
                    <svg
                      viewBox="0 0 20 20"
                      className="h-4 w-4"
                      fill={isFavorite(selectedItem.id) ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="1.8"
                      aria-hidden="true"
                    >
                      <path d="M10 16.5s-6-3.8-6-8.2A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.7c0 4.4-6 8.2-6 8.2Z" />
                    </svg>
                  </button>
                  <span className="rounded-full border border-[#ffe2b8]/28 bg-[#fff4e1]/[0.07] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#f2b574]">
                    {formatPrice(selectedItem.price)}
                  </span>
                </div>
              </div>

              {isStandaloneTopping ? (
                <div className="rounded-2xl border border-[#ffe2b8]/20 bg-[#fff4e1]/[0.06] px-4 py-3 text-xs text-[#ffe6c7]/85">
                  <div className="font-bold text-[#f2b574]">{t.order.standaloneTopping}</div>
                  <p className="mt-1 leading-relaxed">{t.order.standaloneVisualNote}</p>
                </div>
              ) : (
                <SpatialDrinkCustomizer
                  sweetness={sweetness}
                  onSweetnessChange={setSweetness}
                  toppingQuantities={toppingQuantities}
                  onToppingsChange={setToppingQuantities}
                />
              )}

              <div className="flex items-center gap-2">
                <div className="flex h-11 items-center gap-0.5 rounded-full border border-[#ffe2b8]/25 bg-[#fff4e1]/[0.07] p-1">
                  <button
                    type="button"
                    aria-label={t.order.decreaseQtyAria}
                    disabled={qty <= 1}
                    onClick={() => {
                      setQtyDraft(null);
                      setQty((q) => Math.max(1, q - 1));
                    }}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#fff4e1]/10 text-sm font-bold text-[#fff8ee] transition hover:bg-[#fff4e1]/20 active:scale-90 disabled:opacity-35"
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-xs font-extrabold tabular-nums text-[#fffaf2]">
                    {qty}
                  </span>
                  <button
                    type="button"
                    aria-label={t.order.increaseQtyAria}
                    disabled={qty >= 99}
                    onClick={() => {
                      setQtyDraft(null);
                      setQty((q) => Math.min(99, q + 1));
                    }}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#fff4e1]/10 text-sm font-bold text-[#fff8ee] transition hover:bg-[#fff4e1]/20 active:scale-90 disabled:opacity-35"
                  >
                    +
                  </button>
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleAddToCart}
                  className={`flex h-11 flex-1 cursor-pointer items-center justify-between rounded-full px-4 text-xs font-bold tracking-wide transition ${
                    addedFlash
                      ? "bg-[#2e9d68] text-[#fffaf2]"
                      : "bg-gradient-to-r from-[#f2b574] to-[#c97b3e] text-[#24130a] shadow-[0_10px_24px_rgba(201,123,62,0.4)]"
                  }`}
                >
                  <span>{addedFlash ? t.order.addedToBag : t.order.addToCart}</span>
                  <span className="rounded-full bg-[#24130a]/15 px-2.5 py-0.5 font-extrabold tabular-nums">
                    {formatPrice(totalPrice)}
                  </span>
                </motion.button>
              </div>
            </div>
          </ModalContent>
        </ModalBody>
      </Modal>
    </div>
  );
}
