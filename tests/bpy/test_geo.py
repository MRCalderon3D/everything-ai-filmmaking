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


def test_lathe_closed_profile_is_manifold():
    profile = [(0.0, 0.0), (1.0, 0.0), (1.0, 2.0), (0.0, 2.0)]
    obj = geo.lathe("vase", profile, segments=24)
    report = geo.check_mesh(obj)
    assert report["non_manifold"] == 0, report
    assert len(obj.data.vertices) == 24 * 2 + 2
