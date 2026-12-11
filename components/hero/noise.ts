import { Data3DTexture, LinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three";

/**
 * Tileable Perlin-Worley 3D noise, baked once on the CPU into a Data3DTexture.
 *   R: Perlin-Worley base cloud shape (low frequency)
 *   G: Worley fbm for edge erosion (high frequency)
 *   B: low-frequency Perlin used as a height field for the cloud sea
 *   A: unused
 * Generation is chunked per z-slice so the main thread stays responsive while loading.
 */

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const GRAD = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

function fade(t: number) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Gradient noise that tiles with integer period `p`. Returns roughly [-1, 1]. */
export function perlin(x: number, y: number, z: number, p: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = fade(xf), v = fade(yf), w = fade(zf);
  const g = (ix: number, iy: number, iz: number, dx: number, dy: number, dz: number) => {
    const gr = GRAD[(hash3(((ix % p) + p) % p, ((iy % p) + p) % p, ((iz % p) + p) % p, seed) * 12) | 0];
    return gr[0] * dx + gr[1] * dy + gr[2] * dz;
  };
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const x0 = lerp(
    lerp(g(xi, yi, zi, xf, yf, zf), g(xi + 1, yi, zi, xf - 1, yf, zf), u),
    lerp(g(xi, yi + 1, zi, xf, yf - 1, zf), g(xi + 1, yi + 1, zi, xf - 1, yf - 1, zf), u),
    v,
  );
  const x1 = lerp(
    lerp(g(xi, yi, zi + 1, xf, yf, zf - 1), g(xi + 1, yi, zi + 1, xf - 1, yf, zf - 1), u),
    lerp(g(xi, yi + 1, zi + 1, xf, yf - 1, zf - 1), g(xi + 1, yi + 1, zi + 1, xf - 1, yf - 1, zf - 1), u),
    v,
  );
  return lerp(x0, x1, w);
}

/** Inverted Worley (cellular) noise that tiles with `cells` cells per axis. Returns [0, 1], 1 at cell centres. */
export function worley(x: number, y: number, z: number, cells: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let best = 8;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = xi + dx, cy = yi + dy, cz = zi + dz;
        const wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells, wz = ((cz % cells) + cells) % cells;
        const px = cx + hash3(wx, wy, wz, seed), py = cy + hash3(wx, wy, wz, seed + 1), pz = cz + hash3(wx, wy, wz, seed + 2);
        const d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2;
        if (d < best) best = d;
      }
    }
  }
  return 1 - Math.min(1, Math.sqrt(best));
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const remap = (v: number, a: number, b: number, c: number, d: number) => c + ((v - a) / (b - a)) * (d - c);

export interface NoiseTextureResult {
  texture: Data3DTexture;
}

export async function buildNoiseTexture(size = 64, onProgress?: (p: number) => void): Promise<Data3DTexture> {
  const data = new Uint8Array(size * size * size * 4);
  const inv = 1 / size;

  for (let z = 0; z < size; z++) {
    const pz = (z + 0.5) * inv;
    for (let y = 0; y < size; y++) {
      const py = (y + 0.5) * inv;
      for (let x = 0; x < size; x++) {
        const px = (x + 0.5) * inv;

        // Perlin fbm, 3 octaves, periods 4/8/16
        let pf = 0;
        pf += perlin(px * 4, py * 4, pz * 4, 4, 11) * 0.5714;
        pf += perlin(px * 8, py * 8, pz * 8, 8, 23) * 0.2857;
        pf += perlin(px * 16, py * 16, pz * 16, 16, 37) * 0.1429;
        pf = clamp01(pf * 0.5 + 0.5);

        // Worley fbm, low frequency (for the Perlin-Worley remap)
        const wl =
          worley(px * 4, py * 4, pz * 4, 4, 101) * 0.625 +
          worley(px * 8, py * 8, pz * 8, 8, 113) * 0.25 +
          worley(px * 16, py * 16, pz * 16, 16, 127) * 0.125;

        // Worley fbm, high frequency (edge erosion)
        const wh =
          worley(px * 8, py * 8, pz * 8, 8, 211) * 0.625 +
          worley(px * 16, py * 16, pz * 16, 16, 223) * 0.25 +
          worley(px * 32, py * 32, pz * 32, 32, 227) * 0.125;

        // Low frequency Perlin for the sea height field
        const low = clamp01(
          (perlin(px * 2, py * 2, pz * 2, 2, 301) * 0.65 + perlin(px * 4, py * 4, pz * 4, 4, 307) * 0.35) * 0.5 + 0.5,
        );

        // normalise each channel to a full 0..1 spread (measured p3..p97) so shader thresholds are intuitive
        const pw = clamp01(remap(clamp01(remap(pf, wl - 1, 1, 0, 1)), 0.54, 0.79, 0, 1));
        const i = ((z * size + y) * size + x) * 4;
        data[i] = pw * 255;
        data[i + 1] = clamp01(remap(wh, 0.27, 0.70, 0, 1)) * 255;
        data[i + 2] = clamp01(remap(low, 0.32, 0.68, 0, 1)) * 255;
        data[i + 3] = 255;
      }
    }
    if ((z & 3) === 3) {
      onProgress?.((z + 1) / size);
      await new Promise<void>((r) => setTimeout(r, 0));
    }
  }

  const tex = new Data3DTexture(data, size, size, size);
  tex.format = RGBAFormat;
  tex.type = UnsignedByteType;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}
