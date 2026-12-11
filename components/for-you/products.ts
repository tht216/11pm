export type DrinkCategory = "All" | "Milk Tea" | "Matcha" | "Fruit Tea";

export interface ProductItem {
  id: string;
  name: string;
  category: Exclude<DrinkCategory, "All">;
  badgeLabel: string;
  badgeColor: string;
  unitLabel: string;
  price: number;
  originalPrice?: number;
  liquidTop: string;
  liquidMid: string;
  liquidBottom: string;
  labelTag: string;
  accentGlow: string;
  imageBg: string;
  imageSrc?: string;
}

export const FOR_YOU_PRODUCTS: ProductItem[] = [
  {
    id: "roasted-oolong",
    name: "Roasted Oolong",
    category: "Milk Tea",
    badgeLabel: "Milk",
    badgeColor: "#c85a47",
    unitLabel: "330 ml",
    price: 5.5,
    originalPrice: 6.8,
    liquidTop: "#d9a977",
    liquidMid: "#b9804e",
    liquidBottom: "#7b4c28",
    labelTag: "OOLONG",
    accentGlow: "rgba(217, 155, 102, 0.35)",
    imageBg: "linear-gradient(155deg, #f7e4cd 0%, #e4be93 100%)",
  },
  {
    id: "uji-matcha",
    name: "Uji Matcha Latte",
    category: "Matcha",
    badgeLabel: "Matcha",
    badgeColor: "#4f8a4b",
    unitLabel: "330 ml",
    price: 6.2,
    liquidTop: "#a8be7a",
    liquidMid: "#779450",
    liquidBottom: "#46602d",
    labelTag: "MATCHA",
    accentGlow: "rgba(130, 165, 92, 0.32)",
    imageBg: "linear-gradient(155deg, #e7f0d6 0%, #bfd39d 100%)",
  },
  {
    id: "peach-jasmine",
    name: "Peach Jasmine",
    category: "Fruit Tea",
    badgeLabel: "Fruit",
    badgeColor: "#d97736",
    unitLabel: "330 ml",
    price: 5.2,
    originalPrice: 6.0,
    liquidTop: "#f4b98a",
    liquidMid: "#de8553",
    liquidBottom: "#a34a26",
    labelTag: "PEACH",
    accentGlow: "rgba(235, 146, 94, 0.35)",
    imageBg: "linear-gradient(155deg, #fde7d7 0%, #f3be9a 100%)",
  },
  {
    id: "hojicha-cloud",
    name: "Hojicha Cloud",
    category: "Milk Tea",
    badgeLabel: "Roast",
    badgeColor: "#7c4b32",
    unitLabel: "330 ml",
    price: 5.9,
    liquidTop: "#c89d76",
    liquidMid: "#946542",
    liquidBottom: "#543520",
    labelTag: "HOJICHA",
    accentGlow: "rgba(176, 120, 74, 0.32)",
    imageBg: "linear-gradient(155deg, #f0e0d0 0%, #d4b294 100%)",
  },
  {
    id: "taro-cream",
    name: "Taro Cream Milk",
    category: "Milk Tea",
    badgeLabel: "Taro",
    badgeColor: "#8b6696",
    unitLabel: "330 ml",
    price: 5.8,
    liquidTop: "#d9c2e3",
    liquidMid: "#ab8ab8",
    liquidBottom: "#6f507d",
    labelTag: "TARO",
    accentGlow: "rgba(171, 138, 184, 0.35)",
    imageBg: "linear-gradient(155deg, #f2e8f7 0%, #d4bedf 100%)",
  },
];
