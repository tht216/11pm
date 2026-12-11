export interface HeroLiquidStyle {
  color: string;
  sheenColor: string;
  glow: string;
  roughness: number;
  opacity: number;
}

export interface HeroProduct {
  id: string;
  headline: string;
  label: string;
  tagline: string;
  swatch: string;
  liquid: HeroLiquidStyle;
}

// Danh sách 4 hương vị cho carousel chai 3D ở Hero (giữ nguyên dáng chai, đổi màu nước và tiêu đề)
export const HERO_PRODUCTS: HeroProduct[] = [
  {
    id: 'suong-mai',
    headline: 'sương mai',
    label: 'Sương Mai',
    tagline:
      'Silky slow-steeped dark roasted oolong layered with velvety milk and golden cane sugar.',
    swatch: '#966c49',
    liquid: {
      color: '#8f7254',
      sheenColor: '#cfc0a8',
      glow: '#b59268',
      roughness: 0.42,
      opacity: 1,
    },
  },
  {
    id: 'gao-rang',
    headline: 'gạo rang',
    label: 'Gạo Rang',
    tagline:
      'Fragrant toasted brown rice steeped slow with silky cream and a warm nutty finish.',
    swatch: '#dfd0b6',
    liquid: {
      color: '#e2d4bc',
      sheenColor: '#faf1e1',
      glow: '#ebd3a7',
      roughness: 0.48,
      opacity: 1,
    },
  },
  {
    id: 'trang-ngot',
    headline: 'trăng ngọt',
    label: 'Trăng Ngọt',
    tagline:
      'Warm honeyed milk tea steeped smooth with light amber oolong and soft golden sweetness.',
    swatch: '#bfa982',
    liquid: {
      color: '#bba67e',
      sheenColor: '#e6d6b5',
      glow: '#d1a366',
      roughness: 0.45,
      opacity: 1,
    },
  },
  {
    id: 'fruit',
    headline: 'fruit',
    label: 'Fruit Tea',
    tagline:
      'Bright crystal-clear orchard fruit tea steeped light for a crisp, refreshing lift.',
    swatch: '#e08d3c',
    liquid: {
      color: '#d98236',
      sheenColor: '#ffdca8',
      glow: '#ff9b3d',
      roughness: 0.16,
      opacity: 0.56,
    },
  },
];
