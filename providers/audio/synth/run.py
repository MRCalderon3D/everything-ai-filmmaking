"""Synth driver for headless Blender.

blender -b --factory-startup --python-expr "<sys.path += providers/audio>" --python run.py --
        --task score|sfx|mix --spec <spec.json> --out <dir-or-wav>

score: renders one stem per instrument into --out (a directory).
sfx:   renders every cue of an sfx spec into --out (a directory).
mix:   mixes tracks to the loudness target into --out (a .wav) and writes <out>.json.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PARENT = os.path.dirname(HERE)
if PARENT not in sys.path:
    sys.path.insert(0, PARENT)

from synth import mix, score  # noqa: E402


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = {"--task": None, "--spec": None, "--out": None}
    for i in range(0, len(argv) - 1, 2):
        if argv[i] in opts:
            opts[argv[i]] = argv[i + 1]
    with open(opts["--spec"], encoding="utf-8") as fh:
        spec = json.load(fh)
    task, out = opts["--task"], opts["--out"]
    if task == "score":
        result = score.render(spec, out)
    elif task == "sfx":
        from synth import sfx
        result = sfx.render(spec, out)
    elif task == "mix":
        result = mix.render(spec, out)
        with open(out + ".json", "w", encoding="utf-8") as fh:
            json.dump(result, fh, indent=2)
    else:
        print(f"synth run.py: unknown task {task!r}")
        sys.exit(2)
    print("synth result: " + json.dumps(result))


main()
