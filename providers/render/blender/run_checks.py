"""Motion-check runner: scan the open .blend with eaf_bpy.checks and write a JSON report.

blender -b <file.blend> --factory-startup --python run_checks.py -- --spec <job.json> --out <report.json>

job.json is the resolved spec from scripts/lib/checks-3d.js plus "frame_list".
scripts/check-3d.js builds it, reads the report and sets the exit code.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from eaf_bpy import checks  # noqa: E402


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = dict(zip(argv[::2], argv[1::2]))
    with open(opts["--spec"], encoding="utf-8") as fh:
        job = json.load(fh)
    report = checks.scan(job, job["frame_list"])
    report["blend"] = job.get("blend")
    with open(opts["--out"], "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)
    print(f"checks: {len(report['failures'])} failure(s)", flush=True)


main()
