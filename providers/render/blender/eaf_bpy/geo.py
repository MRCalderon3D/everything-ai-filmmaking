"""Geometry: subdivision cages, lathe solids, smoothing, and mesh checks."""
import math

import bmesh
import bpy

from . import scene as _scene


def _object_from_mesh(name, mesh, coll=None):
    obj = bpy.data.objects.new(name, mesh)
    _scene.link(obj, coll)
    return obj


def shade_smooth(obj, auto_angle_deg=None):
    """Smooth-shade every face; optionally keep edges sharper than the angle."""
    for poly in obj.data.polygons:
        poly.use_smooth = True
    if auto_angle_deg is not None:
        # Edge split keeps hard edges without depending on a geometry-nodes asset.
        es = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
        es.split_angle = math.radians(auto_angle_deg)
        es.use_edge_sharp = True
    return obj


def subd_mesh(name, verts, faces, levels=2, render_levels=3, crease_edges=(), coll=None):
    """Build a mesh cage from verts/faces with a Catmull-Clark subdivision modifier.

    crease_edges: iterable of ((v0, v1), crease 0..1) pairs to hold edges sharp.
    """
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    mesh.validate(clean_customdata=False)
    mesh.update()
    if crease_edges:
        attr = mesh.attributes.get("crease_edge") or mesh.attributes.new("crease_edge", "FLOAT", "EDGE")
        lookup = {tuple(sorted(e.vertices)): e.index for e in mesh.edges}
        for (pair, value) in crease_edges:
            idx = lookup.get(tuple(sorted(pair)))
            if idx is not None:
                attr.data[idx].value = float(value)
    obj = _object_from_mesh(name, mesh, coll)
    shade_smooth(obj)
    mod = obj.modifiers.new("Subdivision", "SUBSURF")
    mod.levels = int(levels)
    mod.render_levels = int(render_levels)
    mod.subdivision_type = "CATMULL_CLARK"
    return obj


def lathe(name, profile_xy, segments=48, coll=None):
    """Revolve a (radius, z) profile around Z. Points with radius 0 become poles.

    The result is closed when the profile starts and ends on the axis.
    """
    rings, poles = [], {}
    verts = []
    for i, (r, z) in enumerate(profile_xy):
        if abs(r) < 1e-9:
            poles[i] = len(verts)
            verts.append((0.0, 0.0, float(z)))
            rings.append(None)
            continue
        ring = []
        for s in range(segments):
            a = 2.0 * math.pi * s / segments
            ring.append(len(verts))
            verts.append((r * math.cos(a), r * math.sin(a), float(z)))
        rings.append(ring)
    faces = []
    for i in range(len(profile_xy) - 1):
        a, b = rings[i], rings[i + 1]
        if a is not None and b is not None:
            for s in range(segments):
                t = (s + 1) % segments
                faces.append((a[s], a[t], b[t], b[s]))
        elif a is None and b is not None:
            p = poles[i]
            for s in range(segments):
                faces.append((p, b[(s + 1) % segments], b[s]))
        elif a is not None and b is None:
            p = poles[i + 1]
            for s in range(segments):
                faces.append((a[s], a[(s + 1) % segments], p))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.validate(clean_customdata=False)
    mesh.update()
    obj = _object_from_mesh(name, mesh, coll)
    shade_smooth(obj)
    return obj


def _catmull_rom(points, values, steps):
    """Interpolate points (and per-point values) through every control point."""
    from mathutils import Vector
    P = [Vector(p) for p in points]
    out_p, out_v = [], []
    n = len(P)
    for i in range(n - 1):
        p0 = P[i - 1] if i > 0 else P[i] + (P[i] - P[i + 1])
        p3 = P[i + 2] if i + 2 < n else P[i + 1] + (P[i + 1] - P[i])
        p1, p2 = P[i], P[i + 1]
        v1, v2 = values[i], values[i + 1]
        for s in range(steps):
            t = s / steps
            t2, t3 = t * t, t * t * t
            out_p.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                                + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
            out_v.append(v1 + (v2 - v1) * (t * t * (3 - 2 * t)))
    out_p.append(P[-1])
    out_v.append(values[-1])
    return out_p, out_v


def sweep(name, points, radii, segments=16, steps=6, caps=True, cap_rings=6, coll=None):
    """Closed tube through `points` with per-point radius; rounded hemispherical caps.

    Passes through every point (Catmull-Rom), frames by parallel transport so the
    tube never twists. Returns a smooth-shaded mesh object.
    """
    path, rad = _catmull_rom(points, list(radii), steps)
    tangents = []
    for i in range(len(path)):
        a = path[max(0, i - 1)]
        b = path[min(len(path) - 1, i + 1)]
        tangents.append((b - a).normalized())
    t0 = tangents[0]
    helper = t0.orthogonal().normalized()
    normals = [helper]
    for i in range(1, len(path)):
        prev_n = normals[-1]
        n = prev_n - tangents[i] * prev_n.dot(tangents[i])
        normals.append(n.normalized() if n.length > 1e-9 else prev_n)
    verts, faces, rings = [], [], []

    def ring(center, t, n, r):
        b = t.cross(n)
        idx = []
        for k in range(segments):
            a = 2 * math.pi * k / segments
            idx.append(len(verts))
            verts.append(tuple(center + r * (math.cos(a) * n + math.sin(a) * b)))
        return idx

    if caps:
        for j in range(cap_rings, 0, -1):
            phi = (math.pi / 2) * j / (cap_rings + 1)
            rings.append(ring(path[0] - tangents[0] * rad[0] * math.sin(phi), tangents[0], normals[0], rad[0] * math.cos(phi)))
    for p, t, n, r in zip(path, tangents, normals, rad):
        rings.append(ring(p, t, n, r))
    if caps:
        for j in range(1, cap_rings + 1):
            phi = (math.pi / 2) * j / (cap_rings + 1)
            rings.append(ring(path[-1] + tangents[-1] * rad[-1] * math.sin(phi), tangents[-1], normals[-1], rad[-1] * math.cos(phi)))
    for r0, r1 in zip(rings[:-1], rings[1:]):
        for k in range(segments):
            k2 = (k + 1) % segments
            faces.append((r0[k], r0[k2], r1[k2], r1[k]))
    if caps:
        start_pole = len(verts)
        verts.append(tuple(path[0] - tangents[0] * rad[0]))
        end_pole = len(verts)
        verts.append(tuple(path[-1] + tangents[-1] * rad[-1]))
        first, last = rings[0], rings[-1]
        for k in range(segments):
            k2 = (k + 1) % segments
            faces.append((start_pole, first[k2], first[k]))
            faces.append((end_pole, last[k], last[k2]))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.validate(clean_customdata=False)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = _object_from_mesh(name, mesh, coll)
    shade_smooth(obj)
    return obj


def check_mesh(obj):
    """Topology report on the base mesh: non-manifold edges, degenerate faces, worst aspect."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    non_manifold = sum(1 for e in bm.edges if len(e.link_faces) != 2)
    zero_area = sum(1 for f in bm.faces if f.calc_area() < 1e-12)
    max_aspect = 1.0
    for f in bm.faces:
        lengths = [e.calc_length() for e in f.edges]
        shortest = min(lengths)
        if shortest > 1e-12:
            max_aspect = max(max_aspect, max(lengths) / shortest)
    bm.free()
    return {"non_manifold": non_manifold, "zero_area_faces": zero_area, "max_aspect": max_aspect}
