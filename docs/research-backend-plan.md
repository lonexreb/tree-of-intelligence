# Plan: adaptive, interactive, Bruno-style learning in the Banyan backend

## Context
- You want the plugin backend to have three things: adaptive learning, interactive Socratic learning shown on the banyan tree, and Bruno-style teaching.
- The repo already has the teaching rules: `plugin/skills/socratic-tutor/SKILL.md` (Jane Street, MIT, with our Banyan section) and `plugin/skills/bruno-micro-lesson/SKILL.md`.
- The repo does not yet have a backend: `server/` holds only the generated `widget_html.ts`, so every tool in AGENTS.md §7 still has to be written.
- `shared/types.ts` has drifted from AGENTS.md §5: the doc's `MicroCard` has `diagram`, `plain`, `caption`, `question{n,ask,answer,type}` and ten card kinds, while the committed file has the older `answer` field and seven kinds. This has to be fixed first because the cards view and the card generator both build against it.

## What "Bruno's way of teaching" means here
- It refers to Prof. Bruno Castro da Silva's COMPSCI 687 (Reinforcement Learning) lecture notes at UMass Amherst, which build on Prof. Philip S. Thomas's notes.
- The style opens with a hook question, gives an everyday intuition before any symbols, and reuses one small running example (for example a tiny gridworld) through the whole lesson.
- It states each definition formally and then in plain English, adds one "Notice that…" remark, and writes derivations one line at a time with the reason for each step in parentheses.
- It shows a slow stepping-stone algorithm before the clean one, names one common misconception, and ends with numbered check questions whose short answers start with Yes/No or a number.
- We copy the style only, never the course text, and the skill file in this repo is the source of truth.
- My knowledge comes from that skill file and the general shape of his notes, not from a line-by-line reading of the course, so we should not claim more fidelity than that.

## Hard limit you should know about (verified in OpenAI docs)
- A ChatGPT app cannot read the user's ChatGPT memory or chat history: no API exists, and the security guide says the server must "operate only on the explicit snippets and resources the client or model chooses to send."
- What does work is that ChatGPT's own model can see its memory and can pass a short summary into our tool arguments, so we will ask for it with an optional `learnerContext` argument.
- `widgetState` belongs to one rendered widget only, so it cannot hold the learner profile; the profile lives in server KV.

## Identity: OAuth login (your choice)
- The server will act as an OAuth 2.1 provider using `@cloudflare/workers-oauth-provider`, which handles dynamic client registration, PKCE and token checks on the Worker, so ChatGPT can connect without us hand-writing OAuth.
- The user will sign in through GitHub as the upstream identity, because Cloudflare's GitHub-login MCP template already wires it up, and the learner id will be the stable GitHub user id (never the email, which we will not store).
- Tracing, search and cards will stay usable without signing in by giving those tools a `noauth` security scheme, and only `save_to_path`, `get_study_path`, `log_interaction` and the profile need `oauth2`. (Per-tool `securitySchemes` must be checked against the current OpenAI auth docs before we build on it.)
- When a signed-out user asks to save or be quizzed, the tool will return the documented auth-required error so ChatGPT shows the sign-in prompt.
- We will add the profile tool the auth docs describe (`_meta["openai/profile"]: true`, returning a stable opaque `id`).
- AGENTS.md currently says "auth none" and "reviewer credentials aren't needed"; both lines will change, and the submission will tell reviewers to sign in with any GitHub account.
- Logging in adds setup work for you: a GitHub OAuth app (client id and secret stored as Worker secrets) and a callback URL on the final host.

## 1. Adaptive learning
- The server will keep one `LearnerProfile` per signed-in user in KV under `learner:{githubId}`.
- The profile will record the learner's stated background and goal, their per-paper levels, the misconceptions they showed (one line each, quoted from evidence), their hit rate on check questions, and how they use the cards (how many they open, whether they reveal answers before trying).
- `trace_lineage`, `get_micro_lesson`, `build_roadmap` and `get_study_path` will accept an optional `learnerContext` string of at most 300 characters, and each tool description will tell the model to fill it from what it already knows about the user.
- The server will merge `learnerContext` into the profile, keep only the newest summary, and never store raw chat text.
- `get_micro_lesson` will feed the profile into the card prompt so that the depth (`new`/`some`/`expert`), the running example's domain, the number of cards (4 to 6), and a misconception card aimed at a known mistake all adapt to the learner.
- Every render tool will return a one-line "learner note" in its text `content` (for example "Struggles with importance sampling; prefers code examples"), so ChatGPT's tutor adapts its next question without the widget.
- A new app-only tool `log_interaction` (`visibility: ["app"]`, idempotent by `attemptId`) will let the widget report card opens, reveals and check answers, which update the profile's usage signals.
- `save_to_path` already records level checks with evidence, and it will also append any misconception the tutor names to the profile.

## 2. Interactive learning (Jane Street tutor + the banyan)
- The Jane Street repo contains exactly one skill, `socratic-tutor`, and we already ship it unchanged with our adaptation section appended, so no new import is needed.
- The tutor loop stays in ChatGPT (diagnostic, one question at a time, narrower question when wrong), and the server enforces the strict rules: a raise needs two or more checks at or above the level, a failed review lowers the level, and `due` dates follow +1d, +3d, +7d.
- The banyan will show where the learner is: each traced node will glow in proportion to its level (dim at 0, full amber at 5), the current-focus node will pulse, due nodes will show a `⟳` mark, and mastered nodes will turn a steady green.
- To do that, the `trace` payload will gain an optional `levels` map (paper id to level, plus focus and due ids) taken from the user's study path, and `BanyanAscii` will read it when it draws nodes.
- When a level changes, the path view already animates the bar; the trace view will also re-light that node's edge to its parent in the same 400 ms window, skipped under reduced motion.
- The cards view will gain the Bruno pieces it lacks: the `Card 3 of 6 · root of <paper>` breadcrumb, the `plain` restatement, the `steps` diagram revealed one line per tap, and numbered questions whose answer stays hidden until the learner submits an attempt.
- The check question in the cards view will send the learner's answer as a chat message (`ui/message`, feature-detected), so the tutor grades it and calls `save_to_path`, which keeps "only questions move levels" true.

## 3. Bruno skill in the backend
- `server/src/cards.ts` will paste the skill's "teaching moves", "Diagrams" and "Not overwhelming" sections into the system prompt and require JSON that matches the corrected `MicroCard`.
- The server will validate the cards with zod, drop any over-limit diagram while keeping its card, retry once on failure, and cache valid lessons in KV keyed by paper id and depth.
- The server will reject a lesson whose cards break the hard limits (more than 40 words, fewer than 4 or more than 6 cards, no check question, symbols used before they are defined) and regenerate once.
- The widget will draw every diagram type in the ASCII style with at most one diagram per card, at most seven labels and three colors.

## Contract changes (need your approval, per CLAUDE.md)
- Replace the committed `MicroCard` and `CardKind` in `shared/types.ts` with the AGENTS.md §5 version, including `Diagram`.
- Add `LearnerProfile { userId; background?; goal?; misconceptions: {paperId; text; at}[]; checkHitRate; cardUsage: {opened; revealedEarly}; updatedAt }`.
- Add `levels?: { byId: Record<WorkId, SkillLevel>; focus?: WorkId; due: WorkId[] }` to the `trace` payload.
- Add the optional `learnerContext` argument to four tools and the new `log_interaction` tool in AGENTS.md §7.

## Lanes and order (you assigned the server to me)
1. Update AGENTS.md and CLAUDE.md so they say Claude owns `server/` too and the plugin uses OAuth, so Codex doesn't build a second server.
2. Fix `shared/types.ts` to match AGENTS.md §5 and add the new types.
3. Server, part 1 (unauthenticated): a Cloudflare Worker MCP server with `search_papers` and `trace_lineage` over `data/snapshot.json` plus live OpenAlex, the widget resource, and `get_micro_lesson` with the Bruno prompt.
4. Server, part 2 (signed in): the OAuth provider with GitHub login, `save_to_path` with the strict level rules, `get_study_path`, the learner profile, `learnerContext`, and `log_interaction`.
5. Widget: level glow on the tree, focus pulse, due marks, the Bruno card pieces, the check-answer flow, and `log_interaction` calls.
6. Skills: add one paragraph to the Banyan section of `socratic-tutor` telling the tutor to pass `learnerContext` and to read the learner note before choosing the next question.
- Update: cards are now written by the host model (ChatGPT/Codex) from `get_micro_lesson`'s brief and rendered by `show_lesson`, so no OpenAI API key is needed. Deploying needs `wrangler login` on your machine.

## Verification
- `npm run check` in `web/` will gain assertions for the level-to-glow mapping and the focus and due selection.
- A server unit check will confirm that a raise needs two checks, that a failed review lowers the level, and that over-limit cards are rejected or trimmed.
- The local preview will get a `trace_levels` fixture so the glowing tree can be checked in headless Chrome.
- In ChatGPT (developer mode) we will run AGENTS.md §11 test case 4 ("Quiz me on the roots of Attention Is All You Need") twice in two separate conversations, and the second run must open with a question aimed at the misconception recorded in the first.
- We will run the MCP Inspector against the deployed server to confirm that unauthenticated tools work, that protected tools return the auth-required error, and that a token from the GitHub login unlocks them.
- In ChatGPT we will sign in once, save a paper, start a new conversation, and confirm `get_study_path` returns the same path and profile.
