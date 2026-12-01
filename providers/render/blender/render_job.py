"""Render-job driver: renders one render job (schemas/render-job.schema.json).

Headless:  blender -b <blend> --python render_job.py -- --job '<json>' --workspace <dir> [--device OPTIX]
Live MCP:  import render_job; render_job.run(job_dict, workspace=...)

Writes <output_dir>/<job-id>_####.<ext> and <output_dir>/<job-id>_timings.json.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402

from eaf_bpy import render  # noqa: E402


def frames_of(job):
    if job.get("frames"):
        return [int(f) for f in job["frames"]]
    return list(range(int(job["frame_start"]), int(job["frame_end"]) + 1))


def run(job, workspace=".", device="OPTIX"):
    scene = bpy.context.scene
    if job.get("camera"):
        scene.camera = bpy.data.objects[job["camera"]]
    if job.get("script"):
        script = os.path.join(workspace, job["script"])
        exec(compile(open(script, encoding="utf-8").read(), script, "exec"), {"__name__": "__render_setup__"})
    res = job.get("resolution")
    resolution = tuple(int(v) for v in res.split("x")) if res else (scene.render.resolution_x, scene.render.resolution_y)
    render.apply_preset(scene, job["preset"], samples=job.get("samples"), device=device, resolution=resolution,
                        noise_threshold=job.get("noise_threshold"))
    render.set_output(scene, job.get("format", "png16"))
    out_dir = render.ensure_dir(os.path.join(workspace, job["output_dir"]))
    timings = render.render_frames(scene, frames_of(job), os.path.join(out_dir, f"{job['id']}_"))
    report = {"job": job["id"], "preset": job["preset"], "device": scene.cycles.device,
              "samples": scene.cycles.samples, "frames": timings}
    with open(os.path.join(out_dir, f"{job['id']}_timings.json"), "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)
    return {"frames_written": len(timings), "timings": timings}


def _cli():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = {"--job": None, "--workspace": ".", "--device": "OPTIX"}
    for i in range(0, len(argv) - 1, 2):
        if argv[i] in opts:
            opts[argv[i]] = argv[i + 1]
    if not opts["--job"]:
        print("render_job.py: --job '<json>' is required")
        sys.exit(2)
    result = run(json.loads(opts["--job"]), workspace=opts["--workspace"], device=opts["--device"])
    print(f"render_job: wrote {result['frames_written']} frame(s)")


if __name__ == "__main__":
    _cli()
