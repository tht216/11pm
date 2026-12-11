import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";

/**
 * Renders the hero headline into a canvas that maps 1:1 onto a camera-locked plane,
 * so the lettering stays crisp at the current viewport size and device pixel ratio.
 */

export interface HeadlineLayout {
  /** canvas size in CSS px */
  width: number;
  height: number;
  /** band height as a fraction of the viewport height */
  bandFraction: number;
}

export function headlineLayout(vw: number, vh: number): HeadlineLayout {
  const safeW = Math.max(2, vw);
  const safeH = Math.max(2, vh);
  const portrait = safeH > safeW;
  const bandFraction = portrait ? 0.34 : 0.46;
  return { width: safeW, height: Math.max(2, Math.round(safeH * bandFraction)), bandFraction };
}

export async function buildHeadlineTexture(
  text: string,
  fontFamily: string,
  layout: HeadlineLayout,
  dpr: number,
): Promise<{ texture: CanvasTexture; fontPx: number; baseline: number }> {
  const maxW = 3072;
  const scale = Math.min(dpr, maxW / Math.max(1, layout.width));
  const W = Math.max(2, Math.round(layout.width * scale));
  const H = Math.max(2, Math.round(layout.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  // CPU-backed canvas: uploading a GPU-backed 2D canvas into WebGL forces a blocking read-back
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

  const portrait = layout.height / layout.bandFraction > layout.width;
  // Cỡ chữ khởi điểm và tự co theo chiều rộng/chiều cao thực tế để không bao giờ bị cắt dấu tiếng Việt
  let fontCss = Math.min(layout.width * (portrait ? 0.24 : 0.165), layout.height * 0.62);
  let fontPx = fontCss * scale;
  let font = `400 ${fontPx}px ${fontFamily}`;
  await document.fonts.load(font).catch(() => undefined);

  ctx.font = font;
  let metrics = ctx.measureText(text);
  const maxTextW = W * 0.88;
  if (metrics.width > maxTextW && metrics.width > 0) {
    const shrink = maxTextW / metrics.width;
    fontCss *= shrink;
    fontPx = fontCss * scale;
    font = `400 ${fontPx}px ${fontFamily}`;
    ctx.font = font;
    metrics = ctx.measureText(text);
  }

  let ascent = metrics.actualBoundingBoxAscent || fontPx * 0.88;
  let descent = metrics.actualBoundingBoxDescent || fontPx * 0.26;
  const maxTextH = H * 0.64;
  if (ascent + descent > maxTextH && ascent + descent > 0) {
    const shrink = maxTextH / (ascent + descent);
    fontCss *= shrink;
    fontPx = fontCss * scale;
    font = `400 ${fontPx}px ${fontFamily}`;
    ctx.font = font;
    metrics = ctx.measureText(text);
    ascent = metrics.actualBoundingBoxAscent || fontPx * 0.88;
    descent = metrics.actualBoundingBoxDescent || fontPx * 0.26;
  }

  ctx.clearRect(0, 0, W, H);
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const cx = W / 2;
  // Chừa khoảng trống phía trên cho thanh notch và phía dưới cho dấu nặng/chân chữ (g, ạ, ọ)
  const topPad = portrait ? H * 0.16 : H * 0.22;
  const bottomPad = H * 0.08;
  const availableH = Math.max(1, H - topPad - bottomPad - ascent - descent);
  const baseline = Math.min(H - descent - bottomPad, topPad + ascent + availableH * 0.45);

  // Mono-color translucent headline so the cloud background shows softly through the lettering
  ctx.fillStyle = "rgba(255, 250, 242, 0.68)";
  ctx.fillText(text, cx, baseline);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;

  // Đặt đường mặt nạ reveal ngay dưới chân chữ/dấu nặng thấp nhất để không bao giờ bị cắt đáy
  const lowestY = Math.min(H, baseline + descent + fontPx * 0.04);
  return { texture, fontPx: fontCss, baseline: Math.max(0, 1 - lowestY / H) };
}
