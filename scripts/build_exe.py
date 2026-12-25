"""Build dist/Hibr/Hibr.exe with PyInstaller (pip install pyinstaller first).   python scripts/build_exe.py"""

import sys
from pathlib import Path

import PyInstaller.__main__

ROOT = Path(__file__).resolve().parents[1]

PyInstaller.__main__.run([
    str(ROOT / "scripts" / "launcher.py"),
    "--name", "Hibr",
    "--windowed",
    "--noconfirm",
    "--icon", str(ROOT / "hibr" / "web" / "icon.ico"),
    "--recursive-copy-metadata", "hibr",  # with the licences of the libraries inside
    "--paths", str(ROOT),
    "--add-data", f"{ROOT / 'hibr/web'}:hibr/web",
    "--exclude-module", "tkinter",
    "--distpath", str(ROOT / "dist"),
    "--workpath", str(ROOT / "build" / "pyinstaller"),
    "--specpath", str(ROOT / "build"),
    *sys.argv[1:],
])
