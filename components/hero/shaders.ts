/**
 * Lightweight GLSL for the hero: simple studio/warm environment map for glass reflections,
 * transparent headline plane, and final tone-mapped composite with alpha over DOM background.
 */

export const ENV_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Lightweight gradient sphere baked once into PMREM for realistic bottle glass reflections. */
export const ENV_FRAG = /* glsl */ `
uniform vec3 uSunDir;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 zenith  = vec3(0.08, 0.05, 0.04);
  vec3 mid     = vec3(0.55, 0.28, 0.14);
  vec3 horizon = vec3(1.25, 0.80, 0.48);
  vec3 floorCol = vec3(1.05, 0.72, 0.46);
  vec3 c = mix(horizon, mid, smoothstep(0.0, 0.14, y));
  c = mix(c, zenith, smoothstep(0.12, 0.48, y));
  c = mix(c, floorCol, smoothstep(0.02, -0.25, y));
  float sd = max(dot(d, uSunDir), 0.0);
  c += vec3(1.0, 0.75, 0.48) * (pow(sd, 64.0) * 2.2 + pow(sd, 8.0) * 0.25);
  gl_FragColor = vec4(c, 1.0);
}
`;

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

/** Transparent headline layer rendered behind the 3D bottle with masked rise & flavor crossfade. */
export const BACKGROUND_FRAG = /* glsl */ `
uniform sampler2D uHeadline;
uniform sampler2D uHeadlinePrev;
uniform float uHeadlineMix;   // 0..1 tiến độ chuyển tiếp tiêu đề cũ -> mới
uniform float uHeadlineDir;   // Hướng trượt ngang (-1 trái, +1 phải)
uniform float uBandStart;     // uv.y where the headline band begins
uniform float uBaseline;      // baseline of the lettering inside the band (0 = band bottom)
uniform float uReveal;        // 0..1 masked rise of the headline
uniform float uHeadlineOpacity; // 0..1 ẩn mượt tiêu đề khi chai bay sang trang Order
uniform float uHeadlineGain;
uniform float uTime;
varying vec2 vUv;

vec4 sampleHeadlineTex(sampler2D tex, vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(tex, uv);
}

vec4 headline(vec2 huv) {
  float local = clamp(uReveal * 1.35 - huv.x * 0.35, 0.0, 1.0);
  float e = 1.0 - pow(1.0 - local, 3.0);
  float overshoot = sin(local * 3.14159) * 0.03 * (1.0 - local);
  float shift = (1.0 - e) * 0.95 - overshoot;
  if (huv.y < uBaseline - 0.004) return vec4(0.0);
  float baseMask = smoothstep(uBaseline - 0.004, uBaseline + 0.004, huv.y);
  float sweep = smoothstep(0.0, 0.4, 1.0 - abs(fract(uTime * 0.04) * 2.4 - 0.7 - (huv.x - huv.y * 0.25)));
  float gain = uHeadlineGain * (1.0 + 0.12 * sweep);

  if (uHeadlineMix < 0.999) {
    float t = clamp(uHeadlineMix, 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - t, 3.0);
    float outAlpha = 1.0 - smoothstep(0.0, 0.72, ease);
    float inAlpha = smoothstep(0.12, 0.95, ease);
    vec2 outUv = vec2(huv.x + uHeadlineDir * ease * 0.34, huv.y + shift);
    vec2 inUv = vec2(huv.x - uHeadlineDir * (1.0 - ease) * 0.34, huv.y + shift);
    vec4 prevC = sampleHeadlineTex(uHeadlinePrev, outUv);
    vec4 nextC = sampleHeadlineTex(uHeadline, inUv);
    prevC.a *= outAlpha * baseMask;
    nextC.a *= inAlpha * baseMask;
    float sumA = prevC.a + nextC.a;
    float finalA = clamp(sumA - prevC.a * nextC.a, 0.0, 1.0);
    vec3 finalRgb = sumA > 0.001 ? (prevC.rgb * prevC.a + nextC.rgb * nextC.a) / sumA : vec3(0.0);
    return vec4(finalRgb * gain, finalA);
  }

  vec2 uv = vec2(huv.x, huv.y + shift);
  vec4 c = sampleHeadlineTex(uHeadline, uv);
  c *= baseMask;
  c.rgb *= gain;
  return c;
}

void main() {
  if (vUv.y <= uBandStart || uHeadlineOpacity <= 0.001) discard;
  vec4 h = headline(vec2(vUv.x, (vUv.y - uBandStart) / (1.0 - uBandStart)));
  h.a *= uHeadlineOpacity;
  if (h.a <= 0.001) discard;
  gl_FragColor = vec4(h.rgb * h.a, h.a);
}
`;

/** Final pass: ACES tone mapping with transparent alpha over DOM background. */
export const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D uScene;
uniform float uExposure;
varying vec2 vUv;

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  vec4 s = texture2D(uScene, vUv);
  float outA = clamp(s.a, 0.0, 1.0);
  vec3 outCol = vec3(0.0);

  if (outA > 0.001) {
    // Unpremultiply linear HDR color from transparent scene render target before tone mapping
    vec3 hdr = (s.rgb / outA) * uExposure;
    vec3 c = aces(hdr);
    c = mix(vec3(0.5), c, 1.08);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = clamp(mix(vec3(l), c, 1.12), 0.0, 1.0);
    outCol = toSRGB(c);
  }

  gl_FragColor = vec4(outCol, outA);
}
`;
