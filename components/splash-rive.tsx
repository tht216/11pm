"use client";

import { Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-canvas-lite";

// Self-hosted runtime (copied by `pnpm build:riv`) so the splash never waits on a CDN.
RuntimeLoader.setWasmUrl("/rive/rive.wasm");

const LAYOUT = new Layout({ fit: Fit.Contain });

/**
 * The Rive player for the splash. Kept in its own module so the Rive runtime is loaded
 * on demand (see splash-screen.tsx) instead of being part of the bundle every page hydrates.
 */
export default function SplashRive({
  src,
  stateMachine,
  onLoad,
  onLoadError,
}: {
  src: string;
  stateMachine: string;
  onLoad: () => void;
  onLoadError: () => void;
}) {
  const { RiveComponent } = useRive({
    src,
    stateMachine,
    autoplay: true,
    layout: LAYOUT,
    onLoad,
    onLoadError,
  });
  return <RiveComponent aria-hidden className="h-full w-full" />;
}
