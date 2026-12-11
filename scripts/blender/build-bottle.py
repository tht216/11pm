"""
Builds the 11PM.Cha flask bottle as a full 360-degree model and exports it as GLB.

Run (headless):
  blender --background --python scripts/blender/build-bottle.py -- public/models/bottle.glb

Meshes (names are what the Three.js scene looks up to assign materials):
  Glass  - bottle shell with real wall thickness (outer + inner surface, one manifold mesh)
  Liquid - milk tea, a closed solid with a concave meniscus at the neck
  Cap    - black ribbed screw cap (48 ribs, bevelled top)
  Band   - tamper band under the cap
  Label  - paper label conformed to the curved front face, UV 0..1 (front = -Y in Blender, +Z in glTF)
Units: metres. Origin at the bottom centre of the bottle.
"""
import bpy
import bmesh
import math
import sys

# ----------------------------------------------------------------------------- dimensions
BODY_W, BODY_D, BODY_R = 0.078, 0.044, 0.0150   # flask body: width, depth, corner radius
BASE_ROUND = 0.0090                               # rounding of the bottom edge
Z_BODY_TOP = 0.100                                # shoulder starts
Z_NECK = 0.1295                                   # shoulder ends, neck begins
NECK_R = 0.0140
Z_TOP = 0.144                                     # top rim of the glass
WALL = 0.0016
GAP = 0.00028                                     # air gap between glass and liquid
Z_FILL = 0.1330                                   # liquid level (just into the neck)
MENISCUS = 0.0012

CAP_R, CAP_Z0, CAP_Z1 = 0.0174, 0.1332, 0.1610
RIBS, RIB_H = 48, 0.00055
BAND_R, BAND_Z0, BAND_Z1 = 0.0163, 0.1292, 0.1326

LABEL_W, LABEL_Z0, LABEL_Z1 = 0.046, 0.0195, 0.0935
LABEL_OFFSET = 0.00025

N_BOTTLE, N_CAP = 160, 240


# ----------------------------------------------------------------------------- helpers
def smoothstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def outer(z):
    """Cross-section (w, d, corner r) of the outer surface at height z."""
    if z < BASE_ROUND:
        u = (BASE_ROUND - z) / BASE_ROUND
        inset = BASE_ROUND * (1 - math.sqrt(max(1 - u * u, 0.0)))
        return BODY_W - 2 * inset, BODY_D - 2 * inset, max(BODY_R - inset, 0.0025)
    if z <= Z_BODY_TOP:
        return BODY_W, BODY_D, BODY_R
    if z < Z_NECK:
        u = (z - Z_BODY_TOP) / (Z_NECK - Z_BODY_TOP)
        # quarter-ellipse shoulder blended with a smoothstep so it stays rounded into the neck
        f = 0.75 * math.sqrt(max(1 - u * u, 0.0)) + 0.25 * (1 - smoothstep(0, 1, u))
        w = 2 * NECK_R + (BODY_W - 2 * NECK_R) * f
        d = 2 * NECK_R + (BODY_D - 2 * NECK_R) * f
        r = NECK_R + (BODY_R - NECK_R) * f
        return w, d, min(r, min(w, d) / 2)
    return 2 * NECK_R, 2 * NECK_R, NECK_R


def shrink(shape, t):
    w, d, r = shape
    return w - 2 * t, d - 2 * t, max(r - t, 0.0008)


def rr_point(theta, shape):
    """Point on a rounded rectangle boundary in direction theta (ray from the centre)."""
    w, d, r = shape
    hx, hy = max(w / 2 - r, 0.0), max(d / 2 - r, 0.0)
    c, s = math.cos(theta), math.sin(theta)
    lo, hi = 0.0, max(w, d)
    for _ in range(36):
        m = (lo + hi) / 2
        px, py = abs(m * c) - hx, abs(m * s) - hy
        q = math.hypot(max(px, 0.0), max(py, 0.0)) + min(max(px, py), 0.0) - r
        if q < 0:
            lo = m
        else:
            hi = m
    return lo * c, lo * s


def front_y(x, shape):
    """y on the front (-Y) face of a rounded rect at horizontal offset x, and the outward normal."""
    w, d, r = shape
    hx, hy = max(w / 2 - r, 0.0), max(d / 2 - r, 0.0)
    ax = abs(x)
    if ax <= hx:
        return -d / 2, (0.0, -1.0)
    dx = min(ax - hx, r * 0.999)
    cy = math.sqrt(r * r - dx * dx)
    y = -(hy + cy)
    nx, ny = dx / r, -cy / r
    return y, (math.copysign(nx, x), ny)


def ring(z, shape, n, radial=None):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x, y = rr_point(t, shape)
        if radial is not None:
            k = radial(t)
            x, y = x * k, y * k
        pts.append((x, y, z))
    return pts


def sweep(rings, start_center=None, end_center=None):
    """Bridge consecutive rings into a quad strip, optionally closing the ends with fans."""
    verts, faces = [], []
    n = len(rings[0])
    base = 0
    if start_center is not None:
        verts.append(start_center)
        base = 1
    for r in rings:
        verts.extend(r)
    if start_center is not None:
        for i in range(n):
            faces.append((0, base + (i + 1) % n, base + i))
    for k in range(len(rings) - 1):
        a, b = base + k * n, base + (k + 1) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((a + i, a + j, b + j, b + i))
    if end_center is not None:
        verts.append(end_center)
        e = len(verts) - 1
        last = base + (len(rings) - 1) * n
        for i in range(n):
            faces.append((e, last + i, last + (i + 1) % n))
    return verts, faces


def make_object(name, verts, faces, smooth=True, uvs=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    if uvs is not None:
        layer = mesh.uv_layers.new(name="UVMap")
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                layer.data[li].uv = uvs[mesh.loops[li].vertex_index]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mesh.materials.append(mat)
    return obj


def zs(a, b, n):
    return [a + (b - a) * i / (n - 1) for i in range(n)]


# ----------------------------------------------------------------------------- glass
def build_glass():
    z_outer = (
        zs(0.0, BASE_ROUND, 10)
        + zs(BASE_ROUND, Z_BODY_TOP, 8)[1:]
        + zs(Z_BODY_TOP, Z_NECK, 26)[1:]
        + zs(Z_NECK, Z_TOP, 6)[1:]
    )
    rings = [ring(z, outer(z), N_BOTTLE) for z in z_outer]
    # rim: small roll over the top edge into the inner surface
    rim = [
        ring(Z_TOP + 0.0004, shrink(outer(Z_TOP), WALL * 0.25), N_BOTTLE),
        ring(Z_TOP + 0.0005, shrink(outer(Z_TOP), WALL * 0.6), N_BOTTLE),
    ]
    inner = []
    for z in reversed(z_outer):
        inner.append(ring(max(z, WALL), shrink(outer(z), WALL), N_BOTTLE))
    # inner floor: slight push-up dome so the base reads as moulded plastic
    inner_floor = [
        ring(WALL + 0.0006, shrink(outer(0.0045), WALL + 0.004), N_BOTTLE),
        ring(WALL + 0.0014, shrink(outer(0.006), WALL + 0.010), N_BOTTLE),
    ]
    all_rings = rings + rim + inner + inner_floor
    verts, faces = sweep(all_rings, start_center=(0, 0, 0.0012), end_center=(0, 0, WALL + 0.0018))
    make_object("Glass", verts, faces)


# ----------------------------------------------------------------------------- liquid
def build_liquid():
    z0 = WALL + 0.0022
    z_list = (
        zs(z0, BASE_ROUND, 5)
        + zs(BASE_ROUND, Z_BODY_TOP, 6)[1:]
        + zs(Z_BODY_TOP, Z_NECK, 24)[1:]
        + zs(Z_NECK, Z_FILL, 4)[1:]
    )
    rings = [ring(z, shrink(outer(z), WALL + GAP), N_BOTTLE) for z in z_list]
    top = shrink(outer(Z_FILL), WALL + GAP)
    # meniscus: edge clings to the wall, centre dips
    for k, dz in ((0.92, 0.00035), (0.78, 0.0007), (0.55, 0.00095), (0.3, 0.0011)):
        rings.append(ring(Z_FILL - dz, (top[0] * k, top[1] * k, top[2] * k), N_BOTTLE))
    verts, faces = sweep(rings, start_center=(0, 0, z0 - 0.0014), end_center=(0, 0, Z_FILL - MENISCUS))
    make_object("Liquid", verts, faces)


# ----------------------------------------------------------------------------- cap + band
def build_cap():
    def rib(t):
        c = math.cos(RIBS * t)
        return 1.0 + (RIB_H / CAP_R) * (0.5 + 0.5 * c) ** 1.6

    circle = (2 * CAP_R, 2 * CAP_R, CAP_R)
    rings = [ring(CAP_Z0, circle, N_CAP, rib)]
    rings += [ring(z, circle, N_CAP, rib) for z in zs(CAP_Z0 + 0.0015, CAP_Z1 - 0.0028, 4)]
    # bevelled top edge
    for dz, k in ((0.0018, 0.975), (0.0009, 0.94), (0.0003, 0.9)):
        sh = (2 * CAP_R * k, 2 * CAP_R * k, CAP_R * k)
        rings.append(ring(CAP_Z1 - dz, sh, N_CAP, rib))
    rings.append(ring(CAP_Z1, (2 * CAP_R * 0.86, 2 * CAP_R * 0.86, CAP_R * 0.86), N_CAP))
    rings.append(ring(CAP_Z1 + 0.0002, (2 * CAP_R * 0.5, 2 * CAP_R * 0.5, CAP_R * 0.5), N_CAP))
    verts, faces = sweep(rings, start_center=(0, 0, CAP_Z0), end_center=(0, 0, CAP_Z1 + 0.0003))
    make_object("Cap", verts, faces)

    circle_b = (2 * BAND_R, 2 * BAND_R, BAND_R)
    small = (2 * BAND_R * 0.96, 2 * BAND_R * 0.96, BAND_R * 0.96)
    rings = [
        ring(BAND_Z0, small, N_CAP),
        ring(BAND_Z0 + 0.0004, circle_b, N_CAP),
        ring(BAND_Z1 - 0.0004, circle_b, N_CAP),
        ring(BAND_Z1, small, N_CAP),
    ]
    verts, faces = sweep(rings, start_center=(0, 0, BAND_Z0), end_center=(0, 0, BAND_Z1))
    make_object("Band", verts, faces)


# ----------------------------------------------------------------------------- label
def build_label():
    nx, nz = 48, 60
    verts, uvs, faces = [], [], []
    for j in range(nz + 1):
        v = j / nz
        z = LABEL_Z0 + (LABEL_Z1 - LABEL_Z0) * v
        shape = outer(z)
        for i in range(nx + 1):
            u = i / nx
            x = -LABEL_W / 2 + LABEL_W * u
            y, (nx_, ny_) = front_y(x, shape)
            verts.append((x + nx_ * LABEL_OFFSET, y + ny_ * LABEL_OFFSET, z))
            uvs.append((u, v))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            b = a + nx + 1
            faces.append((a, a + 1, b + 1, b))
    make_object("Label", verts, faces, uvs=uvs)


# ----------------------------------------------------------------------------- main
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build_glass()
    build_liquid()
    build_cap()
    build_label()
    for obj in bpy.data.objects:
        obj.select_set(True)
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = argv[0] if argv else "bottle.glb"
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )
    for obj in bpy.data.objects:
        print(f"{obj.name}: {len(obj.data.vertices)} verts, {len(obj.data.polygons)} faces")
    print("wrote", out)


main()
