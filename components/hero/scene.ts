import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  HalfFloatType,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  OrthographicCamera,
  PerspectiveCamera,
  PMREMGenerator,
  Euler,
  Quaternion,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  BackSide,
  DoubleSide,
  CanvasTexture,
  Object3D,
  SRGBColorSpace,
} from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildLabelTextures } from "./label-texture";
import { buildHeadlineTexture, headlineLayout } from "./headline-texture";
import { BACKGROUND_FRAG, COMPOSITE_FRAG, ENV_FRAG, ENV_VERT, FULLSCREEN_VERT } from "./shaders";
import type { HeroCloudPalette, HeroLiquidStyle } from "./hero-products";
import { gpuTurn, yieldToMain } from "@/lib/splash";

export interface HeroSceneOptions {
  canvas: HTMLCanvasElement;
  modelSrc: string;
  /** Model bytes already being fetched by the caller (started before the scene code had loaded). */
  modelData?: Promise<ArrayBuffer>;
  logoSrc: string;
  labelFont: string;
  headlineFont: string;
  headline: string;
  initialLiquid?: HeroLiquidStyle;
  initialClouds?: HeroCloudPalette;
  reducedMotion: boolean;
  onProgress?: (p: number) => void;
  /** Inspection camera (top, bottom, back, side, close, cap); undefined for the hero framing. */
  debugView?: string;
  /** Override the cloud step count (0 disables clouds) for inspection. */
  debugSteps?: number;
  /** Composite debug output: 1 clouds, 2 cloud transmittance, 3 front mist, 4 front transmittance, 5 scene only. */
  debugMode?: number;
  /** Frozen scene time used for still renders (seconds). */
  debugTime?: number;
  /** Freeze the headline reveal at this progress (0..1) for inspection. */
  debugReveal?: number;
  /** log the measured frame time and quality tier to the console */
  perfLog?: boolean;
  /** pin a quality tier (disables adaptive changes) */
  debugQuality?: "ultra" | "high" | "medium" | "low";
}

const DEBUG_VIEWS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  top: { pos: [0.06, 0.45, 0.14], target: [0, 0.075, 0] },
  bottom: { pos: [0.06, -0.32, 0.22], target: [0, 0.075, 0] },
  back: { pos: [-0.12, 0.09, -0.47], target: [0, 0.08, 0] },
  side: { pos: [0.5, 0.08, 0.03], target: [0, 0.08, 0] },
  close: { pos: [0.05, 0.085, 0.17], target: [0, 0.075, 0] },
  cap: { pos: [0.11, 0.21, 0.15], target: [0, 0.135, 0] },
  low: { pos: [0.2, -0.05, 0.4], target: [0, 0.07, 0] },
};

interface Quality {
  maxDpr: number;
}

const QUALITY: Record<"ultra" | "high" | "medium" | "low", Quality> = {
  ultra: { maxDpr: 1.5 },
  high: { maxDpr: 1.25 },
  medium: { maxDpr: 1.1 },
  low: { maxDpr: 1.0 },
};
const QUALITY_ORDER: (keyof typeof QUALITY)[] = ["low", "medium", "high", "ultra"];

const LOOP_SECONDS = 20; // bottle float loop; every term is a harmonic of this period
const CAMERA_LOOP_SECONDS = 28;
const SUN_DIR = new Vector3(-0.139, 0.075, -0.987).normalize();
const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const BOTTLE_CENTER_Y = 0.081; // mid-height of the model: the float rotates around this point
const BOTTLE_WORLD_Y = 0.075; // where that centre sits in the scene; keep it when the model changes height

function fullscreenTriangle(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  return g;
}

export class HeroScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera: PerspectiveCamera;
  private rig = new Group();
  private bottle = new Group();
  private opts: HeroSceneOptions;
  private quality: Quality;
  private qualityLevel: keyof typeof QUALITY;
  private qualityCeiling: keyof typeof QUALITY = "high";
  private perfLog = false;

  private sceneRT!: WebGLRenderTarget;

  private orthoCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private compositeScene = new Scene();
  private backgroundMat!: ShaderMaterial;
  private compositeMat!: ShaderMaterial;
  private liquidUniforms = {
    uSunDirView: { value: new Vector3() },
    uGlow: { value: new Color(0.95, 0.42, 0.16) },
    uSkyRim: { value: new Color(0xdccab2) },
    uFill: { value: 1 },
    uFillMinY: { value: 0 },
    uFillMaxY: { value: 0.16 },
    uSlosh: { value: 0 },
    uLiqTime: { value: 0 },
  };
  // Đèn cảnh 3D và màu đích đồng bộ theo bảng màu mây nền để chai hòa vào không gian
  private sunLight: DirectionalLight | null = null;
  private fillLight: DirectionalLight | null = null;
  private hemiLight: HemisphereLight | null = null;
  private glassMat: MeshPhysicalMaterial | null = null;
  private sunColorTarget = new Color(0xe3be91);
  private fillColorTarget = new Color(0x7d5d40);
  private hemiSkyTarget = new Color(0xdccab2);
  private hemiGroundTarget = new Color(0x3b2a1c);
  private glassTintTarget = new Color(0xfaf6f0);
  private skyRimTarget = new Color(0xdccab2);
  // Trạng thái đích của chất lỏng để nội suy mượt khi đổi hương vị trên carousel
  private liquidMat: MeshPhysicalMaterial | null = null;
  private pendingLiquidSwap = false;
  private liquidColorTarget = new Color(0x5c341f);
  private liquidSheenTarget = new Color(0xc88652);
  private liquidGlowTarget = new Color(0xb84e1c);
  private liquidRoughnessTarget = 0.42;
  private liquidOpacityTarget = 1;
  private headlineReqId = 0;
  // Giữ texture tiêu đề cũ để crossfade + trượt mượt sang tiêu đề mới trong shader
  private prevHeadlineTex: CanvasTexture | null = null;
  private headlineMix = 1;
  private lastAnimDt = 1 / 60;

  private headlineTex: CanvasTexture | null = null;
  private labelTex: { map: CanvasTexture; bump: CanvasTexture } | null = null;
  private envTex: Texture | null = null;

  private width = 1;
  private height = 1;
  private dpr = 1;
  private pointer = new Vector2();
  private pointerTarget = new Vector2();
  // Trạng thái xoay 3D bằng quaternion giúp xoay tự do mọi hướng không bị khóa trục (gimbal lock)
  private userQuat = new Quaternion();
  private userQuatTarget = new Quaternion();
  private floatEuler = new Euler();
  private floatQuat = new Quaternion();
  private dragQuatX = new Quaternion();
  private dragQuatY = new Quaternion();
  private spinVel = new Vector2();
  // Góc xoay tròn đúng 360° (2π) mỗi khi chuyển hương vị để nhãn chai luôn quay về chính diện
  private spin360Angle = 0;
  private spin360From = 0;
  private spin360Target = 0;
  private spin360Progress = 1;
  private spin360Quat = new Quaternion();
  // Tọa độ chuẩn hóa NDC (-1..1) và tỉ lệ khi tái sử dụng chai 3D từ Home sang khung Order
  private stageMode: "home" | "order" = "home";
  private stageNdc = new Vector2(0, 0);
  private stageWorldCurrent = new Vector2(0, BOTTLE_WORLD_Y);
  private stageWorldTarget = new Vector2(0, BOTTLE_WORLD_Y);
  private stageScaleCurrent = 1;
  private stageScaleTarget = 1;
  private headlineOpacity = 1;
  private headlineOpacityTarget = 1;
  private stageQuat = new Quaternion();
  private stageEuler = new Euler();
  private unprojVec = new Vector3();
  private dragging = false;
  private raf = 0;
  private running = false;
  private startTime = 0;
  // Lưu thời gian đã chạy để khi tạm dừng và chạy lại cảnh 3D không bị giật về t = 0
  private elapsed = 0;
  private revealStart = -1;
  private frameTimes: number[] = [];
  private lastFrame = 0;
  private resizeTimer = 0;
  private disposed = false;
  private baseCamPos = new Vector3();
  private baseTarget = new Vector3();
  private portrait = false;

  constructor(opts: HeroSceneOptions) {
    this.opts = opts;
    this.perfLog = !!opts.perfLog;
    const coarse = matchMedia("(pointer: coarse)").matches;
    const cores = navigator.hardwareConcurrency || 4;
    // start one tier below the ceiling and let the first measured second decide the rest
    this.qualityLevel = coarse || cores <= 4 ? "low" : "medium";
    this.qualityCeiling = coarse ? "medium" : "high";
    if (opts.debugQuality) {
      this.qualityLevel = opts.debugQuality;
      this.qualityCeiling = opts.debugQuality;
    }
    this.quality = QUALITY[this.qualityLevel];

    this.renderer = new WebGLRenderer({
      canvas: opts.canvas,
      antialias: false,
      alpha: true,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
      stencil: false,
      depth: true,
    });
    if (!this.renderer.capabilities.isWebGL2) {
      this.renderer.dispose();
      throw new Error("WebGL2 is required");
    }
    // skip the per-program info-log queries: each one is a blocking round trip to the GPU process
    this.renderer.debug.checkShaderErrors = false;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.autoClear = true;

    this.camera = new PerspectiveCamera(30, 1, 0.05, 40);
    this.rig.add(this.camera);
    this.scene.add(this.rig);
    this.scene.add(this.bottle);
  }

  private async loadModel(): Promise<GLTF> {
    const gltfLoader = new GLTFLoader();
    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        let buffer: ArrayBuffer;
        if (attempt === 0 && this.opts.modelData) {
          buffer = await this.opts.modelData;
        } else {
          const res = await fetch(this.opts.modelSrc);
          if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${this.opts.modelSrc}`);
          buffer = await res.arrayBuffer();
        }
        return await gltfLoader.parseAsync(buffer, "/models/");
      } catch (err) {
        lastErr = err;
        if (this.disposed) throw err;
        if (attempt < 2) await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
    throw new Error(`model load failed (${this.opts.modelSrc}): ${String(lastErr)}`, { cause: lastErr });
  }

  // ------------------------------------------------------------------ loading
  async load(): Promise<void> {
    const report = (p: number) => this.opts.onProgress?.(Math.min(1, p));

    report(0.15);
    const gltf = await this.loadModel();
    report(0.72);
    if (this.disposed) return;

    // Each build step is its own task so the main thread can paint and take input in between
    await yieldToMain();
    // The WebGL part takes its turn so it never overlaps the cloud background's own set-up
    await gpuTurn(async () => {
      if (this.disposed) return;
      await this.gpuCaughtUp();
      // canvas drawing also queues behind a busy GPU, so the label is drawn once it is free
      this.labelTex = await buildLabelTextures(this.opts.labelFont, this.opts.logoSrc);
      report(0.85);
      if (this.disposed) return;
      await yieldToMain();
      await this.buildEnvironment();
      await yieldToMain();
      if (this.disposed) return;
      this.buildBottle(gltf.scene);
      this.buildPasses();
      this.measure();
      report(0.92);
      await yieldToMain();
      await this.rebuildHeadline();
      if (this.disposed) return;
      await this.precompile();
    });
    report(1);
  }

  /**
   * Runs `pass` with drawing swapped for shader compilation, then waits for the GPU to finish
   * linking in the background (KHR_parallel_shader_compile). Because `pass` is the real render
   * code, every program is requested with exactly the state it will later be drawn with, so the
   * real pass afterwards finds them all ready instead of stalling the main thread on each link.
   */
  private async warmShaders(pass: () => void) {
    const renderer = this.renderer;
    const draw = renderer.render;
    const pending: Promise<unknown>[] = [];
    renderer.render = (scene, camera) => {
      pending.push(renderer.compileAsync(scene, camera));
    };
    try {
      pass();
    } finally {
      renderer.render = draw;
      renderer.setRenderTarget(null);
    }
    await Promise.all(pending).catch(() => undefined);
    await this.gpuCaughtUp();
  }

  /**
   * Resolves once the GPU process has worked through everything sent so far, without blocking.
   * Any synchronous WebGL query issued while it is still busy would stall the main thread until then.
   */
  private gpuCaughtUp(): Promise<void> {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return Promise.resolve();
    gl.flush();
    return new Promise((resolve) => {
      const started = performance.now();
      const poll = () => {
        const signaled = gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED;
        if (signaled || this.disposed || performance.now() - started > 1000) {
          gl.deleteSync(sync);
          resolve();
        } else {
          setTimeout(poll, 8);
        }
      };
      setTimeout(poll, 0);
    });
  }

  /** Links every shader of the scene before the first frame is drawn. */
  private async precompile() {
    await this.warmShaders(() => this.renderFrame(this.frozenTime()));
  }

  private async buildEnvironment() {
    const envScene = new Scene();
    const envMat = new ShaderMaterial({
      vertexShader: ENV_VERT,
      fragmentShader: ENV_FRAG,
      uniforms: { uSunDir: { value: SUN_DIR } },
      side: BackSide,
      depthWrite: false,
    });
    envScene.add(new Mesh(new SphereGeometry(10, 24, 16), envMat));

    const pmrem = new PMREMGenerator(this.renderer);
    // Dry run first: links the sky shader and the generator's own filter shaders in the background
    await this.warmShaders(() => pmrem.fromScene(envScene, 0.04).dispose());
    await yieldToMain();
    if (this.disposed) {
      pmrem.dispose();
      envMat.dispose();
      return;
    }
    this.envTex = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    envMat.dispose();
    // let the GPU finish the bake before the next step resizes the drawing buffer
    await this.gpuCaughtUp();
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 1.0;

    const initClouds = this.opts.initialClouds;
    if (initClouds) {
      this.sunColorTarget.set(initClouds.sunlightColor);
      this.fillColorTarget.set(initClouds.skyColor).lerp(new Color(0xffffff), 0.35);
      this.hemiSkyTarget.set(initClouds.cloudColor);
      this.hemiGroundTarget.set(initClouds.cloudShadowColor);
      this.glassTintTarget.set(0xffffff).lerp(new Color(initClouds.cloudColor), 0.18);
      this.skyRimTarget.set(initClouds.cloudColor);
      this.liquidUniforms.uSkyRim.value.copy(this.skyRimTarget);
    }

    const sun = new DirectionalLight(this.sunColorTarget.clone(), 3.0);
    sun.position.copy(SUN_DIR).multiplyScalar(3);
    this.sunLight = sun;
    this.scene.add(sun, sun.target);
    const fill = new DirectionalLight(this.fillColorTarget.clone(), 1.15);
    fill.position.set(0.9, 0.8, 1.2);
    this.fillLight = fill;
    this.scene.add(fill, fill.target);
    const hemi = new HemisphereLight(this.hemiSkyTarget.clone(), this.hemiGroundTarget.clone(), 0.95);
    this.hemiLight = hemi;
    this.scene.add(hemi);
  }

  private buildBottle(model: Object3D) {
    const glass = new MeshPhysicalMaterial({
      color: this.glassTintTarget.clone(),
      roughness: 0.045,
      metalness: 0,
      ior: 1.5,
      // Bỏ hoàn toàn transmission để Three.js không chạy thêm 1 pass render toàn cảnh ẩn mỗi khung hình
      transparent: true,
      opacity: 0.24,
      specularIntensity: 1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.35,
      depthWrite: false,
    });
    this.glassMat = glass;
    const initLiq = this.opts.initialLiquid;
    this.liquidColorTarget.set(initLiq?.color ?? "#bc9a78");
    this.liquidSheenTarget.set(initLiq?.sheenColor ?? "#ffcf9a");
    this.liquidGlowTarget.set(initLiq?.glow ?? "#f26b29");
    this.liquidRoughnessTarget = initLiq?.roughness ?? 0.45;
    this.liquidOpacityTarget = initLiq?.opacity ?? 1;
    this.liquidUniforms.uGlow.value.copy(this.liquidGlowTarget);

    const liquid = new MeshPhysicalMaterial({
      color: this.liquidColorTarget.clone(),
      roughness: Math.max(0.14, this.liquidRoughnessTarget * 0.85),
      metalness: 0,
      transparent: true,
      opacity: this.liquidOpacityTarget,
      side: DoubleSide,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
      sheen: 0.28,
      sheenColor: this.liquidSheenTarget.clone(),
      sheenRoughness: 0.55,
      envMapIntensity: 0.62,
    });
    this.liquidMat = liquid;
    liquid.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDirView = this.liquidUniforms.uSunDirView;
      shader.uniforms.uGlow = this.liquidUniforms.uGlow;
      shader.uniforms.uSkyRim = this.liquidUniforms.uSkyRim;
      shader.uniforms.uFill = this.liquidUniforms.uFill;
      shader.uniforms.uFillMinY = this.liquidUniforms.uFillMinY;
      shader.uniforms.uFillMaxY = this.liquidUniforms.uFillMaxY;
      shader.uniforms.uSlosh = this.liquidUniforms.uSlosh;
      shader.uniforms.uLiqTime = this.liquidUniforms.uLiqTime;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vLiqPos;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLiqPos = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vLiqPos;\nuniform vec3 uSunDirView;\nuniform vec3 uGlow;\nuniform vec3 uSkyRim;\nuniform float uFill;\nuniform float uFillMinY;\nuniform float uFillMaxY;\nuniform float uSlosh;\nuniform float uLiqTime;",
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `
          {
            // Cắt mặt thoáng chất lỏng theo mực uFill kèm gợn sóng nhẹ khi rút cạn và rót đầy lại
            if (uFill < 0.999) {
              float h = (vLiqPos.y - uFillMinY) / max(0.0001, uFillMaxY - uFillMinY);
              float wave = (sin(vLiqPos.x * 58.0 + uLiqTime * 9.0) + cos(vLiqPos.z * 58.0 - uLiqTime * 7.5)) * 0.022 * uSlosh;
              float level = uFill + wave;
              if (h > level) discard;
              // Viền sáng mảnh dọc mặt thoáng chất lỏng khi đang rót
              float meniscus = smoothstep(level - 0.04, level, h) * uSlosh;
              outgoingLight += vec3(0.35, 0.24, 0.14) * meniscus;
            }
            // Ánh sáng tán xạ, gợn sóng lỏng mềm và viền phản chiếu bầu trời/mây giúp thân chai hòa vào màu nền
            vec3 V = normalize(vViewPosition);
            vec3 L = normalize(uSunDirView);
            float back = pow(saturate(dot(-V, L)), 2.5);
            float fres = pow(1.0 - saturate(dot(normal, V)), 2.2);
            float wrap = saturate(dot(normal, L) * 0.5 + 0.5);
            float caustic = 0.5 + 0.5 * sin(vLiqPos.y * 46.0 - uLiqTime * 1.4 + sin(vLiqPos.x * 32.0 + uLiqTime * 0.9));
            outgoingLight *= 1.0 - 0.18 * fres;
            outgoingLight += uGlow * (back * 0.24 + fres * back * 0.68 + wrap * 0.06 + caustic * fres * 0.16);
            outgoingLight += uSkyRim * (fres * 0.28);
          }
          #include <opaque_fragment>`,
        );
    };
    const cap = new MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.5, metalness: 0, envMapIntensity: 0.55 });
    const band = new MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.4, metalness: 0, envMapIntensity: 0.55 });
    const label = new MeshStandardMaterial({
      map: this.labelTex!.map,
      bumpMap: this.labelTex!.bump,
      bumpScale: 0.00012,
      roughness: 0.92,
      metalness: 0,
      alphaTest: 0.5,
      envMapIntensity: 0.35,
      side: DoubleSide,
    });

    const materials: Record<string, MeshStandardMaterial> = { Glass: glass, Liquid: liquid, Cap: cap, Band: band, Label: label };
    model.traverse((o) => {
      if ((o as Mesh).isMesh) {
        const m = o as Mesh;
        const mat = materials[m.name];
        if (mat) m.material = mat;
        m.layers.enable(1); // layer 1 = depth prepass
        m.frustumCulled = false;
        if (m.name === "Glass") m.renderOrder = 10;
        if (m.name === "Liquid") {
          m.geometry.computeBoundingBox();
          const bb = m.geometry.boundingBox;
          if (bb) {
            this.liquidUniforms.uFillMinY.value = bb.min.y;
            this.liquidUniforms.uFillMaxY.value = bb.max.y;
          }
        }
      }
    });
    model.position.y = -BOTTLE_CENTER_Y;
    this.bottle.add(model);
    this.bottle.position.y = BOTTLE_WORLD_Y;
  }

  private buildPasses() {
    const tri = fullscreenTriangle();

    this.backgroundMat = new ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BACKGROUND_FRAG,
      uniforms: {
        uHeadline: { value: null as Texture | null },
        uHeadlinePrev: { value: null as Texture | null },
        uHeadlineMix: { value: 1 },
        uHeadlineDir: { value: 0 },
        uBandStart: { value: 0.6 },
        uBaseline: { value: 0.2 },
        uReveal: { value: this.opts.reducedMotion ? 1 : 0 },
        uHeadlineOpacity: { value: 1 },
        uHeadlineGain: { value: 1.05 },
        uTime: { value: 0 },
      },
      transparent: false,
      depthTest: false,
      depthWrite: false,
    });
    const background = new Mesh(tri, this.backgroundMat);
    background.frustumCulled = false;
    background.renderOrder = -100;
    this.scene.add(background);

    this.compositeMat = new ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        uScene: { value: null as Texture | null },
        uExposure: { value: 1.0 },
        uCloudColor: { value: this.hemiSkyTarget.clone() },
        uCloudShadowColor: { value: this.hemiGroundTarget.clone() },
      },
      transparent: false,
      depthTest: false,
      depthWrite: false,
    });
    const comp = new Mesh(tri, this.compositeMat);
    comp.frustumCulled = false;
    this.compositeScene.add(comp);
  }

  // ------------------------------------------------------------------ sizing
  private measure() {
    const canvas = this.opts.canvas;
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr);
    this.width = w;
    this.height = h;
    this.portrait = h > w * 1.05;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = this.portrait ? 32 : 30;
    this.camera.updateProjectionMatrix();
    this.frameCamera();
    this.updateStageWorldTarget();

    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);

    this.sceneRT?.dispose();
    this.sceneRT = new WebGLRenderTarget(pw, ph, { type: HalfFloatType, format: RGBAFormat, depthBuffer: true, minFilter: LinearFilter, magFilter: LinearFilter });

    this.compositeMat.uniforms.uScene.value = this.sceneRT.texture;
  }

  /** Cinematic low three-quarter framing; portrait pushes the bottle up to leave room for copy below. */
  private frameCamera() {
    this.placeCamera();
  }

  private placeCamera() {
    const dbg = this.opts.debugView && DEBUG_VIEWS[this.opts.debugView];
    if (dbg) {
      this.baseCamPos.set(...dbg.pos);
      this.baseTarget.set(...dbg.target);
      return;
    }
    if (this.portrait) {
      // Phóng to và đặt chai 3D chính giữa tâm màn hình mobile (khớp BOTTLE_WORLD_Y = 0.075)
      const aspect = this.width / Math.max(1, this.height);
      const narrow = Math.max(0, 0.58 - aspect);
      const camZ = 0.41 + narrow * 0.28;
      this.baseCamPos.set(0.02, 0.074, camZ);
      this.baseTarget.set(0, 0.074, 0);
    } else {
      this.baseCamPos.set(0.165, 0.040, 0.50);
      this.baseTarget.set(0.0, 0.092, 0);
    }
  }

  private async rebuildHeadline(smooth = false, direction: -1 | 0 | 1 = 0) {
    const reqId = ++this.headlineReqId;
    const layout = headlineLayout(this.width, this.height);
    const { texture, baseline } = await buildHeadlineTexture(this.opts.headline, this.opts.headlineFont, layout, this.dpr);
    // Bỏ qua kết quả cũ nếu người dùng đã chuyển sang sản phẩm khác trong lúc vẽ canvas
    if (this.disposed || reqId !== this.headlineReqId) {
      texture.dispose();
      return;
    }
    if (smooth && this.running && !this.opts.reducedMotion && this.headlineTex) {
      this.prevHeadlineTex?.dispose();
      this.prevHeadlineTex = this.headlineTex;
      this.headlineTex = texture;
      this.headlineMix = 0;
      this.backgroundMat.uniforms.uHeadlinePrev.value = this.prevHeadlineTex;
      this.backgroundMat.uniforms.uHeadline.value = this.headlineTex;
      this.backgroundMat.uniforms.uHeadlineMix.value = 0;
      this.backgroundMat.uniforms.uHeadlineDir.value = direction;
      this.backgroundMat.uniforms.uBandStart.value = 1 - layout.bandFraction;
      this.backgroundMat.uniforms.uBaseline.value = baseline;
      return;
    }
    this.prevHeadlineTex?.dispose();
    this.prevHeadlineTex = null;
    this.headlineMix = 1;
    this.headlineTex?.dispose();
    this.headlineTex = texture;
    this.backgroundMat.uniforms.uHeadline.value = texture;
    this.backgroundMat.uniforms.uHeadlinePrev.value = texture;
    this.backgroundMat.uniforms.uHeadlineMix.value = 1;
    this.backgroundMat.uniforms.uBandStart.value = 1 - layout.bandFraction;
    this.backgroundMat.uniforms.uBaseline.value = baseline;
  }

  resize() {
    if (this.disposed || !this.sceneRT) return;
    this.measure();
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      void this.rebuildHeadline().then(() => {
        if (!this.running) this.renderFrame(this.frozenTime());
      });
    }, 150);
    if (!this.running) this.renderFrame(this.frozenTime());
  }

  // ------------------------------------------------------------------ interaction
  setPointer(nx: number, ny: number) {
    this.pointerTarget.set(nx, ny);
  }

  startDrag() {
    this.dragging = true;
    this.spinVel.set(0, 0);
  }

  dragBy(dx: number, dy: number) {
    const sens = 0.0085;
    const ry = dx * sens;
    const rx = dy * sens;
    this.applyDragDelta(ry, rx);
    this.spinVel.set(ry, rx);
    if (!this.running) this.renderFrame(this.frozenTime());
  }

  endDrag() {
    this.dragging = false;
  }

  resetRotation() {
    this.userQuatTarget.identity();
    this.spinVel.set(0, 0);
    if (!this.running) {
      this.userQuat.identity();
      this.renderFrame(this.frozenTime());
    }
  }

  /** Chuyển chai 3D giữa vị trí trung tâm Home và khung thẻ bên phải trang Order (tọa độ NDC -1..1). */
  setStageTarget(
    mode: "home" | "order",
    slot?: { ndcX: number; ndcY: number; scale?: number } | null,
    immediate = false,
  ) {
    if (this.disposed) return;
    this.stageMode = mode;
    this.headlineOpacityTarget = mode === "home" ? 1 : 0;
    if (mode === "order" && slot) {
      this.stageNdc.set(slot.ndcX, slot.ndcY);
      this.stageScaleTarget = slot.scale ?? 0.92;
    } else {
      this.stageNdc.set(0, 0);
      this.stageScaleTarget = 1;
    }
    this.updateStageWorldTarget();
    if (immediate || this.opts.reducedMotion) {
      this.stageWorldCurrent.copy(this.stageWorldTarget);
      this.stageScaleCurrent = this.stageScaleTarget;
      this.headlineOpacity = this.headlineOpacityTarget;
      if (this.backgroundMat) {
        this.backgroundMat.uniforms.uHeadlineOpacity.value = this.headlineOpacity;
      }
    }
    if (!this.running && !this.disposed && this.sceneRT) {
      this.renderFrame(this.frozenTime());
    }
  }

  /** Cập nhật màu chất lỏng trực tiếp (dùng khi chọn món trên trang Order mà không xoay 360°). */
  setLiquidOnly(liquid: HeroLiquidStyle) {
    if (this.disposed) return;
    this.pendingLiquidSwap = false;
    this.liquidColorTarget.set(liquid.color);
    this.liquidSheenTarget.set(liquid.sheenColor);
    this.liquidGlowTarget.set(liquid.glow);
    this.liquidRoughnessTarget = liquid.roughness;
    this.liquidOpacityTarget = liquid.opacity;
    if (!this.running && this.liquidMat) {
      this.liquidMat.color.copy(this.liquidColorTarget);
      this.liquidMat.sheenColor.copy(this.liquidSheenTarget);
      this.liquidUniforms.uGlow.value.copy(this.liquidGlowTarget);
      this.liquidMat.roughness = this.liquidRoughnessTarget;
      this.liquidMat.opacity = this.liquidOpacityTarget;
      if (this.sceneRT) this.renderFrame(this.frozenTime());
    }
  }

  private updateStageWorldTarget() {
    if (this.stageMode === "home") {
      this.stageWorldTarget.set(0, BOTTLE_WORLD_Y);
      return;
    }
    // Chiếu ngược tọa độ tâm khung Order từ không gian màn hình (NDC) lên mặt phẳng z = 0
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseTarget);
    this.camera.updateMatrixWorld(true);
    this.unprojVec.set(this.stageNdc.x, this.stageNdc.y, 0.5).unproject(this.camera);
    this.unprojVec.sub(this.camera.position).normalize();
    if (Math.abs(this.unprojVec.z) > 1e-4) {
      const tPlane = -this.camera.position.z / this.unprojVec.z;
      this.stageWorldTarget.set(
        this.camera.position.x + this.unprojVec.x * tPlane,
        this.camera.position.y + this.unprojVec.y * tPlane,
      );
    }
  }

  // Đổi màu chất lỏng, ánh sáng môi trường và tiêu đề nền theo sản phẩm mới
  setProduct(
    _index: number,
    headline: string,
    liquid: HeroLiquidStyle,
    direction: -1 | 0 | 1 = 0,
    clouds?: HeroCloudPalette,
  ) {
    if (this.disposed) return;
    this.opts.headline = headline;
    this.liquidColorTarget.set(liquid.color);
    this.liquidSheenTarget.set(liquid.sheenColor);
    this.liquidGlowTarget.set(liquid.glow);
    this.liquidRoughnessTarget = liquid.roughness;
    this.liquidOpacityTarget = liquid.opacity;

    if (clouds) {
      this.sunColorTarget.set(clouds.sunlightColor);
      this.fillColorTarget.set(clouds.skyColor).lerp(new Color(0xffffff), 0.35);
      this.hemiSkyTarget.set(clouds.cloudColor);
      this.hemiGroundTarget.set(clouds.cloudShadowColor);
      this.glassTintTarget.set(0xffffff).lerp(new Color(clouds.cloudColor), 0.18);
      this.skyRimTarget.set(clouds.cloudColor);
    }

    if (direction !== 0 && !this.opts.reducedMotion) {
      this.spin360From = this.spin360Angle;
      this.spin360Target += direction * Math.PI * 2;
      this.spin360Progress = 0;
      // Chờ nước cũ rút cạn ở giữa vòng xoay rồi mới đổi sang màu hương vị mới
      this.pendingLiquidSwap = true;
    } else {
      this.pendingLiquidSwap = false;
      this.liquidUniforms.uFill.value = 1;
      this.liquidUniforms.uSlosh.value = 0;
    }

    if (!this.running && this.liquidMat) {
      this.liquidMat.color.copy(this.liquidColorTarget);
      this.liquidMat.sheenColor.copy(this.liquidSheenTarget);
      this.liquidUniforms.uGlow.value.copy(this.liquidGlowTarget);
      this.liquidMat.roughness = this.liquidRoughnessTarget;
      this.liquidMat.opacity = this.liquidOpacityTarget;
    }

    void this.rebuildHeadline(true, direction).then(() => {
      if (!this.running && !this.disposed) this.renderFrame(this.frozenTime());
    });
  }

  private applyDragDelta(ry: number, rx: number) {
    // Nhân trước (premultiply) theo trục màn hình để kéo trái/phải/lên/xuống luôn đúng hướng nhìn
    this.dragQuatY.setFromAxisAngle(AXIS_Y, ry);
    this.dragQuatX.setFromAxisAngle(AXIS_X, rx);
    this.userQuatTarget.premultiply(this.dragQuatY).premultiply(this.dragQuatX).normalize();
  }

  private frozenTime() {
    // Giữ đúng mốc thời gian đang tạm dừng thay vì nhảy giật về 4.2s
    return this.opts.debugTime ?? (this.elapsed > 0 ? this.elapsed : 4.2);
  }

  // ------------------------------------------------------------------ animation
  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    const now = performance.now();
    this.startTime = now - this.elapsed * 1000;
    this.lastFrame = now;
    if (this.revealStart < 0) this.revealStart = now + 150;
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = now - this.lastFrame;
      this.lastFrame = now;
      this.lastAnimDt = dt / 1000;
      this.trackPerformance(dt);
      this.elapsed = (now - this.startTime) / 1000;
      this.renderFrame(this.elapsed);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    if (this.running) {
      this.elapsed = (performance.now() - this.startTime) / 1000;
    }
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Reduced motion: one static frame with the headline fully revealed. */
  renderStill() {
    this.backgroundMat.uniforms.uReveal.value = 1;
    this.renderFrame(this.frozenTime());
  }

  private trackPerformance(dt: number) {
    if (dt <= 0 || (dt > 250 && !this.perfLog)) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < (this.perfLog ? 30 : 90)) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (this.perfLog) console.info(`[hero] ${this.qualityLevel}: ${avg.toFixed(1)} ms/frame`);
    if (this.opts.debugQuality) return;
    const idx = QUALITY_ORDER.indexOf(this.qualityLevel);
    const ceiling = QUALITY_ORDER.indexOf(this.qualityCeiling);
    if (avg > 22 && idx > 0) {
      this.setQuality(QUALITY_ORDER[idx - 1]);
      this.qualityCeiling = this.qualityLevel; // never climb back to a tier that stuttered
    } else if (avg < 11 && idx < ceiling) {
      this.setQuality(QUALITY_ORDER[idx + 1]);
    }
  }

  private setQuality(level: keyof typeof QUALITY) {
    this.qualityLevel = level;
    this.quality = QUALITY[level];
    this.measure();
  }

  private animate(t: number) {
    const w = (2 * Math.PI) / LOOP_SECONDS;
    const motion = this.opts.reducedMotion ? 0 : 1;
    this.liquidUniforms.uLiqTime.value = t;
    // Nội suy mượt ánh sáng môi trường và viền phản chiếu bầu trời theo màu mây nền
    const lk = this.opts.reducedMotion ? 1 : 0.08;
    this.sunLight?.color.lerp(this.sunColorTarget, lk);
    this.fillLight?.color.lerp(this.fillColorTarget, lk);
    this.hemiLight?.color.lerp(this.hemiSkyTarget, lk);
    this.hemiLight?.groundColor.lerp(this.hemiGroundTarget, lk);
    this.glassMat?.color.lerp(this.glassTintTarget, lk);
    this.liquidUniforms.uSkyRim.value.lerp(this.skyRimTarget, lk);
    (this.compositeMat.uniforms.uCloudColor.value as Color).lerp(this.hemiSkyTarget, lk);
    (this.compositeMat.uniforms.uCloudShadowColor.value as Color).lerp(this.hemiGroundTarget, lk);
    // Nội suy mượt màu sắc, độ trong và ánh phát sáng của chất lỏng mỗi khung hình
    if (this.liquidMat && !this.pendingLiquidSwap) {
      const k = this.opts.reducedMotion ? 1 : 0.12;
      this.liquidMat.color.lerp(this.liquidColorTarget, k);
      this.liquidMat.sheenColor.lerp(this.liquidSheenTarget, k);
      this.liquidUniforms.uGlow.value.lerp(this.liquidGlowTarget, k);
      this.liquidMat.roughness += (this.liquidRoughnessTarget - this.liquidMat.roughness) * k;
      this.liquidMat.opacity += (this.liquidOpacityTarget - this.liquidMat.opacity) * k;
    }
    // Cập nhật tiến độ crossfade + trượt ngang tiêu đề độc lập tần số quét (0.52 giây)
    if (this.headlineMix < 1) {
      this.headlineMix = Math.min(1, this.headlineMix + Math.min(0.05, this.lastAnimDt) / 0.52);
      this.backgroundMat.uniforms.uHeadlineMix.value = this.headlineMix;
      if (this.headlineMix >= 1 && this.prevHeadlineTex) {
        this.prevHeadlineTex.dispose();
        this.prevHeadlineTex = null;
        this.backgroundMat.uniforms.uHeadlinePrev.value = this.headlineTex;
      }
    }
    // weightless float: every term is a harmonic of the loop, so the loop closes seamlessly
    const dt = Math.min(0.05, Math.max(0.001, this.lastAnimDt));
    const stageFollow = this.opts.reducedMotion ? 1 : 1 - Math.exp(-8.5 * dt);
    const prevX = this.stageWorldCurrent.x;
    this.stageWorldCurrent.lerp(this.stageWorldTarget, stageFollow);
    this.stageScaleCurrent += (this.stageScaleTarget - this.stageScaleCurrent) * stageFollow;
    const headlineFollow = this.opts.reducedMotion ? 1 : 1 - Math.exp(-10.5 * dt);
    this.headlineOpacity += (this.headlineOpacityTarget - this.headlineOpacity) * headlineFollow;
    if (Math.abs(this.headlineOpacityTarget - this.headlineOpacity) < 0.002) {
      this.headlineOpacity = this.headlineOpacityTarget;
    }
    this.backgroundMat.uniforms.uHeadlineOpacity.value = this.headlineOpacity;

    const velX = (this.stageWorldCurrent.x - prevX) / Math.max(0.008, dt);
    const bank = Math.max(-1, Math.min(1, velX * 1.4));

    const b = this.bottle;
    b.position.y =
      this.stageWorldCurrent.y +
      motion * (0.0048 * Math.sin(w * 2 * t) + 0.0026 * Math.sin(w * 3 * t + 1.1));
    b.position.x = this.stageWorldCurrent.x + motion * 0.002 * Math.sin(w * t + 0.6);
    b.scale.setScalar(this.stageScaleCurrent);
    // Duy trì quán tính xoay mượt sau khi thả tay và nội suy slerp về góc đích
    if (!this.dragging && this.spinVel.lengthSq() > 1e-7) {
      this.applyDragDelta(this.spinVel.x, this.spinVel.y);
      this.spinVel.multiplyScalar(0.92);
    }
    this.userQuat.slerp(this.userQuatTarget, 0.18);
    // Nội suy ease-in-out cubic (0.95s) cho vòng xoay 360° khởi đầu êm và dừng mềm
    if (this.spin360Progress < 1) {
      this.spin360Progress = this.opts.reducedMotion
        ? 1
        : Math.min(1, this.spin360Progress + Math.min(0.05, this.lastAnimDt) / 0.95);
      const p = this.spin360Progress;
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      this.spin360Angle = this.spin360From + (this.spin360Target - this.spin360From) * ease;

      // Nửa đầu vòng xoay: rút cạn nước cũ; giữa vòng: đổi màu mới; nửa sau: rót đầy nước mới
      if (p < 0.44) {
        const u = p / 0.44;
        const drainEase = u * u * (3 - 2 * u);
        this.liquidUniforms.uFill.value = 1 - drainEase;
        this.liquidUniforms.uSlosh.value = Math.sin(u * Math.PI);
      } else {
        if (this.pendingLiquidSwap && this.liquidMat) {
          this.liquidMat.color.copy(this.liquidColorTarget);
          this.liquidMat.sheenColor.copy(this.liquidSheenTarget);
          this.liquidUniforms.uGlow.value.copy(this.liquidGlowTarget);
          this.liquidMat.roughness = this.liquidRoughnessTarget;
          this.liquidMat.opacity = this.liquidOpacityTarget;
          this.pendingLiquidSwap = false;
        }
        if (p < 0.48) {
          this.liquidUniforms.uFill.value = 0;
          this.liquidUniforms.uSlosh.value = 0;
        } else {
          const u = (p - 0.48) / 0.52;
          const fillEase = 1 - Math.pow(1 - u, 3);
          this.liquidUniforms.uFill.value = fillEase;
          this.liquidUniforms.uSlosh.value = Math.sin(u * Math.PI);
        }
      }
    } else if (this.liquidUniforms.uFill.value < 1) {
      this.liquidUniforms.uFill.value = 1;
      this.liquidUniforms.uSlosh.value = 0;
    }
    this.spin360Quat.setFromAxisAngle(AXIS_Y, this.spin360Angle);
    this.floatEuler.set(
      motion * (0.045 * Math.sin(w * t + 0.4) + 0.018 * Math.sin(w * 3 * t + 2.2)),
      0.18 + motion * (0.26 * Math.sin(w * t) + 0.07 * Math.sin(w * 2 * t + 0.7)),
      motion * (0.055 * Math.sin(w * 2 * t + 2.0) + 0.012 * Math.sin(w * 5 * t)),
    );
    this.floatQuat.setFromEuler(this.floatEuler);
    // Nghiêng nhẹ theo vận tốc ngang khi chai bay giữa Home và Order
    this.stageEuler.set(0, bank * 0.42, -bank * 0.22);
    this.stageQuat.setFromEuler(this.stageEuler);
    b.quaternion
      .copy(this.stageQuat)
      .multiply(this.userQuat)
      .multiply(this.spin360Quat)
      .multiply(this.floatQuat);

    // camera glides alongside, independent from the bottle, plus cursor parallax
    // Giảm dịch chuyển camera khi ở trang Order để chai luôn giữ đúng tâm thẻ bên phải
    const camMotion = this.stageMode === "order" ? 0.15 : 1;
    const wc = (2 * Math.PI) / CAMERA_LOOP_SECONDS;
    this.pointer.lerp(this.pointerTarget, 0.045);
    const px = this.pointer.x * camMotion;
    const py = this.pointer.y * camMotion;
    const glideX = motion * camMotion * 0.010 * Math.sin(wc * t);
    const glideY = motion * camMotion * 0.006 * Math.sin(wc * 2 * t + 1.3);
    const glideZ = motion * camMotion * 0.012 * Math.sin(wc * t + 2.4);
    this.rig.position.set(0, 0, 0);
    this.camera.position.set(
      this.baseCamPos.x + glideX + px * 0.028,
      this.baseCamPos.y + glideY - py * 0.016,
      this.baseCamPos.z + glideZ,
    );
    const target = this.baseTarget.clone();
    target.x += px * 0.006;
    target.y -= py * 0.004;
    this.camera.lookAt(target);
    this.camera.rotation.z += motion * 0.006 * Math.sin(wc * t + 0.9);
    this.camera.updateMatrixWorld(true);
  }

  private renderFrame(t: number) {
    if (this.disposed || !this.sceneRT) return;
    const r = this.renderer;
    this.animate(t);

    this.liquidUniforms.uSunDirView.value.copy(SUN_DIR).transformDirection(this.camera.matrixWorldInverse);

    const reveal = this.opts.debugReveal !== undefined
      ? this.opts.debugReveal
      : this.opts.reducedMotion
        ? 1
        : this.revealStart < 0
          ? 0
          : Math.min(1, Math.max(0, (performance.now() - this.revealStart) / 1400));
    this.backgroundMat.uniforms.uReveal.value = reveal;
    this.backgroundMat.uniforms.uTime.value = t;

    // 1. Cảnh chính HDR trong suốt (tiêu đề + chai 3D)
    r.setRenderTarget(this.sceneRT);
    r.render(this.scene, this.camera);

    // 2. Composite + tone map + thanh chọn hương vị ra màn hình trên nền BackgroundRippleEffect
    r.setRenderTarget(null);
    r.render(this.compositeScene, this.orthoCam);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    window.clearTimeout(this.resizeTimer);
    this.sceneRT?.dispose();
    this.headlineTex?.dispose();
    this.prevHeadlineTex?.dispose();
    this.labelTex?.map.dispose();
    this.labelTex?.bump.dispose();
    this.envTex?.dispose();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat.dispose());
      }
    });
    this.compositeMat?.dispose();
    this.renderer.dispose();
  }
}

