import bpy
from eaf_bpy import checks


def _key_x(obj, frames_values):
    for f, x in frames_values:
        obj.location.x = x
        obj.keyframe_insert("location", index=0, frame=f)
    checks.set_linear(obj)


def test_planted_slide_counts_only_frames_near_the_ground():
    track = [(1, (0.0, 0.0, 0.0)), (2, (0.001, 0.0, 0.0)), (3, (0.004, 0.0, 0.0)),
             (4, (0.2, 0.0, 0.05)), (5, (0.4, 0.0, 0.0))]
    r = checks.planted_slide(track, plant_height=0.002)
    assert abs(r["max_slide"] - 0.004) < 1e-9, r     # drift from where it landed at frame 1
    assert r["frame"] == 3, r


def test_planted_slide_ignores_a_foot_that_never_reaches_the_ground():
    track = [(f, (0.01 * f, 0.0, 0.3)) for f in range(1, 6)]
    r = checks.planted_slide(track, plant_height=0.002, ground_z=0.0)
    assert r["max_slide"] == 0.0 and r["frame"] is None and r["planted"] == 0, r


def test_world_point_reads_pose_bone_heads():
    arm = bpy.data.armatures.new("A")
    rig = bpy.data.objects.new("RIG", arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    b = arm.edit_bones.new("foot")
    b.head, b.tail = (0.1, 0.2, 0.0), (0.1, 0.3, 0.0)
    bpy.ops.object.mode_set(mode="OBJECT")
    rig.location = (1.0, 0.0, 0.0)
    bpy.context.view_layer.update()
    p = checks.world_point({"object": "RIG", "bone": "foot"})
    assert (p - checks.Vector((1.1, 0.2, 0.0))).length < 1e-6, p


def test_scan_reports_hits_outside_allowed_ranges_slide_and_stretch():
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, 10
    bpy.ops.mesh.primitive_cube_add(size=2.0, location=(0, 0, 0))
    a = bpy.context.active_object
    a.name = "A"
    bpy.ops.mesh.primitive_cube_add(size=2.0, location=(3, 0.3, 0.2))   # offset so faces cross, not coincide
    b = bpy.context.active_object
    b.name = "B"
    _key_x(b, [(1, 3.1), (10, 0.1)])          # x = 3.1 - (f - 1) / 3: overlaps A from frame 5 on
    foot = bpy.data.objects.new("FOOT", None)
    sc.collection.objects.link(foot)
    for f in range(1, 11):
        foot.location = (0.0025 * f, 0.0, 0.0 if f <= 5 else 0.1)
        foot.keyframe_insert("location", frame=f)
    spec = {
        "contacts": [{"a": "A", "b": "B", "allow": [[5, 8]]}],
        "feet": [{"point": {"object": "FOOT"}, "max_slide_mm": 0.5}],
        "limbs": [{"from": {"object": "A"}, "to": {"object": "FOOT"}, "max_length_m": 0.01}],
    }
    r = checks.scan(spec, range(1, 11))
    c = r["contacts"][0]
    assert c["hits"] == [9, 10], c
    assert c["closest_mm"] == 0.0, c
    foot_r = r["feet"][0]
    assert abs(foot_r["max_slide_mm"] - 10.0) < 1e-3 and foot_r["frame"] == 5, foot_r   # 2.5 mm a frame, 4 frames
    limb = r["limbs"][0]
    assert abs(limb["max_length_m"] - (((0.025) ** 2 + 0.1 ** 2) ** 0.5)) < 1e-6 and limb["frame"] == 10, limb
    kinds = sorted(f["check"] for f in r["failures"])
    assert kinds == ["contact", "foot_slide", "limb_stretch"], r["failures"]


def test_scan_passes_a_clean_scene():
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    bpy.context.active_object.name = "P"
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(5, 0, 0))
    bpy.context.active_object.name = "Q"
    r = checks.scan({"contacts": [{"a": "P", "b": "Q", "min_gap_mm": 10}]}, range(1, 4))
    assert r["failures"] == [], r
    assert abs(r["contacts"][0]["closest_mm"] - 4000.0) < 1.0, r


def test_feet_are_tracked_every_frame_even_when_contacts_skip_frames():
    foot = bpy.data.objects.new("STEP", None)
    bpy.context.scene.collection.objects.link(foot)
    for f in range(1, 11):                     # planted 1-4, a step through the air 5-6, planted 7-10
        foot.location = (0.0 if f <= 4 else 0.5, 0.0, 0.05 if f in (5, 6) else 0.0)
        foot.keyframe_insert("location", frame=f)
    checks.set_linear(foot)
    r = checks.scan({"feet": [{"point": {"object": "STEP"}}]}, [1, 4, 7, 10])
    assert r["feet"][0]["max_slide_mm"] == 0.0, r["feet"]
    assert r["failures"] == [], r["failures"]


def test_planted_slide_never_compares_across_skipped_frames():
    track = [(1, (0.0, 0.0, 0.0)), (4, (0.5, 0.0, 0.0))]
    assert checks.planted_slide(track)["max_slide"] == 0.0


def test_a_foot_that_is_never_planted_fails_instead_of_passing():
    foot = bpy.data.objects.new("HIGH", None)
    bpy.context.scene.collection.objects.link(foot)
    foot.location = (0.0, 0.0, 0.3)
    r = checks.scan({"feet": [{"point": {"object": "HIGH"}, "ground_m": 0.0}]}, range(1, 4))
    assert [f["check"] for f in r["failures"]] == ["foot_never_planted"], r["failures"]
    assert r["feet"][0]["planted_frames"] == 0, r["feet"]


def test_planted_slide_adds_up_a_slow_creep_over_the_whole_plant():
    # 0.4 mm a frame passes a per-frame 0.5 mm limit but drifts almost 1 cm over 25 frames
    track = [(f, (0.0004 * (f - 1), 0.0, 0.0)) for f in range(1, 26)]
    r = checks.planted_slide(track)
    assert abs(r["max_slide"] - 0.0096) < 1e-9 and r["frame"] == 25, r


def test_planted_slide_measures_each_plant_from_where_it_landed():
    # two plants 0.5 m apart, each still: the step between them is not a slide
    track = [(1, (0.0, 0.0, 0.0)), (2, (0.0, 0.0, 0.0)), (3, (0.25, 0.0, 0.05)),
             (4, (0.5, 0.0, 0.0)), (5, (0.5003, 0.0, 0.0))]
    r = checks.planted_slide(track)
    assert abs(r["max_slide"] - 0.0003) < 1e-9 and r["frame"] == 5, r
