# Neurobound Train: Practise before it matters

A 20-second film built with the brag workflow and Hyperframes 0.8.60. One scripted buyer conversation connects the live transcript and Warmth meter to the best and weakest moments in the Coach report. A separate German practice vignette demonstrates language choice. No Showcase footage is reused.

The landing player sits immediately after Campaigns on the Showcase night background. It prepares the video near the viewport, pins for an extra 80vh of normal scroll, and plays muted only while pinned. Scrolling away or hiding the tab pauses it. The sole player control enables or mutes sound; enabling sound restarts the dialogue. Reduced-motion visitors see the poster until they activate that control. Section copy is localized into English, German, Russian and Ukrainian. Film dialogue is English with one German line.

## Deliverables

- `brag.mp4`: 1920×1080, 30 fps, H.264/AAC, exactly 20 seconds, approximately 2.4 MB.
- `brag.jpg`: settled call frame at 6.6 seconds, also baked into frame zero.
- `composition/`: editable, self-contained HTML/GSAP source and local media.
- `brag-plan.md`, `composition-brief.md`: narrative, timing and production direction.
- `share-copy.txt`: optional caption.
- Landing copies: `../../frontend/public/features/overview.mp4` and `overview-poster.webp`.

## Rebuild

Run from this directory with Node 22+, FFmpeg and cwebp installed:

```sh
npx --yes hyperframes@0.8.60 check composition
npx --yes hyperframes@0.8.60 render composition --quality delivery --fps 30 --workers 2 --output brag.raw.mp4
ffmpeg -y -ss 6.6 -i brag.raw.mp4 -frames:v 1 -q:v 2 brag.jpg
ffmpeg -y -i brag.raw.mp4 -i brag.jpg -filter_complex "[0:v][1:v]overlay=0:0:enable='eq(n,0)'[v]" -map '[v]' -map '0:a?' -c:v libx264 -crf 20 -preset slow -pix_fmt yuv420p -c:a copy -movflags +faststart brag.mp4
cp brag.mp4 ../../frontend/public/features/overview.mp4
cwebp -q 86 -resize 1600 0 brag.jpg -o ../../frontend/public/features/overview-poster.webp
```

The supplied speech clips need no network or account to render. They were generated through the project's authenticated `/ai/tts` endpoint, with male English for the seller, female English for the buyer, and female German for the language vignette. Generation parameters and measured durations are in `voice-script.json`. No credentials are stored with the film. There is no narrator or voice provider branding.

To recreate the original music cue, run `python3 make_music.py` and encode its WAV to `composition/assets/audio/neurobound-cue.m4a` with FFmpeg. The composition uses that encoded copy at a low volume beneath the dialogue.

## Source and credits

- UI references: `PhoneFrame`, `TranscriptPanel`, `WarmthMeter`, and the report's Hook, Qualification, Value Teaser and Next Step pillars. This is a scripted example with illustrative scores, not a recorded customer session.
- Logo: `frontend/public/favicon.svg`.
- Geist: Vercel, SIL Open Font License; license included beside the font.
- GSAP 3.14.2: GreenSock, original notice retained; https://gsap.com/standard-license.
- Reveal accent: Kenney CC0 `impact/impactSoft_medium_001.ogg`.
- Closing accent: Kenney CC0 `interface/bong_001.ogg`.
- Music: original synthesized cue in `make_music.py`; no sampled recordings.

Speech timing drives the edit. There is no claim of detected music beat sync or automatic transcription alignment.

## Verification

Hyperframes check passed with zero errors in lint, runtime, layout and contrast; all 71 sampled contrast checks passed. Five advisory lint findings concern single-file scene organization and the repeated brand image. Story-beat snapshots and the final hold were inspected. The render used hardware GPU screenshot capture and finished successfully. FFprobe confirmed exactly 20 seconds at 1920×1080, 30 fps, with H.264 video and AAC audio. The final audio peak is -1.5 dBFS.

Frontend build, lint and 28 relevant tests passed. Browser playback decoded the final file at full resolution without a media error. Temporary brag and Hyperframes skill checkouts were removed after production; only the film source and required runtime/media assets are retained.
