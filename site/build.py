"""Builds the public website into site/dist.

Python standard library only. Run from anywhere: python site/build.py
"""

import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SOURCE = HERE / "src"
PARTIALS = HERE / "partials"
DIST = HERE / "dist"


def version() -> str:
    text = (ROOT / "src" / "downkeep" / "__init__.py").read_text(encoding="utf-8")
    return re.search(r'__version__ = "([^"]+)"', text)[1]


def build(out: Path = DIST) -> Path:
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(SOURCE, out, ignore=shutil.ignore_patterns(".*"))
    shutil.copyfile(ROOT / "src" / "downkeep" / "page" / "icon.svg", out / "icon.svg")
    parts = {name: (PARTIALS / f"{name}.html").read_text(encoding="utf-8").rstrip("\n") for name in ("header", "footer")}
    for page in out.glob("*.html"):
        text = page.read_text(encoding="utf-8")
        for name, part in parts.items():
            text = text.replace(f"  <!--#{name}-->", part)
        page.write_text(text.replace("__VERSION__", version()), encoding="utf-8")
    return out


if __name__ == "__main__":
    target = build(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DIST)
    print(f"Built {target}")
