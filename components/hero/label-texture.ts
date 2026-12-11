import { CanvasTexture, SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three";

/**
 * Draws the bottle label into a canvas: off-white matte paper, clipped top-right corner,
 * cup logo, "11PM" wordmark, Instagram handle and the printed order details.
 * The canvas aspect matches the label mesh (46mm x 71mm). Transparent outside the paper,
 * so the material uses alphaTest to show the glass through the clipped corner.
 */

export interface LabelTextures {
  map: CanvasTexture;
  bump: CanvasTexture;
}

// CPU-backed canvases: uploading a GPU-backed 2D canvas into WebGL forces a blocking read-back
const CPU_CANVAS: CanvasRenderingContext2DSettings = { willReadFrequently: true };

const W = 1024;
const H = Math.round((1024 * 71) / 46);
const INK = "#3b2d25";
const INK_SOFT = "#6b5a4e";
const PAPER = "#f6f1e7";

async function loadLogo(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const GRAIN_TILE = 256;

/**
 * Adds signed per-pixel noise. The noise is generated once on a small tile and stamped
 * across the canvas by the compositor: brightening values go in with "lighter" (add),
 * darkening ones with "difference" (subtract, as the target is always brighter than the noise).
 * This avoids a multi-megapixel getImageData/putImageData loop on the main thread.
 */
function paperGrain(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  const tile = () => {
    const c = document.createElement("canvas");
    c.width = c.height = GRAIN_TILE;
    return c;
  };
  const pos = tile();
  const neg = tile();
  const pctx = pos.getContext("2d", CPU_CANVAS)!;
  const nctx = neg.getContext("2d", CPU_CANVAS)!;
  const pimg = pctx.createImageData(GRAIN_TILE, GRAIN_TILE);
  const nimg = nctx.createImageData(GRAIN_TILE, GRAIN_TILE);
  const pd = pimg.data;
  const nd = nimg.data;
  for (let i = 0; i < pd.length; i += 4) {
    const n = (Math.random() - 0.5) * strength;
    const d = n >= 0 ? pd : nd;
    const a = Math.abs(n);
    d[i] = a;
    d[i + 1] = a;
    d[i + 2] = a * 0.9;
    pd[i + 3] = 255;
    nd[i + 3] = 255;
  }
  pctx.putImageData(pimg, 0, 0);
  nctx.putImageData(nimg, 0, 0);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = ctx.createPattern(pos, "repeat")!;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "difference";
  ctx.fillStyle = ctx.createPattern(neg, "repeat")!;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function roundedCheck(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, checked: boolean) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK_SOFT;
  ctx.stroke();
  if (checked) {
    ctx.strokeStyle = "#c2412f";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - r * 0.95, y - r * 0.9);
    ctx.lineTo(x + r * 0.95, y + r * 0.9);
    ctx.moveTo(x + r * 0.95, y - r * 0.9);
    ctx.lineTo(x - r * 0.95, y + r * 0.9);
    ctx.stroke();
  }
}

function instagramGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = s * 0.11;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  const r = s * 0.28;
  ctx.beginPath();
  ctx.roundRect(-s / 2, -s / 2, s, s, r);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.27, -s * 0.27, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export async function buildLabelTextures(fontFamily: string, logoSrc: string): Promise<LabelTextures> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", CPU_CANVAS)!;
  const font = (weight: number, px: number) => `${weight} ${px}px ${fontFamily}`;

  const [logo] = await Promise.all([
    loadLogo(logoSrc),
    document.fonts.load(font(600, 60)).catch(() => undefined),
    document.fonts.load(font(500, 30)).catch(() => undefined),
    document.fonts.load(font(400, 30)).catch(() => undefined),
  ]);

  // paper shape with the clipped top-right corner
  const cut = W * 0.2;
  ctx.clearRect(0, 0, W, H);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W - cut, 0);
  ctx.lineTo(W, cut);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // faint warm gradient so the paper is not flat
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(214,190,160,0.25)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  paperGrain(ctx, W, H, 14);

  // thin printed fold line along the clipped corner
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W - cut - 12, 18);
  ctx.lineTo(W - 18, cut + 12);
  ctx.lineTo(W - 18, cut + 60);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = INK;

  // tiny arc "a milk tea by" above the cup logo
  const logoCX = W * 0.5;
  const logoCY = H * 0.145;
  const logoSize = W * 0.12;
  ctx.font = font(500, 19);
  const arc = "a milk tea by";
  const radius = logoSize * 0.95;
  const total = arc.length;
  const spread = 0.95;
  for (let i = 0; i < total; i++) {
    const a = -Math.PI / 2 + (i - (total - 1) / 2) * (spread / (total - 1));
    ctx.save();
    ctx.translate(logoCX + Math.cos(a) * radius, logoCY + Math.sin(a) * radius);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(arc[i], 0, 0);
    ctx.restore();
  }
  if (logo) {
    const lw = logoSize;
    const lh = (logo.naturalHeight / logo.naturalWidth) * lw;
    ctx.drawImage(logo, logoCX - lw / 2, logoCY - lh / 2, lw, lh);
  }

  // wordmark
  ctx.font = font(600, W * 0.235);
  ctx.fillText("11PM", W * 0.5, H * 0.335);

  // handle
  ctx.font = font(500, W * 0.052);
  instagramGlyph(ctx, W * 0.5 - W * 0.17, H * 0.43, W * 0.05);
  ctx.textAlign = "left";
  ctx.fillText("@11pm.cha", W * 0.5 - W * 0.12, H * 0.432);

  // order details, two columns
  const colL = W * 0.09;
  const colR = W * 0.55;
  let y = H * 0.545;
  ctx.font = font(500, W * 0.03);
  ctx.fillStyle = INK_SOFT;
  ctx.fillText("sweetness", colL, y);
  ctx.fillText("flavor", colR, y);

  ctx.fillStyle = INK;
  ctx.font = font(400, W * 0.04);
  const row = H * 0.043;
  const left = ["less sweet", "regular sweet"];
  const right: Array<[string, boolean]> = [["sương mai", true], ["hồng ngọc", false], ["gạo rang", false], ["hạt dẻ", false]];
  y += row * 0.95;
  left.forEach((t, i) => {
    ctx.fillText(t, colL, y + i * row);
    roundedCheck(ctx, W * 0.43, y + i * row, W * 0.014, false);
  });
  right.forEach(([t, c], i) => {
    ctx.fillText(t, colR, y + i * row);
    roundedCheck(ctx, W * 0.91, y + i * row, W * 0.014, c);
  });

  y += row * 4.4;
  ctx.fillStyle = INK_SOFT;
  ctx.font = font(500, W * 0.03);
  ctx.fillText("best before", colL, y);
  ctx.fillText("size", colR, y);
  ctx.fillStyle = INK;
  ctx.font = font(400, W * 0.04);
  ctx.fillText("1 to 2 days", colL, y + row * 0.9);
  ctx.fillText("320ml", colR, y + row * 0.9);

  // footer
  y = H * 0.905;
  ctx.font = font(500, W * 0.031);
  ctx.fillText("*Keep refrigerated below 5°C", colL, y);
  ctx.font = font(400, W * 0.027);
  ctx.fillStyle = INK_SOFT;
  ctx.fillText("Contact: @11pm.cha  ·  Shake gently before sipping", colL, y + row * 0.75);
  ctx.restore();

  const map = new CanvasTexture(canvas);
  map.flipY = false; // glTF UVs have v=0 at the top
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;

  // paper fibre bump
  const bc = document.createElement("canvas");
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext("2d", CPU_CANVAS)!;
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 512, 512);
  paperGrain(bctx, 512, 512, 90);
  const bump = new CanvasTexture(bc);
  bump.flipY = false;
  bump.wrapS = bump.wrapT = RepeatWrapping;
  bump.repeat.set(3, 4.6);

  return { map, bump };
}
