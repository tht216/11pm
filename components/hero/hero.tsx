"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { MutableRefObject, PointerEvent as ReactPointerEvent } from "react";
import { motion } from "motion/react";
import type { HeroScene } from "./scene";
import { HeroBottomCards } from "./HeroBottomCards";
import { HERO_PRODUCTS, type HeroLiquidStyle } from "./hero-products";
import { VantaCloudsBackground } from "@/components/ui/vanta-clouds-background";
import { useI18n } from "@/components/i18n-context";
import { pickText } from "@/lib/i18n";
import { gpuTurn, waitForSplash, yieldToMain } from "@/lib/splash";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const q = window.matchMedia(REDUCED_MOTION);
  q.addEventListener("change", onChange);
  return () => q.removeEventListener("change", onChange);
}

type Status = "loading" | "ready" | "fallback";

function subscribeNoop() {
  return () => {};
}

function fontFamily(variable: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return v || "sans-serif";
}

export type HeroStageMode = "home" | "order";

export interface OrderBottleSlot {
  ndcX: number;
  ndcY: number;
  scale?: number;
}

export interface SharedBottleController {
  startDrag: () => void;
  dragBy: (dx: number, dy: number) => void;
  endDrag: () => void;
  resetRotation: () => void;
}

export function Hero({
  active = true,
  mode = "home",
  orderSlot = null,
  orderLiquid = null,
  controllerRef,
}: {
  active?: boolean;
  mode?: HeroStageMode;
  orderSlot?: OrderBottleSlot | null;
  orderLiquid?: HeroLiquidStyle | null;
  controllerRef?: MutableRefObject<SharedBottleController | null>;
} = {}) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<HeroScene | null>(null);
  const activeRef = useRef(active);
  const modeRef = useRef(mode);
  const orderSlotRef = useRef(orderSlot);
  const orderLiquidRef = useRef(orderLiquid);
  const syncRunningRef = useRef<(() => void) | null>(null);
  const { locale, t } = useI18n();
  const [status, setStatus] = useState<Status>("loading");
  const [progress, setProgress] = useState(0);
  const [productIndex, setProductIndex] = useState(0);
  const activeProduct = HERO_PRODUCTS[productIndex];
  const activeLabel = pickText(activeProduct.label, locale);
  const dotsGooId = `hero-dots-goo-${useId().replace(/:/g, "")}`;
  // ?bare hides the interface so the canvas alone can be captured for the still fallback image
  const bare = useSyncExternalStore(
    subscribeNoop,
    () => new URLSearchParams(window.location.search).has("bare"),
    () => false,
  );
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;
    let cancelled = false;
    let scene: HeroScene | null = null;
    let visible = true;
    let pageVisible = !document.hidden;
    let scrolling = false;
    let scrollTimer = 0;
    let dockHovered = false;
    let dockResumeTimer = 0;

    const syncRunning = () => {
      if (!scene || reducedMotion) return;
      if (activeRef.current && visible && pageVisible && !scrolling && !dockHovered) scene.start();
      else scene.stop();
    };
    syncRunningRef.current = syncRunning;

    // Tạm dừng WebGL khi di chuột vào thanh dock nổi để hiệu ứng phóng to mượt ở 60fps
    const onDockHover = (e: Event) => {
      const active = Boolean((e as CustomEvent<boolean>).detail);
      window.clearTimeout(dockResumeTimer);
      if (active) {
        dockHovered = true;
        syncRunning();
      } else {
        // Chờ lò xo thu gọn của thanh dock hoàn tất rồi mới chạy lại WebGL
        dockResumeTimer = window.setTimeout(() => {
          dockHovered = false;
          syncRunning();
        }, 240);
      }
    };

    // Tạm dừng WebGL khi người dùng đang cuộn trang để nhường toàn bộ GPU cho cuộn mượt
    const onScroll = () => {
      if (!scrolling) {
        scrolling = true;
        syncRunning();
      }
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrolling = false;
        syncRunning();
      }, 140);
    };

    const onPointer = (e: PointerEvent) => {
      scene?.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    };
    const onLeave = () => scene?.setPointer(0, 0);
    const onResize = () => scene?.resize();
    const onVisibility = () => {
      pageVisible = !document.hidden;
      syncRunning();
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && section.clientWidth > 1 && section.clientHeight > 1) {
          scene?.resize();
        }
        syncRunning();
      },
      { threshold: 0.05 },
    );
    const ro = new ResizeObserver(() => {
      if (section.clientWidth > 1 && section.clientHeight > 1) {
        scene?.resize();
        syncRunning();
      }
    });

    // Download the model in parallel with the scene code instead of after it
    const MODEL_SRC = "/models/bottle.glb";
    const modelData = fetch(MODEL_SRC).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${MODEL_SRC}`);
      return res.arrayBuffer();
    });
    modelData.catch(() => {}); // the scene retries on its own

    (async () => {
      try {
        // fetch the code during the splash, but build the scene only once the splash has gone:
        // shader compilation and the first frames would otherwise stutter the intro animation
        const [{ HeroScene }] = await Promise.all([import("./scene"), waitForSplash()]);
        // do not build the scene in the same task that evaluated the three.js chunk
        await yieldToMain();
        if (cancelled) return;
        const params = new URLSearchParams(window.location.search);
        const debugView = params.get("view") ?? undefined;
        const still = params.has("still");
        const stepsParam = params.get("steps");
        // creating a WebGL context is a blocking call: wait for the GPU to be free
        scene = await gpuTurn(() => cancelled ? null : new HeroScene({
          debugView,
          debugSteps: stepsParam === null ? undefined : Number(stepsParam),
          debugMode: params.has("debug") ? Number(params.get("debug")) : undefined,
          debugTime: params.has("t") ? Number(params.get("t")) : undefined,
          perfLog: params.has("perf"),
          debugQuality: (params.get("quality") as "ultra" | "high" | "medium" | "low" | null) ?? undefined,
          debugReveal: params.has("reveal") ? Number(params.get("reveal")) : undefined,
          canvas,
          modelSrc: MODEL_SRC,
          modelData,
          logoSrc: "/brand/logo-cup.svg",
          labelFont: fontFamily("--font-sans-brand"),
          headlineFont: fontFamily("--font-anton"),
          headline: HERO_PRODUCTS[0].headline,
          initialLiquid: HERO_PRODUCTS[0].liquid,
          initialClouds: HERO_PRODUCTS[0].clouds,
          reducedMotion: reducedMotion || still,
          onProgress: (p) => !cancelled && setProgress(p),
        }));
        if (cancelled || !scene) {
          scene?.dispose();
          return;
        }
        sceneRef.current = scene;
        if (controllerRef) {
          controllerRef.current = {
            startDrag: () => scene?.startDrag(),
            dragBy: (dx, dy) => scene?.dragBy(dx, dy),
            endDrag: () => scene?.endDrag(),
            resetRotation: () => scene?.resetRotation(),
          };
        }
        await scene.load();
        if (cancelled) return;
        if (modeRef.current === "order") {
          scene.setStageTarget("order", orderSlotRef.current, true);
          if (orderLiquidRef.current) {
            scene.setLiquidOnly(orderLiquidRef.current);
          }
        }
        if (reducedMotion || still) {
          scene.renderStill();
        } else if (activeRef.current) {
          scene.start();
        }
        io.observe(section);
        ro.observe(section);
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("hero:dock-hover", onDockHover);
        window.addEventListener("resize", onResize);
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pointermove", onPointer, { passive: true });
        window.addEventListener("pointerleave", onLeave);
        // let one frame land before lifting the loader
        requestAnimationFrame(() => requestAnimationFrame(() => !cancelled && setStatus("ready")));
      } catch (err) {
        console.warn("[hero] falling back to still image:", err);
        if (!cancelled) setStatus("fallback");
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(scrollTimer);
      window.clearTimeout(dockResumeTimer);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hero:dock-hover", onDockHover);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerleave", onLeave);
      scene?.dispose();
      sceneRef.current = null;
      if (controllerRef) controllerRef.current = null;
      syncRunningRef.current = null;
    };
  }, [reducedMotion, controllerRef]);

  // Tạm dừng/chạy lại WebGL và đo lại kích thước khi chuyển giữa Home <-> Order (kể cả khi trước đó canvas ở trạng thái display:none trên mobile)
  useEffect(() => {
    activeRef.current = active;
    if (active) {
      sceneRef.current?.resize();
      const raf = window.requestAnimationFrame(() => {
        sceneRef.current?.resize();
        syncRunningRef.current?.();
      });
      return () => window.cancelAnimationFrame(raf);
    }
    syncRunningRef.current?.();
  }, [active, mode]);

  // Di chuyển chính chai 3D của Home sang khung bên phải của Order và quay ngược về giữa khi về Home
  useEffect(() => {
    modeRef.current = mode;
    orderSlotRef.current = orderSlot;
    const scene = sceneRef.current;
    if (!scene) return;
    if (mode === "order") {
      scene.setStageTarget("order", orderSlot, false);
    } else {
      scene.setStageTarget("home", null, false);
      // Khôi phục lại màu hương vị đang chọn trên Home khi chai bay trở về
      scene.setLiquidOnly(HERO_PRODUCTS[productIndex].liquid);
    }
  }, [mode, orderSlot, productIndex]);

  // Đồng bộ màu chất lỏng của chai 3D dùng chung khi người dùng đổi món trên trang Order
  useEffect(() => {
    orderLiquidRef.current = orderLiquid;
    if (mode !== "order" || !orderLiquid) return;
    sceneRef.current?.setLiquidOnly(orderLiquid);
  }, [mode, orderLiquid]);

  const fallback = status === "fallback";
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);

  // Chuyển hương vị trên carousel Hero và cập nhật đồng thời màu nước 3D lẫn tiêu đề
  const selectProduct = useCallback((nextIdx: number, direction: -1 | 0 | 1) => {
    const wrapped = ((nextIdx % HERO_PRODUCTS.length) + HERO_PRODUCTS.length) % HERO_PRODUCTS.length;
    setProductIndex(wrapped);
    const next = HERO_PRODUCTS[wrapped];
    sceneRef.current?.setProduct(wrapped, next.headline, next.liquid, direction, next.clouds);
  }, []);

  const handlePrevProduct = useCallback(() => {
    selectProduct(productIndex - 1, -1);
  }, [productIndex, selectProduct]);

  const handleNextProduct = useCallback(() => {
    selectProduct(productIndex + 1, 1);
  }, [productIndex, selectProduct]);

  // Bắt sự kiện kéo chuột/chạm trực tiếp trên canvas để xoay chai 3D
  const onCanvasPointerDown = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    sceneRef.current?.startDrag();
  }, []);

  const onCanvasPointerMove = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    sceneRef.current?.dragBy(dx, dy);
  }, []);

  const onCanvasPointerEnd = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    sceneRef.current?.endDrag();
  }, []);

  const onCanvasDoubleClick = useCallback(() => {
    sceneRef.current?.resetRotation();
  }, []);

  // Hỗ trợ phím mũi tên trái/phải để lướt nhanh các hương vị khi đang ở phần Hero
  useEffect(() => {
    if (bare || !active || mode !== "home") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const rect = sectionRef.current?.getBoundingClientRect();
      if (!rect || rect.bottom < window.innerHeight * 0.4) return;
      if (e.key === "ArrowLeft") handlePrevProduct();
      else handleNextProduct();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bare, active, mode, handlePrevProduct, handleNextProduct]);

  const isOrderMode = mode === "order";

  return (
    <section
      ref={sectionRef}
      className={
        bare
          ? "hero hero--bare"
          : isOrderMode
            ? "hero pointer-events-none !h-full !min-h-0 !bg-none bg-transparent"
            : "hero !h-[calc(100svh-1.25rem)] !min-h-[560px] sm:!h-[calc(100svh-1.75rem)]"
      }
      data-status={status}
      aria-label="11PM.Cha"
    >
      <div
        className={`absolute inset-0 transition-opacity duration-300 ease-out ${
          isOrderMode ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <VantaCloudsBackground
          {...activeProduct.clouds}
          reducedMotion={reducedMotion}
          paused={!active || isOrderMode}
        />
      </div>
      {/* <HeroLiquidAura
        liquid={activeProduct.liquid}
        reducedMotion={reducedMotion}
        paused={!active}
      /> */}
        {/* Vầng sáng khí quyển dịu sau thân chai đồng bộ màu hương vị giúp chai hòa vào nền mây */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-0 transition-all duration-500 ${
            isOrderMode ? "opacity-0" : "opacity-100"
          }`}
          style={{
            background: `radial-gradient(42% 48% at 50% 56%, ${activeProduct.liquid.glow}38 0%, ${activeProduct.liquid.color}18 45%, transparent 75%)`,
          }}
        />
        {!fallback && (
          <canvas
            ref={canvasRef}
            className={`hero-canvas touch-none select-none ${
              isOrderMode
                ? "pointer-events-none"
                : "cursor-grab active:cursor-grabbing"
            }`}
            aria-label={t.hero.canvasAria}
            onPointerDown={isOrderMode ? undefined : onCanvasPointerDown}
            onPointerMove={isOrderMode ? undefined : onCanvasPointerMove}
            onPointerUp={isOrderMode ? undefined : onCanvasPointerEnd}
            onPointerCancel={isOrderMode ? undefined : onCanvasPointerEnd}
            onDoubleClick={isOrderMode ? undefined : onCanvasDoubleClick}
          />
        )}
        {fallback && (
          <div className="hero-still" aria-hidden="true">
            <div className="hero-still-headline">{activeProduct.headline}</div>
          </div>
        )}

        <h1 className="sr-only">{activeLabel}</h1>
        <div className="sr-only" aria-live="polite">
          {t.hero.flavorAnnounce(activeLabel, productIndex + 1, HERO_PRODUCTS.length)}
        </div>

        {!bare && (
          <div
            className={`transition-opacity duration-250 ${
              isOrderMode ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          >
            {/* Hai mũi tên trái/phải căn giữa theo chiều dọc ngang tầm chai 3D với nền tối hơn để luôn đủ tương phản trên mây sáng */}
            <button
              type="button"
              onClick={handlePrevProduct}
              aria-label={t.hero.prevFlavor}
              className="absolute top-1/2 left-3 z-20 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#fff4e1]/35 bg-[#1f120b]/52 text-[#fffaf2] shadow-md backdrop-blur-md transition duration-200 hover:scale-110 hover:bg-[#1f120b]/72 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a] sm:left-[clamp(16px,20vw,340px)] sm:h-12 sm:w-12"
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={handleNextProduct}
              aria-label={t.hero.nextFlavor}
              className="absolute top-1/2 right-3 z-20 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#fff4e1]/35 bg-[#1f120b]/52 text-[#fffaf2] shadow-md backdrop-blur-md transition duration-200 hover:scale-110 hover:bg-[#1f120b]/72 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a] sm:right-[clamp(16px,20vw,340px)] sm:h-12 sm:w-12"
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>

            {/* Chỉ báo hương vị dạng giọt chất lỏng gooey cho Desktop (>= sm); trên Mobile được đặt liền trên thẻ hương vị */}
            <div className="pointer-events-none absolute inset-x-0 bottom-7 z-20 hidden justify-center sm:flex">
              <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
                <defs>
                  <filter id={dotsGooId}>
                    <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
                    <feColorMatrix
                      in="blur"
                      mode="matrix"
                      values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
                      result="goo"
                    />
                    <feComposite in="SourceGraphic" in2="goo" operator="atop" />
                  </filter>
                </defs>
              </svg>
              <div
                role="tablist"
                aria-label={t.hero.selectFlavorAria}
                className="pointer-events-auto relative flex items-center gap-1 rounded-full border border-[#fff4e1]/30 bg-[#2d1b12]/42 px-2 py-1 backdrop-blur-md"
              >
                {/* Lớp giọt gooey chạy mượt giữa các chấm khi đổi hương vị */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center px-[18px]"
                  style={{ filter: `url(#${dotsGooId})` }}
                >
                  <motion.span
                    initial={false}
                    animate={{ x: productIndex * 36 }}
                    transition={{ type: "spring", stiffness: 380, damping: 24, mass: 0.75 }}
                    className="h-3 w-3 rounded-full bg-[#fff4e1]"
                  />
                  <motion.span
                    initial={false}
                    animate={{ x: productIndex * 36 - 12 }}
                    transition={{ type: "spring", stiffness: 185, damping: 22, mass: 1.15 }}
                    className="h-2.5 w-2.5 rounded-full bg-[#fff4e1]"
                  />
                </div>
                {HERO_PRODUCTS.map((item, idx) => {
                  const isActive = idx === productIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={pickText(item.label, locale)}
                      onClick={() => {
                        if (idx === productIndex) return;
                        const n = HERO_PRODUCTS.length;
                        let delta = idx - productIndex;
                        if (delta > n / 2) delta -= n;
                        if (delta < -n / 2) delta += n;
                        selectProduct(idx, delta > 0 ? 1 : -1);
                      }}
                      className="relative z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a]"
                    >
                      <span
                        className={`h-2 w-2 rounded-full transition-opacity duration-300 ${
                          isActive ? "opacity-0" : "bg-[#fff4e1]/55 hover:bg-[#fff4e1]/90"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <HeroBottomCards
              ready={status !== "loading"}
              product={activeProduct}
              products={HERO_PRODUCTS}
              productIndex={productIndex}
              onSelectProduct={(idx) => {
                if (idx === productIndex) return;
                const n = HERO_PRODUCTS.length;
                let delta = idx - productIndex;
                if (delta > n / 2) delta -= n;
                if (delta < -n / 2) delta += n;
                selectProduct(idx, delta > 0 ? 1 : -1);
              }}
            />
          </div>
        )}

        <div className="hero-loader" aria-hidden={status !== "loading"} role="status">
          <div className="hero-loader-note">{t.hero.loading}</div>
          <div className="hero-loader-bar">
            <span style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} />
          </div>
          
        </div>
      </section>
  );
}
