"use client";

import { useEffect, useRef } from "react";
import type { VantaEffect } from "vanta/dist/vanta.clouds.min";
import { gpuBusy, gpuTurn, waitForSplash, yieldToMain } from "@/lib/splash";

export interface VantaCloudsBackgroundProps {
  className?: string;
  skyColor?: number;
  cloudColor?: number;
  cloudShadowColor?: number;
  sunColor?: number;
  sunGlareColor?: number;
  sunlightColor?: number;
  speed?: number;
  reducedMotion?: boolean;
  paused?: boolean;
}

type ColorKey =
  | "skyColor"
  | "cloudColor"
  | "cloudShadowColor"
  | "sunColor"
  | "sunGlareColor"
  | "sunlightColor";

interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

const COLOR_KEYS: ColorKey[] = [
  "skyColor",
  "cloudColor",
  "cloudShadowColor",
  "sunColor",
  "sunGlareColor",
  "sunlightColor",
];

// Giới hạn tốc độ vẽ mây ~24fps (42ms/khung) để giảm ~60% tải GPU mà mây trôi chậm vẫn mượt
const CLOUD_FRAME_MS = 42;

function hexToLinearRgb(hex: number): [number, number, number] {
  const srgb = [
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  ];
  return [
    srgb[0] <= 0.04045 ? srgb[0] / 12.92 : Math.pow((srgb[0] + 0.055) / 1.055, 2.4),
    srgb[1] <= 0.04045 ? srgb[1] / 12.92 : Math.pow((srgb[1] + 0.055) / 1.055, 2.4),
    srgb[2] <= 0.04045 ? srgb[2] / 12.92 : Math.pow((srgb[2] + 0.055) / 1.055, 2.4),
  ];
}

function applyUniformRgb(effect: VantaEffect, key: ColorKey, rgb: [number, number, number]) {
  const u = effect.uniforms?.[key]?.value as Vec3Like | undefined;
  if (!u) return;
  u.x = rgb[0];
  u.y = rgb[1];
  u.z = rgb[2];
}

type ThreeModule = typeof import("three");
type ReadyRenderer = { ready?: Promise<void> };

/**
 * Vanta draws its first frame inside its constructor, which makes the browser link the cloud
 * shader synchronously and freezes the page while it does. This hands Vanta a renderer that
 * links the shader in the background first and only starts drawing once it is ready.
 */
function withDeferredFirstFrame(THREE: ThreeModule): ThreeModule {
  class DeferredRenderer extends THREE.WebGLRenderer {
    ready: Promise<void>;
    constructor(params?: ConstructorParameters<typeof THREE.WebGLRenderer>[0]) {
      super(params);
      // skip the per-program info-log queries: each one is a blocking round trip to the GPU process
      this.debug.checkShaderErrors = false;
      const draw = this.render.bind(this);
      let state: "idle" | "compiling" | "ready" = "idle";
      let markReady = () => {};
      this.ready = new Promise<void>((resolve) => {
        markReady = resolve;
      });
      this.render = (scene, camera) => {
        if (state === "ready") {
          draw(scene, camera);
        } else if (state === "idle") {
          state = "compiling";
          this.compileAsync(scene, camera)
            .catch(() => undefined)
            .then(() => {
              state = "ready";
              markReady();
            });
        }
      };
    }
  }
  return { ...THREE, WebGLRenderer: DeferredRenderer };
}

function configureVantaPerformance(
  effect: VantaEffect,
  shouldRender: () => boolean,
  isTransitioning: () => boolean,
) {
  let lastRender = 0;
  // Thay thế isOnScreen() mặc định (gọi getBoundingClientRect mỗi frame gây reflow) bằng cờ nhẹ
  effect.isOnScreen = () => {
    if (!shouldRender()) return false;
    const now = performance.now();
    const interval = isTransitioning() ? 16 : CLOUD_FRAME_MS;
    if (now - lastRender < interval) return false;
    lastRender = now;
    return true;
  };
}

export function VantaCloudsBackground({
  className = "",
  skyColor = 0xa88464,
  cloudColor = 0xdccab6,
  cloudShadowColor = 0x634d39,
  sunColor = 0xdeb98a,
  sunGlareColor = 0xc49868,
  sunlightColor = 0xe6c79c,
  speed = 0.35,
  reducedMotion = false,
  paused = false,
}: VantaCloudsBackgroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const effectRef = useRef<VantaEffect | null>(null);
  const lerpRafRef = useRef(0);
  const transitioningRef = useRef(false);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
    if (!paused) {
      const raf = window.requestAnimationFrame(() => {
        effectRef.current?.resize();
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [paused]);
  const initialColorsRef = useRef({
    skyColor,
    cloudColor,
    cloudShadowColor,
    sunColor,
    sunGlareColor,
    sunlightColor,
  });

  // Khởi tạo Vanta Clouds 1 lần duy nhất, tối ưu độ phân giải + tạm dừng khi cuộn/ẩn tab
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    let visible = true;
    let pageVisible = !document.hidden;
    let scrolling = false;
    let scrollTimer = 0;

    const onScroll = () => {
      scrolling = true;
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrolling = false;
      }, 150);
    };
    const onVisibility = () => {
      pageVisible = !document.hidden;
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        if (visible) {
          effectRef.current?.resize();
        }
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        effectRef.current?.resize();
      }
    });
    ro.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    (async () => {
      try {
        // fetch the code during the splash, but start rendering only once the splash has gone
        const [THREE, vantaMod] = await Promise.all([
          import("three"),
          import("vanta/dist/vanta.clouds.min"),
          waitForSplash(),
        ]);
        // do not start the clouds in the same task that evaluated the three.js chunk
        await yieldToMain();
        if (cancelled || !el) return;

        await gpuTurn(async () => {
          if (cancelled || !el) return;
          const CLOUDS = vantaMod.default;
          const deferredThree = withDeferredFirstFrame(THREE);
          const init = initialColorsRef.current;
          const effect = CLOUDS({
            el,
            THREE: deferredThree,
            mouseControls: !reducedMotion,
            touchControls: !reducedMotion,
            gyroControls: false,
            minHeight: 200,
            minWidth: 200,
            // Tăng scale từ 3 -> 6 giảm 4 lần số pixel raymarch (mây mềm vẫn mịn nhưng giảm ~75% tải GPU)
            scale: 6,
            scaleMobile: 12,
            skyColor: init.skyColor,
            cloudColor: init.cloudColor,
            cloudShadowColor: init.cloudShadowColor,
            sunColor: init.sunColor,
            sunGlareColor: init.sunGlareColor,
            sunlightColor: init.sunlightColor,
            speed: reducedMotion ? 0 : speed,
          });
          configureVantaPerformance(
            effect,
            // also hold the (expensive) cloud frames while another scene is still setting up its shaders
            () => !pausedRef.current && visible && pageVisible && !scrolling && !gpuBusy(),
            () => transitioningRef.current,
          );
          effectRef.current = effect;
          if (el.clientWidth > 0 && el.clientHeight > 0) {
            effect.resize();
          }
          // keep the GPU turn until the shader is linked (bounded, in case nothing asked for a frame)
          const renderer = (effect as { renderer?: ReadyRenderer }).renderer;
          await Promise.race([
            renderer?.ready ?? Promise.resolve(),
            new Promise<void>((resolve) => setTimeout(resolve, 1500)),
          ]);

        });
      } catch (err) {
        console.warn("[vanta-clouds] failed to initialize:", err);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(scrollTimer);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.cancelAnimationFrame(lerpRafRef.current);
      effectRef.current?.destroy();
      effectRef.current = null;
    };
  }, [speed, reducedMotion]);

  // Nội suy mượt màu mây và bầu trời khi đổi sản phẩm trên Hero
  useEffect(() => {
    const targets: Record<ColorKey, number> = {
      skyColor,
      cloudColor,
      cloudShadowColor,
      sunColor,
      sunGlareColor,
      sunlightColor,
    };
    initialColorsRef.current = targets;

    const effect = effectRef.current;
    if (!effect?.uniforms) return;

    const targetRgb = Object.fromEntries(
      COLOR_KEYS.map((k) => [k, hexToLinearRgb(targets[k])]),
    ) as Record<ColorKey, [number, number, number]>;

    window.cancelAnimationFrame(lerpRafRef.current);

    if (reducedMotion) {
      for (const k of COLOR_KEYS) {
        applyUniformRgb(effect, k, targetRgb[k]);
      }
      return;
    }

    const startRgb = {} as Record<ColorKey, [number, number, number]>;
    for (const k of COLOR_KEYS) {
      const u = effect.uniforms[k]?.value as Vec3Like | undefined;
      startRgb[k] = u ? [u.x, u.y, u.z] : targetRgb[k];
    }

    const duration = 650;
    const startTime = performance.now();
    transitioningRef.current = true;

    const step = (now: number) => {
      const current = effectRef.current;
      if (!current?.uniforms) {
        transitioningRef.current = false;
        return;
      }
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      for (const k of COLOR_KEYS) {
        const [sr, sg, sb] = startRgb[k];
        const [tr, tg, tb] = targetRgb[k];
        applyUniformRgb(current, k, [
          sr + (tr - sr) * ease,
          sg + (tg - sg) * ease,
          sb + (tb - sb) * ease,
        ]);
      }
      if (t < 1) {
        lerpRafRef.current = window.requestAnimationFrame(step);
      } else {
        transitioningRef.current = false;
      }
    };

    lerpRafRef.current = window.requestAnimationFrame(step);

    return () => {
      transitioningRef.current = false;
      window.cancelAnimationFrame(lerpRafRef.current);
    };
  }, [
    skyColor,
    cloudColor,
    cloudShadowColor,
    sunColor,
    sunGlareColor,
    sunlightColor,
    reducedMotion,
  ]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 h-full w-full overflow-hidden ${className}`}
    />
  );
}
