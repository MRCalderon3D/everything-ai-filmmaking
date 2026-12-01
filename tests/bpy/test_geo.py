from eaf_bpy import geo

CUBE_V = [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1),
          (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]
CUBE_F = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def test_subd_cube_is_manifold():
    obj = geo.subd_mesh("cage", CUBE_V, CUBE_F, levels=2)
    report = geo.check_mesh(obj)
    assert report["non_manifold"] == 0, report
    assert report["zero_area_faces"] == 0, report
    assert any(m.type == "SUBSURF" for m in obj.modifiers)


def test_open_mesh_reports_non_manifold():
    obj = geo.subd_mesh("open", CUBE_V, CUBE_F[:5], levels=1)
    assert geo.check_mesh(obj)["non_manifold"] == 4


def test_sweep_tube_follows_points_and_is_closed():
    pts = [(0, 0, 0), (0, 0.001, -0.01), (0.003, 0.002, -0.02), (0.003, 0.002, -0.03)]
    obj = geo.sweep("tube", pts, [0.001, 0.0015, 0.002, 0.0025], segments=16, steps=4)
    report = geo.check_mesh(obj)
    assert report["non_manifold"] == 0, report
    zs = [v.co.z for v in obj.data.vertices]
    # spans the path plus the rounded caps (radius at each end)
    assert abs(max(zs) - 0.001) < 0.0004 and abs(min(zs) - (-0.03 - 0.0025)) < 0.0006, (max(zs), min(zs))
    # every ring vertex sits at its interpolated radius from the path: check the last point's ring
    import math
    far = [v.co for v in obj.data.vertices if abs(v.co.z + 0.03) < 1e-5]
    assert far and all(abs(math.hypot(c.x - 0.003, c.y - 0.002) - 0.0025) < 2e-4 for c in far)


def test_lathe_closed_profile_is_manifold():
    profile = [(0.0, 0.0), (1.0, 0.0), (1.0, 2.0), (0.0, 2.0)]
    obj = geo.lathe("vase", profile, segments=24)
    report = geo.check_mesh(obj)
    assert report["non_manifold"] == 0, report
    assert len(obj.data.vertices) == 24 * 2 + 2
