"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { motion } from "motion/react";
import type { HeroScene } from "./scene";
import { HeroTopBar } from "./HeroTopBar";
import { HeroBottomCards } from "./HeroBottomCards";

const HEADLINE = "sương mai";
const TAGLINE = "Warm, handcrafted milk tea, fruit tea, and matcha for cozy mornings.";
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

/** Resolves once the splash screen has unmounted (immediately when there is none). */
function waitForSplash(): Promise<void> {
  if (!document.querySelector(".splash-screen") || document.documentElement.dataset.splash === "done") {
    return Promise.resolve();
  }
  return new Promise((resolve) => window.addEventListener("splash:done", () => resolve(), { once: true }));
}

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<HeroScene | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [progress, setProgress] = useState(0);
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
      if (visible && pageVisible && !scrolling && !dockHovered) scene.start();
      else scene.stop();
    };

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
        syncRunning();
      },
      { threshold: 0.25 },
    );

    (async () => {
      try {
        // fetch the code during the splash, but build the scene only once the splash has gone:
        // shader compilation and the first frames would otherwise stutter the intro animation
        const [{ HeroScene }] = await Promise.all([import("./scene"), waitForSplash()]);
        if (cancelled) return;
        const params = new URLSearchParams(window.location.search);
        const debugView = params.get("view") ?? undefined;
        const still = params.has("still");
        const stepsParam = params.get("steps");
        scene = new HeroScene({
          debugView,
          debugSteps: stepsParam === null ? undefined : Number(stepsParam),
          debugMode: params.has("debug") ? Number(params.get("debug")) : undefined,
          debugTime: params.has("t") ? Number(params.get("t")) : undefined,
          perfLog: params.has("perf"),
          debugQuality: (params.get("quality") as "ultra" | "high" | "medium" | "low" | null) ?? undefined,
          debugReveal: params.has("reveal") ? Number(params.get("reveal")) : undefined,
          canvas,
          modelSrc: "/models/bottle.glb",
          logoSrc: "/brand/logo-cup.svg",
          labelFont: fontFamily("--font-sans-brand"),
          headlineFont: fontFamily("--font-anton"),
          headline: HEADLINE,
          reducedMotion: reducedMotion || still,
          onProgress: (p) => !cancelled && setProgress(p),
        });
        sceneRef.current = scene;
        await scene.load();
        if (cancelled) return;
        if (reducedMotion || still) {
          scene.renderStill();
        } else {
          scene.start();
        }
        io.observe(section);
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
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hero:dock-hover", onDockHover);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerleave", onLeave);
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [reducedMotion]);

  const fallback = status === "fallback";
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);

  // Bắt sự kiện kéo chuột/chạm trực tiếp trên canvas để xoay mô hình 3D mượt mà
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

  return (
    <div className={bare ? "h-svh w-full" : "relative h-svh min-h-[600px] w-full bg-[#faf4ea] p-2.5 sm:p-3.5"}>
      <section
        ref={sectionRef}
        className={
          bare
            ? "hero hero--bare"
            : "hero !h-full !min-h-0 rounded-[28px] shadow-inner sm:rounded-[34px]"
        }
        data-status={status}
        aria-label="11PM.Cha"
      >
        {!fallback && (
          <canvas
            ref={canvasRef}
            className="hero-canvas cursor-grab touch-none select-none active:cursor-grabbing"
            aria-label="Interactive 3D 11PM.Cha bottle — drag to rotate, double-click to reset"
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={onCanvasPointerEnd}
            onPointerCancel={onCanvasPointerEnd}
            onDoubleClick={onCanvasDoubleClick}
          />
        )}
        {fallback && (
          <div className="hero-still" aria-hidden="true">
            <div className="hero-still-headline">{HEADLINE}</div>
          </div>
        )}

        <h1 className="sr-only">{HEADLINE}</h1>

        {!bare && (
          <>
            {/* Đoạn giới thiệu ngắn lơ lửng bên trái, xuất hiện mượt đồng bộ cùng cảnh 3D */}
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={status === "loading" ? { opacity: 0, y: 16 } : { opacity: 1, y: 0 }}
              transition={{ duration: 0.85, delay: 0.35 }}
              className="pointer-events-none absolute top-[43%] left-10 z-10 hidden max-w-[260px] text-xs leading-relaxed text-[#fff4e1]/85 drop-shadow-sm lg:block"
            >
              {TAGLINE} Steeped slow with roasted oolong, fresh milk, and golden cane sugar.
            </motion.p>

            <HeroBottomCards ready={status !== "loading"} />
          </>
        )}

        <div className="hero-loader" aria-hidden={status !== "loading"} role="status">
          <div className="hero-loader-note">Loading…</div>
          <div className="hero-loader-bar">
            <span style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} />
          </div>
          
        </div>
      </section>
      {!bare && <HeroTopBar ready={status !== "loading"} />}
    </div>
  );
}
