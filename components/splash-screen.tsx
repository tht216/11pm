"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-canvas-lite";
// Colours live in logo-colors.json; `pnpm build` bakes the logo colour into the .riv files.
import colors from "@/logo-colors.json";

// Self-hosted runtime (copied by `pnpm build:riv`) so the splash never waits on a CDN.
RuntimeLoader.setWasmUrl("/rive/rive.wasm");

const STATE_MACHINE = "Splash";

// One entry per logo. `introMs` is the length of the "intro" timeline in the .riv.
// `box` sizes the canvas (it must keep the artboard's aspect ratio). `still` is the
// static logo (recoloured copy written by `pnpm build:riv`) and `stillBox` places it
// where the logo ends up inside that artboard.
const VARIANTS = {
  // Cup logo: artboard is the logo plus 50px padding (615x685).
  v1: {
    src: "/animations/logo-splash.riv",
    introMs: 3200,
    background: colors.v1.background,
    still: "/animations/logo-splash.svg",
    box: "aspect-[615/685] w-[min(78vw,60vh,420px)]",
    stillBox: { left: "8.13%", top: "7.3%", width: "83.74%" },
  },
  // Sitting-cat logo: artboard is the 768x768 reference video frame, played at its
  // original 24 fps (124 frames). White, like the video.
  v2: {
    src: "/animations/logo-v2-splash.riv",
    introMs: 4500,
    background: colors.v2.background,
    still: "/animations/logo-v2-splash.svg",
    box: "aspect-square w-[min(96vw,84vh,640px)]",
    stillBox: { left: "20.9%", top: "20.55%", width: "58.95%" },
  },
} as const;

export type SplashVariant = keyof typeof VARIANTS;
const HOLD_MS = 500; // rest on the finished logo before leaving
const STATIC_MS = 1200; // how long the still logo shows (reduced motion / load error)
const FADE_MS = 500;
const GIVE_UP_MS = 10000; // never block the app longer than this

const LAYOUT = new Layout({ fit: Fit.Contain });
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

type Phase = "playing" | "leaving" | "done";

export function SplashScreen({ variant = "v1" }: { variant?: SplashVariant }) {
  const config = VARIANTS[variant];
  const [phase, setPhase] = useState<Phase>("playing");
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const showStatic = failed || reducedMotion;

  const leave = useCallback(() => setPhase((p) => (p === "playing" ? "leaving" : p)), []);

  const { RiveComponent } = useRive({
    src: config.src,
    stateMachine: STATE_MACHINE,
    autoplay: true,
    layout: LAYOUT,
    onLoad: () => setLoaded(true),
    onLoadError: () => setFailed(true),
  });

  // Leave once the intro has played through (or after a beat on the still logo).
  useEffect(() => {
    if (!showStatic && !loaded) return;
    const id = setTimeout(leave, showStatic ? STATIC_MS : config.introMs + HOLD_MS);
    return () => clearTimeout(id);
  }, [showStatic, loaded, leave, config.introMs]);

  // Safety net: a slow or stuck load must not hold the app hostage.
  useEffect(() => {
    const id = setTimeout(leave, GIVE_UP_MS);
    return () => clearTimeout(id);
  }, [leave]);

  // Unmount after the fade, even if transitionend never fires.
  useEffect(() => {
    if (phase !== "leaving") return;
    const id = setTimeout(() => setPhase("done"), FADE_MS + 100);
    return () => clearTimeout(id);
  }, [phase]);

  // Tell heavy page content (the hero) that the screen is free: it waits for this event
  // so shader compilation and WebGL work never compete with the intro animation.
  useEffect(() => {
    if (phase !== "done") return;
    document.documentElement.dataset.splash = "done";
    window.dispatchEvent(new Event("splash:done"));
  }, [phase]);

  // Keep the page behind from scrolling while the splash is up.
  const previousOverflow = useRef("");
  useEffect(() => {
    if (phase === "done") return;
    const root = document.documentElement;
    previousOverflow.current = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previousOverflow.current;
    };
  }, [phase]);

  if (phase === "done") return null;
  const leaving = phase === "leaving";

  return (
    <div
      role="status"
      aria-label="Loading 11PM"
      className="splash-screen fixed inset-0 z-[100] flex items-center justify-center transition-opacity ease-out"
      style={{
        backgroundColor: config.background,
        opacity: leaving ? 0 : 1,
        transitionDuration: `${FADE_MS}ms`,
        pointerEvents: leaving ? "none" : undefined,
      }}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && leaving) setPhase("done");
      }}
    >
      <div className={`relative ${config.box}`}>
        {showStatic ? (
          // eslint-disable-next-line @next/next/no-img-element -- tiny local SVG, no optimisation needed
          <img src={config.still} alt="" className="absolute h-auto" style={config.stillBox} />
        ) : (
          <RiveComponent aria-hidden className="h-full w-full" />
        )}
      </div>
    </div>
  );
}
