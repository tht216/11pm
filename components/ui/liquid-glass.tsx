"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
} from "react";
import { gpuBusy } from "@/lib/splash";
import { cn } from "@/lib/utils";

export type LiquidGlassProps = HTMLAttributes<HTMLDivElement> & {
  contentClassName?: string;
  /** Corner radius in px. Default 999 (pill). */
  radius?: number;
  /** Rim band that bends light, in px. */
  bevelDepth?: number;
  /** Displacement strength in px. */
  scale?: number;
  /** Chromatic aberration spread in px. */
  aberration?: number;
  /** Extra blur after refraction, in px. */
  frost?: number;
  /** White body tint 0–1. */
  tint?: number;
};

/**
 * Liquid glass surface. A Snell's-law displacement map bends whatever sits
 * behind the element through an SVG filter used as `backdrop-filter`.
 * Chromium refracts; Safari, Firefox and reduced-transparency fall back to
 * frosted glass.
 */
export function LiquidGlass({
  children,
  className,
  contentClassName,
  radius = 999,
  bevelDepth = 14,
  scale = 48,
  aberration = 4,
  frost = 3.5,
  tint = 0.12,
  style,
  ...rest
}: LiquidGlassProps) {
  const reactId = useId().replace(/:/g, "");
  const rootRef = useRef<HTMLDivElement>(null);
  // Releases the cached map behind the filter currently on screen
  const releaseRef = useRef<(() => void) | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [filter, setFilter] = useState<{ id: string; svg: string } | null>(
    null,
  );
  const [mode, setMode] = useState<"pending" | "simple" | "opaque">("pending");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (prefersReducedTransparency()) setMode("opaque");
    else if (isSafariLike() || !supportsUrlBackdropFilter()) setMode("simple");
  }, []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || mode !== "pending") return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      // Border box, so the map matches the backdrop-filter layer.
      const box = entry.borderBoxSize?.[0];
      const width = box?.inlineSize ?? entry.contentRect.width;
      const height = box?.blockSize ?? entry.contentRect.height;
      setSize({
        w: Math.max(1, Math.round(width)),
        h: Math.max(1, Math.round(height)),
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  useEffect(() => {
    if (mode !== "pending" || size.w <= 1 || size.h <= 1) return;
    let cancelled = false;
    // Held until the map is handed to the filter on screen (or this run is abandoned)
    let pendingRelease: (() => void) | null = null;

    // The map is a per-pixel loop: build it when the main thread is idle, never during
    // hydration or in the middle of a resize. A new size cancels the pending build.
    const cancelIdle = whenIdle(() => {
      if (cancelled) return;
      const acquired = acquireDisplacementMap({
        width: size.w,
        height: size.h,
        radius: Math.min(radius, size.w / 2, size.h / 2),
        bevelDepth: Math.min(bevelDepth, Math.min(size.w, size.h) / 2),
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      });
      pendingRelease = acquired.release;

      (async () => {
        const mapUrl = await acquired.url;
        // Decode the map before the filter attaches.
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = img.onerror = () => resolve();
          img.src = mapUrl;
        });
        if (cancelled) return;
        releaseRef.current?.();
        releaseRef.current = pendingRelease;
        pendingRelease = null;

        // Fresh id each rebuild, because browsers cache filter output by id.
        const id = `lg-${reactId}-${size.w}x${size.h}-${Date.now().toString(36)}`;
        setFilter({
          id,
          svg: buildFilterSvg({
            id,
            mapUrl,
            width: size.w,
            height: size.h,
            scale,
            aberration,
            frost,
          }),
        });
      })().catch(() => {
        // keep the frosted fallback
      });
    });

    return () => {
      cancelled = true;
      cancelIdle();
      pendingRelease?.();
      pendingRelease = null;
    };
  }, [mode, size.w, size.h, radius, bevelDepth, scale, aberration, frost, reactId]);

  useEffect(
    () => () => {
      releaseRef.current?.();
      releaseRef.current = null;
    },
    [],
  );

  const backdrop =
    mode === "opaque"
      ? "none"
      : mode === "simple"
        ? "blur(20px) saturate(1.4)"
        : filter
          ? `url(#${filter.id}) blur(3px) saturate(1.75) brightness(1.03)`
          : "blur(10px) saturate(1.6) brightness(1.04)";

  return (
    <div
      ref={rootRef}
      data-refract={mode === "pending" && filter ? "true" : "false"}
      className={cn(
        "relative overflow-hidden",
        mode === "simple" && "bg-white/70 dark:bg-neutral-900/60",
        mode === "opaque" && "bg-white dark:bg-neutral-900",
        className,
      )}
      style={{
        borderRadius: radius,
        backgroundColor:
          mode === "pending" ? `rgb(255 255 255 / ${tint})` : undefined,
        backdropFilter: backdrop,
        WebkitBackdropFilter: backdrop,
        ...style,
      } as CSSProperties}
      {...rest}
    >
      {filter ? (
        <span
          key={filter.id}
          aria-hidden
          className="pointer-events-none absolute size-0 overflow-hidden"
          dangerouslySetInnerHTML={{ __html: filter.svg }}
        />
      ) : null}
      {contentClassName ? (
        <div className={contentClassName}>{children}</div>
      ) : (
        children
      )}
    </div>
  );
}

function supportsUrlBackdropFilter() {
  if (typeof CSS === "undefined" || !CSS.supports) return false;
  return (
    CSS.supports("backdrop-filter", "url(#x)") ||
    CSS.supports("-webkit-backdrop-filter", "url(#x)")
  );
}

function prefersReducedTransparency() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
}

function isSafariLike() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua);
}

/* ---------------------------------------------------------------------------
 * Displacement map
 * R = horizontal bend, G = vertical bend, B = rim specular, A = shape mask.
 * Neutral grey (128) means zero displacement.
 * ------------------------------------------------------------------------- */

type DisplacementOptions = {
  width: number;
  height: number;
  radius: number;
  bevelDepth: number;
  gain?: number;
  light?: { x: number; y: number };
  dpr?: number;
};

/** Signed distance to a rounded box centred at the origin. <0 inside. */
function sdRoundedBox(
  px: number,
  py: number,
  halfW: number,
  halfH: number,
  r: number,
) {
  const qx = Math.abs(px) - halfW + r;
  const qy = Math.abs(py) - halfH + r;
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  // plain sqrt: Math.hypot is an order of magnitude slower and this runs per pixel
  const outside = Math.sqrt(ox * ox + oy * oy);
  const inside = Math.min(Math.max(qx, qy), 0);
  return inside + outside - r;
}

/** Squircle-dome slope → Snell's-law bend. `x` = 0 at the rim, 1 at centre. */
function bendFromDepth(x: number) {
  const u = 1 - Math.min(1, Math.max(0, x));
  const denom = (1 - u ** 4) ** 0.75;
  if (denom < 1e-6) return 0;
  const thetaI = Math.atan(Math.min(u ** 3 / denom, 8));
  const sinT = Math.sin(thetaI) / 1.5;
  if (sinT >= 1) return Math.sin(thetaI);
  return Math.sin(thetaI - Math.asin(sinT));
}

/** φ(d) = ∫ bend along the distance from the rim. */
function buildPhiTable(bevelPx: number) {
  const n = Math.max(1, Math.ceil(bevelPx));
  const phi = new Float32Array(n + 1);
  for (let d = 1; d <= n; d++) phi[d] = phi[d - 1] + bendFromDepth(d / n);
  return phi;
}

function samplePhi(phi: Float32Array, depth: number) {
  const max = phi.length - 1;
  if (depth <= 0) return phi[0];
  if (depth >= max) return phi[max];
  const i = Math.floor(depth);
  const f = depth - i;
  return phi[i] * (1 - f) + phi[i + 1] * f;
}

function computeDisplacementData(opts: DisplacementOptions) {
  const dpr = opts.dpr ?? 1;
  const gain = opts.gain ?? 1.35;
  const light = opts.light ?? { x: -0.55, y: -0.85 };
  const lightLen = Math.hypot(light.x, light.y) || 1;
  const lx = light.x / lightLen;
  const ly = light.y / lightLen;

  const W = Math.max(1, Math.round(opts.width * dpr));
  const H = Math.max(1, Math.round(opts.height * dpr));
  const halfW = W / 2;
  const halfH = H / 2;
  const r = Math.min(opts.radius * dpr, halfW, halfH);
  const bevel = Math.max(1, opts.bevelDepth * dpr);
  const phi = buildPhiTable(bevel);

  // Height field over the shape, then displace along its gradient.
  const field = new Float32Array(W * H);
  const dist = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const py = y - halfH + 0.5;
    for (let x = 0; x < W; x++) {
      const d = sdRoundedBox(x - halfW + 0.5, py, halfW, halfH, r);
      dist[y * W + x] = d;
      field[y * W + x] = d > 0 ? 0 : samplePhi(phi, Math.min(bevel, -d));
    }
  }

  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const py = y - halfH + 0.5;
    for (let x = 0; x < W; x++) {
      const px = x - halfW + 0.5;
      const i = (y * W + x) << 2;
      const d = dist[y * W + x];

      if (d > 0) {
        data[i] = data[i + 1] = data[i + 2] = 128;
        data[i + 3] = 0;
        continue;
      }

      // Flat interior: the height field is constant here, so there is nothing to bend or light.
      if (d < -bevel - 2) {
        data[i] = data[i + 1] = 128;
        data[i + 3] = 255;
        continue;
      }

      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(W - 1, x + 1);
      const y0 = Math.max(0, y - 1);
      const y1 = Math.min(H - 1, y + 1);
      const dPhiX = (field[y * W + x1] - field[y * W + x0]) / (x1 - x0 || 1);
      const dPhiY = (field[y1 * W + x] - field[y0 * W + x]) / (y1 - y0 || 1);

      // Cap so the rim compresses but never folds over itself.
      const dx = Math.max(-1, Math.min(1, dPhiX * gain));
      const dy = Math.max(-1, Math.min(1, dPhiY * gain));

      let specular = 0;
      if (d >= -bevel) {
        const gx =
          sdRoundedBox(px + 1, py, halfW, halfH, r) -
          sdRoundedBox(px - 1, py, halfW, halfH, r);
        const gy =
          sdRoundedBox(px, py + 1, halfW, halfH, r) -
          sdRoundedBox(px, py - 1, halfW, halfH, r);
        const len = Math.sqrt(gx * gx + gy * gy) || 1;
        const dot = (gx / len) * lx + (gy / len) * ly;
        const rim = 1 - Math.min(1, -d / bevel);
        specular = (Math.max(0, dot) + Math.max(0, -dot) * 0.35) * rim;
      }

      data[i] = 128 + dx * 127;
      data[i + 1] = 128 + dy * 127;
      data[i + 2] = Math.round(specular * 255);
      data[i + 3] = 255;
    }
  }

  return { data, width: W, height: H };
}

/** PNG blob URL for feImage (WebKit rejects data: URIs inside feImage). */
async function generateDisplacementBlobUrl(opts: DisplacementOptions) {
  const { data, width, height } = computeDisplacementData(opts);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // CPU-backed canvas: a GPU-backed one makes putImageData/toBlob wait on the GPU process
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2d context unavailable");
  ctx.putImageData(new ImageData(data, width, height), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Failed to encode displacement map");
  return URL.createObjectURL(blob);
}

/* ---------------------------------------------------------------------------
 * Shared map cache
 * Surfaces with the same geometry (the two top-bar pills, repeated cards, a
 * surface that returns to a previous size) reuse one map instead of each
 * recomputing it. Maps are reference counted; a few unused ones are kept warm.
 * ------------------------------------------------------------------------- */

type MapEntry = { url: Promise<string>; refs: number };
const mapCache = new Map<string, MapEntry>();
const MAX_UNUSED_MAPS = 12;

function acquireDisplacementMap(opts: DisplacementOptions) {
  const key = [opts.width, opts.height, opts.radius, opts.bevelDepth, opts.dpr ?? 1].join(":");
  let entry = mapCache.get(key);
  if (entry) {
    // re-insert so the entry counts as most recently used
    mapCache.delete(key);
  } else {
    const created: MapEntry = { url: generateDisplacementBlobUrl(opts), refs: 0 };
    created.url.catch(() => {
      if (mapCache.get(key) === created) mapCache.delete(key);
    });
    entry = created;
  }
  mapCache.set(key, entry);
  entry.refs++;
  const held = entry;

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    held.refs--;
    let unused = 0;
    for (const e of mapCache.values()) if (e.refs <= 0) unused++;
    for (const [k, e] of mapCache) {
      if (unused <= MAX_UNUSED_MAPS) break;
      if (e.refs > 0) continue;
      mapCache.delete(k);
      unused--;
      e.url.then((u) => URL.revokeObjectURL(u)).catch(() => {});
    }
  };
  return { url: held.url, release };
}

/** Runs `cb` when the main thread is idle (bounded wait). Returns a cancel function. */
function whenIdle(cb: () => void) {
  let cancelCurrent = () => {};
  let waited = 0;
  const schedule = () => {
    const run = () => {
      // While a WebGL scene is setting up, canvas work queues behind it: wait (bounded) for it to finish
      if (gpuBusy() && waited < 8000) {
        waited += 200;
        const id = window.setTimeout(schedule, 200);
        cancelCurrent = () => window.clearTimeout(id);
        return;
      }
      cb();
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 800 });
      cancelCurrent = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(run, 120);
      cancelCurrent = () => window.clearTimeout(id);
    }
  };
  schedule();
  return () => cancelCurrent();
}

/* ---------------------------------------------------------------------------
 * SVG filter
 * ------------------------------------------------------------------------- */

type FilterOptions = {
  id: string;
  mapUrl: string;
  width: number;
  height: number;
  scale: number;
  aberration: number;
  frost: number;
};

function buildFilterSvg({
  id,
  mapUrl,
  width,
  height,
  scale,
  aberration,
  frost,
}: FilterOptions) {
  const pad = Math.ceil(scale + aberration + 4);
  const px = (pad / Math.max(1, width)) * 100;
  const py = (pad / Math.max(1, height)) * 100;
  const region = `x="-${px.toFixed(3)}%" y="-${py.toFixed(3)}%" width="${(100 + 2 * px).toFixed(3)}%" height="${(100 + 2 * py).toFixed(3)}%"`;

  // Pixel-sized map matched to the lens; % units wash out the rim bend.
  const map = `<feImage href="${mapUrl}" xlink:href="${mapUrl}" x="0" y="0" width="${width}" height="${height}" result="map" preserveAspectRatio="none"/>`;
  const displace = (s: number, result: string) =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${s}" xChannelSelector="R" yChannelSelector="G" result="${result}"/>`;

  // One pass without aberration, so no screen-blend seams.
  const body =
    aberration <= 0
      ? `${displace(scale, "rgb")}`
      : `${displace(scale + aberration, "dispR")}
  <feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red"/>
  ${displace(scale, "dispG")}
  <feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green"/>
  ${displace(Math.max(0, scale - aberration), "dispB")}
  <feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue"/>
  <feBlend in="red" in2="green" mode="screen" result="rg"/>
  <feBlend in="rg" in2="blue" mode="screen" result="rgb"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="0" height="0" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><filter id="${id}" color-interpolation-filters="sRGB" ${region}>
  ${map}
  ${body}
  <feGaussianBlur in="rgb" stdDeviation="${frost}"/>
</filter></svg>`;
}
