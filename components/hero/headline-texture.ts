import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";

/**
 * Renders the "SIP SLOW" headline into a canvas that maps 1:1 onto a camera-locked plane,
 * so the lettering stays crisp at the current viewport size and device pixel ratio.
 * Cream lettering with a warm dimensional extrusion and a golden sunlight gradient.
 */

export interface HeadlineLayout {
  /** canvas size in CSS px */
  width: number;
  height: number;
  /** band height as a fraction of the viewport height */
  bandFraction: number;
}

export function headlineLayout(vw: number, vh: number): HeadlineLayout {
  const portrait = vh > vw;
  const bandFraction = portrait ? 0.34 : 0.42;
  return { width: vw, height: Math.round(vh * bandFraction), bandFraction };
}

export async function buildHeadlineTexture(
  text: string,
  fontFamily: string,
  layout: HeadlineLayout,
  dpr: number,
): Promise<{ texture: CanvasTexture; fontPx: number; baseline: number }> {
  const maxW = 3072;
  const scale = Math.min(dpr, maxW / layout.width);
  const W = Math.round(layout.width * scale);
  const H = Math.round(layout.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const portrait = layout.height / layout.bandFraction > layout.width;
  // Thu nhẹ cỡ chữ desktop để tiêu đề nằm gọn dưới phần khuyết top bar
  const fontCss = Math.min(layout.width * (portrait ? 0.285 : 0.18), layout.height * 0.82);
  const fontPx = fontCss * scale;
  const font = `400 ${fontPx}px ${fontFamily}`;
  await document.fonts.load(font);

  ctx.clearRect(0, 0, W, H);
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const cx = W / 2;
  // Đẩy chữ xuống thấp hơn một chút để không chạm thanh notch ở giữa phía trên
  const capH = ctx.measureText(text).actualBoundingBoxAscent || fontPx * 0.9;
  const baseline = (portrait ? H * 0.66 : H * 0.63) + capH / 2;

  // soft warm glow behind the letters (sunlight bloom)
  ctx.save();
  ctx.shadowColor = "rgba(255, 190, 120, 0.55)";
  ctx.shadowBlur = fontPx * 0.12;
  ctx.fillStyle = "rgba(255, 220, 170, 0.0)";
  ctx.fillText(text, cx, baseline);
  ctx.restore();

  // dimensional extrusion: stacked copies stepping down-right in deep amber
  const depth = Math.max(2, Math.round(fontPx * 0.028));
  for (let i = depth; i >= 1; i--) {
    const a = 0.08 + (0.32 * (depth - i)) / depth;
    ctx.fillStyle = `rgba(110, 62, 28, ${a.toFixed(3)})`;
    ctx.fillText(text, cx + i * 0.55, baseline + i);
  }

  // main face: cream to golden gradient
  const top = baseline - capH;
  const grad = ctx.createLinearGradient(0, top, 0, baseline);
  grad.addColorStop(0.0, "#fff8e8");
  // grad.addColorStop(0.45, "#fbe9c6");
  // grad.addColorStop(0.8, "#f1cf95");
  grad.addColorStop(1.0, "#e8bf7e");
  ctx.fillStyle = grad;
  ctx.fillText(text, cx, baseline);

  // delicate golden edge light along the top of each letter
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  const hl = ctx.createLinearGradient(0, top, 0, top + fontPx * 0.22);
  hl.addColorStop(0, "rgba(255,255,255,0.55)");
  hl.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = hl;
  ctx.fillRect(0, 0, W, H);
  // warm sun tint sweeping from the lower right
  const sun = ctx.createLinearGradient(W * 0.3, baseline, W * 0.8, top);
  sun.addColorStop(0, "rgba(255,170,80,0.18)");
  sun.addColorStop(0.5, "rgba(255,200,120,0.0)");
  sun.addColorStop(1, "rgba(255,230,170,0.22)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  // baseline measured from the bottom of the band, as a 0..1 fraction (slightly below the
  // true baseline so round letter bottoms are not clipped)
  return { texture, fontPx: fontCss, baseline: 1 - (baseline + fontPx * 0.03) / H };
}
