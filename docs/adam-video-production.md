# Adam English video production record

The completed sample uses English narration, captions, titles and diagrams, as requested. It accompanies the full reading lesson and illustrates one update of Adam rather than replacing the paper.

The final video is **111.936 seconds**, **1920 × 1080**, **24 fps**, H.264/yuv420p with AAC audio. The narration runs at its natural speed; the provisional 150-second estimate was not used to stretch speech. A short final hold keeps the resolved answer readable.

## Production

- Approved content and evidence: [English script](adam-video-script.md).
- Workflow: HeyGen Faceless Explainer, using its Narrator, Motion Graphics, Captions and Video Editing instructions. This is HeyGen-generated narration with original Python-rendered explanatory animation, assembled in HeyGen's media sandbox. It is not a Video Agent or avatar video.
- Voice: Prudence — Cultivated & Precise, public active English voice. One successful English synthesis followed the user's explicit request to change all generated content to English. The superseded Chinese draft was not exported as the delivered sample.
- Caption and visual timing: actual HeyGen character alignment, not estimated timings. Speech remains at 1.0× speed and unchanged pitch.
- Visuals: original diagrams and equations, with source notes. The two moment channels, initialization correction, scalar loss bowl and enlarged parameter ruler expose the calculation. No guessed benchmark curves, speed rankings, third-party figure pixels, stock footage, presenter, music or sound effects were used.
- Worked example: `f(theta)=theta²/2`, `theta0=2`, `alpha=.1`, `beta1=.9`, `beta2=.999`, `epsilon=1e-8`. The first step yields `m1=.2`, `v1=.004`, corrected moments `2` and `4`, and `theta1≈1.9`. Epsilon is outside the square root. The paper's default learning rate `.001` is distinguished from this teaching example.

## Exported assets

All three artifacts were uploaded to the connected HeyGen workspace and retrieved through `get_asset`:

| Artifact | HeyGen asset ID |
| --- | --- |
| English MP4 | `c5d6df1986094a35a36622eee82a372c` |
| Reusable source ZIP | `8aeed4bc0f2042d292ae2d26f431d981` |
| Preview image | `e0af4e5592624133b2463aa354a2f10a` |

These are **asset IDs**, not Video Agent video IDs. The playback URL is a provider-signed URL on `resource2.heygen.ai`; refresh it with `get_asset` when it expires. No signed URL or fabricated HeyGen share page is committed here.

The source ZIP contains the renderer, exact English production brief, narration WAV, provider alignment, SRT captions, actual timeline/style configuration, dependency versions, encoded review frames and review metadata. It can be rebuilt with Python, Pillow, DejaVu Sans and FFmpeg without another speech generation. Original source files are also staged locally under `/private/tmp/adam-video-production` during this session.

MP4 SHA-256: `f18d39eedaa5b44cfc01e63dded2306da500dd08b3850f97b6752aa47b7c07a7`.

## Verification and limits

- Full final-file decode completed with exit code 0 and no decoder errors.
- FFprobe confirmed 1920 × 1080, 24 fps, H.264/yuv420p video, 44.1 kHz mono AAC audio and the measured runtime above.
- Audio level inspection reported mean −16.8 dB and maximum −0.1 dB. This is a technical measurement, not an assessment of voice pronunciation or delivery.
- Native rendered frames and sampled final encoded frames were inspected for the memory split, corrected moments, update equation, parameter movement and answer reveal. A missing subscript glyph in an early draft was corrected before the final English export.
- The sources distinguish the original Adam paper, supplementary momentum intuition in Distill, author background and later convergence research. The numerical update is an original illustrative calculation, not a reported experiment.
- Full normal-speed audiovisual playback and listening review were **not performed in the production sandbox**. Do not describe sampled-frame, transcript or decoder checks as a complete listening review. Host/browser playback acceptance is a separate integration check.

The completed asset was adopted into an isolated local Node store. Chrome loaded the actual 1920 × 1080 stream with a measured duration of 111.936 seconds and advanced playback without media errors. Refresh called the read-only lesson tool again and reused the video; no generation was submitted and no page errors occurred. This verifies local panel playback, not ChatGPT-host playback or a full listening review. Deployment remains separate.
