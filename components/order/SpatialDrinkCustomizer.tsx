"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useI18n } from "@/components/i18n-context";
import { pickText } from "@/lib/i18n";
import { EXTRA_TOPPINGS, SWEETNESS_OPTIONS } from "./menu-data";

type SweetnessId = (typeof SWEETNESS_OPTIONS)[number]["id"];

export type ToppingQuantities = Record<string, number>;

const MAX_QTY_PER_TOPPING = 5;

interface SpatialDrinkCustomizerProps {
  sweetness: SweetnessId;
  onSweetnessChange: (id: SweetnessId) => void;
  toppingQuantities: ToppingQuantities;
  onToppingsChange: (next: ToppingQuantities) => void;
  onTrayOpenChange?: (open: boolean) => void;
}

const SPRING = { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.78 };

export function SpatialDrinkCustomizer({
  sweetness,
  onSweetnessChange,
  toppingQuantities,
  onToppingsChange,
  onTrayOpenChange,
}: SpatialDrinkCustomizerProps) {
  const { locale, t, formatPrice } = useI18n();
  const [trayOpen, setTrayOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const sugarPillId = useId();

  useEffect(() => {
    onTrayOpenChange?.(trayOpen);
  }, [trayOpen, onTrayOpenChange]);

  useEffect(() => {
    if (!trayOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setTrayOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTrayOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [trayOpen]);

  const setToppingQty = (id: string, nextQty: number) => {
    const clamped = Math.max(0, Math.min(MAX_QTY_PER_TOPPING, nextQty));
    const next: ToppingQuantities = { ...toppingQuantities };
    if (clamped === 0) {
      delete next[id];
    } else {
      next[id] = clamped;
    }
    onToppingsChange(next);
  };

  const selectedEntries = EXTRA_TOPPINGS.map((topping) => ({
    topping,
    qty: toppingQuantities[topping.id] ?? 0,
  })).filter((entry) => entry.qty > 0);

  const totalCount = selectedEntries.reduce((sum, e) => sum + e.qty, 0);
  const totalToppingsPrice = selectedEntries.reduce(
    (sum, e) => sum + e.topping.price * e.qty,
    0,
  );

  return (
    <div ref={rootRef} className="pointer-events-auto relative w-full">
      {/* Khay Toppings dạng Spatial Frosted HUD mở nổi lên trên */}
      <AnimatePresence>
        {trayOpen && (
          <motion.div
            role="dialog"
            aria-label={t.order.chooseToppingsAria}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={SPRING}
            style={{
              background:
                "linear-gradient(155deg, rgba(28, 16, 10, 0.96) 0%, rgba(15, 8, 4, 0.98) 100%)",
              backdropFilter: "blur(28px) saturate(180%)",
              WebkitBackdropFilter: "blur(28px) saturate(180%)",
              boxShadow:
                "0 24px 48px -12px rgba(10, 4, 2, 0.78), 0 0 0 1px rgba(255, 226, 184, 0.3), inset 0 1px 0 rgba(255, 244, 225, 0.36)",
            }}
            className="absolute inset-x-0 bottom-full z-40 mb-2.5 max-h-[50dvh] overflow-y-auto rounded-[22px] p-3"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#ffe2b8]/80 to-transparent"
            />

            <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-2">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-[#e69b54] opacity-60 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#e69b54]" />
                </span>
                <span className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-[#fff6ea]">
                  {t.order.extraToppings}
                </span>
                {totalCount > 0 && (
                  <span className="shrink-0 rounded-full bg-[#c97b3e]/45 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#ffe6c7]">
                    {totalCount} · +{formatPrice(totalToppingsPrice)}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {totalCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onToppingsChange({})}
                    className="cursor-pointer rounded-full px-2 py-1 text-xs font-semibold text-[#fff4e1]/75 transition hover:text-[#fff4e1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574]"
                  >
                    {t.order.clear}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTrayOpen(false)}
                  className="cursor-pointer rounded-full bg-[#fff6e8] px-3.5 py-1 text-xs font-extrabold text-[#24150d] shadow-[0_2px_10px_rgba(0,0,0,0.3)] transition hover:bg-[#ffe8c8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574]"
                >
                  {t.order.done}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {EXTRA_TOPPINGS.map((topping, idx) => {
                const qty = toppingQuantities[topping.id] ?? 0;
                const active = qty > 0;
                return (
                  <motion.div
                    key={topping.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...SPRING, delay: idx * 0.02 }}
                    style={
                      active
                        ? {
                            background:
                              "linear-gradient(135deg, rgba(224, 146, 76, 0.3) 0%, rgba(160, 86, 36, 0.25) 100%)",
                            boxShadow:
                              "inset 0 0 0 1px rgba(255, 224, 182, 0.55), 0 6px 18px -6px rgba(201, 123, 62, 0.45)",
                          }
                        : {
                            background: "rgba(255, 246, 232, 0.06)",
                            boxShadow: "inset 0 0 0 1px rgba(255, 236, 208, 0.14)",
                          }
                    }
                    className="group relative flex items-center justify-between gap-1.5 overflow-hidden rounded-[14px] px-2.5 py-2 transition-colors hover:bg-[#fff4e1]/12"
                  >
                    <button
                      type="button"
                      onClick={() => setToppingQty(topping.id, qty + 1)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574]"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold tabular-nums transition-all ${
                          active
                            ? "bg-gradient-to-br from-[#f2b574] to-[#c2682a] text-[#24130a] shadow-[0_0_12px_rgba(242,181,116,0.75)]"
                            : "border border-[#ffe2b8]/40 bg-[#fff4e1]/6 text-[#ffe6c7] group-hover:border-[#ffe2b8]/75"
                        }`}
                      >
                        {active ? qty : "+"}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold leading-tight text-[#fffaf2]">
                          {topping.name}
                        </span>
                        <span className="block truncate text-[11px] leading-tight text-[#ffe7c7]/78">
                          {pickText(topping.subtitle, locale)} · +{formatPrice(topping.price)}
                        </span>
                      </span>
                    </button>

                    {active && (
                      <div className="flex shrink-0 items-center gap-0.5 rounded-full border border-[#fff4e1]/28 bg-[#1e1009]/60 p-0.5">
                        <button
                          type="button"
                          aria-label={t.order.decreaseToppingAria(topping.name)}
                          onClick={() => setToppingQty(topping.id, qty - 1)}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-xs font-bold text-[#fff6ea] transition hover:bg-[#fff4e1]/20 active:scale-90 focus-visible:outline-2 focus-visible:outline-[#f2b574]"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          aria-label={t.order.increaseToppingAria(topping.name)}
                          disabled={qty >= MAX_QTY_PER_TOPPING}
                          onClick={() => setToppingQty(topping.id, qty + 1)}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-xs font-bold text-[#fff6ea] transition hover:bg-[#fff4e1]/20 active:scale-90 focus-visible:outline-2 focus-visible:outline-[#f2b574] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chip các topping đã chọn kèm số lượng */}
      <AnimatePresence initial={false}>
        {!trayOpen && selectedEntries.length > 0 && (
          <motion.div
            layout
            initial={{ opacity: 0, height: 0, marginBottom: 0 }}
            animate={{ opacity: 1, height: "auto", marginBottom: 8 }}
            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap gap-1.5 overflow-hidden"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {selectedEntries.map(({ topping, qty }) => (
                <motion.div
                  key={topping.id}
                  layout
                  initial={{ opacity: 0, scale: 0.82 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.78 }}
                  transition={SPRING}
                  style={{
                    background:
                      "linear-gradient(135deg, rgba(34, 20, 13, 0.78) 0%, rgba(18, 10, 6, 0.9) 100%)",
                    backdropFilter: "blur(20px) saturate(170%)",
                    WebkitBackdropFilter: "blur(20px) saturate(170%)",
                    boxShadow:
                      "0 8px 18px -6px rgba(10, 4, 2, 0.55), 0 0 0 1px rgba(255, 226, 184, 0.28), inset 0 1px 0 rgba(255, 244, 225, 0.3)",
                  }}
                  className="inline-flex items-center gap-1 rounded-full py-1 pr-1.5 pl-2.5 text-xs font-semibold text-[#fff8ee]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#e69b54]" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setTrayOpen(true)}
                    className="cursor-pointer transition hover:text-[#ffe2bc] focus-visible:outline-2 focus-visible:outline-[#f2b574]"
                  >
                    {topping.name}
                    {qty > 1 && (
                      <span className="ml-1 font-extrabold text-[#ffd69e]">×{qty}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={t.order.removeToppingAria(topping.name)}
                    onClick={() => setToppingQty(topping.id, 0)}
                    className="ml-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-xs text-[#fff4e1]/80 transition hover:bg-[#fff4e1]/20 hover:text-[#fffaf2] focus-visible:outline-2 focus-visible:outline-[#f2b574]"
                  >
                    ×
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Thanh HUD Obsidian-Glass: Sugar 1-chạm + Nút Toppings */}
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
        className="group/hud relative flex items-center justify-between gap-2 overflow-hidden rounded-full p-1 transition-shadow duration-300 hover:shadow-[0_18px_40px_-8px_rgba(201,123,62,0.42),0_0_0_1px_rgba(255,224,178,0.46),inset_0_1px_0_rgba(255,248,236,0.46)]"
      >
        <span
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(120px circle at var(--mx, 50%) var(--my, 50%), rgba(242, 179, 114, 0.28), transparent 72%)",
          }}
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/hud:opacity-100"
        />

        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#ffe2b8]/70 to-transparent"
        />

        {/* Bộ chọn Sugar 1 chạm */}
        <div
          role="radiogroup"
          aria-label={t.order.sugarLevelAria}
          className="relative z-10 flex items-center rounded-full bg-[#fff4e1]/8 p-0.5"
        >
          {SWEETNESS_OPTIONS.map((opt) => {
            const active = sweetness === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSweetnessChange(opt.id)}
                className={`relative z-10 flex min-h-9 cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-bold tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574] ${
                  active ? "text-[#24150d]" : "text-[#fff4e1]/82 hover:text-[#fffaf2]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={sugarPillId}
                    transition={SPRING}
                    className="absolute inset-0 -z-10 rounded-full bg-[#fff6e8] shadow-[0_3px_12px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.9)]"
                  />
                )}
                <span>{opt.percent}</span>
                <span className="hidden text-[11px] font-medium opacity-80 sm:inline">
                  {t.order.sugarWord}
                </span>
              </button>
            );
          })}
        </div>

        {/* Nút mở khay Toppings đa chọn */}
        <button
          type="button"
          aria-expanded={trayOpen}
          onClick={() => setTrayOpen((open) => !open)}
          className={`group relative z-10 flex min-h-9 flex-1 cursor-pointer items-center justify-between gap-2 rounded-full py-1 pr-3 pl-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b574] ${
            trayOpen
              ? "bg-[#fff4e1]/16 text-[#fffaf2]"
              : "text-[#fffaf2] hover:bg-[#fff4e1]/10"
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <span
              aria-hidden="true"
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold transition-all duration-300 ${
                trayOpen
                  ? "rotate-45 bg-gradient-to-br from-[#f2b574] to-[#c2682a] text-[#24130a] shadow-[0_0_14px_rgba(242,181,116,0.7)]"
                  : totalCount > 0
                    ? "bg-gradient-to-br from-[#f2b574] to-[#c2682a] text-[#24130a] shadow-[0_0_12px_rgba(224,146,76,0.55)]"
                    : "border border-[#ffe2b8]/35 bg-[#fff4e1]/10 text-[#ffe6c7]"
              }`}
            >
              +
            </span>
            <span className="truncate">
              {totalCount > 0 ? t.order.toppingsCount(totalCount) : t.order.toppingsBtn}
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
            {totalCount > 0 ? (
              Array.from({ length: Math.min(totalCount, 5) }).map((_, i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 rounded-full bg-[#ffd69e] shadow-[0_0_6px_rgba(255,214,158,0.9)]"
                />
              ))
            ) : (
              <svg
                viewBox="0 0 16 16"
                className={`h-3.5 w-3.5 text-[#fff4e1]/80 transition-transform duration-200 ${
                  trayOpen ? "rotate-180" : ""
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 10l4-4 4 4" />
              </svg>
            )}
          </span>
        </button>
      </div>
    </div>
  );
}
