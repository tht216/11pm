import { CanvasTexture, LinearFilter } from "three";
import type { HeroProduct } from "./hero-products";

export const PILL_W = 240;
export const PILL_H = 420;

// Cung tròn rộng và cao hơn, mở rộng ra xa chai 3D giống bố cục minh họa
const ARC_CX = 640;
const ARC_CY = PILL_H / 2;
const ARC_R = 460;
const NODE_ANGLES = [Math.PI + 0.3, Math.PI + 0.1, Math.PI - 0.1, Math.PI - 0.3];
const ARC_START = Math.PI + 0.44;
const ARC_END = Math.PI - 0.44;
const NODE_GAP_ANGLE = 0.056; // Khoảng hở mảnh quanh mỗi nút tròn để đường cung không xuyên qua nút

const PRODUCT_SUBTITLES: Record<string, string> = {
  "suong-mai": "Dark Roast",
  "gao-rang": "Toasted Rice",
  "trang-ngot": "Honey Milk",
  fruit: "Clear Tea",
};

export type PillHit = { kind: "prev" } | { kind: "next" } | { kind: "item"; index: number } | null;

// Vẽ biểu tượng ngôi sao 6 cánh mảnh ở tâm nút tròn giống thiết kế mẫu
function drawStarMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    ctx.beginPath();
    ctx.moveTo(cx - dx, cy - dy);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
  }
  ctx.restore();
}

// Vẽ bộ chọn sản phẩm dạng cung tròn dọc lên CanvasTexture ẩn để composite trực tiếp trong WebGL hero-canvas
export class FlavorPillOverlay {
  readonly texture: CanvasTexture;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private products: HeroProduct[];
  private fontFamily: string;
  private dpr: number;
  private activeIndex = 0;
  private expand: number[];
  private hoverItem: number[];
  private targetHover: PillHit = null;
  private dirty = true;

  constructor(products: HeroProduct[], fontFamily: string, dpr: number) {
    this.products = products;
    this.fontFamily = fontFamily || "system-ui, sans-serif";
    this.dpr = Math.min(Math.max(dpr, 1), 2);
    this.expand = products.map((_, i) => (i === 0 ? 1 : 0));
    this.hoverItem = products.map(() => 0);

    this.canvas = document.createElement("canvas");
    this.canvas.width = Math.round(PILL_W * this.dpr);
    this.canvas.height = Math.round(PILL_H * this.dpr);
    this.ctx = this.canvas.getContext("2d")!;

    // Giữ NoColorSpace để giá trị sRGB từ 2D canvas hòa trộn trực tiếp sau bước toSRGB() của shader
    this.texture = new CanvasTexture(this.canvas);
    this.texture.minFilter = LinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.generateMipmaps = false;

    this.redraw();
  }

  setDpr(dpr: number) {
    const next = Math.min(Math.max(dpr, 1), 2);
    if (Math.abs(next - this.dpr) < 0.05) return;
    this.dpr = next;
    this.canvas.width = Math.round(PILL_W * this.dpr);
    this.canvas.height = Math.round(PILL_H * this.dpr);
    this.dirty = true;
    this.redraw();
  }

  setActiveIndex(index: number, instant = false) {
    this.activeIndex = index;
    if (instant) {
      for (let i = 0; i < this.expand.length; i++) {
        this.expand[i] = i === index ? 1 : 0;
      }
      this.redraw();
    } else {
      this.dirty = true;
    }
  }

  setHover(hit: PillHit): boolean {
    const prev = this.targetHover;
    const changed =
      prev?.kind !== hit?.kind ||
      (prev?.kind === "item" && hit?.kind === "item" && prev.index !== hit.index);
    if (changed) {
      this.targetHover = hit;
      this.dirty = true;
    }
    return hit !== null;
  }

  private nodePos(index: number) {
    const angle = NODE_ANGLES[index] ?? Math.PI;
    return {
      x: ARC_CX + ARC_R * Math.cos(angle),
      y: ARC_CY - ARC_R * Math.sin(angle),
      angle,
    };
  }

  hitTest(localX: number, localY: number): PillHit {
    if (localX < 0 || localX > PILL_W || localY < 0 || localY > PILL_H) return null;
    for (let i = 0; i < this.products.length; i++) {
      const { x, y } = this.nodePos(i);
      if (localX >= 16 && localX <= x + 24 && Math.abs(localY - y) <= 30) {
        return { kind: "item", index: i };
      }
    }
    return null;
  }

  // Chỉ vẽ lại và tải texture lên GPU khi trạng thái chọn/hover đang chuyển động
  update(dtSec: number, reducedMotion: boolean) {
    if (!this.dirty) return;
    const dt = Math.min(0.05, Math.max(1 / 240, dtSec));
    const kExpand = reducedMotion ? 1 : 1 - Math.exp(-14 * dt);
    const kHover = reducedMotion ? 1 : 1 - Math.exp(-18 * dt);

    let settled = true;
    for (let i = 0; i < this.products.length; i++) {
      const targetE = i === this.activeIndex ? 1 : 0;
      const diffE = targetE - this.expand[i];
      if (Math.abs(diffE) > 0.001) {
        this.expand[i] += diffE * kExpand;
        settled = false;
      } else {
        this.expand[i] = targetE;
      }

      const targetH = this.targetHover?.kind === "item" && this.targetHover.index === i ? 1 : 0;
      const diffH = targetH - this.hoverItem[i];
      if (Math.abs(diffH) > 0.001) {
        this.hoverItem[i] += diffH * kHover;
        settled = false;
      } else {
        this.hoverItem[i] = targetH;
      }
    }

    this.redraw();
    this.dirty = !settled;
  }

  private redraw() {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, PILL_W, PILL_H);

    // Vẽ đường cung mảnh chia đoạn ngắt gọn quanh từng nút tròn (giống mẫu)
    const count = Math.min(this.products.length, NODE_ANGLES.length);
    ctx.save();
    ctx.strokeStyle = "rgba(255, 244, 225, 0.48)";
    ctx.lineWidth = 1.25;
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(45, 27, 18, 0.28)";
    ctx.shadowBlur = 4;

    const segments: [number, number][] = [];
    if (count > 0) {
      segments.push([ARC_START, NODE_ANGLES[0] + NODE_GAP_ANGLE]);
      for (let i = 0; i < count - 1; i++) {
        segments.push([NODE_ANGLES[i] - NODE_GAP_ANGLE, NODE_ANGLES[i + 1] + NODE_GAP_ANGLE]);
      }
      segments.push([NODE_ANGLES[count - 1] - NODE_GAP_ANGLE, ARC_END]);
    }
    for (const [a0, a1] of segments) {
      if (a0 <= a1) continue;
      // Quy đổi góc toán học (+Y lên) sang góc Canvas (+Y xuống) bằng dấu âm
      ctx.beginPath();
      ctx.arc(ARC_CX, ARC_CY, ARC_R, -a0, -a1, false);
      ctx.stroke();
    }
    ctx.restore();

    for (let i = 0; i < count; i++) {
      const item = this.products[i];
      const e = this.expand[i];
      const h = this.hoverItem[i];
      const { x, y } = this.nodePos(i);
      const r = 13.5 + 2.5 * e + 1.2 * h * (1 - e);

      // Vầng sáng mềm quanh nút đang chọn
      if (e > 0.02) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r + 5.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 244, 225, ${(0.2 * e).toFixed(3)})`;
        ctx.fill();
        ctx.restore();
      }

      // Thân nút tròn: nút thường màu nâu sẫm sang trọng, nút đang chọn sáng theo màu hương vị
      ctx.save();
      ctx.shadowColor = "rgba(30, 16, 8, 0.35)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = e > 0.45 ? item.swatch : `rgba(36, 21, 14, ${(0.84 + 0.12 * h).toFixed(3)})`;
      ctx.fill();
      ctx.restore();

      // Viền mảnh quanh nút tròn
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.lineWidth = e > 0.45 ? 1.8 : 1.1;
      ctx.strokeStyle =
        e > 0.45
          ? `rgba(255, 248, 235, ${(0.6 + 0.35 * e).toFixed(3)})`
          : `rgba(255, 244, 225, ${(0.35 + 0.35 * h).toFixed(3)})`;
      ctx.stroke();

      // Ngôi sao 6 cánh nhỏ ở tâm nút
      drawStarMark(
        ctx,
        x,
        y,
        4.6 + 0.7 * e,
        e > 0.45 ? "rgba(255, 252, 246, 0.96)" : "rgba(255, 244, 225, 0.82)",
      );

      // Nhãn tên hương vị căn phải bên trái nút + dòng chú thích nhỏ bên dưới
      const subtitle = PRODUCT_SUBTITLES[item.id] ?? "";
      const labelX = x - 24 - e * 2;
      const titleY = subtitle ? y - 4.5 : y;
      const titleAlpha = 0.72 + 0.28 * Math.max(e, h * 0.75);

      ctx.save();
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(36, 21, 14, 0.45)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 1;
      ctx.font = `${e > 0.5 ? "700" : "500"} 13px ${this.fontFamily}`;
      ctx.fillStyle = `rgba(255, 248, 235, ${titleAlpha.toFixed(3)})`;
      ctx.fillText(item.label.vi, labelX, titleY);

      if (subtitle) {
        const subAlpha = 0.52 + 0.34 * Math.max(e, h * 0.6);
        ctx.font = `500 10px ${this.fontFamily}`;
        ctx.fillStyle = `rgba(255, 240, 215, ${subAlpha.toFixed(3)})`;
        ctx.fillText(subtitle, labelX, y + 9.5);
      }
      ctx.restore();
    }

    ctx.restore();
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}
