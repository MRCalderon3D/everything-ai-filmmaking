"""Run bpy test modules inside headless Blender.

Usage (from the repo root):
  blender -b --factory-startup --python tests/bpy/run_tests.py -- tests/bpy/test_anim.py ...

Every module-level function named test_* runs in a fresh scene. Exit code 0
when all pass, 1 otherwise.
"""
import importlib.util
import os
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
for extra in (os.path.join(ROOT, "providers", "render", "blender"),
              os.path.join(ROOT, "providers", "audio")):
    if extra not in sys.path:
        sys.path.insert(0, extra)

import bpy  # noqa: E402


def fresh_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    files = argv or sorted(os.path.join(HERE, f) for f in os.listdir(HERE)
                           if f.startswith("test_") and f.endswith(".py"))
    passed, failed = 0, []
    for path in files:
        name = os.path.splitext(os.path.basename(path))[0]
        spec = importlib.util.spec_from_file_location(name, path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        for attr in sorted(dir(mod)):
            if not attr.startswith("test_"):
                continue
            fresh_scene()
            try:
                getattr(mod, attr)()
                passed += 1
                print(f"PASS {name}.{attr}")
            except Exception:  # noqa: BLE001 - report every failure
                failed.append(f"{name}.{attr}")
                print(f"FAIL {name}.{attr}")
                traceback.print_exc()
    print(f"bpy tests: {passed} passed, {len(failed)} failed")
    sys.stdout.flush()
    sys.exit(1 if failed else 0)


main()
