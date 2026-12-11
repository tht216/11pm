// Builds public/animations/logo-v2-splash.riv: the second logo's intro, made
// to match assets/animation-logo/the-cat-pads-in-and-curls-its-tail.mp4.
//
// The reference video is hand-drawn-style character animation (the cat walks
// in, stretches, sits, curls its tail), so it cannot be rebuilt by moving the
// logo's parts around. Instead every video frame was traced into vector shapes
// (scripts/trace-video-frames.py -> assets/animation-logo/logo-v2-frames.json)
// and this script plays those shapes back as a flipbook at the video's 24 fps.
// On the very last frame the flipbook hands over to the real artwork from
// assets/icon/logo-v2.svg, which the video's final frame matches.
//
// Run with:  pnpm build:riv

import fs from "node:fs";
import path from "node:path";
import { ROOT, T, P, add, addSubpath, copyWasm, logoColor, parsePath, writeObject, writeRecoloredSvg, writeRiv } from "./lib/riv.mjs";

const FRAMES_PATH = path.join(ROOT, "assets/animation-logo/logo-v2-frames.json");
const SVG_PATH = path.join(ROOT, "assets/icon/logo-v2.svg");
const OUT_PATH = "public/animations/logo-v2-splash.riv";
const STILL_PATH = "public/animations/logo-v2-splash.svg";
const COLOR = logoColor("v2"); // set in logo-colors.json

const INK = COLOR.argb;

// Where logo-v2.svg sits inside the 768x768 video frame. Found by fitting the
// SVG onto the traced final frame (uniform scale; 98% overlap).
const LOGO_FIT = { scale: 0.8656, x: 160.5, y: 157.85 };

const video = JSON.parse(fs.readFileSync(FRAMES_PATH, "utf8"));
const frames = video.frames.filter((f) => f.d); // leading frames are empty
const lastFrame = video.frames.length;          // 1-based index of the final video frame

function filledShape(name, parentId, d, { evenOdd = true, opacity } = {}) {
  const id = add(T.Shape, { name, parentId, opacity });
  const fill = add(T.Fill, { parentId: id, fillRule: evenOdd ? 1 : 0 });
  add(T.SolidColor, { parentId: fill, color: INK });
  for (const sp of parsePath(d)) addSubpath(id, sp);
  return id;
}

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------
writeObject(T.Backboard, {});
const artboard = add(T.Artboard, { name: "LogoV2", width: video.width, height: video.height });

// The finished logo. Visible by default, so the file's resting state is the logo.
const logo = add(T.Node, {
  name: "logo", parentId: artboard,
  x: LOGO_FIT.x, y: LOGO_FIT.y, scaleX: LOGO_FIT.scale, scaleY: LOGO_FIT.scale,
});
const svg = fs.readFileSync(SVG_PATH, "utf8");
[...svg.matchAll(/<path ([^>]*)\/>/g)].forEach((m, i) => {
  const attrs = " " + m[1];
  if (/ stroke(-width)?="/.test(attrs)) throw new Error("logo-v2.svg: stroked paths are not handled here");
  filledShape(`logo${i + 1}`, logo, / d="([^"]*)"/.exec(attrs)[1], { evenOdd: /fill-rule="evenodd"/.test(attrs) });
});

// One shape per traced video frame, hidden unless its frame is on screen.
// The final video frame is not included: the real logo takes its place.
const cels = frames
  .filter((f) => f.frame < lastFrame)
  .map((f) => ({ frame: f.frame, id: filledShape(`frame${String(f.frame).padStart(3, "0")}`, artboard, f.d, { opacity: 0 }) }));

// ---------------------------------------------------------------------------
// Animation: video frame N is on screen from tick N-1 to tick N
// ---------------------------------------------------------------------------
const hold = (frame, value) => writeObject(T.KeyFrameDouble, { frame, interpolationType: 0, value });
const keyOpacity = (objectId, keys) => {
  writeObject(T.KeyedObject, { objectId });
  writeObject(T.KeyedProperty, { propertyKey: P.opacity[0] });
  for (const [frame, value] of keys) hold(frame, value);
};

writeObject(T.LinearAnimation, { animName: "intro", fps: video.fps, duration: lastFrame, loop: 0 });
for (const { frame, id } of cels) {
  const on = frame - 1;
  keyOpacity(id, on > 0 ? [[0, 0], [on, 1], [frame, 0]] : [[0, 1], [frame, 0]]);
}
keyOpacity(logo, [[0, 0], [lastFrame - 1, 1]]);

// State machine "Splash": Entry -> intro.
writeObject(T.StateMachine, { animName: "Splash" });
writeObject(T.StateMachineLayer, { smName: "Main" });
writeObject(T.AnimationState, { animationId: 0 });
writeObject(T.EntryState, {});
writeObject(T.StateTransition, { stateToId: 0 });
writeObject(T.AnyState, {});
writeObject(T.ExitState, {});

writeRiv(OUT_PATH);
writeRecoloredSvg(SVG_PATH, STILL_PATH, COLOR.hex);
copyWasm();
console.log(`${cels.length} traced frames + logo, ${(lastFrame / video.fps).toFixed(2)}s at ${video.fps} fps`);
