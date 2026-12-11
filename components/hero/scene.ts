import {
  Matrix3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  HalfFloatType,
  HemisphereLight,
  LinearFilter,
  Matrix4,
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
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
  BackSide,
  DoubleSide,
  Data3DTexture,
  CanvasTexture,
  Object3D,
  SRGBColorSpace,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildNoiseTexture } from "./noise";
import { buildLabelTextures } from "./label-texture";
import { buildHeadlineTexture, headlineLayout } from "./headline-texture";
import { BACKGROUND_FRAG, CLOUD_FRAG, COMPOSITE_FRAG, ENV_FRAG, ENV_VERT, FULLSCREEN_VERT } from "./shaders";
import type { HeroLiquidStyle, HeroProduct } from "./hero-products";
import { FlavorPillOverlay, PILL_H, PILL_W, type PillHit } from "./flavor-pill-texture";

export interface HeroSceneOptions {
  canvas: HTMLCanvasElement;
  modelSrc: string;
  logoSrc: string;
  labelFont: string;
  headlineFont: string;
  headline: string;
  initialLiquid?: HeroLiquidStyle;
  products?: HeroProduct[];
  showFlavorPill?: boolean;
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
  cloudScale: number;
  cloudSteps: number;
  maxDpr: number;
}

const QUALITY: Record<"ultra" | "high" | "medium" | "low", Quality> = {
  ultra: { cloudScale: 0.36, cloudSteps: 28, maxDpr: 1.25 },
  high: { cloudScale: 0.32, cloudSteps: 24, maxDpr: 1.15 },
  medium: { cloudScale: 0.28, cloudSteps: 20, maxDpr: 1.0 },
  low: { cloudScale: 0.22, cloudSteps: 16, maxDpr: 1.0 },
};
const QUALITY_ORDER: (keyof typeof QUALITY)[] = ["low", "medium", "high", "ultra"];
// Giới hạn buffer mây gọn nhẹ và chỉ cập nhật mỗi 3 khung hình vì mây trôi rất chậm
const CLOUD_MAX_WIDTH = 420;
const CLOUD_FRAME_INTERVAL = 3;

const LOOP_SECONDS = 20; // bottle float loop; every term is a harmonic of this period
const CAMERA_LOOP_SECONDS = 28;
const SUN_DIR = new Vector3(-0.139, 0.075, -0.987).normalize();
const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const CLOUD_SCALE = 6; // cloud-space units per metre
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
  private frameIndex = 0;
  private perfLog = false;

  private sceneRT!: WebGLRenderTarget;
  private cloudRT!: WebGLRenderTarget;

  private orthoCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private cloudScene = new Scene();
  private compositeScene = new Scene();
  private cloudMat!: ShaderMaterial;
  private backgroundMat!: ShaderMaterial;
  private compositeMat!: ShaderMaterial;
  private liquidUniforms = {
    uSunDirView: { value: new Vector3() },
    uGlow: { value: new Color(0.95, 0.42, 0.16) },
    uFill: { value: 1 },
    uFillMinY: { value: 0 },
    uFillMaxY: { value: 0.16 },
    uSlosh: { value: 0 },
    uLiqTime: { value: 0 },
  };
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
  private flavorPill: FlavorPillOverlay | null = null;
  private lastAnimDt = 1 / 60;

  private noise!: Data3DTexture;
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
  private invProj = new Matrix4();
  private camWorld = new Matrix4();
  private camPos = new Vector3();
  private baseCamPos = new Vector3();
  private baseTarget = new Vector3();
  private cloudRot = new Matrix3();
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
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
      depth: true,
    });
    if (!this.renderer.capabilities.isWebGL2) {
      this.renderer.dispose();
      throw new Error("WebGL2 is required");
    }
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.autoClear = true;
    // the glass refracts a blurred view of the scene, so the transmission pass needs no more than half resolution
    this.renderer.transmissionResolutionScale = 0.5;

    this.camera = new PerspectiveCamera(30, 1, 0.05, 40);
    this.rig.add(this.camera);
    this.scene.add(this.rig);
    this.scene.add(this.bottle);
  }

  // ------------------------------------------------------------------ loading
  async load(): Promise<void> {
    const report = (p: number) => this.opts.onProgress?.(Math.min(1, p));

    const gltfLoader = new GLTFLoader();
    const modelPromise = gltfLoader.loadAsync(this.opts.modelSrc, (e) => {
      if (e.total) report(0.35 + 0.3 * (e.loaded / e.total));
    });
    this.noise = await buildNoiseTexture(64, (p) => report(p * 0.35));
    const gltf = await modelPromise;
    report(0.7);
    this.labelTex = await buildLabelTextures(this.opts.labelFont, this.opts.logoSrc);
    report(0.8);
    if (this.disposed) return;

    this.buildEnvironment();
    this.buildBottle(gltf.scene);
    this.buildPasses();
    this.measure();
    await this.rebuildHeadline();
    report(1);
  }

  private buildEnvironment() {
    const envScene = new Scene();
    const envMat = new ShaderMaterial({
      vertexShader: ENV_VERT,
      fragmentShader: ENV_FRAG,
      uniforms: { uSunDir: { value: SUN_DIR }, uTime: { value: 3 } },
      side: BackSide,
      depthWrite: false,
    });
    envScene.add(new Mesh(new SphereGeometry(10, 48, 32), envMat));
    const pmrem = new PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    envMat.dispose();
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 1.0;

    const sun = new DirectionalLight(0xffc27a, 3.2);
    sun.position.copy(SUN_DIR).multiplyScalar(3);
    this.scene.add(sun, sun.target);
    const fill = new DirectionalLight(0xfff0dc, 0.9);
    fill.position.set(0.9, 0.8, 1.2);
    this.scene.add(fill, fill.target);
    this.scene.add(new HemisphereLight(0xffd9b0, 0x6e4a34, 0.7));
  }

  private buildBottle(model: Object3D) {
    const glass = new MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.045,
      metalness: 0,
      ior: 1.5,
      // Bỏ hoàn toàn transmission để Three.js không chạy thêm 1 pass render toàn cảnh ẩn mỗi khung hình
      transparent: true,
      opacity: 0.22,
      specularIntensity: 1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.4,
      depthWrite: false,
    });
    const initLiq = this.opts.initialLiquid;
    this.liquidColorTarget.set(initLiq?.color ?? "#bc9a78");
    this.liquidSheenTarget.set(initLiq?.sheenColor ?? "#ffcf9a");
    this.liquidGlowTarget.set(initLiq?.glow ?? "#f26b29");
    this.liquidRoughnessTarget = initLiq?.roughness ?? 0.45;
    this.liquidOpacityTarget = initLiq?.opacity ?? 1;
    this.liquidUniforms.uGlow.value.copy(this.liquidGlowTarget);

    const liquid = new MeshPhysicalMaterial({
      color: this.liquidColorTarget.clone(),
      roughness: this.liquidRoughnessTarget,
      metalness: 0,
      transparent: true,
      opacity: this.liquidOpacityTarget,
      side: DoubleSide,
      clearcoat: 0.3,
      clearcoatRoughness: 0.3,
      sheen: 0.15,
      sheenColor: this.liquidSheenTarget.clone(),
      sheenRoughness: 0.75,
      envMapIntensity: 0.45,
    });
    this.liquidMat = liquid;
    liquid.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDirView = this.liquidUniforms.uSunDirView;
      shader.uniforms.uGlow = this.liquidUniforms.uGlow;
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
          "#include <common>\nvarying vec3 vLiqPos;\nuniform vec3 uSunDirView;\nuniform vec3 uGlow;\nuniform float uFill;\nuniform float uFillMinY;\nuniform float uFillMaxY;\nuniform float uSlosh;\nuniform float uLiqTime;",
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
            // fake subsurface warmth: light from the rising sun bleeding through the milk tea
            vec3 V = normalize(vViewPosition);
            vec3 L = normalize(uSunDirView);
            float back = pow(saturate(dot(-V, L)), 2.5);
            float fres = pow(1.0 - saturate(dot(normal, V)), 2.5);
            float wrap = saturate(dot(normal, L) * 0.5 + 0.5);
            // milk tea reads darker and more saturated where the glass curves away
            outgoingLight *= 1.0 - 0.32 * fres;
            outgoingLight += uGlow * (back * 0.22 + fres * back * 0.7 + wrap * 0.04 + fres * 0.03);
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
    const camUniforms = () => ({
      uInvProj: { value: this.invProj },
      uCamWorld: { value: this.camWorld },
    });

    const cloudUniforms = () => ({
      ...camUniforms(),
      uNoise: { value: this.noise },
      uDepth: { value: null as Texture | null },
      uCamPos: { value: this.camPos },
      uNear: { value: this.camera.near },
      uFar: { value: this.camera.far },
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR },
      uCloudRot: { value: this.cloudRot },
      uScale: { value: CLOUD_SCALE },
      uCloudOrigin: { value: new Vector3(0, 0, 0) },
      uSteps: { value: this.quality.cloudSteps },
    });
    this.cloudMat = new ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: CLOUD_FRAG, uniforms: cloudUniforms(), depthTest: false, depthWrite: false });
    const cloudMesh = new Mesh(tri, this.cloudMat);
    cloudMesh.frustumCulled = false;
    this.cloudScene.add(cloudMesh);

    this.backgroundMat = new ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BACKGROUND_FRAG,
      uniforms: {
        ...camUniforms(),
        uClouds: { value: null as Texture | null },
        uCloudTexel: { value: new Vector2(1 / 512, 1 / 512) },
        uHeadline: { value: null as Texture | null },
        uHeadlinePrev: { value: null as Texture | null },
        uHeadlineMix: { value: 1 },
        uHeadlineDir: { value: 0 },
        uBandStart: { value: 0.6 },
        uBaseline: { value: 0.2 },
        uReveal: { value: this.opts.reducedMotion ? 1 : 0 },
        uHeadlineGain: { value: 1.55 },
        uSunDir: { value: SUN_DIR },
        uTime: { value: 0 },
      },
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
        uClouds: { value: null as Texture | null },
        uExposure: { value: 1.0 },
        uTime: { value: 0 },
        uDebug: { value: this.opts.debugMode ?? 0 },
        uPillTex: { value: null as Texture | null },
        uPillRect: { value: new Vector4(0.5, 0.16, 0.2, 0.05) },
        uViewport: { value: new Vector2(1, 1) },
        uPillAlpha: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    if (this.opts.showFlavorPill && this.opts.products?.length) {
      this.flavorPill = new FlavorPillOverlay(this.opts.products, this.opts.labelFont, this.dpr);
      this.compositeMat.uniforms.uPillTex.value = this.flavorPill.texture;
      this.compositeMat.uniforms.uPillAlpha.value = 1;
    }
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
    this.camera.fov = this.portrait ? 40 : 30;
    this.camera.updateProjectionMatrix();
    this.frameCamera();

    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);
    const cloudScale = Math.min(this.quality.cloudScale, CLOUD_MAX_WIDTH / pw);
    const cw = Math.max(2, Math.round(pw * cloudScale));
    const ch = Math.max(2, Math.round(ph * cloudScale));

    this.sceneRT?.dispose();
    this.cloudRT?.dispose();

    // Chỉ giữ đúng 2 render target cần thiết (sceneRT + cloudRT), bỏ depthRT/frontRT và MSAA thừa
    this.sceneRT = new WebGLRenderTarget(pw, ph, { type: HalfFloatType, format: RGBAFormat, depthBuffer: true, minFilter: LinearFilter, magFilter: LinearFilter });
    this.cloudRT = new WebGLRenderTarget(cw, ch, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });

    const steps = this.opts.debugSteps ?? this.quality.cloudSteps;
    this.cloudMat.uniforms.uSteps.value = steps;
    this.backgroundMat.uniforms.uClouds.value = this.cloudRT.texture;
    this.backgroundMat.uniforms.uCloudTexel.value.set(1 / cw, 1 / ch);
    this.compositeMat.uniforms.uScene.value = this.sceneRT.texture;
    this.compositeMat.uniforms.uClouds.value = this.cloudRT.texture;
    this.compositeMat.uniforms.uViewport.value.set(w, h);
    const { left, top } = this.pillOrigin(w, h);
    this.compositeMat.uniforms.uPillRect.value.set(
      (left + PILL_W * 0.5) / w,
      1 - (top + PILL_H * 0.5) / h,
      PILL_W / w,
      PILL_H / h,
    );
    this.flavorPill?.setDpr(this.dpr);
  }

  // Đặt cung chọn sản phẩm lùi rộng sang trái, tạo khoảng thở lớn quanh chai 3D ở giữa
  private pillOrigin(w: number, h: number) {
    const left = w < 768 ? 8 : Math.max(20, Math.min(w * 0.1, w * 0.5 - 420));
    const top = Math.max(76, (h - PILL_H) * 0.48);
    return { left, top };
  }

  /** Cinematic low three-quarter framing; portrait pushes the bottle up to leave room for copy below. */
  private frameCamera() {
    this.placeCamera();
    // Cloud frame: rotate so the base view direction looks down -Z, and put the camera at
    // (0, 1.2, 0) in cloud units, 1.2 above the mean top of the cloud sea.
    const f = this.baseTarget.clone().sub(this.baseCamPos);
    const yaw = Math.atan2(f.x, -f.z);
    const rot = new Matrix4().makeRotationY(yaw);
    this.cloudRot.setFromMatrix4(rot);
    const camCloud = this.baseCamPos.clone().multiplyScalar(CLOUD_SCALE).applyMatrix3(this.cloudRot);
    const origin = new Vector3(0, 1.2, 0).sub(camCloud);
    this.cloudMat.uniforms.uCloudOrigin.value.copy(origin);
  }

  private placeCamera() {
    const dbg = this.opts.debugView && DEBUG_VIEWS[this.opts.debugView];
    if (dbg) {
      this.baseCamPos.set(...dbg.pos);
      this.baseTarget.set(...dbg.target);
      return;
    }
    if (this.portrait) {
      // aiming below the bottle centre lifts the bottle in frame, leaving room for copy below
      this.baseCamPos.set(0.12, 0.02, 0.50);
      this.baseTarget.set(0, 0.040, 0);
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

  // Quy đổi tọa độ con trỏ trình duyệt sang tọa độ nội bộ của cung chọn hương vị trên hero-canvas
  private hitTestPillAt(clientX: number, clientY: number): PillHit {
    if (!this.flavorPill || this.disposed) return null;
    const rect = this.opts.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const { left, top } = this.pillOrigin(rect.width, rect.height);
    return this.flavorPill.hitTest(x - left, y - top);
  }

  setPillHover(clientX: number, clientY: number): boolean {
    if (!this.flavorPill) return false;
    const hit = this.hitTestPillAt(clientX, clientY);
    const over = this.flavorPill.setHover(hit);
    // Chỉ vẽ lại khi ở chế độ reducedMotion tĩnh; không phá trạng thái tạm dừng WebGL khi cuộn hoặc rê chuột lên dock
    if (!this.running && this.opts.reducedMotion && !this.disposed) {
      this.flavorPill.update(1 / 60, true);
      this.renderFrame(this.frozenTime());
    }
    return over;
  }

  clearPillHover() {
    if (!this.flavorPill) return;
    this.flavorPill.setHover(null);
    if (!this.running && this.opts.reducedMotion && !this.disposed) {
      this.flavorPill.update(1 / 60, true);
      this.renderFrame(this.frozenTime());
    }
  }

  clickPill(clientX: number, clientY: number): PillHit {
    return this.hitTestPillAt(clientX, clientY);
  }

  // Đổi màu chất lỏng và tiêu đề nền theo sản phẩm mới, kèm cú xoay nhẹ tạo cảm giác carousel 3D
  setProduct(index: number, headline: string, liquid: HeroLiquidStyle, direction: -1 | 0 | 1 = 0) {
    if (this.disposed) return;
    this.opts.headline = headline;
    this.flavorPill?.setActiveIndex(index, !this.running || this.opts.reducedMotion);
    this.liquidColorTarget.set(liquid.color);
    this.liquidSheenTarget.set(liquid.sheenColor);
    this.liquidGlowTarget.set(liquid.glow);
    this.liquidRoughnessTarget = liquid.roughness;
    this.liquidOpacityTarget = liquid.opacity;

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
    // Nội suy mượt màu sắc, độ trong và ánh phát sáng của chất lỏng mỗi khung hình
    if (this.liquidMat && !this.pendingLiquidSwap) {
      const k = this.opts.reducedMotion ? 1 : 0.12;
      this.liquidMat.color.lerp(this.liquidColorTarget, k);
      this.liquidMat.sheenColor.lerp(this.liquidSheenTarget, k);
      this.liquidUniforms.uGlow.value.lerp(this.liquidGlowTarget, k);
      this.liquidMat.roughness += (this.liquidRoughnessTarget - this.liquidMat.roughness) * k;
      this.liquidMat.opacity += (this.liquidOpacityTarget - this.liquidMat.opacity) * k;
    }
    // Cập nhật tiến độ crossfade tiêu đề độc lập tần số quét (0.58 giây)
    if (this.headlineMix < 1) {
      this.headlineMix = Math.min(1, this.headlineMix + Math.min(0.05, this.lastAnimDt) / 0.58);
      this.backgroundMat.uniforms.uHeadlineMix.value = this.headlineMix;
      if (this.headlineMix >= 1 && this.prevHeadlineTex) {
        this.prevHeadlineTex.dispose();
        this.prevHeadlineTex = null;
        this.backgroundMat.uniforms.uHeadlinePrev.value = this.headlineTex;
      }
    }
    this.flavorPill?.update(this.lastAnimDt, this.opts.reducedMotion);
    // weightless float: every term is a harmonic of the loop, so the loop closes seamlessly
    const b = this.bottle;
    b.position.y = BOTTLE_WORLD_Y + motion * (0.0048 * Math.sin(w * 2 * t) + 0.0026 * Math.sin(w * 3 * t + 1.1));
    b.position.x = motion * 0.002 * Math.sin(w * t + 0.6);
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
    b.quaternion.copy(this.userQuat).multiply(this.spin360Quat).multiply(this.floatQuat);

    // camera glides alongside, independent from the bottle, plus cursor parallax
    const wc = (2 * Math.PI) / CAMERA_LOOP_SECONDS;
    this.pointer.lerp(this.pointerTarget, 0.045);
    const px = this.pointer.x, py = this.pointer.y;
    const glideX = motion * 0.010 * Math.sin(wc * t);
    const glideY = motion * 0.006 * Math.sin(wc * 2 * t + 1.3);
    const glideZ = motion * 0.012 * Math.sin(wc * t + 2.4);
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

    this.invProj.copy(this.camera.projectionMatrix).invert();
    this.camWorld.copy(this.camera.matrixWorld);
    this.camera.getWorldPosition(this.camPos);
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
    this.cloudMat.uniforms.uTime.value = t;
    this.compositeMat.uniforms.uTime.value = t;

    // 1. Mây nền độ phân giải thấp, chỉ cập nhật mỗi 3 khung hình
    if (!this.running || this.frameIndex % CLOUD_FRAME_INTERVAL === 0) {
      r.setRenderTarget(this.cloudRT);
      r.render(this.cloudScene, this.orthoCam);
    }
    this.frameIndex++;

    // 2. Cảnh chính HDR (trời + mây + tiêu đề + chai 3D)
    r.setRenderTarget(this.sceneRT);
    r.render(this.scene, this.camera);

    // 3. Composite + tone map + thanh chọn hương vị Liquid Glass ra màn hình
    r.setRenderTarget(null);
    r.render(this.compositeScene, this.orthoCam);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    window.clearTimeout(this.resizeTimer);
    this.sceneRT?.dispose();
    this.cloudRT?.dispose();
    this.headlineTex?.dispose();
    this.prevHeadlineTex?.dispose();
    this.flavorPill?.dispose();
    this.labelTex?.map.dispose();
    this.labelTex?.bump.dispose();
    this.noise?.dispose();
    this.envTex?.dispose();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat.dispose());
      }
    });
    this.cloudMat?.dispose();
    this.compositeMat?.dispose();
    this.renderer.dispose();
  }
}

