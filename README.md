# Hibr · حبر

Raise a finger in front of the camera and write in the air. The ink stays in the picture, and the picture works as a camera in Discord, Zoom and other programs, so your friends see you draw. *Hibr* is Arabic for ink.

![A person points at a colour and draws a heart, a star and a wave of light in the air](docs/hibr.webp)

The person in this picture is the built-in drawn demo. With your own camera it is you.

| Your hand | |
|---|---|
| Only the first finger up | the pen writes |
| Finger folded | the pen is lifted |
| Finger on a dot at the top, for a moment | picks a colour, undoes, or clears all |
| Open palm, held for half a second | wipes away what it passes over |

- **Three pens**: a reed pen with a slanted nib, for Arabic letters; a round marker; and neon light. Three thicknesses, seven colours.
- **Both hands** can draw at the same time. So can the mouse, a tablet pen or a touch screen.
- **Your friends read it the right way round.** They get the picture exactly as you see it, without the colour dots and the buttons.
- **Record** an MP4 (without sound), or take a photo. Both go to your Downloads folder.
- **Runs on your computer only.** The app sends nothing to the internet and works without it.
- Arabic and English.

![The first page: the word hibr, written by the app's own reed pen](docs/first-page.jpg)

## Start it

You need Windows, macOS or Linux with Python 3.10 or newer, Edge or Chrome, and a camera.

```
git clone https://github.com/SaiSkipper/hibr
cd hibr
python -m hibr
```

There is nothing else to install. On Windows, this adds it to the Start Menu:

```
pip install .
python -m hibr --install-shortcut
```

The first time, the browser asks whether the app may use the camera. No camera at hand? Choose "Watch without a camera" on the first page.

| Key | |
|---|---|
| Z | undo |
| X | clear all |
| 1 to 7 | colours |
| P | photo |
| R | start or stop recording |
| Esc | close the settings |

## Use it in Discord and other programs

This part is for Windows. Windows only accepts a camera from a signed driver, so the app uses the one that comes with [OBS Studio](https://obsproject.com), which is free. Install OBS once; you never have to open it.

1. Open Hibr and start the camera. The window may stay behind others or be minimised.
2. In Discord, go to Settings, Voice & Video, and choose **OBS Virtual Camera**. In other programs, choose the same camera wherever they let you pick one.

Discord mirrors your own preview, so the writing looks reversed there, for you only. The others see it as it is in Hibr's window. If a program was open while you installed OBS, restart it so that it finds the new camera.

## How it works

Everything runs in the page: plain JavaScript modules and WebGL 2, no framework and no build step. The [MediaPipe](https://github.com/google-ai-edge/mediapipe) hands model, included here, finds 21 points on each hand in every camera picture.

| File | Job |
|---|---|
| `js/pen.js` | Decides from the hand points when the pen touches, lifts, wipes or picks. Distances are measured in palm lengths, so it works near and far. A blurred picture doesn't break a line, a shaking hand is steadied, and the little hook that a folding finger makes is left off. |
| `js/ink.js` | Keeps the lines and paints them. Undo paints the sheet again without the last step. |
| `js/stage.js` | Puts the ink on the camera picture, and makes the neon glow from smaller copies of the ink. |
| `js/guide.js` | The colour dots and fingertip marks, on a layer that only you see. |
| `js/feed.js`, `websocket.py`, `camera.py` | Turn the finished picture into the format cameras use, on the graphics card, and hand it to the virtual camera 30 times a second through shared memory. |
| `js/clock.js` | Keeps everything running while the window is minimised. |
| `server.py` | Hands these files to the window, and takes the finished picture from it for the virtual camera. It stores nothing, listens on this computer only, answers only to its own address, and stops when the window closes. |

## What it can't do

- The model needs to see the hand: fingers that point straight at the camera, very dark rooms and hands at the edge of the picture are hard for it.
- The ink stays where it is in the picture; it doesn't follow you when you move.
- The virtual camera needs Windows and OBS, and sends 1280×720. Only one program can use it at a time, so not OBS's own virtual camera or [Farasha](https://github.com/SaiSkipper/farasha) together with Hibr.

## Tests

```
node --test tests/*.test.js            # pen and ink
python -m unittest discover -s tests   # the server and the virtual camera
```

## Licence

[MIT](LICENSE). The hand model and the font have their own licences: see [THIRD-PARTY.md](THIRD-PARTY.md).
