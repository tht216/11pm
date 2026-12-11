import type { LocalizedText } from "@/lib/i18n";

export interface HeroLiquidStyle {
  color: string;
  sheenColor: string;
  glow: string;
  roughness: number;
  opacity: number;
}

export interface HeroCloudPalette {
  skyColor: number;
  cloudColor: number;
  cloudShadowColor: number;
  sunColor: number;
  sunGlareColor: number;
  sunlightColor: number;
}

export interface HeroProduct {
  id: string;
  /** Matching item id in ORDER_MENU for deep-linking to /order?drink=... */
  orderItemId: string;
  headline: string;
  label: LocalizedText;
  tagline: LocalizedText;
  teaBase: LocalizedText;
  finish: LocalizedText;
  volume: string;
  /** Price in thousands VND (e.g. 20 = 20.000đ) */
  price: number;
  baseLikes: number;
  baseSaves: number;
  swatch: string;
  liquid: HeroLiquidStyle;
  clouds: HeroCloudPalette;
}

// Danh sách 4 hương vị cho carousel chai 3D ở Hero (đồng bộ mô tả với thực đơn Order)
export const HERO_PRODUCTS: HeroProduct[] = [
  {
    id: "suong-mai",
    orderItemId: "suong-mai",
    headline: "sương mai",
    label: { vi: "Sương Mai", en: "Sương Mai" },
    tagline: {
      vi: "Hồng trà ủ chậm thơm sâu hòa quyện sữa béo mịn và đường đen sóng sánh cho buổi sáng dịu êm.",
      en: "Slow-steeped black tea layered with velvety milk and caramelized brown sugar for a warm, calming finish.",
    },
    teaBase: { vi: "Hồng Trà", en: "Black Tea" },
    finish: { vi: "Đường Đen", en: "Brown Sugar" },
    volume: "330 ml",
    price: 20,
    baseLikes: 4800,
    baseSaves: 720,
    swatch: "#966c49",
    liquid: {
      color: "#8f7254",
      sheenColor: "#cfc0a8",
      glow: "#b59268",
      roughness: 0.42,
      opacity: 1,
    },
    clouds: {
      skyColor: 0xa88464,
      cloudColor: 0xdccab6,
      cloudShadowColor: 0x634d39,
      sunColor: 0xdeb98a,
      sunGlareColor: 0xc49868,
      sunlightColor: 0xe6c79c,
    },
  },
  {
    id: "gao-rang",
    orderItemId: "gao-rang",
    headline: "gạo rang",
    label: { vi: "Gạo Rang", en: "Gạo Rang" },
    tagline: {
      vi: "Gạo lứt rang thơm bùi ủ chậm cùng nền trà thanh dịu và lớp sữa kem mịn màng ấm áp.",
      en: "Fragrant toasted brown rice steeped slow with silky cream and a warm, nutty finish.",
    },
    teaBase: { vi: "Trà Gạo Rang", en: "Roasted Rice" },
    finish: { vi: "Bùi Thơm", en: "Toasty Cream" },
    volume: "330 ml",
    price: 20,
    baseLikes: 3900,
    baseSaves: 610,
    swatch: "#c2ae8f",
    liquid: {
      color: "#b39b7a",
      sheenColor: "#d6c4a8",
      glow: "#b89c72",
      roughness: 0.5,
      opacity: 1,
    },
    clouds: {
      skyColor: 0xa69378,
      cloudColor: 0xdfd4c0,
      cloudShadowColor: 0x615543,
      sunColor: 0xdec99e,
      sunGlareColor: 0xc4ac7e,
      sunlightColor: 0xe6d4ae,
    },
  },
  {
    id: "trang-ngot",
    orderItemId: "trang-ngot",
    headline: "trăng ngọt",
    label: { vi: "Trăng Ngọt", en: "Trăng Ngọt" },
    tagline: {
      vi: "Trà ô long lài thơm thanh thoát kết hợp sữa mịn và vị ngọt dịu nhẹ lưu hương dài lâu.",
      en: "Fragrant jasmine oolong milk tea steeped smooth with light floral aroma and gentle golden sweetness.",
    },
    teaBase: { vi: "Ô Long Lài", en: "Jasmine Oolong" },
    finish: { vi: "Thanh Ngọt", en: "Floral Silky" },
    volume: "330 ml",
    price: 20,
    baseLikes: 4200,
    baseSaves: 655,
    swatch: "#bfa982",
    liquid: {
      color: "#bba67e",
      sheenColor: "#e6d6b5",
      glow: "#d1a366",
      roughness: 0.45,
      opacity: 1,
    },
    clouds: {
      skyColor: 0xa88e5e,
      cloudColor: 0xdfd2b4,
      cloudShadowColor: 0x615134,
      sunColor: 0xe0c182,
      sunGlareColor: 0xc7a361,
      sunlightColor: 0xe8ce97,
    },
  },
  {
    id: "fruit",
    orderItemId: "dao-ha",
    headline: "fruit",
    label: { vi: "Trà Trái Cây", en: "Fruit Tea" },
    tagline: {
      vi: "Trà trái cây trong veo thanh mát với đào chín dầm tươi cho cảm giác sảng khoái tức thì.",
      en: "Bright, crystal-clear orchard fruit tea muddled with ripe peach for a crisp, refreshing lift.",
    },
    teaBase: { vi: "Trà Đào Tươi", en: "Muddled Peach" },
    finish: { vi: "Thanh Mát", en: "Crisp Fresh" },
    volume: "330 ml",
    price: 25,
    baseLikes: 3600,
    baseSaves: 540,
    swatch: "#e08d3c",
    liquid: {
      color: "#d98236",
      sheenColor: "#ffdca8",
      glow: "#ff9b3d",
      roughness: 0.16,
      opacity: 0.56,
    },
    clouds: {
      skyColor: 0xb57a59,
      cloudColor: 0xe6c8b3,
      cloudShadowColor: 0x6b4532,
      sunColor: 0xe6b485,
      sunGlareColor: 0xcf9161,
      sunlightColor: 0xedc498,
    },
  },
];
