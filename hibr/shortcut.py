"""Put the app in the Windows Start Menu: python -m hibr --install-shortcut"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ICON = Path(__file__).resolve().parent / "web" / "icon.ico"

# Values travel as environment variables, not inside the script.
SCRIPT = (
    "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:HIBR_LINK);"
    "$s.TargetPath = $env:HIBR_TARGET;"
    "$s.Arguments = '-m hibr';"
    "$s.WorkingDirectory = $env:USERPROFILE;"
    "$s.IconLocation = $env:HIBR_ICON;"
    "$s.Description = 'Write in the air in front of the camera';"
    "$s.Save()"
)


def install() -> int:
    if sys.platform != "win32":
        print("hibr: the shortcut is for Windows; elsewhere run: python -m hibr", file=sys.stderr)
        return 2
    python = Path(sys.executable).with_name("pythonw.exe")
    if not python.exists():
        python = Path(sys.executable)
    link = Path(os.environ["APPDATA"]) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Hibr.lnk"
    env = {**os.environ, "HIBR_LINK": str(link), "HIBR_TARGET": str(python), "HIBR_ICON": str(ICON)}
    r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", SCRIPT],
                       env=env, capture_output=True, text=True)
    if r.returncode != 0:
        print(f"hibr: could not create the shortcut:\n{r.stderr}", file=sys.stderr)
        return 1
    print(f"hibr: added to the Start Menu ({link})")
    return 0
