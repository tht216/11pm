"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { useI18n } from "@/components/i18n-context";
// Colours live in logo-colors.json; `pnpm build` bakes the logo colour into the .riv files.
import colors from "@/logo-colors.json";

// The Rive runtime is only fetched when the animation is actually going to play.
const SplashRive = dynamic(() => import("./splash-rive"), { ssr: false });

const STATE_MACHINE = "Splash";
const SPLASH_SEEN_KEY = "11pm-splash-seen";

// One entry per logo. `introMs` is the length of the "intro" timeline in the .riv.
// `box` sizes the canvas (it must keep the artboard's aspect ratio). `still` is the
// static logo (recoloured copy written by `pnpm build:riv`) and `stillBox` places it
// where the logo ends up inside that artboard.
const VARIANTS = {
  // Cup logo: artboard is the logo plus 50px padding (615x685).
  v1: {
    src: "/animations/logo-splash.riv",
    introMs: 2400,
    background: colors.v1.background,
    still: "/animations/logo-splash.svg",
    box: "aspect-[615/685] w-[min(78vw,60vh,420px)]",
    stillBox: { left: "8.13%", top: "7.3%", width: "83.74%" },
  },
  // Sitting-cat logo: artboard is the 768x768 reference video frame, played at its
  // original 24 fps (124 frames). White, like the video.
  v2: {
    src: "/animations/logo-v2-splash.riv",
    introMs: 2800,
    background: colors.v2.background,
    still: "/animations/logo-v2-splash.svg",
    box: "aspect-square w-[min(96vw,84vh,640px)]",
    stillBox: { left: "20.9%", top: "20.55%", width: "58.95%" },
  },
} as const;

export type SplashVariant = keyof typeof VARIANTS;
const HOLD_MS = 200; // rest briefly on the finished logo before leaving
const STATIC_MS = 800; // how long the still logo shows (reduced motion / load error)
const LITE_MS = 450; // phones: the still logo has been on screen since first paint, so leave quickly
const FADE_MS = 380;
const GIVE_UP_MS = 5500; // never block the app longer than this

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// Phones and tablets get the still logo instead of the Rive intro: the animation needs ~1.3 MB
// (runtime + wasm + .riv) and on a mobile connection it usually arrives after the splash has
// already given up. Set to "not all" to play the animation everywhere again.
const LITE_SPLASH = "(max-width: 767px), (pointer: coarse)";

function subscribeLite(onChange: () => void) {
  const query = window.matchMedia(LITE_SPLASH);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

type Phase = "playing" | "leaving" | "done";

export function SplashScreen({ variant = "v1" }: { variant?: SplashVariant }) {
  const { t } = useI18n();
  const config = VARIANTS[variant];
  const [phase, setPhase] = useState<Phase>("playing");
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // Set once we know this is a first visit, so repeat visits and deep links never download Rive
  const [armed, setArmed] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const lite = useSyncExternalStore(
    subscribeLite,
    () => window.matchMedia(LITE_SPLASH).matches,
    () => false,
  );
  const showStatic = failed || reducedMotion || lite;

  const leave = useCallback(() => {
    try {
      window.sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    setPhase((p) => (p === "playing" ? "leaving" : p));
  }, []);

  // Skip immediately on repeat visits in the same session or when deep-linking directly to /order or /contact
  useEffect(() => {
    try {
      const seen = window.sessionStorage.getItem(SPLASH_SEEN_KEY) === "1";
      const isDeepLink = window.location.pathname !== "/";
      if (seen || isDeepLink) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPhase("done");
        return;
      }
      window.sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    if (!window.matchMedia(LITE_SPLASH).matches) setArmed(true);
  }, []);

  // Allow keyboard Escape / Enter / Space to dismiss the splash immediately
  useEffect(() => {
    if (phase !== "playing") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        leave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, leave]);

  const onRiveLoad = useCallback(() => setLoaded(true), []);
  const onRiveError = useCallback(() => setFailed(true), []);

  // Leave once the intro has played through (or after a beat on the still logo).
  useEffect(() => {
    if (phase !== "playing") return;
    if (!showStatic && !loaded) return;
    const id = setTimeout(leave, lite ? LITE_MS : showStatic ? STATIC_MS : config.introMs + HOLD_MS);
    return () => clearTimeout(id);
  }, [phase, showStatic, lite, loaded, leave, config.introMs]);

  // Safety net: a slow or stuck load must not hold the app hostage.
  useEffect(() => {
    if (phase !== "playing") return;
    const id = setTimeout(leave, GIVE_UP_MS);
    return () => clearTimeout(id);
  }, [phase, leave]);

  // Unmount after the fade, even if transitionend never fires.
  useEffect(() => {
    if (phase !== "leaving") return;
    const id = setTimeout(() => setPhase("done"), FADE_MS + 100);
    return () => clearTimeout(id);
  }, [phase]);

  // Tell heavy page content (the hero) that the screen is free as soon as we start leaving or are done.
  // With the still logo there is no animation to stutter, so the hero starts loading straight away.
  useEffect(() => {
    if (phase === "playing" && !lite) return;
    document.documentElement.dataset.splash = "done";
    window.dispatchEvent(new Event("splash:done"));
  }, [phase, lite]);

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
      aria-label={t.splash.loadingAria}
      onClick={leave}
      className="splash-screen fixed inset-0 z-[100] flex cursor-pointer items-center justify-center transition-opacity ease-out"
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
          <>
            {/* Server-rendered still for phones, shown by CSS alone so the logo paints before any JS runs */}
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny local SVG, no optimisation needed */}
            <img
              src={config.still}
              alt=""
              className="absolute hidden h-auto max-md:block pointer-coarse:block"
              style={config.stillBox}
            />
            {armed ? (
              <SplashRive
                src={config.src}
                stateMachine={STATE_MACHINE}
                onLoad={onRiveLoad}
                onLoadError={onRiveError}
              />
            ) : null}
          </>
        )}
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          leave();
        }}
        className="absolute right-6 bottom-6 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-black/30 px-5 text-xs font-semibold tracking-wide text-white backdrop-blur-md transition hover:bg-black/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a]"
      >
        {t.splash.skip}
      </button>
    </div>
  );
}
