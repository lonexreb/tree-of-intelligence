# Adam full-paper lesson and video — approved scope

The user approved an Adam example connecting full-paper reading, source-linked diagrams and HeyGen narration on 2026-12-10. Teach me should open a clear video lesson. The feature was prototyped on `codex/adam-video-lesson` and is now integrated into `codex/workbench-three-variants` at the user’s request. Main and deployment remain unchanged. The hackathon's existing PR workflow is used without reviving retired planning Issues.

## Delivery

- A curated reading of Adam, arXiv:1412.6980v9, covering algorithm, bias correction, experiments, theoretical assumptions, AdaMax and appendices. Distinguish original worked examples from reported experiments. Link each diagram to the relevant paper page/section; do not fabricate benchmark curves.
- An English narrated, landscape HeyGen lesson from a versioned script derived from that reading. Original diagrams and a one-dimensional bowl example follow the existing Bruno teaching style. Keep the 4–6-card introduction and provide chapter-based deeper reading alongside it.
- Teach me opens the Adam lesson, shows the video state, and reuses an existing generation. Preserve existing cards for other papers and disabled demo actions. Missing credentials, authentication, pending generation and failures must be explicit.
- HeyGen requests and credentials stay server-side. Use asynchronous submission and status polling, persistent state, bounded provider requests, and duplicate-submission protection. Do not restart ambiguous paid submissions automatically.
- Tests cover algorithm examples, citation integrity, provider state transitions, repeat clicks, errors, demo restrictions and responsive UI. Real video output and host playback require separate live acceptance; mocks do not establish these.

## Current dependencies

No `HEYGEN_API_KEY` or `OPENAI_API_KEY` is exposed in this shell. The user connected HeyGen; after two incomplete authorization attempts the tool call succeeded. The complete script is in `docs/adam-video-script.md`. The user clarified that all generated content must be English, including narration, captions, diagrams, reading chapters, and interface text. Do not claim a generated video until a real provider job completes and is inspected.

The user broadened evidence to author/project pages, related posts and papers. The reading distinguishes the Adam v9 primary source, Kingma's author homepage, Goh's Distill momentum explainer, and Reddi/Kale/Kumar's ICLR 2018 follow-up. No separate official Adam project page was verified. Original diagrams and an interactive scalar Adam simulation provide visual explanation without inventing experimental curves.

## Acceptance

1. Open Adam through the real tool route; Teach me opens source-linked full-paper reading and a video state without needing OpenAI lesson generation.
2. Every chapter has a supported source locator; the worked numerical example agrees with Algorithm 1 and labels itself as illustrative.
3. Repeated clicks reuse the same job or completed video. Unknown submission outcomes never initiate another paid job automatically.
4. A completed live HeyGen job yields playable video with English narration, correct equations and visible source references. Record this as pending until actually verified.
5. All established build/typechecks/server/browser checks pass and the implementation is delivered as a draft PR for review.

## Implementation decisions

- `get_micro_lesson` remains read-only and returns the curated Adam package without an OpenAI call. This pilot's six cards and full-paper reading are fixed, not personalized; other papers use the host-authored lesson brief → show_lesson flow.
- `start_lesson_video` is explicit paid generation and requires local stdio plus a learner. HTTP/Worker deployments only read previously generated samples, avoiding duplicate paid submissions through non-atomic KV.
- `get_lesson_video` only polls. Node requests share an in-flight lookup and a 10-second freshness window. Ambiguous submissions never auto-retry.
- An operator CLI adopts verified HeyGen-plugin output without an API key. Stop the Node process while importing into its JSON store, then restart. Plugin connection credentials are not extracted or passed into the app.
- A hashed lesson resource alias avoids previously cached canonical HTML; canonical and demo aliases remain available.

## Validation record

- Build, both TypeScript checks and web skill-map/diagram checks passed.
- 29 server tests passed after integrating main’s host-authored lesson flow, including versioned citations, scalar Adam arithmetic, persistent video lifecycle, concurrent polls and the 15-tool stdio/HTTP contract.
- 45 Chrome browser tests passed after integrating main’s Motion UI, including text-only brief notifications, host-authored non-Adam lessons, actual Adam tool output, mobile layout, source links, interactive updates, same-job reuse, expired playback recovery, Refresh retaining the reading, rejected generation, and all existing demos.
- Worker `wrangler deploy --dry-run` passed from `server/`; no deployment performed. The first invocation from the repository root failed to locate its configuration and was corrected.
- Local screenshots inspected at desktop/mobile sizes. Live ChatGPT playback is not established by local browser checks.
- The user requested English for all generated content. English narration, motion graphics, captions, reading chapters and interface text replace the earlier language draft. The finished 111.936-second, 1080p video passed decoder and sampled-frame checks. Chrome played the real asset inside the local lesson; Refresh reused it without submitting a job. See [production and review details](adam-video-production.md). Full listening review and live ChatGPT-host playback remain unverified.

The feature branch integrates main through `cb6fda4`, preserving the Motion transitions and provider-free host-authored lessons. Adam retains its direct reading/video response; `show_lesson` preserves the reading/video when replacing Adam introduction cards.


Current workbench integration: see `docs/workbench-variants.md` for the final
32-server/63-browser-test result, responsive checks and actual video playback
across all three layouts. This supersedes the earlier branch for delivery.
