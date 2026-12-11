import type { HeroLiquidStyle } from "@/components/hero/hero-products";
import type { LocalizedText } from "@/lib/i18n";

export type MenuCategory = "milk-tea" | "fruit-tea" | "topping";

export interface MenuItem {
  id: string;
  name: string;
  subtitle: LocalizedText;
  category: MenuCategory;
  categoryLabel: LocalizedText;
  /** Price in thousands VND (e.g. 20 = 20.000đ) */
  price: number;
  volume: LocalizedText;
  badge?: LocalizedText;
  featured?: boolean;
  image?: string;
  accent: string;
  swatch: string;
  liquid: HeroLiquidStyle;
}

export interface ExtraTopping {
  id: string;
  name: string;
  subtitle: LocalizedText;
  /** Price in thousands VND (e.g. 3 = 3.000đ) */
  price: number;
}

export const SWEETNESS_OPTIONS = [
  { id: "less", label: { vi: "Ít ngọt", en: "Less Sweet" }, percent: "50%" },
  { id: "regular", label: { vi: "Tiêu chuẩn", en: "Regular" }, percent: "100%" },
] as const;

export const EXTRA_TOPPINGS: ExtraTopping[] = [
  {
    id: "tran-chau-3q",
    name: "Trân Châu 3Q",
    subtitle: { vi: "Giòn dai sần sật", en: "Crystal Boba" },
    price: 3,
  },
  {
    id: "pho-mai-meo",
    name: "Phô Mai Mèo",
    subtitle: { vi: "Thạch phô mai béo", en: "Cat Cheese Jelly" },
    price: 5,
  },
  {
    id: "pudding-pho-mai",
    name: "Pudding Phô Mai",
    subtitle: { vi: "Mềm mịn thơm béo", en: "Cheese Pudding" },
    price: 5,
  },
  {
    id: "pudding-trung",
    name: "Pudding Trứng",
    subtitle: { vi: "Mịn béo vị trứng", en: "Egg Custard Pudding" },
    price: 5,
  },
  {
    id: "dao-lat",
    name: "Đào Lát",
    subtitle: { vi: "Đào ngâm giòn ngọt", en: "Sliced Peach" },
    price: 5,
  },
  {
    id: "vai-mieng",
    name: "Vải Miếng",
    subtitle: { vi: "Vải thiều nguyên trái", en: "Whole Lychee" },
    price: 5,
  },
];

const MILK_TEA_LABEL: LocalizedText = { vi: "Trà sữa", en: "Milk Tea" };
const FRUIT_TEA_LABEL: LocalizedText = { vi: "Trà trái cây", en: "Fruit Tea" };
const TOPPING_LABEL: LocalizedText = { vi: "Topping", en: "Topping" };
const BOTTLE_VOL: LocalizedText = { vi: "330ml", en: "330ml" };
const PORTION_VOL: LocalizedText = { vi: "1 phần", en: "1 portion" };

export const ORDER_MENU: MenuItem[] = [
  {
    id: "suong-mai",
    name: "Sương Mai",
    subtitle: { vi: "Hồng Trà Đường Đen", en: "Brown Sugar Black Tea" },
    category: "milk-tea",
    categoryLabel: MILK_TEA_LABEL,
    price: 20,
    volume: BOTTLE_VOL,
    badge: { vi: "Bán chạy", en: "Best Seller" },
    featured: true,
    image: "/order/suong-mai.jpg",
    accent: "#b58654",
    swatch: "#8f7254",
    liquid: {
      color: "#8f7254",
      sheenColor: "#cfc0a8",
      glow: "#b59268",
      roughness: 0.42,
      opacity: 1,
    },
  },
  {
    id: "trang-ngot",
    name: "Trăng Ngọt",
    subtitle: { vi: "Trà Sữa Ô Long Lài", en: "Jasmine Oolong Tea" },
    category: "milk-tea",
    categoryLabel: MILK_TEA_LABEL,
    price: 20,
    volume: BOTTLE_VOL,
    badge: { vi: "Đặc trưng", en: "Signature" },
    featured: true,
    image: "/order/trang-ngot.jpg",
    accent: "#c99f5c",
    swatch: "#bba67e",
    liquid: {
      color: "#bba67e",
      sheenColor: "#e6d6b5",
      glow: "#d1a366",
      roughness: 0.44,
      opacity: 1,
    },
  },
  {
    id: "gao-rang",
    name: "Gạo Rang",
    subtitle: { vi: "Trà Sữa Gạo Rang", en: "Roasted Rice Tea" },
    category: "milk-tea",
    categoryLabel: MILK_TEA_LABEL,
    price: 20,
    volume: BOTTLE_VOL,
    badge: { vi: "Ấm áp", en: "Cozy Pick" },
    featured: true,
    image: "/order/gao-rang.jpg",
    accent: "#a68c69",
    swatch: "#c2ae8f",
    liquid: {
      color: "#b39b7a",
      sheenColor: "#d6c4a8",
      glow: "#b89c72",
      roughness: 0.5,
      opacity: 1,
    },
  },
  {
    id: "dao-ha",
    name: "Đào Hạ",
    subtitle: { vi: "Trà Đào Dầm Tươi", en: "Muddled Peach Tea" },
    category: "fruit-tea",
    categoryLabel: FRUIT_TEA_LABEL,
    price: 25,
    volume: BOTTLE_VOL,
    badge: { vi: "Tươi mát", en: "Fresh Hit" },
    featured: true,
    image: "/order/dao-ha.jpg",
    accent: "#d97a3a",
    swatch: "#e08d3c",
    liquid: {
      color: "#d98236",
      sheenColor: "#ffdca8",
      glow: "#ff9b3d",
      roughness: 0.16,
      opacity: 0.62,
    },
  },
  {
    id: "mo-dau",
    name: "Mơ Dâu",
    subtitle: { vi: "Trà Dâu Tằm", en: "Mulberry Tea" },
    category: "fruit-tea",
    categoryLabel: FRUIT_TEA_LABEL,
    price: 25,
    volume: BOTTLE_VOL,
    accent: "#a8445c",
    swatch: "#9e3b52",
    liquid: {
      color: "#8f2f47",
      sheenColor: "#f0a6b8",
      glow: "#d44d6f",
      roughness: 0.18,
      opacity: 0.68,
    },
  },
  {
    id: "vai-lai",
    name: "Vải Lài",
    subtitle: { vi: "Trà Vải Hoa Lài", en: "Jasmine Lychee Tea" },
    category: "fruit-tea",
    categoryLabel: FRUIT_TEA_LABEL,
    price: 25,
    volume: BOTTLE_VOL,
    accent: "#d19b58",
    swatch: "#e6c48a",
    liquid: {
      color: "#ddb978",
      sheenColor: "#fff0cc",
      glow: "#f5c86e",
      roughness: 0.15,
      opacity: 0.56,
    },
  },
  // Topping bán lẻ tách riêng (đặt độc lập không cần kèm nước)
  {
    id: "topping-tran-chau-3q",
    name: "Trân Châu 3Q",
    subtitle: { vi: "Trân châu giòn · Ly riêng", en: "Crystal Boba · Separate Cup" },
    category: "topping",
    categoryLabel: TOPPING_LABEL,
    price: 3,
    volume: PORTION_VOL,
    accent: "#b58b5c",
    swatch: "#c7a378",
    liquid: {
      color: "#b08b62",
      sheenColor: "#e3cca8",
      glow: "#c99f6b",
      roughness: 0.24,
      opacity: 0.72,
    },
  },
  {
    id: "topping-pho-mai-meo",
    name: "Phô Mai Mèo",
    subtitle: { vi: "Thạch phô mai · Ly riêng", en: "Cat Cheese Jelly · Separate Cup" },
    category: "topping",
    categoryLabel: TOPPING_LABEL,
    price: 5,
    volume: PORTION_VOL,
    accent: "#c49c62",
    swatch: "#d4b37e",
    liquid: {
      color: "#bd9c68",
      sheenColor: "#ebd7b2",
      glow: "#d4ae70",
      roughness: 0.42,
      opacity: 0.96,
    },
  },
  {
    id: "topping-pudding-pho-mai",
    name: "Pudding Phô Mai",
    subtitle: { vi: "Pudding phô mai · Ly riêng", en: "Cheese Pudding · Separate Cup" },
    category: "topping",
    categoryLabel: TOPPING_LABEL,
    price: 5,
    volume: PORTION_VOL,
    accent: "#c29958",
    swatch: "#d6b472",
    liquid: {
      color: "#bfa065",
      sheenColor: "#ede0b8",
      glow: "#d4b26e",
      roughness: 0.44,
      opacity: 0.98,
    },
  },
  {
    id: "topping-pudding-trung",
    name: "Pudding Trứng",
    subtitle: { vi: "Pudding trứng · Ly riêng", en: "Egg Custard Pudding · Separate Cup" },
    category: "topping",
    categoryLabel: TOPPING_LABEL,
    price: 5,
    volume: PORTION_VOL,
    accent: "#c9923e",
    swatch: "#d9a84e",
    liquid: {
      color: "#c79642",
      sheenColor: "#f2d699",
      glow: "#e0ab48",
      roughness: 0.42,
      opacity: 0.98,
    },
  },
  {
    id: "topping-dao-lat",
    name: "Đào Lát",
    subtitle: { vi: "Đào lát ngâm · Ly riêng", en: "Sliced Peach · Separate Cup" },
    category: "topping",
    categoryLabel: TOPPING_LABEL,
    price: 5,
    volume: PORTION_VOL,
    accent: "#cf783e",
    swatch: "#de8a4b",
    liquid: {
      color: "#d17c3c",
      sheenColor: "#ffd2a3",
      glow: "#eb944d",
      roughness: 0.22,
      opacity: 0.72,
    },
  },
  {
    id: "topping-vai-mieng",
    name: "Vải Miếng",
    subtitle: { vi: "Vải nguyên trái · Ly riêng", en: "Whole Lychee · Separate Cup" },
    category: "topping",
    categoryLabel: TOPPING_LABEL,
    price: 5,
    volume: PORTION_VOL,
    accent: "#b89684",
    swatch: "#ccb2a3",
    liquid: {
      color: "#b89c8c",
      sheenColor: "#f2e2d8",
      glow: "#d6b6a5",
      roughness: 0.2,
      opacity: 0.68,
    },
  },
];
