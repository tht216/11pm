// Builds public/animations/logo-splash.riv from assets/icon/logo.svg.
//
// The logo's SVG paths are converted into Rive shapes, grouped into nodes
// (cup, handle, saucer, cat, letters, leaf, steam) and animated on a single
// one-shot timeline called "intro". Run with:  pnpm build:riv
//
// Binary layout follows the Rive runtime format (v7): header, then a flat list
// of objects, each `typeKey, (propertyKey, value)*, 0`.

import fs from "node:fs";
import path from "node:path";
import { ROOT, T, P, add, addSubpath, bbox, copyWasm, logoColor, parsePath, writeObject, writeRecoloredSvg, writeRiv } from "./lib/riv.mjs";

const SVG_PATH = path.join(ROOT, "assets/icon/logo.svg");
const OUT_PATH = "public/animations/logo-splash.riv";
const STILL_PATH = "public/animations/logo-splash.svg";
const COLOR = logoColor("v1"); // set in logo-colors.json

function readSvg() {
  const svg = fs.readFileSync(SVG_PATH, "utf8");
  return [...svg.matchAll(/<path ([^>]*)\/>/g)].map((m) => {
    const a = " " + m[1];
    const attr = (n) => new RegExp(` ${n}="([^"]*)"`).exec(a)?.[1];
    return {
      subpaths: parsePath(attr("d")),
      fill: attr("fill") && attr("fill") !== "none",
      evenOdd: attr("fill-rule") === "evenodd",
      stroke: attr("stroke-width") ? parseFloat(attr("stroke-width")) : 0,
      roundCap: attr("stroke-linecap") === "round",
      roundJoin: attr("stroke-linejoin") === "round",
    };
  });
}

// ---------------------------------------------------------------------------
// Scene helpers
// ---------------------------------------------------------------------------
const BROWN = COLOR.argb;

/** A group whose rotation/scale pivot sits at (px, py) in its parent's space. */
function group(name, parent, px = 0, py = 0) {
  const id = add(T.Node, { name, parentId: parent.id, x: px - parent.px, y: py - parent.py });
  return { id, px, py };
}

/** Adds a shape. `paint`: {fill, evenOdd, stroke, roundCap, roundJoin}; none => invisible (clip source). */
function shape(name, parent, subpaths, paint = {}) {
  const id = add(T.Shape, { name, parentId: parent.id, x: -parent.px, y: -parent.py });
  // Paints listed first draw on top, so the outline goes before the fill.
  if (paint.stroke) {
    const s = add(T.Stroke, {
      parentId: id,
      thickness: paint.stroke,
      cap: paint.roundCap ? 1 : 0,
      join: paint.roundJoin ? 1 : 0,
    });
    add(T.SolidColor, { parentId: s, color: BROWN });
  }
  if (paint.fill) {
    const f = add(T.Fill, { parentId: id, fillRule: paint.evenOdd ? 1 : 0 });
    add(T.SolidColor, { parentId: f, color: BROWN });
  }
  for (const sp of subpaths) {
    const b = bbox([sp]);
    if (sp.closed && b.w < 1 && b.h < 1) continue; // degenerate leftovers in the SVG
    addSubpath(id, sp);
  }
  return id;
}

const svgShape = (name, parent, el, only) =>
  shape(name, parent, only ? only.map((i) => el.subpaths[i]) : el.subpaths, el);

// Elliptical arcs as path data (kappa approximation), used for the empty-cup rim.
const K = 0.5522847498;
function halfEllipse(cx, cy, rx, ry, lower) {
  const s = lower ? 1 : -1;
  return (
    `M${cx + rx} ${cy}` +
    `C${cx + rx} ${cy + s * K * ry} ${cx + K * rx} ${cy + s * ry} ${cx} ${cy + s * ry}` +
    `C${cx - K * rx} ${cy + s * ry} ${cx - rx} ${cy + s * K * ry} ${cx - rx} ${cy}`
  );
}

// ---------------------------------------------------------------------------
// Build the scene
// ---------------------------------------------------------------------------
const el = readSvg();
if (el.length !== 21) throw new Error(`logo.svg layout changed: expected 21 paths, found ${el.length}`);

const PAD = 50; // room around the logo for overshoot
const LOGO_W = 515, LOGO_H = 585;

writeObject(T.Backboard, {});
const artboardId = add(T.Artboard, { name: "Logo", width: LOGO_W + PAD * 2, height: LOGO_H + PAD * 2 });
const artboard = { id: artboardId, px: 0, py: 0 };

// Root node shifts logo coordinates into the padded artboard.
const rootId = add(T.Node, { name: "logo", parentId: artboard.id, x: PAD, y: PAD });
const root = { id: rootId, px: 0, py: 0 };

// Geometry of the cup opening, measured from the logo paths.
const RIM = { cx: 226, cy: 334, rx: 187, ry: 27, w: 8 };       // outer rim centre line
const COFFEE = { cx: 225.5, cy: 333.056, rx: 168.5, ry: 18 };  // coffee surface

// Night-time decorations: a crescent moon and a few sparkles
const circle = (cx, cy, r) =>
  halfEllipse(cx, cy, r, r, true) + upperReturn({ cx, cy, rx: r, ry: r }) + "Z";
const sparklePath = (cx, cy, r) => {
  const q = r * 0.2;
  const pts = [[0, -r], [q, -q], [r, 0], [q, q], [0, r], [-q, q], [-r, 0], [-q, -q]];
  return "M" + pts.map(([x, y]) => `${cx + x} ${cy + y}`).join("L") + "Z";
};
const MOON = { x: 78, y: 92, r: 27 };
const moon = group("moon", root, MOON.x, MOON.y);
{
  const { x, y, r } = MOON;
  const ir = r * 0.42; // inner curve of the crescent
  shape("moon", moon, parsePath(
    `M${x} ${y - r}` +
      `C${x - K * r} ${y - r} ${x - r} ${y - K * r} ${x - r} ${y}` +
      `C${x - r} ${y + K * r} ${x - K * r} ${y + r} ${x} ${y + r}` +
      `C${x - K * ir} ${y + r} ${x - ir} ${y + K * r} ${x - ir} ${y}` +
      `C${x - ir} ${y - K * r} ${x - K * ir} ${y - r} ${x} ${y - r}Z`,
  ), { fill: true });
}
const sparkles = [[452, 128, 17], [36, 214, 11], [402, 44, 9], [498, 232, 8], [150, 52, 8], [-14, 404, 9], [520, 452, 11]]
  .map(([x, y, r], i) => {
    const g = group(`sparkle${i + 1}`, root, x, y);
    shape(`sparkle${i + 1}`, g, parsePath(sparklePath(x, y, r)), { fill: true });
    return g;
  });

// The coffee drop that fills the cup
const DROP_X = 226;
const drop = group("drop", root, DROP_X, 0);
shape("drop", drop, parsePath(
  `M${DROP_X} -34C${DROP_X + 4} -18 ${DROP_X + 13} -10 ${DROP_X + 13} 2` +
    `C${DROP_X + 13} 10 ${DROP_X + 7} 15 ${DROP_X} 15` +
    `C${DROP_X - 7} 15 ${DROP_X - 13} 10 ${DROP_X - 13} 2` +
    `C${DROP_X - 13} -10 ${DROP_X - 4} -18 ${DROP_X} -34Z`,
), { fill: true });

// Steam
const steamA = group("steamA", root, 222, 165);
svgShape("steamA", steamA, el[0]);
const steamB = group("steamB", root, 227, 148);
svgShape("steamB", steamB, el[1]);

// Saucer
const saucer = group("saucer", root, 229, 512);
svgShape("saucer", saucer, el[2]);

// Cup (everything that moves with the cup, including the cat inside it)
const cup = group("cup", root, 228, 527);

// Splash droplets thrown up when the drop lands and when the cat bursts out
const droplets = [6.5, 5, 7, 5.5, 6, 4.5].map((r, i) => {
  const g = group(`droplet${i + 1}`, cup, 0, 0);
  shape(`droplet${i + 1}`, g, parsePath(circle(0, 0, r)), { fill: true });
  return g;
});

const handle = group("handle", cup, 385, 385);
svgShape("handle", handle, el[3]);

// Final-logo opening: coffee surface with the cat's paws resting on the rim.
const paws = group("pawsAndCoffee", cup, COFFEE.cx, COFFEE.cy);
svgShape("pawsAndCoffee", paws, el[20]);
svgShape("coffeeLines", paws, el[4], [1, 2, 3]); // sit inside the coffee; hidden while the cup is empty

// Empty-cup stand-ins shown before the cat arrives (complete rim + coffee).
const emptyCoffee = group("emptyCoffee", cup, COFFEE.cx, COFFEE.cy);
shape(
  "emptyCoffee", emptyCoffee,
  parsePath(halfEllipse(COFFEE.cx, COFFEE.cy, COFFEE.rx, COFFEE.ry, true) + upperReturn(COFFEE) + "Z"),
  { fill: true },
);
function upperReturn({ cx, cy, rx, ry }) {
  // continues from (cx - rx, cy) back over the top to (cx + rx, cy)
  return (
    `C${cx - rx} ${cy - K * ry} ${cx - K * rx} ${cy - ry} ${cx} ${cy - ry}` +
    `C${cx + K * rx} ${cy - ry} ${cx + rx} ${cy - K * ry} ${cx + rx} ${cy}`
  );
}
const emptyRimFront = group("emptyRimFront", cup, RIM.cx, RIM.cy);
shape("emptyRimFront", emptyRimFront, parsePath(halfEllipse(RIM.cx, RIM.cy, RIM.rx, RIM.ry, true)), { stroke: RIM.w });
const emptyRimBack = group("emptyRimBack", cup, RIM.cx, RIM.cy);
shape("emptyRimBack", emptyRimBack, parsePath(halfEllipse(RIM.cx, RIM.cy, RIM.rx, RIM.ry, false)), { stroke: RIM.w });

svgShape("rim", cup, el[5]);
svgShape("bowl", cup, el[4], [0]);

// Letters, each popping from its own baseline
const letters = ["J", "I", "P", "M"].map((n, i) => {
  const e = el[13 + i];
  const b = bbox(e.subpaths);
  const g = group(`letter${n}`, cup, (b.x0 + b.x1) / 2, b.y1);
  svgShape(`letter${n}`, g, e);
  return g;
});

// Leaf
const leaf = group("leaf", cup, 110, 456);
svgShape("leafSmall", leaf, el[17]);
svgShape("leafBig", leaf, el[18]);
svgShape("leafStem", leaf, el[19]);

// Clip region for the cat: everything above the front edge of the coffee, so
// the cat rises out of the cup instead of sliding over it.
const clipSource = shape(
  "catClip", cup,
  parsePath(
    `M-400 -600L900 -600L900 ${COFFEE.cy}L${COFFEE.cx + COFFEE.rx} ${COFFEE.cy}` +
      halfEllipse(COFFEE.cx, COFFEE.cy, COFFEE.rx, COFFEE.ry, true).replace(/^M[^C]*/, "") +
      `L-400 ${COFFEE.cy}Z`,
  ),
);

// Cat
const cat = group("cat", cup, 226, 335);
add(T.ClippingShape, { parentId: cat.id, clipSourceId: clipSource, clipFillRule: 0 });
svgShape("head", cat, el[6]);
svgShape("earLeft", cat, el[7]);
svgShape("earRight", cat, el[8]);
svgShape("eyes", cat, el[9]);
svgShape("nose", cat, el[10]);
svgShape("mouth", cat, el[11]);
svgShape("whiskers", cat, el[12]);

// Interpolators
const ease = (x1, y1, x2, y2) => add(T.CubicEase, { x1, y1, x2, y2 });
const E = {
  out: ease(0.16, 1, 0.3, 1),
  inOut: ease(0.45, 0, 0.55, 1),
  back: ease(0.34, 1.56, 0.64, 1),
  softBack: ease(0.3, 1.3, 0.6, 1),
  in: ease(0.5, 0, 0.9, 0.4),
};

// ---------------------------------------------------------------------------
// Animation
// ---------------------------------------------------------------------------
const FPS = 60;
const DURATION = 4.3;
const deg = (d) => (d * Math.PI) / 180;

// tracks: Map<objectId, Map<propName, [time, value, easing][]>>
// easing applies from that key to the next: an interpolator id, "linear" or "hold".
const tracks = new Map();
function key(node, prop, keys) {
  if (!tracks.has(node.id)) tracks.set(node.id, new Map());
  tracks.get(node.id).set(prop, keys);
}
/** Hidden until `t`, then visible. */
const showAt = (node, t, fade = 0) =>
  key(node, "opacity", fade ? [[0, 0, "hold"], [t, 0, "linear"], [t + fade, 1, "hold"]] : [[0, 0, "hold"], [t, 1, "hold"]]);
/** Visible until `t`, then hidden. */
const hideAt = (node, t) => key(node, "opacity", [[0, 1, "hold"], [t, 0, "hold"]]);

const T_DROP = 0.86;  // coffee drop starts falling
const T_FILL = 1.1;   // drop lands, coffee spreads
const T_CAT = 1.5;    // cat bursts out
const T_PAWS = 1.9;   // paws land on the rim
const T_TILT = 2.0;   // head tilts hello
const T_TEXT = 2.3;   // leaf + letters
const T_STEAM = 2.15;
const T_NIGHT = 2.85; // moon + sparkles

// 1. Cup swings in and settles (and flinches when things land in it)
key(cup, "opacity", [[0, 0, "linear"], [0.14, 1, "hold"]]);
key(cup, "x", [[0, cup.px - 46, E.out], [0.55, cup.px, "hold"]]);
key(cup, "y", [[0, cup.py + 54, E.softBack], [0.55, cup.py, "hold"]]);
const flinch = (t, peak) => [[t, 1, E.out], [t + 0.09, peak, E.back], [t + 0.38, 1, "hold"]];
key(cup, "scaleX", [[0, 0.5, E.softBack], [0.55, 1, "hold"], ...flinch(T_FILL, 1.02), ...flinch(T_CAT, 0.98), ...flinch(T_PAWS, 1.03)]);
key(cup, "scaleY", [[0, 0.5, E.softBack], [0.55, 1, "hold"], ...flinch(T_FILL, 0.97), ...flinch(T_CAT, 1.03), ...flinch(T_PAWS, 0.95)]);
key(cup, "rotation", [[0, deg(-20), E.out], [0.4, deg(6), E.inOut], [0.62, deg(-2.5), E.inOut], [0.82, 0, "hold"]]);

// 2. Saucer slides out underneath
showAt(saucer, 0.36, 0.12);
key(saucer, "scaleX", [[0, 0.15, "hold"], [0.36, 0.15, E.softBack], [0.86, 1, "hold"]]);
key(saucer, "scaleY", [[0, 0.4, "hold"], [0.36, 0.4, E.out], [0.8, 1, "hold"]]);

// 3. Handle grows out of the cup wall
showAt(handle, 0.5, 0.08);
key(handle, "scaleX", [[0, 0, "hold"], [0.5, 0, E.back], [0.95, 1, "hold"]]);
key(handle, "scaleY", [[0, 0.5, "hold"], [0.5, 0.5, E.back], [0.95, 1, "hold"]]);
key(handle, "rotation", [[0, deg(28), "hold"], [0.5, deg(28), E.out], [0.95, 0, "hold"]]);

// 4. A drop of coffee falls in and spreads across the empty cup
key(drop, "opacity", [[0, 0, "hold"], [T_DROP, 1, "hold"], [T_FILL, 0, "hold"]]);
key(drop, "y", [[0, -70, "hold"], [T_DROP, -70, E.in], [T_FILL, COFFEE.cy - 8, "hold"]]);
key(drop, "scaleY", [[0, 1, "hold"], [T_DROP, 1, E.in], [T_FILL, 1.5, "hold"]]);
key(drop, "scaleX", [[0, 1, "hold"], [T_DROP, 1, E.in], [T_FILL, 0.8, "hold"]]);
key(emptyCoffee, "opacity", [[0, 0, "hold"], [T_FILL, 1, "hold"], [T_PAWS, 0, "hold"]]);
key(emptyCoffee, "scaleX", [[0, 0, "hold"], [T_FILL, 0.06, E.softBack], [T_FILL + 0.36, 1, "hold"]]);
key(emptyCoffee, "scaleY", [[0, 0, "hold"], [T_FILL, 0.06, E.softBack], [T_FILL + 0.36, 1, "hold"]]);

// Splash droplets: each flies in an arc per burst. [x0, x1, apex, yEnd] relative to the coffee centre.
const bursts = [
  { t: T_FILL, dur: 0.36, arcs: [[-10, -62, -62, -6], [4, 14, -84, -4], [12, 70, -56, -6], null, null, null] },
  { t: T_CAT, dur: 0.52, arcs: [[-90, -205, -120, 40], [-60, -128, -175, -10], [80, 150, -165, -10], [100, 215, -112, 44], [-110, -168, -70, 20], [110, 176, -62, 24]] },
];
droplets.forEach((g, i) => {
  const op = [[0, 0, "hold"]], xs = [], ys = [], sc = [];
  const ox = COFFEE.cx - cup.px, oy = COFFEE.cy - cup.py;
  for (const { t, dur, arcs } of bursts) {
    const arc = arcs[i];
    if (!arc) continue;
    const [x0, x1, apex, yEnd] = arc;
    op.push([t, 1, "hold"], [t + dur, 0, "hold"]);
    xs.push([t, ox + x0, "linear"], [t + dur, ox + x1, "hold"]);
    ys.push([t, oy - 4, E.out], [t + dur * 0.45, oy + apex, E.in], [t + dur, oy + yEnd, "hold"]);
    sc.push([t, 1, "linear"], [t + dur, 0.45, "hold"]);
  }
  key(g, "opacity", op);
  key(g, "x", xs);
  key(g, "y", ys);
  key(g, "scaleX", sc);
  key(g, "scaleY", sc);
});

// 5. Cat bursts out of the coffee
const RISE = 240;
const catY = cat.py - cup.py;
showAt(cat, T_CAT - 0.02);
hideAt(emptyRimBack, T_CAT + 0.03);
key(cat, "y", [[0, catY + RISE, "hold"], [T_CAT, catY + RISE, E.out], [T_CAT + 0.32, catY - 16, E.inOut], [T_CAT + 0.5, catY, "hold"]]);
key(cat, "scaleY", [[0, 1.08, "hold"], [T_CAT + 0.2, 1.08, E.inOut], [T_CAT + 0.46, 0.965, E.inOut], [T_CAT + 0.66, 1, "hold"]]);
key(cat, "scaleX", [[0, 0.96, "hold"], [T_CAT + 0.2, 0.96, E.inOut], [T_CAT + 0.46, 1.02, E.inOut], [T_CAT + 0.66, 1, "hold"]]);

// 6. Paws land on the rim (swap the empty-cup stand-ins for the real artwork)
showAt(paws, T_PAWS);
hideAt(emptyRimFront, T_PAWS);

// 7. The head tilts hello
key(cat, "rotation", [
  [0, 0, "hold"], [T_TILT + 0.1, 0, E.inOut], [T_TILT + 0.34, deg(-4.5), E.inOut],
  [T_TILT + 0.62, deg(3), E.inOut], [T_TILT + 0.88, deg(-1.5), E.inOut], [T_TILT + 1.1, 0, "hold"],
]);

// 8. Leaf and letters pop in
showAt(leaf, T_TEXT, 0.06);
key(leaf, "scaleX", [[0, 0, "hold"], [T_TEXT, 0, E.back], [T_TEXT + 0.42, 1, "hold"]]);
key(leaf, "scaleY", [[0, 0, "hold"], [T_TEXT, 0, E.back], [T_TEXT + 0.42, 1, "hold"]]);
key(leaf, "rotation", [[0, deg(-50), "hold"], [T_TEXT, deg(-50), E.softBack], [T_TEXT + 0.5, 0, "hold"]]);
letters.forEach((g, i) => {
  const t = T_TEXT + 0.08 + i * 0.085;
  const y = g.py - cup.py;
  showAt(g, t, 0.06);
  key(g, "scaleX", [[0, 0.4, "hold"], [t, 0.4, E.back], [t + 0.4, 1, "hold"]]);
  key(g, "scaleY", [[0, 0.2, "hold"], [t, 0.2, E.back], [t + 0.4, 1, "hold"]]);
  key(g, "y", [[0, y + 14, "hold"], [t, y + 14, E.out], [t + 0.4, y, "hold"]]);
});

// 9. Steam curls up and sways to rest
[[steamA, T_STEAM, 1], [steamB, T_STEAM + 0.14, -1]].forEach(([g, t, dir]) => {
  showAt(g, t, 0.14);
  key(g, "scaleY", [[0, 0.15, "hold"], [t, 0.15, E.out], [t + 0.55, 1, "hold"]]);
  key(g, "scaleX", [[0, 0.5, "hold"], [t, 0.5, E.out], [t + 0.45, 1, "hold"]]);
  key(g, "rotation", [
    [0, 0, "hold"], [t, deg(-14 * dir), E.inOut], [t + 0.36, deg(11 * dir), E.inOut],
    [t + 0.72, deg(-7 * dir), E.inOut], [t + 1.04, deg(3.5 * dir), E.inOut],
    [t + 1.32, deg(-1.2 * dir), E.inOut], [t + 1.54, 0, "hold"],
  ]);
});

// 10. Night falls: the moon swings up and sparkles twinkle on around the cup
showAt(moon, T_NIGHT, 0.1);
key(moon, "scaleX", [[0, 0, "hold"], [T_NIGHT, 0, E.back], [T_NIGHT + 0.5, 1, "hold"]]);
key(moon, "scaleY", [[0, 0, "hold"], [T_NIGHT, 0, E.back], [T_NIGHT + 0.5, 1, "hold"]]);
key(moon, "rotation", [[0, deg(-110), "hold"], [T_NIGHT, deg(-110), E.softBack], [T_NIGHT + 0.6, deg(-28), "hold"]]);
sparkles.forEach((g, i) => {
  const t = T_NIGHT + 0.12 + i * 0.09;
  const twinkle = [[0, 0, "hold"], [t, 0, E.back], [t + 0.3, 1, E.inOut], [t + 0.52, 0.55, E.inOut], [t + 0.74, 1, "hold"]];
  showAt(g, t);
  key(g, "scaleX", twinkle);
  key(g, "scaleY", twinkle);
  key(g, "rotation", [[0, deg(-90), "hold"], [t, deg(-90), E.out], [t + 0.5, 0, "hold"]]);
});

// Serialize the animation
writeObject(T.LinearAnimation, { animName: "intro", fps: FPS, duration: Math.round(DURATION * FPS), loop: 0 });
for (const [objectId, props] of tracks) {
  writeObject(T.KeyedObject, { objectId });
  for (const [prop, keys] of props) {
    writeObject(T.KeyedProperty, { propertyKey: P[prop][0] });
    for (const [t, value, easing] of keys) {
      const cubic = typeof easing === "number";
      writeObject(T.KeyFrameDouble, {
        frame: Math.round(t * FPS),
        interpolationType: cubic ? 2 : easing === "linear" ? 1 : 0,
        interpolatorId: cubic ? easing : undefined,
        value,
      });
    }
  }
}

// State machine "Splash": Entry -> intro. Lets players start the animation
// through the state machine API rather than by animation name.
writeObject(T.StateMachine, { animName: "Splash" });
writeObject(T.StateMachineLayer, { smName: "Main" });
writeObject(T.AnimationState, { animationId: 0 }); // state 0 = "intro"
writeObject(T.EntryState, {});
writeObject(T.StateTransition, { stateToId: 0 });
writeObject(T.AnyState, {});
writeObject(T.ExitState, {});

writeRiv(OUT_PATH);
writeRecoloredSvg(SVG_PATH, STILL_PATH, COLOR.hex);
copyWasm();
