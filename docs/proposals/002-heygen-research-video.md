# HeyGen assessment: research branch explainers and motion

Status: **Research complete; optional implementation proposed, not approved.**

Reviewed: December 10, 2026. Related: [side-panel proposal](001-tommy-frontend.md), [GitHub proposal #1](https://github.com/lonexreb/tree-of-intelligence/issues/1), [optional spike #9](https://github.com/lonexreb/tree-of-intelligence/issues/9).

## Recommendation

HeyGen is a plausible extension of the research workflow: select a paper or branch, review a source-grounded explanation, and generate a short narrated video. Keep the interactive tree in the existing React/canvas frontend. Add video only after the side-panel research loop works.

For this codebase, **HyperFrames is the strongest technical fit for precise tree motion** because we can author the paper labels, edge directions and timing in code. **Video Agent is the fastest route to a composed narrated explainer**, with more generated creative choices to review. AI Clipping is useful for editing a longer recording into demo candidates, but does not replace the interactive research feature.

The user reports HeyGen sponsorship. Sponsor credits, access entitlements and any sponsor-specific judging requirements have not been verified; sponsorship alone does not establish API access or a free generation budget.

## Verified capabilities and fit

| Capability | Officially documented behavior | Proposed application / limitation |
| --- | --- | --- |
| Video Agent | Prompt-driven asynchronous video creation, file inputs and status retrieval | A 30–60 second explanation of a selected paper/branch; a reviewed script remains necessary for factual accuracy. [Guide](https://developers.heygen.com/docs/video-agent) |
| Interactive sessions | Multi-turn session state supports storyboard review and follow-up messages | Show an editable script/storyboard before launching paid generation. Provider pause behavior must be tested, not used as the only approval boundary. [Guide](https://developers.heygen.com/docs/interactive-sessions) |
| Scene editing | Read scene snapshots/version, submit targeted edits, poll a new draft | Correct a mispronounced term or inaccurate explanation without intentionally changing all scenes. Stale versions need reconciliation. [Guide](https://developers.heygen.com/docs/edit-scenes) |
| HyperFrames | Standalone HTML/CSS/JS compositions, runtime variables and cloud video rendering | Animate the exact selected graph and source labels. This needs a timeline/export adapter; the current mount-only widget is not already a video composition. [Guide](https://developers.heygen.com/docs/hyperframes) |
| AI Clipping | Selects highlights from existing video, with target durations, aspect ratios and captions | Produce candidate cuts from a real demo recording; manually verify the full research workflow survives the cut. [Guide](https://developers.heygen.com/docs/ai-clipping) |

Video Agent's guide says processing commonly takes 5–10 times output duration; this is an estimate, not a deadline guarantee. Its graphics are built with HyperFrames, but requesting graphics in a prompt does not guarantee correct labels or relationships. [Video Agent](https://developers.heygen.com/docs/video-agent)

## Cost and access snapshot

The official API pricing page lists the following on review. These are API rates, not assurances about hackathon credits, subscriptions or the team's account:

| Service | Listed basis | Example before additional assets/retries |
| --- | --- | --- |
| Video Agent | $5.82 per output minute | 30 seconds ≈ $2.91; 60 seconds ≈ $5.82 |
| HyperFrames, 1080p / 30fps | $0.15 per output minute | 60-second motion render ≈ $0.15, excluding narration/media generation |
| AI Clipping | $0.70 per input minute | A 3-minute input ≈ $2.10; billing is based on input duration |

Prices and the derived examples above come from [HeyGen API Pricing & Credits](https://help.heygen.com/en/articles/10060327-heygen-api-pricing-credits-explained). Recheck account entitlements and current rates before a paid proof. No paid request, account connection or generation was performed during this assessment.

## Proposed product interaction

1. The researcher selects a paper or a bounded branch in the side panel.
2. “Create explainer” opens a short script with the selected source IDs/URLs, proposed language, duration and estimated cost. No job starts on ordinary node selection.
3. The user edits/approves the script. Backend records the exact version and submits one job.
4. The panel displays queued/working/review-needed/completed/failed state while research remains usable.
5. A completed result shows the explanation transcript, sources and an “Open video” link. In-panel playback is a later option requiring explicit media/network CSP and accessibility work.

The external-link MVP preserves the current project constraint against widget network requests. Loading remote video directly inside the widget would change that constraint and must be agreed explicitly. Video completion does not mean a citation or scientific claim has been validated.

## Proposed engineering boundary

| Owner | Work |
| --- | --- |
| Tommy | Script-preview UI, selected-branch snapshot, job status card, sources/transcript, accessible controls; optional deterministic HyperFrames composition/export adapter |
| Backend teammate | HeyGen adapter, credentials, job persistence, authorization, request reconciliation, polling/webhooks, output URL refresh and cost controls |
| Shared | Script/source schema, job lifecycle, retry behavior and approved script version |

Candidate tool contracts (not existing APIs): `prepare_research_explainer`, `create_research_explainer`, `get_research_explainer`. Return a job ID promptly; do not hold a tool call open for the full render. Keep HeyGen's provider IDs behind application-owned job IDs.

For Video Agent, the documented lifecycle begins at `POST /v3/video-agents`, then reads the session and final video. For HyperFrames, submit a composition to `POST /v3/hyperframes/renders` and poll the returned render ID. These are alternative pipelines for the initial spike, not two required integrations. [API index](https://developers.heygen.com/llms.txt)

Backend design requirements if this becomes implementation scope:

- Keep the API key server-side; never expose it in the widget, GitHub or chat. Limit uploaded material to the approved script, public research metadata and intended assets.
- Bind job creation to an approved script/source version and enforce ownership on status reads. The Video Agent creation reference defaults session visibility to workspace-wide; choose the intended visibility explicitly. [Create Session](https://developers.heygen.com/docs/reference/create-video-agent-session)
- Deduplicate app-level create requests. Do not assume a provider create endpoint guarantees idempotency: an ambiguous timeout requires reconciliation before another paid POST.
- Normalize provider states without hiding review-needed or failed states. Prefer bounded polling for the first integration; if webhooks are added, verify signatures and deduplicate deliveries.
- Treat “stop” as a provider-specific operation with documented behavior, not a promise of immediate cancellation or refund. Interactive-session stop acts at a checkpoint. [Interactive Sessions](https://developers.heygen.com/docs/interactive-sessions)
- Preserve job IDs rather than caching expiring media URLs forever. HyperFrames documents short-lived links and refreshing them through its status endpoint. [HyperFrames](https://developers.heygen.com/docs/hyperframes)
- Compare titles, years, arrows, narration and citations against the source snapshot before presenting a video as research evidence.

## Bounded follow-up spike

Optional task H1 should evaluate **one** selected branch with three to five sourced papers. First produce a concrete storyboard and choose either a code-controlled motion proof or a Video Agent explainer. Obtain account/budget authorization before a paid request.

Acceptance evidence:

- Exact labels, years and edge directions match the agreed graph snapshot.
- The spoken script contains no unsupported lineage claims and retains source references.
- A short approved video completes; record actual generation time, cost, API route and observed quality.
- Duplicate create/retry, failed status and expired output-link handling have explicit behavior.
- UI research stays usable while the job runs, and provider credentials never enter the bundle.
- If an authorized live proof is unavailable, report the gap and leave implementation optional rather than calling the integration verified.

A 10–15 second deterministic tree-motion proof is a smaller first test than an entire narrated lesson. Promote H1 only if it demonstrates a useful research outcome within available hackathon time; the side-panel P0 remains independent.

## Demo use

The [hackathon guide](https://built-for-chatgpt-dec-2026.openai.chatgpt.site/guide.md) asks for a one-minute onsite-build video and recommends light editing. Use real ChatGPT footage for the central demonstration. HeyGen can help with captions, narration or a brief explanatory motion segment, but the recording must still show what actually works. Do not replace missing product interactions with generated UI footage.
