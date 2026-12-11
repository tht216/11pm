import {
  Matrix3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DepthTexture,
  DirectionalLight,
  Group,
  HalfFloatType,
  HemisphereLight,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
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
  Data3DTexture,
  CanvasTexture,
  Object3D,
  NearestFilter,
  SRGBColorSpace,
  UnsignedIntType,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildNoiseTexture } from "./noise";
import { buildLabelTextures } from "./label-texture";
import { buildHeadlineTexture, headlineLayout } from "./headline-texture";
import { BACKGROUND_FRAG, CLOUD_FRAG, COMPOSITE_FRAG, ENV_FRAG, ENV_VERT, FULLSCREEN_VERT } from "./shaders";

export interface HeroSceneOptions {
  canvas: HTMLCanvasElement;
  modelSrc: string;
  logoSrc: string;
  labelFont: string;
  headlineFont: string;
  headline: string;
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
  ultra: { cloudScale: 0.44, cloudSteps: 36, maxDpr: 1.5 },
  high: { cloudScale: 0.38, cloudSteps: 32, maxDpr: 1.25 },
  medium: { cloudScale: 0.32, cloudSteps: 28, maxDpr: 1.0 },
  low: { cloudScale: 0.24, cloudSteps: 22, maxDpr: 1.0 },
};
const QUALITY_ORDER: (keyof typeof QUALITY)[] = ["low", "medium", "high", "ultra"];
// clouds drift slowly, so the background volume is refreshed at half the frame rate
// Giới hạn chiều rộng buffer mây nhỏ gọn để mỗi khung hình chạy dưới 8ms không bị giật
const CLOUD_MAX_WIDTH = 560;
// Cập nhật mây mỗi 2 khung hình với chi phí thấp để giữ nhịp khung hình đều mượt
const CLOUD_FRAME_INTERVAL = 2;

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
  private depthRT!: WebGLRenderTarget;
  private cloudRT!: WebGLRenderTarget;
  private frontRT!: WebGLRenderTarget;

  private orthoCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private cloudScene = new Scene();
  private frontScene = new Scene();
  private compositeScene = new Scene();
  private cloudMat!: ShaderMaterial;
  private frontMat!: ShaderMaterial;
  private backgroundMat!: ShaderMaterial;
  private compositeMat!: ShaderMaterial;
  private depthMat = new MeshBasicMaterial();
  private liquidUniforms = { uSunDirView: { value: new Vector3() }, uGlow: { value: new Color(0.95, 0.42, 0.16) } };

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
      transmission: 1,
      thickness: 0.006,
      ior: 1.5,
      attenuationColor: new Color(0xf9efe2),
      attenuationDistance: 0.09,
      // Dùng kính trong suốt + clearcoat thay cho transmission để bỏ hẳn 1 pass render toàn cảnh mỗi khung hình
      transparent: true,
      opacity: 0.22,
      specularIntensity: 1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.4,
      depthWrite: false,
    });
    const liquid = new MeshPhysicalMaterial({
      color: new Color(0xbc9a78),
      roughness: 0.45,
      metalness: 0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.3,
      sheen: 0.15,
      sheenColor: new Color(0xffcf9a),
      sheenRoughness: 0.75,
      envMapIntensity: 0.45,
    });
    liquid.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDirView = this.liquidUniforms.uSunDirView;
      shader.uniforms.uGlow = this.liquidUniforms.uGlow;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 uSunDirView;\nuniform vec3 uGlow;",
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `
          {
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
    this.frontMat = new ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: CLOUD_FRAG,
      uniforms: cloudUniforms(),
      defines: { FRONT_ONLY: "" },
      depthTest: false,
      depthWrite: false,
    });
    const cloudMesh = new Mesh(tri, this.cloudMat);
    cloudMesh.frustumCulled = false;
    this.cloudScene.add(cloudMesh);
    const frontMesh = new Mesh(tri, this.frontMat);
    frontMesh.frustumCulled = false;
    this.frontScene.add(frontMesh);

    this.backgroundMat = new ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BACKGROUND_FRAG,
      uniforms: {
        ...camUniforms(),
        uClouds: { value: null as Texture | null },
        uCloudTexel: { value: new Vector2(1 / 512, 1 / 512) },
        uHeadline: { value: null as Texture | null },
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
        uFront: { value: null as Texture | null },
        uClouds: { value: null as Texture | null },
        uFrontTexel: { value: new Vector2(1 / 1024, 1 / 1024) },
        uExposure: { value: 1.0 },
        uTime: { value: 0 },
        uDebug: { value: this.opts.debugMode ?? 0 },
      },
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
    this.camera.fov = this.portrait ? 40 : 30;
    this.camera.updateProjectionMatrix();
    this.frameCamera();

    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);
    const cloudScale = Math.min(this.quality.cloudScale, CLOUD_MAX_WIDTH / pw);
    const cw = Math.max(2, Math.round(pw * cloudScale));
    const ch = Math.max(2, Math.round(ph * cloudScale));

    this.sceneRT?.dispose();
    this.depthRT?.dispose();
    this.cloudRT?.dispose();
    this.frontRT?.dispose();

    this.sceneRT = new WebGLRenderTarget(pw, ph, { type: HalfFloatType, format: RGBAFormat, samples: 2, depthBuffer: true, minFilter: LinearFilter, magFilter: LinearFilter });
    const depthTexture = new DepthTexture(pw, ph, UnsignedIntType);
    depthTexture.minFilter = NearestFilter;
    depthTexture.magFilter = NearestFilter;
    this.depthRT = new WebGLRenderTarget(pw, ph, { depthTexture, depthBuffer: true, minFilter: NearestFilter, magFilter: NearestFilter });
    // Bỏ MSAA HalfFloat resolve (rất nặng trên GPU tích hợp) và bỏ cấp phát depthRT/frontRT không còn dùng
    this.sceneRT = new WebGLRenderTarget(pw, ph, { type: HalfFloatType, format: RGBAFormat, depthBuffer: true, minFilter: LinearFilter, magFilter: LinearFilter });
    this.cloudRT = new WebGLRenderTarget(cw, ch, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    this.frontRT = new WebGLRenderTarget(pw, ph, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });

    this.cloudMat.uniforms.uDepth.value = depthTexture;
    this.frontMat.uniforms.uDepth.value = depthTexture;
    const steps = this.opts.debugSteps ?? this.quality.cloudSteps;
    this.cloudMat.uniforms.uSteps.value = steps;
    this.frontMat.uniforms.uSteps.value = steps;
    this.backgroundMat.uniforms.uClouds.value = this.cloudRT.texture;
    this.backgroundMat.uniforms.uCloudTexel.value.set(1 / cw, 1 / ch);
    this.compositeMat.uniforms.uFrontTexel.value.set(1 / pw, 1 / ph);
    this.compositeMat.uniforms.uScene.value = this.sceneRT.texture;
    this.compositeMat.uniforms.uFront.value = this.frontRT.texture;
    this.compositeMat.uniforms.uClouds.value = this.cloudRT.texture;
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
    this.frontMat.uniforms.uCloudOrigin.value.copy(origin);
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

  private async rebuildHeadline() {
    const layout = headlineLayout(this.width, this.height);
    const { texture, baseline } = await buildHeadlineTexture(this.opts.headline, this.opts.headlineFont, layout, this.dpr);
    if (this.disposed) {
      texture.dispose();
      return;
    }
    this.headlineTex?.dispose();
    this.headlineTex = texture;
    this.backgroundMat.uniforms.uHeadline.value = texture;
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

  private applyDragDelta(ry: number, rx: number) {
    // Nhân trước (premultiply) theo trục màn hình để kéo trái/phải/lên/xuống luôn đúng hướng nhìn
    this.dragQuatY.setFromAxisAngle(AXIS_Y, ry);
    this.dragQuatX.setFromAxisAngle(AXIS_X, rx);
    this.userQuatTarget.premultiply(this.dragQuatY).premultiply(this.dragQuatX).normalize();
  }

  private frozenTime() {
    return this.opts.debugTime ?? 4.2;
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
    this.floatEuler.set(
      motion * (0.045 * Math.sin(w * t + 0.4) + 0.018 * Math.sin(w * 3 * t + 2.2)),
      0.18 + motion * (0.26 * Math.sin(w * t) + 0.07 * Math.sin(w * 2 * t + 0.7)),
      motion * (0.055 * Math.sin(w * 2 * t + 2.0) + 0.012 * Math.sin(w * 5 * t)),
    );
    this.floatQuat.setFromEuler(this.floatEuler);
    b.quaternion.copy(this.userQuat).multiply(this.floatQuat);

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
    this.frontMat.uniforms.uTime.value = t;
    this.compositeMat.uniforms.uTime.value = t;

    // 1. bottle depth (layer 1 only)
    this.camera.layers.set(1);
    this.scene.overrideMaterial = this.depthMat;
    r.setRenderTarget(this.depthRT);
    r.clear();
    r.render(this.scene, this.camera);
    this.scene.overrideMaterial = null;
    this.camera.layers.set(0);

    // 2. background clouds at reduced resolution, refreshed every other frame (always when still)
    if (!this.running || this.frameIndex % CLOUD_FRAME_INTERVAL === 0) {
      r.setRenderTarget(this.cloudRT);
      r.render(this.cloudScene, this.orthoCam);
    }
    this.frameIndex++;

    // 3. mist in front of the bottle, full resolution, bottle pixels only
    r.setRenderTarget(this.frontRT);
    r.render(this.frontScene, this.orthoCam);

    // 4. main scene (sky + clouds + headline plane, bottle with transmission) in HDR
    r.setRenderTarget(this.sceneRT);
    r.render(this.scene, this.camera);

    // 5. composite + tone map to the canvas
    r.setRenderTarget(null);
    r.render(this.compositeScene, this.orthoCam);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    window.clearTimeout(this.resizeTimer);
    this.sceneRT?.dispose();
    this.depthRT?.dispose();
    this.cloudRT?.dispose();
    this.frontRT?.dispose();
    this.headlineTex?.dispose();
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
    this.frontMat?.dispose();
    this.compositeMat?.dispose();
    this.renderer.dispose();
  }
}

