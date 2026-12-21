import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
STEPS = [
    "build_scdl_index.py",
    "build_subventions.py",
    "build_mirror.py",
    "build_europe.py",
    "build_monde.py",
    "build_relance2009.py",
]
OPTIONAL = [
    "build_dotations.py",
    "build_friches.py",
]


def main():
    started = time.time()
    for step in STEPS:
        t = time.time()
        print(f"== {step}", flush=True)
        result = subprocess.run([sys.executable, "-I", os.path.join(HERE, step)])
        if result.returncode != 0:
            print(f"échec de {step}", flush=True)
            sys.exit(result.returncode)
        print(f"   {time.time() - t:.0f} s", flush=True)
    for step in OPTIONAL:
        if not os.path.exists(os.path.join(HERE, step)):
            continue
        t = time.time()
        print(f"== {step}", flush=True)
        result = subprocess.run([sys.executable, os.path.join(HERE, step)])
        print(f"   {time.time() - t:.0f} s{'' if result.returncode == 0 else ' (échec, la carte garde ce qu’elle a)'}", flush=True)
    print(f"données prêtes en {time.time() - started:.0f} s", flush=True)


if __name__ == "__main__":
    main()
