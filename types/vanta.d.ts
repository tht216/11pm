declare module "vanta/dist/vanta.clouds.min" {
  export interface VantaCloudsOptions {
    el: HTMLElement;
    THREE: typeof import("three");
    mouseControls?: boolean;
    touchControls?: boolean;
    gyroControls?: boolean;
    minHeight?: number;
    minWidth?: number;
    backgroundColor?: number;
    skyColor?: number;
    cloudColor?: number;
    cloudShadowColor?: number;
    sunColor?: number;
    sunGlareColor?: number;
    sunlightColor?: number;
    speed?: number;
    scale?: number;
    scaleMobile?: number;
  }

  export interface VantaEffect {
    destroy: () => void;
    resize: () => void;
    setOptions: (options: Partial<VantaCloudsOptions>) => void;
    uniforms?: Record<string, { type: string; value: unknown }>;
    isOnScreen?: () => boolean;
    renderer?: {
      render: (scene: unknown, camera: unknown) => void;
    };
  }

  const CLOUDS: (options: VantaCloudsOptions) => VantaEffect;
  export default CLOUDS;
}
