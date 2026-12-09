"""Build the V3.7 GitHub and EdgeOne archives from release inputs only."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

from build_standalone_html import build

ROOT = Path(__file__).resolve().parent
GITHUB_ZIP = "家辉高中私塾_高三保分报告系统_GitHub源码包_V3.7.zip"
EDGE_ZIP = "保分测算网站_V3.7双面A4版_EdgeOne部署包.zip"
SEED_NAMES = ("papers.json", "rules.json", "syllabuses.json", "tags.json")
SOURCE_TREES = {
    "static": {".css", ".html", ".js", ".png"},
    "edge-functions": {".js"},
    "middle_platform_kit": {".py", ".ts", ".tsx", ".java", ".txt", ".yaml", ".json", ".example"},
    "docs": {".md"},
    "tests": {".py", ".cjs", ".mjs", ".json", ".md", ".js", ".txt"},
}


def source_files():
    root_names = (".gitignore", ".dockerignore", "README.md", "docker-compose.yml", "package.json",
                  "package-lock.json", "tsconfig.json", "offline_runtime.js", "启动网站.command")
    yield from (ROOT / name for name in root_names)
    yield from ROOT.glob("*.py")
    yield from (ROOT / "data" / name for name in SEED_NAMES)
    for directory, suffixes in SOURCE_TREES.items():
        parent = ROOT / directory
        for path in parent.rglob("*"):
            local = path.relative_to(parent)
            if not path.is_file() or path.is_symlink() or path.suffix not in suffixes and path.name != "Dockerfile":
                continue
            if any(part in {"node_modules", "__pycache__"} or part.startswith(".") and part != ".env.example" for part in local.parts):
                continue
            yield path


def archive(output, members):
    staged = output.with_name(output.name + ".tmp")
    with ZipFile(staged, "w", ZIP_DEFLATED, compresslevel=8) as bundle:
        for path, member in sorted(members, key=lambda pair: pair[1]):
            bundle.write(path, member)
    with ZipFile(staged) as bundle:
        if bundle.testzip() is not None or len(set(bundle.namelist())) != len(bundle.namelist()):
            raise ValueError("ZIP 校验失败")
    staged.replace(output)


def package(output_dir):
    output_dir.mkdir(parents=True, exist_ok=True)
    paths = list(source_files())
    with TemporaryDirectory(prefix="baofen-v37-") as tmp:
        index = Path(tmp) / "index.html"
        build(index)
        index.chmod(0o644)
        github = [(p, f"jhss-baofen-report/{p.relative_to(ROOT).as_posix()}") for p in paths]
        edge = [(index, "index.html"), (ROOT / "static/share.html", "share.html")]
        edge.extend((p, p.relative_to(ROOT).as_posix()) for p in paths
                    if p.relative_to(ROOT).parts[0] in {"edge-functions", "static"} and
                    p.name not in {"share.html", "index.html"})
        archive(output_dir / GITHUB_ZIP, github)
        archive(output_dir / EDGE_ZIP, edge)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    package(parser.parse_args().out)
