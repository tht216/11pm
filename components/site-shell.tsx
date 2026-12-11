"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  Hero,
  type OrderBottleSlot,
  type SharedBottleController,
} from "@/components/hero/hero";
import type { HeroLiquidStyle } from "@/components/hero/hero-products";

interface RouteTransitionState {
  fromPath: string;
  currentPath: string;
  shellRef: MutableRefObject<HTMLDivElement | null>;
  bottleControllerRef: MutableRefObject<SharedBottleController | null>;
  setOrderSlot: (slot: OrderBottleSlot | null) => void;
  setOrderLiquid: (liquid: HeroLiquidStyle | null) => void;
}

const noop = () => {};

const RouteTransitionContext = createContext<RouteTransitionState>({
  fromPath: "/",
  currentPath: "/",
  shellRef: { current: null },
  bottleControllerRef: { current: null },
  setOrderSlot: noop,
  setOrderLiquid: noop,
});

export function useRouteTransition() {
  return useContext(RouteTransitionContext);
}

export function SiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const isOrder = pathname.startsWith("/order");

  const shellRef = useRef<HTMLDivElement | null>(null);
  const bottleControllerRef = useRef<SharedBottleController | null>(null);
  const [orderSlot, setOrderSlotState] = useState<OrderBottleSlot | null>(null);
  const [orderLiquid, setOrderLiquidState] = useState<HeroLiquidStyle | null>(null);

  const [nav, setNav] = useState<{ current: string; prev: string }>({
    current: pathname,
    prev: pathname,
  });

  if (nav.current !== pathname) {
    setNav({ current: pathname, prev: nav.current });
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  const setOrderSlot = useCallback((slot: OrderBottleSlot | null) => {
    setOrderSlotState((prev) => {
      if (
        prev &&
        slot &&
        Math.abs(prev.ndcX - slot.ndcX) < 0.002 &&
        Math.abs(prev.ndcY - slot.ndcY) < 0.002 &&
        Math.abs((prev.scale ?? 1) - (slot.scale ?? 1)) < 0.002
      ) {
        return prev;
      }
      return slot;
    });
  }, []);

  const setOrderLiquid = useCallback((liquid: HeroLiquidStyle | null) => {
    setOrderLiquidState(liquid);
  }, []);

  const { prev: fromPath, current: currentPath } = nav;

  const ctxValue = useMemo<RouteTransitionState>(
    () => ({
      fromPath,
      currentPath,
      shellRef,
      bottleControllerRef,
      setOrderSlot,
      setOrderLiquid,
    }),
    [fromPath, currentPath, setOrderSlot, setOrderLiquid],
  );

  // Tái sử dụng trực tiếp 1 mô hình chai 3D duy nhất của Home cho cả trang Home lẫn trang Order
  const showSharedBottle = isHome || isOrder;

  return (
    <RouteTransitionContext.Provider value={ctxValue}>
      <div
        ref={shellRef}
        className={`relative w-full overflow-hidden rounded-[28px] bg-[#f5ede0] shadow-inner sm:rounded-[34px] ${
          isOrder
            ? "min-h-[calc(100dvh-1.25rem)] sm:min-h-[calc(100dvh-1.75rem)] lg:h-[calc(100dvh-1.75rem)] lg:min-h-0"
            : "min-h-[calc(100dvh-1.25rem)] sm:min-h-[calc(100dvh-1.75rem)]"
        }`}
      >
        {/* Lớp chai 3D dùng chung: ở Home chiếm toàn khung (z-10); ở Order desktop nằm z-[15] (mobile render trực tiếp trong popup) */}
        <div
          aria-hidden={!showSharedBottle}
          className={
            isHome
              ? "relative z-10 opacity-100 transition-opacity duration-300"
              : isOrder
                ? "pointer-events-none absolute inset-0 z-[15] hidden opacity-100 lg:block"
                : "pointer-events-none invisible fixed inset-0 -z-10 opacity-0"
          }
        >
          {/* Own boundary: the hero hydrates in its own task instead of with the rest of the shell */}
          <Suspense fallback={null}>
            <Hero
              active={showSharedBottle}
              mode={isOrder ? "order" : "home"}
              orderSlot={orderSlot}
              orderLiquid={orderLiquid}
              controllerRef={bottleControllerRef}
            />
          </Suspense>
        </div>

        {/* Luôn render {children} để Next.js xác thực instant navigation; trang Order bỏ z-index bọc ngoài để chai z-[15] xen giữa nền và Notch */}
        {isOrder ? (
          <div className="h-full w-full">{children}</div>
        ) : (
          <motion.div
            key={pathname}
            initial={isHome ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className={isHome ? "hidden" : "relative z-10 h-full w-full"}
          >
            {children}
          </motion.div>
        )}
      </div>
    </RouteTransitionContext.Provider>
  );
}
