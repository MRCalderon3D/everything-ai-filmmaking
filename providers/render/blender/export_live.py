"""Live-session export runner: write the open .blend's text blocks and scene.json.

blender -b <file.blend> --factory-startup --python export_live.py -- --out <dir> --source <label> --report <json>
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from eaf_bpy import live  # noqa: E402


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = dict(zip(argv[::2], argv[1::2]))
    res = live.export(opts["--out"], source=opts.get("--source"))
    with open(opts["--report"], "w", encoding="utf-8") as fh:
        json.dump(res, fh)
    print(f"export: {len(res['texts'])} text block(s)", flush=True)


main()
