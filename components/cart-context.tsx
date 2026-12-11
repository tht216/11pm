"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { GlassScrollArea } from "@/components/ui/glass-scroll-area";
import { useFavorites } from "@/components/favorites-context";
import { useI18n } from "@/components/i18n-context";

const CART_STORAGE_KEY = "11pm-cart-v1";
const HISTORY_STORAGE_KEY = "11pm-order-history-v1";
const MAX_HISTORY_ORDERS = 30;

export interface CartLineItem {
  key: string;
  drinkId: string;
  name: string;
  subtitle: string;
  swatch: string;
  sweetness: string;
  toppings: string[];
  /** Unit price in thousands VND (e.g. 25 = 25.000đ) */
  unitPrice: number;
  qty: number;
}

export interface OrderHistoryRecord {
  id: string;
  createdAt: string;
  items: CartLineItem[];
  totalCount: number;
  totalPrice: number;
  customerName: string;
  phone: string;
  location: string;
  note?: string;
  status: "confirmed";
}

export type CartDrawerTab = "bag" | "history";

interface CartContextValue {
  items: CartLineItem[];
  orders: OrderHistoryRecord[];
  totalCount: number;
  totalPrice: number;
  drawerOpen: boolean;
  drawerTab: CartDrawerTab;
  setDrawerOpen: (open: boolean) => void;
  setDrawerTab: (tab: CartDrawerTab) => void;
  openDrawer: (tab?: CartDrawerTab) => void;
  addItem: (item: Omit<CartLineItem, "key">) => void;
  updateQty: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  recordOrder: (order: OrderHistoryRecord) => void;
  reorder: (order: OrderHistoryRecord) => void;
  clearOrderHistory: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLineItem[]>([]);
  const [orders, setOrders] = useState<OrderHistoryRecord[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<CartDrawerTab>("bag");

  // Hydrate persisted cart & order history after mount to avoid SSR/client mismatch
  useEffect(() => {
    try {
      const rawCart = window.localStorage.getItem(CART_STORAGE_KEY);
      if (rawCart) {
        const parsed = JSON.parse(rawCart);
        if (Array.isArray(parsed)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setItems(parsed as CartLineItem[]);
        }
      }
      const rawHistory = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (rawHistory) {
        const parsedHistory = JSON.parse(rawHistory);
        if (Array.isArray(parsedHistory)) {
          setOrders(parsedHistory as OrderHistoryRecord[]);
        }
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage errors
    }
  }, [items, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // Ignore storage errors
    }
  }, [orders, hydrated]);

  const openDrawer = useCallback((tab: CartDrawerTab = "bag") => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  }, []);

  const addItem = useCallback((incoming: Omit<CartLineItem, "key">) => {
    const key = `${incoming.drinkId}|${incoming.sweetness}|${[...incoming.toppings].sort().join(",")}`;
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, qty: i.qty + incoming.qty } : i,
        );
      }
      return [...prev, { ...incoming, key }];
    });
  }, []);

  const updateQty = useCallback((key: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const recordOrder = useCallback((order: OrderHistoryRecord) => {
    setOrders((prev) => [order, ...prev].slice(0, MAX_HISTORY_ORDERS));
  }, []);

  const reorder = useCallback((order: OrderHistoryRecord) => {
    setItems((prev) => {
      const next = [...prev];
      for (const incoming of order.items) {
        const idx = next.findIndex((i) => i.key === incoming.key);
        if (idx >= 0) {
          next[idx] = { ...next[idx], qty: next[idx].qty + incoming.qty };
        } else {
          next.push({ ...incoming });
        }
      }
      return next;
    });
    setDrawerTab("bag");
  }, []);

  const clearOrderHistory = useCallback(() => setOrders([]), []);

  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + i.qty, 0),
    [items],
  );
  const totalPrice = useMemo(
    () => items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0),
    [items],
  );

  const value = useMemo(
    () => ({
      items,
      orders,
      totalCount,
      totalPrice,
      drawerOpen,
      drawerTab,
      setDrawerOpen,
      setDrawerTab,
      openDrawer,
      addItem,
      updateQty,
      removeItem,
      clearCart,
      recordOrder,
      reorder,
      clearOrderHistory,
    }),
    [
      items,
      orders,
      totalCount,
      totalPrice,
      drawerOpen,
      drawerTab,
      openDrawer,
      addItem,
      updateQty,
      removeItem,
      clearCart,
      recordOrder,
      reorder,
      clearOrderHistory,
    ],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      <CartDrawer />
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

function formatOrderTime(iso: string, locale: "vi" | "en"): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return "";
  }
}

type DrawerStep = "bag" | "checkout" | "success";

function CartDrawer() {
  const {
    items,
    orders,
    totalCount,
    totalPrice,
    drawerOpen,
    drawerTab,
    setDrawerOpen,
    setDrawerTab,
    updateQty,
    removeItem,
    clearCart,
    recordOrder,
    reorder,
    clearOrderHistory,
  } = useCart();
  const { locale, t, formatPrice } = useI18n();
  const { favoriteCount } = useFavorites();
  const titleId = useId();
  const tabPillId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [step, setStep] = useState<DrawerStep>("bag");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [orderSummary, setOrderSummary] = useState<{ code: string; name: string } | null>(null);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setStep("bag");
    setErrorMsg("");
  }, [setDrawerOpen]);

  // Escape to close + focus trap + restore previous focus on close
  useEffect(() => {
    if (!drawerOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 50);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDrawer();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [drawerOpen, closeDrawer]);

  const handleConfirmOrder = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = customerName.trim();
    const cleanPhone = phone.replace(/\s+/g, "");
    const cleanLocation = location.trim();
    const cleanNote = note.trim();
    if (!cleanName || cleanPhone.length < 8 || !cleanLocation) {
      setErrorMsg(t.cart.validationError);
      return;
    }
    setErrorMsg("");
    const code = `11PM-${Math.floor(1000 + Math.random() * 9000)}`;
    recordOrder({
      id: code,
      createdAt: new Date().toISOString(),
      items: items.map((item) => ({ ...item })),
      totalCount,
      totalPrice,
      customerName: cleanName,
      phone: phone.trim(),
      location: cleanLocation,
      note: cleanNote || undefined,
      status: "confirmed",
    });
    setOrderSummary({ code, name: cleanName });
    clearCart();
    setStep("success");
  };

  const showingHistory = drawerTab === "history" && step === "bag";

  return (
    <AnimatePresence>
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.button
            type="button"
            aria-label={t.cart.closeAria}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDrawer}
            className="absolute inset-0 bg-[#1f120b]/45 backdrop-blur-xs"
          />

          <motion.aside
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="relative z-10 m-3 flex w-full max-w-sm flex-col overflow-hidden rounded-[28px] bg-[#faf4ea] text-[#2d1b12] shadow-[0_24px_60px_rgba(31,18,11,0.32)]"
          >
            {/* Header + 2-tab switcher (Bag / History) */}
            <div className="border-b border-[#2d1b12]/12 px-5 pt-5 pb-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 id={titleId} className="text-lg font-extrabold tracking-tight">
                    {step === "checkout"
                      ? t.cart.checkoutTitle
                      : step === "success"
                        ? t.cart.orderSuccessTitle
                        : showingHistory
                          ? t.cart.tabHistory
                          : t.cart.title}
                  </h2>
                  <p className="text-xs text-[#2d1b12]/65">
                    {step === "success"
                      ? orderSummary?.code
                      : showingHistory
                        ? t.cart.historySubtitle(orders.length)
                        : totalCount === 0
                          ? t.cart.emptySubtitle
                          : t.cart.countSubtitle(totalCount)}
                  </p>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={closeDrawer}
                  aria-label={t.cart.closeAria}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#2d1b12]/8 text-sm font-bold text-[#2d1b12] transition hover:bg-[#2d1b12]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                >
                  ✕
                </button>
              </div>

              {step === "bag" && (
                <div
                  role="tablist"
                  className="mt-3.5 grid grid-cols-2 rounded-full bg-[#2d1b12]/8 p-1"
                >
                  {(["bag", "history"] as const).map((tab) => {
                    const active = drawerTab === tab;
                    const count = tab === "bag" ? totalCount : orders.length;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setDrawerTab(tab)}
                        className={`relative z-10 flex h-8.5 cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e] ${
                          active ? "text-[#faf4ea]" : "text-[#2d1b12]/72 hover:text-[#2d1b12]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={tabPillId}
                            transition={{ type: "spring", stiffness: 420, damping: 30 }}
                            className="absolute inset-0 -z-10 rounded-full bg-[#2d1b12] shadow-xs"
                          />
                        )}
                        <span>{tab === "bag" ? t.cart.tabBag : t.cart.tabHistory}</span>
                        {count > 0 && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none ${
                              active
                                ? "bg-[#c97b3e] text-[#fffaf2]"
                                : "bg-[#2d1b12]/12 text-[#2d1b12]"
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <GlassScrollArea viewportClassName="px-5 py-4">
              {step === "success" && orderSummary ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#2e9d68]/15 text-2xl font-bold text-[#1f7a4f]">
                    ✓
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-[#2d1b12]">
                    {t.cart.orderSuccessTitle}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#2d1b12]/75">
                    {t.cart.orderSuccessBody(orderSummary.code, orderSummary.name)}
                  </p>
                  <div className="mt-6 flex w-full flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setStep("bag");
                        setDrawerTab("history");
                      }}
                      className="flex h-11 w-full cursor-pointer items-center justify-center rounded-full bg-[#2d1b12] text-xs font-bold tracking-wide text-[#faf4ea] transition hover:bg-[#3f2619] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                    >
                      {t.cart.viewHistoryBtn}
                    </button>
                    <button
                      type="button"
                      onClick={closeDrawer}
                      className="flex h-10 w-full cursor-pointer items-center justify-center rounded-full border border-[#2d1b12]/18 text-xs font-semibold text-[#2d1b12] transition hover:bg-[#2d1b12]/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                    >
                      {t.cart.doneBtn}
                    </button>
                  </div>
                </div>
              ) : step === "checkout" ? (
                <form id="preorder-checkout-form" onSubmit={handleConfirmOrder} className="space-y-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("bag");
                      setErrorMsg("");
                    }}
                    className="inline-flex min-h-8 cursor-pointer items-center gap-1 text-xs font-semibold text-[#9c5424] hover:text-[#2d1b12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                  >
                    ← {t.cart.backToBag}
                  </button>

                  <div>
                    <label htmlFor="cart-name" className="block text-xs font-semibold text-[#2d1b12]/80">
                      {t.cart.nameLabel} *
                    </label>
                    <input
                      id="cart-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={t.cart.namePlaceholder}
                      className="mt-1 h-11 w-full rounded-xl border border-[#2d1b12]/18 bg-white px-3.5 text-sm text-[#2d1b12] outline-none placeholder:text-[#2d1b12]/40 focus:border-[#c97b3e] focus:ring-2 focus:ring-[#c97b3e]/25"
                    />
                  </div>

                  <div>
                    <label htmlFor="cart-phone" className="block text-xs font-semibold text-[#2d1b12]/80">
                      {t.cart.phoneLabel} *
                    </label>
                    <input
                      id="cart-phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t.cart.phonePlaceholder}
                      className="mt-1 h-11 w-full rounded-xl border border-[#2d1b12]/18 bg-white px-3.5 text-sm text-[#2d1b12] outline-none placeholder:text-[#2d1b12]/40 focus:border-[#c97b3e] focus:ring-2 focus:ring-[#c97b3e]/25"
                    />
                  </div>

                  <div>
                    <label htmlFor="cart-location" className="block text-xs font-semibold text-[#2d1b12]/80">
                      {t.cart.locationLabel} *
                    </label>
                    <input
                      id="cart-location"
                      type="text"
                      required
                      autoComplete="street-address"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder={t.cart.locationPlaceholder}
                      className="mt-1 h-11 w-full rounded-xl border border-[#2d1b12]/18 bg-white px-3.5 text-sm text-[#2d1b12] outline-none placeholder:text-[#2d1b12]/40 focus:border-[#c97b3e] focus:ring-2 focus:ring-[#c97b3e]/25"
                    />
                  </div>

                  <div>
                    <label htmlFor="cart-note" className="block text-xs font-semibold text-[#2d1b12]/80">
                      {t.cart.noteLabel}
                    </label>
                    <textarea
                      id="cart-note"
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t.cart.notePlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#2d1b12]/18 bg-white px-3.5 py-2.5 text-sm text-[#2d1b12] outline-none placeholder:text-[#2d1b12]/40 focus:border-[#c97b3e] focus:ring-2 focus:ring-[#c97b3e]/25"
                    />
                  </div>

                  {errorMsg && (
                    <p role="alert" className="rounded-xl bg-[#9c4624]/10 px-3 py-2 text-xs font-semibold text-[#9c4624]">
                      {errorMsg}
                    </p>
                  )}
                </form>
              ) : showingHistory ? (
                orders.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#2d1b12]/7 text-[#2d1b12]/60">
                      <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="10" cy="10" r="7" />
                        <path d="M10 6.5V10l2.5 1.5" />
                      </svg>
                    </div>
                    <span className="mt-3 text-sm font-semibold text-[#2d1b12]/80">
                      {t.cart.historyEmptyTitle}
                    </span>
                    <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-[#2d1b12]/62">
                      {t.cart.historyEmptyBody}
                    </p>
                    <Link
                      href="/order"
                      onClick={closeDrawer}
                      className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[#2d1b12] px-5 text-xs font-semibold text-[#faf4ea] transition hover:bg-[#42281b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                    >
                      {t.cart.browseMenu}
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {orders.map((order) => (
                      <article
                        key={order.id}
                        className="rounded-2xl border border-[#2d1b12]/10 bg-[#f5ede0] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold tracking-wide text-[#2d1b12]">
                              #{order.id}
                            </div>
                            <div className="text-[11px] text-[#2d1b12]/65">
                              {formatOrderTime(order.createdAt, locale)}
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2e9d68]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#1f6e47]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#2e9d68]" aria-hidden="true" />
                            {t.cart.statusConfirmed}
                          </span>
                        </div>

                        <ul className="mt-2.5 space-y-1.5 border-t border-[#2d1b12]/8 pt-2.5">
                          {order.items.map((item) => (
                            <li key={item.key} className="flex items-start justify-between gap-2 text-xs">
                              <div className="flex min-w-0 items-start gap-2">
                                <span
                                  className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: item.swatch }}
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <span className="font-bold text-[#2d1b12]">
                                    {item.name} ×{item.qty}
                                  </span>
                                  <div className="truncate text-[11px] text-[#2d1b12]/65">
                                    {item.sweetness}
                                    {item.toppings.length > 0
                                      ? ` · ${item.toppings.join(", ")}`
                                      : ""}
                                  </div>
                                </div>
                              </div>
                              <span className="shrink-0 font-bold tabular-nums text-[#2d1b12]">
                                {formatPrice(item.unitPrice * item.qty)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-2.5 rounded-xl bg-[#faf4ea] px-2.5 py-2 text-[11px] text-[#2d1b12]/75">
                          <span className="font-semibold text-[#2d1b12]">{t.cart.deliverTo}:</span>{" "}
                          {order.customerName} · {order.phone} · {order.location}
                          {order.note ? ` (${order.note})` : ""}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#2d1b12]/8 pt-2.5">
                          <span className="text-sm font-extrabold tabular-nums text-[#2d1b12]">
                            {formatPrice(order.totalPrice)}
                          </span>
                          <button
                            type="button"
                            onClick={() => reorder(order)}
                            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-full bg-[#2d1b12] px-3.5 text-xs font-bold text-[#faf4ea] transition hover:bg-[#42281b] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                          >
                            <span>↺</span>
                            <span>{t.cart.reorder}</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )
              ) : items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                  <span className="text-sm font-semibold text-[#2d1b12]/75">
                    {t.cart.emptyTitle}
                  </span>
                  <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-[#2d1b12]/60">
                    {t.cart.emptyBody}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    {favoriteCount > 0 && (
                      <Link
                        href="/order?filter=favorites"
                        onClick={closeDrawer}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#9c3228] px-4 text-xs font-semibold text-[#fffaf2] transition hover:bg-[#822820] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                      >
                        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                          <path d="M10 16.5s-6-3.8-6-8.2A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.7c0 4.4-6 8.2-6 8.2Z" />
                        </svg>
                        <span>{t.cart.browseFavorites(favoriteCount)}</span>
                      </Link>
                    )}
                    <Link
                      href="/order"
                      onClick={closeDrawer}
                      className="inline-flex h-10 items-center justify-center rounded-full bg-[#2d1b12] px-5 text-xs font-semibold text-[#faf4ea] transition hover:bg-[#42281b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                    >
                      {t.cart.browseMenu}
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {items.map((item) => (
                      <motion.div
                        key={item.key}
                        layout
                        initial={{ opacity: 0, y: 10, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 28, scale: 0.94 }}
                        transition={{ type: "spring", stiffness: 400, damping: 32 }}
                        className="flex items-start justify-between gap-3 rounded-2xl bg-[#f5ede0] p-3.5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className="mt-0.5 h-8 w-8 shrink-0 rounded-full border border-[#2d1b12]/12"
                            style={{ backgroundColor: item.swatch }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-[#2d1b12]">
                              {item.name}
                            </div>
                            <div className="text-xs text-[#2d1b12]/68">
                              {item.sweetness}
                              {item.toppings.length > 0
                                ? ` · ${item.toppings.join(", ")}`
                                : ""}
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                              <div className="inline-flex items-center rounded-full bg-[#faf4ea] p-0.5">
                                <button
                                  type="button"
                                  aria-label={t.cart.decreaseItemAria}
                                  onClick={() => updateQty(item.key, -1)}
                                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-sm font-bold transition hover:bg-[#2d1b12]/8 focus-visible:outline-2 focus-visible:outline-[#c97b3e]"
                                >
                                  −
                                </button>
                                <span className="w-6 text-center text-xs font-bold tabular-nums">
                                  {item.qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={t.cart.increaseItemAria}
                                  onClick={() => updateQty(item.key, 1)}
                                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-sm font-bold transition hover:bg-[#2d1b12]/8 focus-visible:outline-2 focus-visible:outline-[#c97b3e]"
                                >
                                  +
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeItem(item.key)}
                                className="min-h-8 cursor-pointer rounded-full px-2 text-xs font-medium text-[#2d1b12]/65 transition hover:text-[#9c4624] focus-visible:outline-2 focus-visible:outline-[#c97b3e]"
                              >
                                {t.cart.remove}
                              </button>
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-extrabold tabular-nums text-[#2d1b12]">
                          {formatPrice(item.unitPrice * item.qty)}
                        </span>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </GlassScrollArea>

            {showingHistory && orders.length > 0 && (
              <div className="border-t border-[#2d1b12]/12 px-5 py-3.5">
                <button
                  type="button"
                  onClick={clearOrderHistory}
                  className="flex h-9 w-full cursor-pointer items-center justify-center rounded-full border border-[#2d1b12]/16 text-xs font-semibold text-[#2d1b12]/75 transition hover:border-[#9c4624]/40 hover:text-[#9c4624] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                >
                  {t.cart.clearHistory}
                </button>
              </div>
            )}

            {!showingHistory && step !== "success" && items.length > 0 && (
              <div className="border-t border-[#2d1b12]/12 p-5">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="font-medium text-[#2d1b12]/72">{t.cart.total}</span>
                  <span className="text-lg font-extrabold tabular-nums text-[#2d1b12]">
                    {formatPrice(totalPrice)}
                  </span>
                </div>
                {step === "bag" ? (
                  <button
                    type="button"
                    onClick={() => setStep("checkout")}
                    className="flex h-11 w-full cursor-pointer items-center justify-center rounded-full bg-[#2d1b12] text-xs font-bold tracking-wide text-[#faf4ea] transition hover:bg-[#3f2619] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                  >
                    {t.cart.proceedCheckout(formatPrice(totalPrice))}
                  </button>
                ) : (
                  <button
                    type="submit"
                    form="preorder-checkout-form"
                    className="flex h-11 w-full cursor-pointer items-center justify-center rounded-full bg-[#2d1b12] text-xs font-bold tracking-wide text-[#faf4ea] transition hover:bg-[#3f2619] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
                  >
                    {t.cart.confirmOrder(formatPrice(totalPrice))}
                  </button>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
