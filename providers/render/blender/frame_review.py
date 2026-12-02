"""Frame-review driver: per-frame stats and per-shot contact sheets.

blender -b --factory-startup --python frame_review.py -- (--list <frames.json> | --frames <dir>) --out <stats.json>
        [--every N] [--sheets <dir>] [--shots '<json [{id, frame_start, frame_end}]>']

--list is a JSON object {frame: path} (scripts/frame-review.js builds it, refusing
duplicates and empty folders). --frames finds *_####.png / .exr recursively instead.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from eaf_bpy import review  # noqa: E402

FRAME_RE = re.compile(r"_(\d{4,})\.(png|exr)$", re.IGNORECASE)


def find_frames(root):
    found = {}
    for dirpath, _dirs, files in os.walk(root):
        for name in files:
            m = FRAME_RE.search(name)
            if m:
                found[int(m.group(1))] = os.path.join(dirpath, name)
    return dict(sorted(found.items()))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = {"--list": None, "--frames": None, "--out": None, "--every": "1", "--sheets": None, "--shots": "[]", "--cols": "6"}
    for i in range(0, len(argv) - 1, 2):
        if argv[i] in opts:
            opts[argv[i]] = argv[i + 1]
    if opts["--list"]:
        with open(opts["--list"], encoding="utf-8") as fh:
            frames = dict(sorted((int(k), v) for k, v in json.load(fh).items()))
    else:
        frames = find_frames(opts["--frames"])
    if not frames:
        sys.exit("no frames to review")
    every = max(1, int(opts["--every"]))
    picked = [f for i, f in enumerate(frames) if i % every == 0]
    stats = []
    for f in picked:
        s = review.frame_stats(frames[f])
        s["frame"] = f
        stats.append(s)
        print(f"review frame {f}", flush=True)
    with open(opts["--out"], "w", encoding="utf-8") as fh:
        json.dump({"frames_found": len(frames), "frames_reviewed": len(stats), "stats": stats}, fh)
    if opts["--sheets"]:
        os.makedirs(opts["--sheets"], exist_ok=True)
        shots = json.loads(opts["--shots"]) or [{"id": "ALL", "frame_start": min(frames), "frame_end": max(frames)}]
        for shot in shots:
            sel = [frames[f] for f in frames if shot["frame_start"] <= f <= shot["frame_end"]]
            if not sel:
                continue
            step = max(1, len(sel) // 24)  # about 24 thumbnails per shot
            review.contact_sheet(sel[::step], os.path.join(opts["--sheets"], f"{shot['id']}.png"),
                                 cols=int(opts["--cols"]), thumb_width=320)


main()
