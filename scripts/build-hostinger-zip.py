#!/usr/bin/env python3
"""Construit dist/shadoma-hostinger-AAAAMMJJ.zip à partir des fichiers du dépôt.

Prend les fichiers suivis et les nouveaux fichiers non ignorés par git : ni
node_modules, ni builds, ni .env. Refuse de continuer si un secret s'y glisse.
"""
import datetime
import pathlib
import re
import subprocess
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
EXCLUDED_PREFIXES = ("design-demos/", "docs/superpowers/", "docs/checkpoints/", "docs/validation/", ".github/")
SECRET_FILE = re.compile(r"(^|/)\.env(\.(?!example$)[^/]*)?$")
EXEC_SUFFIXES = (".sh",)


def main() -> None:
    listed = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        cwd=ROOT, check=True, capture_output=True,
    ).stdout.decode().split("\0")
    files = sorted(
        path for path in listed
        if path and (ROOT / path).is_file()
        and not path.startswith(EXCLUDED_PREFIXES) and not path.endswith(".zip")
    )
    leaked = [path for path in files if SECRET_FILE.search(path)]
    if leaked:
        raise SystemExit(f"Secrets dans le zip, abandon : {leaked}")

    out = ROOT / "dist" / f"shadoma-hostinger-{datetime.date.today():%Y%m%d}.zip"
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in files:
            info = zipfile.ZipInfo.from_file(ROOT / path, f"shadoma/{path}")
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o755 if path.endswith(EXEC_SUFFIXES) else 0o644) << 16
            archive.writestr(info, (ROOT / path).read_bytes())
    print(f"{out} — {len(files)} fichiers, {out.stat().st_size / 1_048_576:.1f} Mo")


if __name__ == "__main__":
    main()
