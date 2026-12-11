"""Trace the line art of every frame of the logo-v2 reference video into vector paths.

One-off helper for scripts/build-logo-v2-riv.mjs: its output is committed
(assets/animation-logo/logo-v2-frames.json), so this only needs re-running if
the reference video changes. It is not part of the app build.

Requirements (not project dependencies):  pip install pillow numpy potracer
and an ffmpeg binary to split the video into frames first:

    ffmpeg -i assets/animation-logo/the-cat-pads-in-and-curls-its-tail.mp4 frames/%03d.png
    python scripts/trace-video-frames.py frames assets/animation-logo/logo-v2-frames.json

How ink is found
- Brightness, not colour: the video stores colour at half resolution, so
  colour-based masks come out blocky. Coverage = how much darker a pixel is
  than the empty background.
- The video carries a "Logo Diffusion" watermark: a soft dark shadow plus
  lighter, semi-opaque lettering. The first frame is empty, so it shows the
  watermark on its own. From it we model, per pixel, how much the watermark
  darkens the background and how much it washes out ink underneath, and undo
  both. The watermark therefore does not appear in the traced shapes.
"""

import json
import os
import sys

import numpy as np
import potrace
from PIL import Image, ImageFilter

INK_DEPTH = 186.0     # background luma minus ink luma at full coverage
TEXT_ALPHA = 0.15     # opacity of the watermark lettering (measured on solid ink)
UPSCALE = 2           # trace at 2x for smoother edges
BLUR = 1.4            # px at 2x; removes compression noise before thresholding
MIN_SPECK = 40        # px area at 2x; smaller blobs are dropped


def watermark_model(blank):
    """Returns (background luma, ink attenuation) per pixel from the empty first frame."""
    g = np.asarray(blank).astype(np.float32)
    # Shadow alone: the lettering is brighter and narrower, so a grey opening removes it.
    opened = blank.filter(ImageFilter.MinFilter(23)).filter(ImageFilter.MaxFilter(23)).filter(ImageFilter.GaussianBlur(3))
    shadow = np.minimum(np.asarray(opened).astype(np.float32), g) / 255.0
    text = np.clip((g / 255.0 - shadow) / (TEXT_ALPHA * np.maximum(1 - shadow, 0.05)), 0, 1)
    attenuation = np.clip(g / 255.0 - TEXT_ALPHA * text, 0.4, 1.0)
    return g, attenuation


def fmt(v):
    s = f"{v / UPSCALE:.1f}"
    return s[:-2] if s.endswith(".0") else s


def trace(path, background, attenuation):
    luma = np.asarray(Image.open(path).convert("L")).astype(np.float32)
    coverage = np.clip((background - luma) / (attenuation * INK_DEPTH), 0, 1)
    img = Image.fromarray((coverage * 255).astype(np.uint8))
    img = img.resize((img.width * UPSCALE, img.height * UPSCALE), Image.BICUBIC)
    img = img.filter(ImageFilter.GaussianBlur(BLUR))
    # potracer traces the False pixels, so pass "not ink".
    not_ink = np.asarray(img) <= 127
    curves = potrace.Bitmap(not_ink).trace(turdsize=MIN_SPECK, alphamax=1.1, opticurve=True, opttolerance=1.2)
    d, segments = [], 0
    for curve in curves:
        d.append(f"M{fmt(curve.start_point.x)} {fmt(curve.start_point.y)}")
        for seg in curve.segments:
            segments += 1
            if seg.is_corner:
                d.append(f"L{fmt(seg.c.x)} {fmt(seg.c.y)}L{fmt(seg.end_point.x)} {fmt(seg.end_point.y)}")
            else:
                d.append(
                    f"C{fmt(seg.c1.x)} {fmt(seg.c1.y)} {fmt(seg.c2.x)} {fmt(seg.c2.y)} "
                    f"{fmt(seg.end_point.x)} {fmt(seg.end_point.y)}"
                )
        d.append("Z")
    return "".join(d), segments


def main():
    frames_dir, out_path = sys.argv[1], sys.argv[2]
    names = sorted(n for n in os.listdir(frames_dir) if n.lower().endswith(".png"))
    blank = Image.open(os.path.join(frames_dir, names[0])).convert("L")
    background, attenuation = watermark_model(blank)
    frames, total = [], 0
    for index, name in enumerate(names, start=1):
        d, segments = trace(os.path.join(frames_dir, name), background, attenuation)
        frames.append({"frame": index, "d": d})
        total += segments
        print(f"{name}: {segments} segments", flush=True)
    with open(out_path, "w", encoding="utf8") as f:
        json.dump(
            {"width": blank.width, "height": blank.height, "fps": 24, "frames": frames},
            f,
            separators=(",", ":"),
        )
    print(f"{len(frames)} frames, {total} segments -> {out_path}")


if __name__ == "__main__":
    main()
