"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  HemisphereLight,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Quaternion,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { HeroLiquidStyle } from "@/components/hero/hero-products";
import { buildLabelTextures } from "@/components/hero/label-texture";
import { FULLSCREEN_VERT } from "@/components/hero/shaders";

const BOTTLE_CENTER_Y = 0.081;
const SUN_DIR = new Vector3(-0.139, 0.075, -0.987).normalize();
const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);

// Cache cả GLB buffer lẫn label texture ở cấp module để mở lại popup tức thì không tạo lại canvas/SVG
let cachedGlbPromise: Promise<ArrayBuffer> | null = null;
let cachedLabelPromise: Promise<{ map: CanvasTexture; bump: CanvasTexture }> | null = null;

function fetchBottleGlb(): Promise<ArrayBuffer> {
  if (!cachedGlbPromise) {
    cachedGlbPromise = fetch("/models/bottle.glb").then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    });
  }
  return cachedGlbPromise;
}

function getCachedLabelTextures(): Promise<{ map: CanvasTexture; bump: CanvasTexture }> {
  if (!cachedLabelPromise) {
    const fontVar =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--font-sans-brand")
        .trim() || "sans-serif";
    cachedLabelPromise = buildLabelTextures(fontVar, "/brand/logo-cup.svg");
  }
  return cachedLabelPromise;
}

/** Preload nhẹ tài nguyên chai 3D cho popup mobile ở nền khi vào trang Order */
export function preloadMobileBottleAssets() {
  if (typeof window === "undefined") return;
  void fetchBottleGlb().catch(() => undefined);
  void getCachedLabelTextures().catch(() => undefined);
}

// Shader nền lụa lỏng (domain-warped liquid marble + ánh sáng studio mềm)
const FLUID_BG_FRAG = /* glsl */ `
uniform float uTime;
uniform float uAspect;
uniform vec3 uBaseCol;
uniform vec3 uGlowCol;
uniform vec3 uSheenCol;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.1;
  float t = uTime * 0.22;

  vec2 q = vec2(
    sin(p.y * 1.9 + t * 1.1) + cos(p.x * 1.5 - t * 0.8),
    cos(p.x * 2.0 - t * 0.9) + sin(p.y * 1.4 + t * 1.2)
  );
  vec2 r = vec2(
    sin(p.x * 2.4 + q.y * 1.35 + t * 0.7),
    cos(p.y * 2.2 - q.x * 1.35 - t * 0.65)
  );

  float swirl = sin(p.x * 1.6 + r.x * 1.7 + p.y * 1.2 - t * 0.6) * 0.5 + 0.5;
  float ribbon = pow(smoothstep(0.18, 0.92, sin(length(p + r * 0.55) * 3.1 - t * 1.2) * 0.5 + 0.5), 1.6);
  float silk = clamp(swirl * 0.58 + ribbon * 0.48, 0.0, 1.0);

  float baseLuma = dot(uBaseCol, vec3(0.2126, 0.7152, 0.0722));
  float brightDamp = mix(1.0, 0.56, smoothstep(0.32, 0.72, baseLuma));
  vec3 baseNorm = uBaseCol * brightDamp;
  vec3 glowNorm = uGlowCol * mix(1.0, 0.66, smoothstep(0.38, 0.78, dot(uGlowCol, vec3(0.2126, 0.7152, 0.0722))));
  vec3 sheenNorm = uSheenCol * mix(1.0, 0.76, smoothstep(0.50, 0.88, dot(uSheenCol, vec3(0.2126, 0.7152, 0.0722))));

  vec3 deep = baseNorm * 0.56;
  vec3 mid = mix(baseNorm, glowNorm, 0.52);
  vec3 col = mix(deep, mid, smoothstep(0.08, 0.68, silk));
  col = mix(col, sheenNorm * 0.94, smoothstep(0.56, 0.98, silk) * 0.72);

  vec2 lightPos = vec2(0.0, 0.16);
  float halo = exp(-dot(p - lightPos, p - lightPos) * 1.45);
  col += sheenNorm * halo * 0.18;

  float b1 = exp(-dot(p - vec2(-0.42 + sin(t) * 0.08, 0.42 + cos(t * 0.8) * 0.06), p - vec2(-0.42 + sin(t) * 0.08, 0.42 + cos(t * 0.8) * 0.06)) * 6.5);
  float b2 = exp(-dot(p - vec2(0.46 + cos(t * 0.9) * 0.07, 0.28 + sin(t * 0.7) * 0.06), p - vec2(0.46 + cos(t * 0.9) * 0.07, 0.28 + sin(t * 0.7) * 0.06)) * 5.2);
  col += sheenNorm * (b1 * 0.12 + b2 * 0.10);

  float bottomShade = smoothstep(0.42, 0.0, vUv.y);
  col = mix(col, deep * 0.82, bottomShade * 0.42);

  float grain = (hash21(vUv * 800.0 + uTime) - 0.5) * (3.0 / 255.0);
  col = clamp(col + grain, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function createFullscreenTri(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  return g;
}

interface OrderMarbleBackdropProps {
  liquid: HeroLiquidStyle;
}

/**
 * Render lớp nền lụa lỏng GLSL cho thẻ phải trang Order (desktop).
 */
export function OrderMarbleBackdrop({ liquid }: OrderMarbleBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liquidTargetRef = useRef({
    color: new Color(liquid.color),
    sheen: new Color(liquid.sheenColor),
    glow: new Color(liquid.glow),
  });

  useEffect(() => {
    liquidTargetRef.current.color.set(liquid.color);
    liquidTargetRef.current.sheen.set(liquid.sheenColor);
    liquidTargetRef.current.glow.set(liquid.glow);
  }, [liquid]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = SRGBColorSpace;
    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const bgMat = new ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: FLUID_BG_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uBaseCol: { value: liquidTargetRef.current.color.clone() },
        uGlowCol: { value: liquidTargetRef.current.glow.clone() },
        uSheenCol: { value: liquidTargetRef.current.sheen.clone() },
      },
      depthTest: false,
      depthWrite: false,
    });
    const geom = createFullscreenTri();
    const mesh = new Mesh(geom, bgMat);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = Math.max(1, parent.clientWidth);
      const h = Math.max(1, parent.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(w, h, false);
      bgMat.uniforms.uAspect.value = w / h;
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const startTime = performance.now();
    const tick = (now: number) => {
      raf = window.requestAnimationFrame(tick);
      if (document.hidden) return;
      const t = (now - startTime) / 1000;
      const target = liquidTargetRef.current;
      bgMat.uniforms.uTime.value = t;
      (bgMat.uniforms.uBaseCol.value as Color).lerp(target.color, 0.08);
      (bgMat.uniforms.uGlowCol.value as Color).lerp(target.glow, 0.08);
      (bgMat.uniforms.uSheenCol.value as Color).lerp(target.sheen, 0.08);
      renderer.render(scene, camera);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      geom.dispose();
      bgMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="h-full w-full select-none"
    />
  );
}

interface OrderBottleModal3DProps {
  liquid: HeroLiquidStyle;
  ariaLabel: string;
}

/**
 * Sân khấu 3D khép kín trong popup mobile:
 * - Hiển thị tức thì nền gradient đồng màu để hiệu ứng lò xo mở modal đạt trọn 60fps không bị khựng.
 * - Khởi tạo WebGL sau khi spring mở xong (~180ms) và fade-in chai 3D mượt mà ngay khung đầu tiên.
 */
export function OrderBottleModal3D({ liquid, ariaLabel }: OrderBottleModal3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const liquidTargetRef = useRef({
    color: new Color(liquid.color),
    sheen: new Color(liquid.sheenColor),
    glow: new Color(liquid.glow),
    roughness: liquid.roughness,
    opacity: liquid.opacity,
  });

  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const interactionRef = useRef({
    dragging: false,
    userQuat: new Quaternion(),
    userQuatTarget: new Quaternion(),
    spinVel: new Vector2(),
  });

  useEffect(() => {
    liquidTargetRef.current.color.set(liquid.color);
    liquidTargetRef.current.sheen.set(liquid.sheenColor);
    liquidTargetRef.current.glow.set(liquid.glow);
    liquidTargetRef.current.roughness = liquid.roughness;
    liquidTargetRef.current.opacity = liquid.opacity;
  }, [liquid]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let raf = 0;
    let ro: ResizeObserver | null = null;
    let cleanupScene: (() => void) | null = null;

    // Nhường khung đầu tiên cho animation mở popup rồi khởi tạo WebGL ngay ở frame kế tiếp để không nháy trống
    let bootRaf2 = 0;
    const bootRaf1 = window.requestAnimationFrame(() => {
      bootRaf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;

      let renderer: WebGLRenderer;
      try {
        renderer = new WebGLRenderer({
          canvas,
          antialias: false,
          alpha: true,
          powerPreference: "high-performance",
        });
      } catch {
        return;
      }

      renderer.outputColorSpace = SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);

      const bottleScene = new Scene();
      const camera = new PerspectiveCamera(32, 1, 0.05, 20);
      camera.position.set(0.04, 0.012, 0.39);
      camera.lookAt(0, 0, 0);

      // Ánh sáng studio 3 điểm nhẹ (không cần PMREMGenerator để mở popup tức thì không lag)
      const sunLight = new DirectionalLight(0xffe6c7, 2.9);
      sunLight.position.copy(SUN_DIR).multiplyScalar(3);
      bottleScene.add(sunLight);
      const fillLight = new DirectionalLight(0xfff4e1, 1.85);
      fillLight.position.set(1.1, 0.9, 1.5);
      bottleScene.add(fillLight);
      const rimLight = new DirectionalLight(0xf7c991, 1.35);
      rimLight.position.set(-1.1, 0.5, -0.8);
      bottleScene.add(rimLight);
      const hemiLight = new HemisphereLight(0xfff4e1, 0x3b2a1c, 1.15);
      bottleScene.add(hemiLight);

      const bottleGroup = new Group();
      bottleScene.add(bottleGroup);

      let liquidMat: MeshPhysicalMaterial | null = null;

      const resize = () => {
        const parent = canvas.parentElement;
        if (!parent) return;
        const w = Math.max(1, parent.clientWidth);
        const h = Math.max(1, parent.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      ro = new ResizeObserver(resize);
      if (canvas.parentElement) ro.observe(canvas.parentElement);

      const floatEuler = new Euler();
      const floatQuat = new Quaternion();
      const dragQuatX = new Quaternion();
      const dragQuatY = new Quaternion();
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const startTime = performance.now();

      const tick = (now: number) => {
        raf = window.requestAnimationFrame(tick);
        if (document.hidden) return;
        const t = (now - startTime) / 1000;
        const target = liquidTargetRef.current;

        if (liquidMat) {
          liquidMat.color.lerp(target.color, 0.14);
          liquidMat.sheenColor.lerp(target.sheen, 0.14);
          liquidMat.roughness += (Math.max(0.14, target.roughness * 0.85) - liquidMat.roughness) * 0.14;
          liquidMat.opacity += (target.opacity - liquidMat.opacity) * 0.14;
        }

        const inter = interactionRef.current;
        if (!inter.dragging && inter.spinVel.lengthSq() > 1e-7) {
          dragQuatY.setFromAxisAngle(AXIS_Y, inter.spinVel.x);
          dragQuatX.setFromAxisAngle(AXIS_X, inter.spinVel.y);
          inter.userQuatTarget.premultiply(dragQuatY).premultiply(dragQuatX).normalize();
          inter.spinVel.multiplyScalar(0.92);
        }
        inter.userQuat.slerp(inter.userQuatTarget, 0.2);

        const motion = reducedMotion ? 0 : 1;
        bottleGroup.position.y = motion * 0.004 * Math.sin(t * 1.4);
        floatEuler.set(
          motion * 0.03 * Math.sin(t * 0.9),
          0.16 + motion * 0.22 * Math.sin(t * 0.6),
          motion * 0.03 * Math.sin(t * 1.1),
        );
        floatQuat.setFromEuler(floatEuler);
        bottleGroup.quaternion.copy(inter.userQuat).multiply(floatQuat);

        renderer.render(bottleScene, camera);
      };

      (async () => {
        try {
          const [buffer, labels] = await Promise.all([
            fetchBottleGlb(),
            getCachedLabelTextures(),
          ]);
          if (cancelled) return;
          const loader = new GLTFLoader();
          const gltf = await loader.parseAsync(buffer.slice(0), "/models/");
          if (cancelled) return;

          const glass = new MeshPhysicalMaterial({
            color: new Color(0xfaf6f0),
            roughness: 0.05,
            metalness: 0,
            ior: 1.5,
            transparent: true,
            opacity: 0.22,
            specularIntensity: 1,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            depthWrite: false,
          });
          const tLiq = liquidTargetRef.current;
          liquidMat = new MeshPhysicalMaterial({
            color: tLiq.color.clone(),
            roughness: Math.max(0.14, tLiq.roughness * 0.85),
            metalness: 0,
            transparent: true,
            opacity: tLiq.opacity,
            side: DoubleSide,
            clearcoat: 0.5,
            clearcoatRoughness: 0.2,
            sheen: 0.28,
            sheenColor: tLiq.sheen.clone(),
            sheenRoughness: 0.55,
          });
          const cap = new MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.48, metalness: 0 });
          const band = new MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.4, metalness: 0 });
          const label = new MeshStandardMaterial({
            map: labels.map,
            bumpMap: labels.bump,
            bumpScale: 0.00012,
            roughness: 0.92,
            metalness: 0,
            alphaTest: 0.5,
            side: DoubleSide,
          });

          const materials: Record<string, MeshStandardMaterial> = {
            Glass: glass,
            Liquid: liquidMat,
            Cap: cap,
            Band: band,
            Label: label,
          };
          gltf.scene.traverse((obj) => {
            if ((obj as Mesh).isMesh) {
              const mesh = obj as Mesh;
              const mat = materials[mesh.name];
              if (mat) mesh.material = mat;
              if (mesh.name === "Glass") mesh.renderOrder = 10;
            }
          });
          gltf.scene.position.y = -BOTTLE_CENTER_Y;
          bottleGroup.add(gltf.scene);

          // Vẽ 1 khung hình đầu tiên rồi fade-in canvas mượt mà
          renderer.render(bottleScene, camera);
          if (!cancelled) {
            setReady(true);
            raf = window.requestAnimationFrame(tick);
          }
        } catch {
          // Giữ nền gradient ấm nếu thiết bị không hỗ trợ WebGL
        }
      })();

      cleanupScene = () => {
        window.cancelAnimationFrame(raf);
        ro?.disconnect();
        bottleScene.traverse((obj) => {
          if ((obj as Mesh).isMesh) {
            const m = obj as Mesh;
            m.geometry.dispose();
            if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
            else m.material.dispose();
          }
        });
        renderer.dispose();
      };
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(bootRaf1);
      window.cancelAnimationFrame(bootRaf2);
      cleanupScene?.();
    };
  }, []);

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    interactionRef.current.dragging = true;
    interactionRef.current.spinVel.set(0, 0);
  }, []);

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    const ry = dx * 0.01;
    const rx = dy * 0.01;
    const qY = new Quaternion().setFromAxisAngle(AXIS_Y, ry);
    const qX = new Quaternion().setFromAxisAngle(AXIS_X, rx);
    interactionRef.current.userQuatTarget.premultiply(qY).premultiply(qX).normalize();
    interactionRef.current.spinVel.set(ry, rx);
  }, []);

  const onPointerEnd = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    interactionRef.current.dragging = false;
  }, []);

  const onDoubleClick = useCallback(() => {
    interactionRef.current.userQuatTarget.identity();
    interactionRef.current.spinVel.set(0, 0);
  }, []);

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{
        background: `radial-gradient(80% 90% at 50% 42%, ${liquid.sheenColor}55 0%, ${liquid.glow}42 38%, ${liquid.color}55 70%, #1b100a 100%)`,
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onDoubleClick={onDoubleClick}
        className={`h-full w-full touch-none select-none cursor-grab transition-opacity duration-300 active:cursor-grabbing ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
