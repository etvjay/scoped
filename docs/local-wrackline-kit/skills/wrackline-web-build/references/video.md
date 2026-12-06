# Demo video with HyperFrames

Agree the storyboard, the voice and the reference with the owner **before** building. Render only after approval.

## Setup (sandbox)

- `npm i ffmpeg-static ffprobe-static` in a work folder, and `python3 -m venv venv && venv/bin/pip install kokoro-onnx soundfile`.
- HyperFrames reads these variables (not `FFMPEG_PATH`): `HYPERFRAMES_FFMPEG_PATH`, `HYPERFRAMES_FFPROBE_PATH`,
  `HYPERFRAMES_PYTHON` (the venv's python, for the voice). Chrome: `npx hyperframes browser ensure`.
- `npx hyperframes doctor` must show FFmpeg, FFprobe and Chrome as ok.

## The loop

1. `npx hyperframes init demo --example blank --non-interactive --skip-skills --skip-transcribe --resolution 1080p`.
2. One text file per scene of narration. `npx hyperframes tts scene.txt --voice am_adam --speed 1.08 -o audio/scene.wav`.
3. Generate `index.html` from the real audio lengths (scene length = speech + about 1 s), so timing follows the voice.
   Every timed element needs `data-start`, `data-duration` and `class="clip"`; register one paused GSAP timeline on
   `window.__timelines["main"]`; no `Date.now()` or `Math.random()`.
4. `npx hyperframes check` (0 errors), then `npx hyperframes snapshot --at ...` and look at the frames.
5. Render as a managed background job (a plain `&` job dies when the command returns):
   `npx hyperframes render --fps 30 --format mp4 -o renders/demo.mp4`. About 1 minute for 105 s at 1080p.
6. Check the file: `ffprobe` duration, resolution, audio track, and `volumedetect`. Watch it with sound before handing it over.

## Truth rules

Use real captures of the deployed app and recorded on-chain data only, and label recorded runs with their date. Say what
the video is not (not a live wallet session). Say what the timing measures: origin block to callback block.
