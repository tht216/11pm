/**
 * GLSL for the hero: procedural sunrise sky, raymarched volumetric clouds, background,
 * headline plane and the final tone-mapped composite. Colours are linear, HDR.
 */

export const SKY_GLSL = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise1(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash11(i), hash11(i + 1.0), f); }
float fbm1(float x) {
  return noise1(x) * 0.5 + noise1(x * 2.03 + 7.1) * 0.25 + noise1(x * 4.07 + 3.3) * 0.125 + noise1(x * 8.11 + 1.7) * 0.0625;
}
// Đa tầng nhiễu gờ sắc tạo đỉnh núi nhọn kiểu alpine thay vì đồi thoai thoải
float alpineRidge(float x) {
  float n = 0.0, a = 0.55, f = 1.0, w = 1.0;
  for (int i = 0; i < 5; i++) {
    float r = 1.0 - abs(2.0 * noise1(x * f + float(i) * 5.3) - 1.0);
    r = r * r * w;
    w = clamp(r * 1.8, 0.2, 1.0);
    n += a * r;
    a *= 0.48;
    f *= 2.15;
  }
  return n;
}

const vec3 SUN_COLOR = vec3(1.0, 0.70, 0.40);

vec3 skyGradient(vec3 d) {
  float y = d.y;
  vec3 zenith  = vec3(0.030, 0.018, 0.014);
  vec3 upper   = vec3(0.15, 0.080, 0.052);
  vec3 band    = vec3(0.80, 0.36, 0.14);
  vec3 horizon = vec3(1.30, 0.78, 0.40);
  vec3 c = mix(horizon, band, smoothstep(0.0, 0.05, y));
  c = mix(c, upper, smoothstep(0.035, 0.13, y));
  c = mix(c, zenith, smoothstep(0.12, 0.42, y));
  // sun-side warmth near the horizon
  float sunSide = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 3.0);
  c += vec3(0.35, 0.18, 0.06) * sunSide * (1.0 - smoothstep(0.0, 0.18, y));
  // below the horizon: warm mist (the cloud sea covers most of this anyway)
  vec3 mist = vec3(0.95, 0.60, 0.36);
  c = mix(c, mist, smoothstep(0.0, -0.12, y));
  return c;
}

// Tính độ cao 3 dãy núi (xa, giữa, gần) có khe thung lũng mở quanh mặt trời và đỉnh cao hai bên
float mountainH(float az, float sunAz, int layer) {
  float da = az - sunAz;
  float passDip = 0.45 + 0.55 * smoothstep(0.0, 0.42, abs(da));
  if (layer == 0) {
    return 0.048 + 0.095 * alpineRidge(az * 2.1 + 1.8) * passDip;
  }
  if (layer == 1) {
    float heroL = exp(-pow((da + 0.34) / 0.14, 2.0)) * 0.050;
    return 0.026 + 0.092 * alpineRidge(az * 3.1 + 8.7) * passDip + heroL;
  }
  float heroR = exp(-pow((da - 0.32) / 0.12, 2.0)) * 0.088;
  return 0.002 + 0.085 * alpineRidge(az * 4.2 + 20.5) * passDip + heroR;
}

// Đổ bóng 3D theo độ dốc sườn núi, rãnh đá chéo, viền sáng đỉnh và sương mù chân núi
vec3 shadeMountain(float az, float e, float r, float slope, float sunSign, vec3 darkCol, vec3 litCol, vec3 mistCol, float mistAmt) {
  float h = max(r - e, 0.0);
  float gully = alpineRidge(az * 15.0 + h * 18.0 * sunSign + 3.1) - alpineRidge(az * 15.0 - h * 12.0 + 9.7);
  float sunFace = smoothstep(-0.20, 0.28, slope * sunSign + gully * 0.48);
  vec3 col = mix(darkCol, litCol, sunFace * smoothstep(0.11, 0.0, h));
  // Vệt tuyết/đá bắt nắng trên các đỉnh núi cao
  float snow = smoothstep(0.58, 0.88, sunFace) * smoothstep(0.048, 0.004, h) * smoothstep(0.075, 0.135, r);
  col += vec3(1.15, 0.82, 0.52) * snow * 0.42;
  // Sương mù thung lũng tách lớp chiều sâu giữa các dãy núi
  float valleyMist = exp(-max(e - 0.012, 0.0) * 19.0) * mistAmt;
  col = mix(col, mistCol, clamp(valleyMist, 0.0, 0.82));
  // Viền sáng vàng dọc sống núi hướng mặt trời
  float rim = smoothstep(0.008, 0.0, h) * (0.30 + 0.70 * sunFace);
  col += vec3(1.25, 0.74, 0.36) * rim * 0.40;
  return col;
}

// returns colour; m = mountain mask (1 where a mountain is drawn)
vec3 mountains(vec3 d, vec3 base, out float m) {
  float az = atan(d.x, -d.z);
  float sunAz = atan(uSunDir.x, -uSunDir.z);
  float sunSign = clamp((az - sunAz) * 6.0, -1.0, 1.0);
  float e = d.y;
  float aa = 0.0020;
  float eps = 0.008;
  float r1 = mountainH(az, sunAz, 0);
  float r2 = mountainH(az, sunAz, 1);
  float r3 = mountainH(az, sunAz, 2);
  float s1 = (mountainH(az + eps, sunAz, 0) - mountainH(az - eps, sunAz, 0)) / (2.0 * eps);
  float s2 = (mountainH(az + eps, sunAz, 1) - mountainH(az - eps, sunAz, 1)) / (2.0 * eps);
  float s3 = (mountainH(az + eps, sunAz, 2) - mountainH(az - eps, sunAz, 2)) / (2.0 * eps);
  vec3 mistCol = mix(base, vec3(1.15, 0.68, 0.36), 0.55);
  vec3 far  = shadeMountain(az, e, r1, s1, sunSign, vec3(0.32, 0.16, 0.10), vec3(0.68, 0.36, 0.19), mistCol, 0.78);
  vec3 mid  = shadeMountain(az, e, r2, s2, sunSign, vec3(0.16, 0.08, 0.052), vec3(0.46, 0.22, 0.11), mistCol, 0.58);
  vec3 near = shadeMountain(az, e, r3, s3, sunSign, vec3(0.07, 0.035, 0.025), vec3(0.32, 0.14, 0.07), mistCol, 0.38);
  float m1 = 1.0 - smoothstep(r1 - aa, r1 + aa, e);
  float m2 = 1.0 - smoothstep(r2 - aa, r2 + aa, e);
  float m3 = 1.0 - smoothstep(r3 - aa, r3 + aa, e);
  vec3 c = base;
  c = mix(c, far, m1);
  c = mix(c, mid, m2);
  c = mix(c, near, m3);
  m = max(m1, max(m2, m3));
  return c;
}

vec3 skyColor(vec3 d, float time) {
  vec3 c = skyGradient(d);
  float sd = max(dot(d, uSunDir), 0.0);
  float m;
  c = mountains(d, c, m);

  // sun disc + glow (HDR)
  vec3 glow = SUN_COLOR * (pow(sd, 1600.0) * 30.0 + pow(sd, 140.0) * 3.0 + pow(sd, 16.0) * 0.45 + pow(sd, 4.0) * 0.08);
  // light rays fanning out from the sun
  vec3 rx = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir));
  vec3 ry = cross(uSunDir, rx);
  vec2 off = vec2(dot(d, rx), dot(d, ry));
  float ang = atan(off.y, off.x);
  float rays = fbm1(ang * 6.0 + 13.0 + time * 0.012);
  rays = smoothstep(0.40, 0.85, rays) * pow(sd, 10.0) * smoothstep(-0.03, 0.10, d.y) * 0.55;
  c += (glow + SUN_COLOR * rays) * (1.0 - 0.82 * m);

  // stars high in the dawn sky
  vec2 sp = vec2(atan(d.x, d.z) * 62.0, asin(clamp(d.y, -1.0, 1.0)) * 46.0);
  vec2 cell = floor(sp);
  vec2 f = fract(sp) - 0.5;
  float h = hash21(cell);
  vec2 jit = vec2(hash21(cell + 1.3), hash21(cell + 7.7)) - 0.5;
  float dist = length(f - jit * 0.8);
  float star = smoothstep(0.10, 0.0, dist) * step(0.945, h) * (0.55 + 0.45 * sin(time * 1.3 + h * 60.0));
  star *= smoothstep(0.14, 0.45, d.y) * (1.0 - m);
  c += vec3(1.0, 0.92, 0.8) * star * 0.9;
  return c;
}
`;

export const ENV_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Sphere seen from inside, used to bake the PMREM environment map for reflections. */
export const ENV_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;
varying vec3 vDir;
${SKY_GLSL}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyColor(d, uTime);
  // a bright cloud floor so the underside of the bottle picks up warm bounce
  vec3 floorCol = vec3(1.15, 0.78, 0.50);
  c = mix(c, floorCol, smoothstep(0.02, -0.25, d.y));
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

const VIEW_RAY_GLSL = /* glsl */ `
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
vec3 viewRay(vec2 uv, out vec3 dirView) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec4 v = uInvProj * ndc;
  dirView = normalize(v.xyz / v.w);
  return normalize((uCamWorld * vec4(dirView, 0.0)).xyz);
}
`;

/**
 * Volumetric clouds, premultiplied colour + transmittance in alpha.
 *   default:    the whole march ignoring the bottle, at reduced resolution (background)
 *   FRONT_ONLY: the march stopped at the bottle depth, full resolution, bottle pixels only (mist in front)
 */
export const CLOUD_FRAG = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform sampler2D uDepth;
uniform vec3 uCamPos;
uniform float uNear;
uniform float uFar;
uniform float uTime;
uniform vec3 uSunDir;       // world space
uniform mat3 uCloudRot;     // world -> view-aligned cloud frame (view centre looks down -Z)
uniform float uScale;       // cloud units per metre
uniform vec3 uCloudOrigin;  // cloud-space offset applied after rotation
uniform int uSteps;
varying vec2 vUv;
${VIEW_RAY_GLSL}

float remap(float v, float a, float b, float c, float d) { return c + (v - a) / (b - a) * (d - c); }
float sat(float v) { return clamp(v, 0.0, 1.0); }

const vec3 WIND = vec3(0.030, 0.0, 0.012);

// Khối mây nền (biển mây trũng giữa + các tháp cumulus hai bên), tái sử dụng 1 mẫu nhiễu để chạy nhanh
float baseShape(vec3 p, vec3 q, float seaNoise) {
  float valley = smoothstep(1.2, 6.5, abs(p.x)) * 0.85;
  float seaH = -1.15 + valley + (seaNoise - 0.5) * 1.55 + 0.22 * sin(q.x * 0.45 + q.z * 0.35);
  float sea = (seaH - p.y) * 0.65;
  sea = min(sea, (p.y - (seaH - 3.2)) * 0.8);

  // Tháp mây cumulus dựng khung hai bên trái/phải, giữ vùng giữa thoáng cho mặt trời và chai trà
  float tw = -10.0;
  // Bỏ qua kiểm tra tháp mây ở vùng thung lũng giữa để giảm phép tính sqrt mỗi bước raymarch
  if (abs(p.x) > 1.5) {
    if (p.x < 0.0) {
      tw = max(tw, 1.0 - length((p - vec3(-5.6,  1.2, -8.5)) / vec3(2.8, 3.6, 2.6)));
      tw = max(tw, 1.0 - length((p - vec3(-3.8, -0.3, -9.5)) / vec3(2.0, 2.1, 2.0)));
      tw = max(tw, 1.0 - length((p - vec3(-6.2, -1.1, -15.5)) / vec3(4.5, 2.5, 3.6)));
      tw = max(tw, 1.0 - length((p - vec3(-5.8, -1.3, -3.5)) / vec3(2.8, 1.8, 2.6)));
    } else {
      tw = max(tw, 1.0 - length((p - vec3( 6.2,  1.4, -9.0)) / vec3(2.9, 3.9, 2.7)));
      tw = max(tw, 1.0 - length((p - vec3( 4.2, -0.5, -10.5)) / vec3(2.1, 2.0, 2.1)));
      tw = max(tw, 1.0 - length((p - vec3( 6.8, -1.0, -15.5)) / vec3(4.5, 2.6, 3.6)));
      tw = max(tw, 1.0 - length((p - vec3( 6.0, -1.4, -3.5)) / vec3(3.0, 1.8, 2.6)));
    }
  }

  // Trộn mượt giữa biển mây và tháp mây để nối khối tự nhiên
  float k = 0.35;
  float h = clamp(0.5 + 0.5 * (tw - sea) / k, 0.0, 1.0);
  return mix(sea, tw, h) + k * h * (1.0 - h);
}

// Phiên bản nhẹ (1 lần đọc 3D texture) dùng cho light march để tối ưu FPS
float cloudFieldFast(vec3 p) {
  vec3 q = p + WIND * uTime;
  vec3 n = texture(uNoise, q * 0.13).rgb;
  float base = baseShape(p, q, n.b);
  if (base < -0.55) return base;
  return base + (n.r - 0.5) * 0.42 + (n.g - 0.45) * 0.28;
}

// Trường mật độ có dấu: chuyển mượt chi tiết sang tầng Worley lớn hơn ở xa (LOD) để không bị đốm hạt
float cloudField(vec3 p, float t) {
  vec3 q = p + WIND * uTime;
  vec3 n1 = texture(uNoise, q * 0.13).rgb;
  float base = baseShape(p, q, n1.b);
  if (base < -0.55) return base;
  float lod = 1.0 - smoothstep(8.0, 17.0, t);
  float b1 = lod > 0.01 ? texture(uNoise, q * 0.34 + vec3(0.0, uTime * 0.005, 0.0)).g : 0.45;
  return base + (n1.r - 0.5) * 0.40 + (b1 - 0.45) * (0.36 * lod) + (n1.g - 0.45) * (0.26 * (1.0 - lod));
}

float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * 3.14159 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }

float lightMarch(vec3 p, vec3 sun) {
  float tau = 0.0;
  float st = 0.28;
  for (int i = 0; i < 3; i++) {
    p += sun * st;
    float f = cloudFieldFast(p);
    tau += smoothstep(0.0, 0.22, f) * st;
    st *= 1.9;
  }
  return tau;
}

void main() {
  vec3 dirV;
  vec3 rdW = viewRay(vUv, dirV);
  vec3 rd = uCloudRot * rdW;
  vec3 ro = uCloudRot * (uCamPos * uScale) + uCloudOrigin;
  vec3 sun = uCloudRot * uSunDir;
  // Thoát sớm hoàn toàn với tia hướng lên vùng trời quang phía trên giữa không có mây
  if (rd.y > 0.34 && abs(rd.x) < 0.32) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

  float cosTheta = dot(rd, sun);
  float fwdPhase = clamp(hg(cosTheta, 0.55) * 1.4, 0.0, 1.2);
  vec3 shadowCol = vec3(0.055, 0.024, 0.018);
  vec3 midCol    = vec3(0.38,  0.16,  0.085);
  vec3 litCol    = vec3(1.15,  0.58,  0.26);
  vec3 rimCol    = vec3(1.85,  1.22,  0.65);
  vec3 haze      = vec3(1.05,  0.58,  0.30) * 0.78;
  // Hệ số hấp thụ cao tạo bề mặt khối mây cumulus đặc và rõ hình
  float sigma = 4.8;
  float stepScale = 52.0 / float(max(uSteps, 1));

  vec3 col = vec3(0.0);
  float T = 1.0;
  // Không dùng jitter ngẫu nhiên + nội suy điểm chạm biên f = 0 để mây mịn tuyệt đối, không bị đốm hạt
  float t = 0.25;
  float prevF = -1.0;
  float prevStep = 0.0;
  bool entered = false;
  for (int i = 0; i < 72; i++) {
    if (i >= uSteps) break;
    float baseDt = (0.10 + t * 0.032) * stepScale;
    vec3 p = ro + rd * t;
    float f = cloudField(p, t);
    if (f > 0.0) {
      if (!entered && prevF < 0.0 && prevStep > 0.0) {
        float frac = f / (f - prevF);
        t -= prevStep * frac;
        p = ro + rd * t;
        f = max(cloudField(p, t), 0.02);
      }
      entered = true;
      float edgeW = mix(0.24, 0.45, smoothstep(8.0, 20.0, t));
      float dens = smoothstep(0.0, edgeW, f) * (1.0 - smoothstep(20.0, 27.0, t));
      if (dens > 0.002) {
        float tau = lightMarch(p, sun);
        // Đạo hàm theo tia nắng giúp từng búp mây nổi khối cầu 3D rõ nét
        float sunGrad = clamp((f - cloudField(p + sun * 0.22, t)) * 2.8, -1.0, 1.0);
        float sunFace = smoothstep(-0.35, 0.75, sunGrad);
        float heightF = sat((p.y + 2.4) / 4.0);

        float directT = exp(-tau * 2.4);
        float multiT  = exp(-tau * 0.70) * 0.35;
        float rim     = exp(-tau * 3.2) * (0.35 + 0.65 * sunFace) * (0.4 + 1.4 * fwdPhase);

        vec3 amb      = mix(shadowCol, midCol, heightF * 0.7 + sunFace * 0.3);
        vec3 sunLight = litCol * (directT * (0.35 + 0.65 * sunFace) + multiT * (0.3 + 0.4 * heightF));
        vec3 S        = amb + sunLight + rimCol * rim * 0.55;
        S = mix(S, haze, smoothstep(9.0, 26.0, t) * 0.55);

        float dt = 0.14 * stepScale;
        float Ts = exp(-dens * dt * sigma);
        col += T * S * (1.0 - Ts);
        T *= Ts;
        prevF = f;
        prevStep = dt;
        t += dt;
      } else {
        prevF = f;
        prevStep = baseDt;
        t += baseDt;
      }
    } else {
      entered = false;
      prevF = f;
      // Bước nhảy theo trường khoảng cách SDF giúp tia luôn đi tới hết chân trời mà không hết bước đột ngột
      float stepSize = max(baseDt * 0.65, -f * 0.95);
      prevStep = stepSize;
      t += stepSize;
    }
    if (T < 0.015 || t > 27.0) break;
  }
  gl_FragColor = vec4(col, T);
}
`;

/** Opaque background plane: sky + background clouds. Lives in the main scene so glass can refract it. */
export const BACKGROUND_FRAG = /* glsl */ `
uniform sampler2D uClouds;
uniform vec2 uCloudTexel;
uniform sampler2D uHeadline;
uniform sampler2D uHeadlinePrev;
uniform float uHeadlineMix;   // 0..1 tiến độ chuyển tiếp tiêu đề cũ -> mới
uniform float uHeadlineDir;   // Hướng trượt ngang (-1 trái, +1 phải)
uniform float uBandStart;   // uv.y where the headline band begins
uniform float uBaseline;    // baseline of the lettering inside the band (0 = band bottom)
uniform float uReveal;      // 0..1 masked rise of the headline
uniform float uHeadlineGain;
uniform vec3 uSunDir;
uniform float uTime;
varying vec2 vUv;
${VIEW_RAY_GLSL}
${SKY_GLSL}

vec4 sampleHeadlineTex(sampler2D tex, vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(tex, uv);
}

vec4 headline(vec2 huv) {
  // per-column stagger: left letters rise first, with a soft settle
  float local = clamp(uReveal * 1.35 - huv.x * 0.35, 0.0, 1.0);
  float e = 1.0 - pow(1.0 - local, 3.0);
  float overshoot = sin(local * 3.14159) * 0.03 * (1.0 - local);
  float shift = (1.0 - e) * 0.95 - overshoot;
  // the lettering rises out of an invisible line at its own baseline
  if (huv.y < uBaseline - 0.004) return vec4(0.0);
  float baseMask = smoothstep(uBaseline - 0.004, uBaseline + 0.004, huv.y);
  float sweep = smoothstep(0.0, 0.4, 1.0 - abs(fract(uTime * 0.04) * 2.4 - 0.7 - (huv.x - huv.y * 0.25)));
  float gain = uHeadlineGain * (1.0 + 0.12 * sweep);

  // Chuyển tiếp mượt giữa tiêu đề cũ và mới bằng crossfade alpha + trượt nhẹ theo hướng chọn
  if (uHeadlineMix < 0.999) {
    float t = clamp(uHeadlineMix, 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - t, 3.0);
    float outAlpha = 1.0 - smoothstep(0.0, 0.68, ease);
    float inAlpha = smoothstep(0.14, 0.96, ease);
    vec2 outUv = vec2(huv.x + uHeadlineDir * ease * 0.045, huv.y + shift - ease * 0.05);
    vec2 inUv = vec2(huv.x - uHeadlineDir * (1.0 - ease) * 0.045, huv.y + shift + (1.0 - ease) * 0.085);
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
  // Lọc 4 điểm bán texel (0.5 texel) khử sạch đốm răng cưa ở xa mà vẫn giữ rìa mây sắc nét
  vec2 h = uCloudTexel * 0.5;
  vec4 c = (texture2D(uClouds, vUv + vec2(-h.x, -h.y))
          + texture2D(uClouds, vUv + vec2( h.x, -h.y))
          + texture2D(uClouds, vUv + vec2(-h.x,  h.y))
          + texture2D(uClouds, vUv + vec2( h.x,  h.y))) * 0.25;
  // Chỉ tính bầu trời và dãy núi ở những pixel chưa bị mây đặc che kín
  vec3 col = c.rgb;
  if (c.a > 0.01) {
    vec3 dv;
    vec3 d = viewRay(vUv, dv);
    col += skyColor(d, uTime) * c.a;
  }
  if (vUv.y > uBandStart) {
    vec4 h = headline(vec2(vUv.x, (vUv.y - uBandStart) / (1.0 - uBandStart)));
    col = mix(col, h.rgb, h.a);
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Final pass: scene (HDR) under the foreground mist, ACES tone mapping, warm vignette. */
export const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uClouds;
uniform float uExposure;
uniform float uTime;
uniform int uDebug;
uniform sampler2D uPillTex;
uniform vec4 uPillRect;
uniform vec2 uViewport;
uniform float uPillAlpha;
varying vec2 vUv;

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  vec3 scene = texture2D(uScene, vUv).rgb;
  if (uDebug == 1) { vec4 c = texture2D(uClouds, vUv); gl_FragColor = vec4(toSRGB(aces(c.rgb * uExposure)), 1.0); return; }
  if (uDebug == 2) { vec4 c = texture2D(uClouds, vUv); gl_FragColor = vec4(vec3(c.a), 1.0); return; }
  if (uDebug == 5) { gl_FragColor = vec4(toSRGB(aces(scene * uExposure)), 1.0); return; }
  vec3 hdr = scene;
  hdr *= uExposure;
  // gentle warm vignette
  vec2 q = vUv - 0.5;
  float vig = 1.0 - dot(q, q) * 0.55;
  hdr *= vig;
  vec3 c = aces(hdr);
  // gentle grade: a touch more contrast and warmth-preserving saturation
  c = mix(vec3(0.5), c, 1.08);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(mix(vec3(l), c, 1.12), 0.0, 1.0);
  // very fine grain to keep gradients from banding
  float g = fract(sin(dot(vUv * vec2(1431.0, 2367.0) + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  c += (g - 0.5) * (1.5 / 255.0);
  vec3 outCol = toSRGB(c);

  // Vẽ thanh chọn hương vị dạng cung tròn trực tiếp trong pass WebGL cuối (chỉ 1 lần đọc texture)
  if (uPillAlpha > 0.001) {
    vec2 pillUv = (vUv - uPillRect.xy) / uPillRect.zw + 0.5;
    if (pillUv.x >= 0.0 && pillUv.x <= 1.0 && pillUv.y >= 0.0 && pillUv.y <= 1.0) {
      vec4 ui = texture2D(uPillTex, pillUv);
      outCol = mix(outCol, ui.rgb, ui.a * uPillAlpha);
    }
  }
  gl_FragColor = vec4(outCol, 1.0);
}
`;
