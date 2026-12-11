// Minimal writer for the Rive runtime binary format (v7), shared by the
// build-logo-*-riv scripts: header, then a flat list of objects, each
// `typeKey, (propertyKey, value)*, 0`. One .riv per process.

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// ---------------------------------------------------------------------------
// Rive core definitions (type keys / property keys) used by this file
// ---------------------------------------------------------------------------
export const T = {
  Artboard: 1, Node: 2, Shape: 3, StraightVertex: 5, CubicDetachedVertex: 6,
  PointsPath: 16, SolidColor: 18, Fill: 20, Backboard: 23, Stroke: 24,
  KeyedObject: 25, KeyedProperty: 26, CubicEase: 28, KeyFrameDouble: 30,
  LinearAnimation: 31, ClippingShape: 42,
  StateMachine: 53, StateMachineLayer: 57, AnimationState: 61, AnyState: 62,
  EntryState: 63, ExitState: 64, StateTransition: 65,
};

// propertyKey -> [name, fieldType]
export const P = {
  name: [4, "string"], parentId: [5, "uint"],
  width: [7, "float"], height: [8, "float"],
  x: [13, "float"], y: [14, "float"],
  rotation: [15, "float"], scaleX: [16, "float"], scaleY: [17, "float"],
  opacity: [18, "float"],
  vx: [24, "float"], vy: [25, "float"],
  isClosed: [32, "bool"],
  color: [37, "color"],
  fillRule: [40, "uint"],
  thickness: [47, "float"], cap: [48, "uint"], join: [49, "uint"],
  animName: [55, "string"], fps: [56, "uint"], duration: [57, "uint"],
  loop: [59, "uint"],
  objectId: [51, "uint"], propertyKey: [53, "uint"],
  x1: [63, "float"], y1: [64, "float"], x2: [65, "float"], y2: [66, "float"],
  frame: [67, "uint"], interpolationType: [68, "uint"],
  interpolatorId: [69, "uint"], value: [70, "float"],
  inRotation: [84, "float"], inDistance: [85, "float"],
  outRotation: [86, "float"], outDistance: [87, "float"],
  clipSourceId: [92, "uint"], clipFillRule: [93, "uint"],
  smName: [138, "string"], animationId: [149, "uint"], stateToId: [151, "uint"],
};
const FIELD_ID = { uint: 0, bool: 0, string: 1, float: 2, color: 3 };

// ---------------------------------------------------------------------------
// Binary writer
// ---------------------------------------------------------------------------
class Writer {
  bytes = [];
  byte(b) { this.bytes.push(b & 0xff); }
  varuint(n) {
    n = Math.round(n);
    do {
      let b = n & 0x7f;
      n = Math.floor(n / 128);
      if (n > 0) b |= 0x80;
      this.bytes.push(b);
    } while (n > 0);
  }
  f32(v) {
    const b = Buffer.alloc(4);
    b.writeFloatLE(v);
    this.bytes.push(...b);
  }
  u32(v) {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0);
    this.bytes.push(...b);
  }
  str(s) {
    const b = Buffer.from(s, "utf8");
    this.varuint(b.length);
    this.bytes.push(...b);
  }
}

const usedProps = new Map(); // key -> fieldType
const body = new Writer();

export function writeObject(typeKey, props) {
  body.varuint(typeKey);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined) continue;
    const [key, type] = P[name];
    usedProps.set(key, type);
    body.varuint(key);
    if (type === "uint") body.varuint(value);
    else if (type === "bool") body.byte(value ? 1 : 0);
    else if (type === "string") body.str(value);
    else if (type === "float") body.f32(value);
    else if (type === "color") body.u32(value);
  }
  body.varuint(0);
}

// Artboard-scoped objects get sequential ids (the artboard itself is 0).
let nextId = 0;
export function add(typeKey, props) {
  writeObject(typeKey, props);
  return nextId++;
}

// ---------------------------------------------------------------------------
// SVG path parsing
// ---------------------------------------------------------------------------
export function parsePath(d) {
  const tokens = d.match(/[MLHVCZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
  const subpaths = [];
  let cur = null;
  let i = 0;
  let cmd = null;
  const num = () => parseFloat(tokens[i++]);
  const last = () => cur.pts[cur.pts.length - 1];
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    switch (cmd) {
      case "M":
        cur = { pts: [{ x: num(), y: num() }], closed: false };
        subpaths.push(cur);
        cmd = "L";
        break;
      case "L": cur.pts.push({ x: num(), y: num() }); break;
      case "H": cur.pts.push({ x: num(), y: last().y }); break;
      case "V": cur.pts.push({ x: last().x, y: num() }); break;
      case "C": {
        last().out = { x: num(), y: num() };
        const cin = { x: num(), y: num() };
        cur.pts.push({ x: num(), y: num(), in: cin });
        break;
      }
      case "Z": {
        cur.closed = true;
        const first = cur.pts[0];
        const end = last();
        if (cur.pts.length > 1 && Math.hypot(first.x - end.x, first.y - end.y) < 1e-3) {
          first.in = end.in;
          cur.pts.pop();
        }
        break;
      }
      default: throw new Error(`Unsupported path command ${cmd}`);
    }
  }
  return subpaths;
}

export function bbox(subpaths) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const sp of subpaths)
    for (const p of sp.pts) {
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** Adds one parsed subpath (see parsePath) as a PointsPath under a Shape. */
export function addSubpath(shapeId, sp) {
  const pid = add(T.PointsPath, { parentId: shapeId, isClosed: sp.closed });
  for (const p of sp.pts) {
    const din = p.in ? Math.hypot(p.in.x - p.x, p.in.y - p.y) : 0;
    const dout = p.out ? Math.hypot(p.out.x - p.x, p.out.y - p.y) : 0;
    if (din < 1e-4 && dout < 1e-4) {
      add(T.StraightVertex, { parentId: pid, vx: p.x, vy: p.y });
    } else {
      add(T.CubicDetachedVertex, {
        parentId: pid, vx: p.x, vy: p.y,
        inRotation: din ? Math.atan2(p.in.y - p.y, p.in.x - p.x) : 0,
        inDistance: din,
        outRotation: dout ? Math.atan2(p.out.y - p.y, p.out.x - p.x) : 0,
        outDistance: dout,
      });
    }
  }
  return pid;
}

// ---------------------------------------------------------------------------
// Header + output
// ---------------------------------------------------------------------------
/** Writes everything added so far to `outPath` (relative to the repo root). */
export function writeRiv(outPath) {
  const header = new Writer();
  header.bytes.push(...Buffer.from("RIVE"));
  header.varuint(7); // major
  header.varuint(0); // minor
  header.varuint(0); // file id
  const keys = [...usedProps.keys()];
  for (const k of keys) header.varuint(k);
  header.varuint(0);
  // Field-type table: 2 bits per property, 4 properties per uint32.
  for (let i = 0; i < keys.length; i += 4) {
    let bits = 0;
    keys.slice(i, i + 4).forEach((k, j) => (bits |= FIELD_ID[usedProps.get(k)] << (j * 2)));
    header.u32(bits);
  }
  const file = path.join(ROOT, outPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([Buffer.from(header.bytes), Buffer.from(body.bytes)]));
  console.log(`wrote ${outPath} (${header.bytes.length + body.bytes.length} bytes, ${nextId} objects)`);
}

// ---------------------------------------------------------------------------
// Logo colours (logo-colors.json at the repo root)
// ---------------------------------------------------------------------------
const COLORS_PATH = path.join(ROOT, "logo-colors.json");

/** The configured logo colour for a variant ("v1" | "v2"), as "#RRGGBB" and as Rive's 0xAARRGGBB. */
export function logoColor(variant) {
  const hex = JSON.parse(fs.readFileSync(COLORS_PATH, "utf8"))[variant]?.logo;
  if (!/^#[0-9a-f]{6}$/i.test(hex ?? "")) {
    throw new Error(`logo-colors.json: "${variant}.logo" must be a colour like "#6C3B15", got ${JSON.stringify(hex)}`);
  }
  return { hex: hex.toUpperCase(), argb: (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0 };
}

/**
 * Writes a copy of an SVG with every fill/stroke colour set to `hex`. This is
 * the still logo the splash shows with reduced motion or if the .riv fails to
 * load, so it always matches the animation.
 */
export function writeRecoloredSvg(svgPath, outPath, hex) {
  const svg = fs.readFileSync(svgPath, "utf8").replace(/(fill|stroke)="#[0-9a-f]{3,8}"/gi, `$1="${hex}"`);
  const file = path.join(ROOT, outPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, svg);
  console.log(`wrote ${outPath} (${hex})`);
}

/** Self-hosts the Rive WASM so a splash never waits on a CDN. */
export function copyWasm(outPath = "public/rive/rive.wasm") {
  const require = createRequire(import.meta.url);
  const reactPkg = require.resolve("@rive-app/react-canvas-lite");
  const wasm = createRequire(reactPkg).resolve("@rive-app/canvas-lite/rive.wasm");
  const file = path.join(ROOT, outPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(wasm, file);
  console.log(`copied ${outPath}`);
}
