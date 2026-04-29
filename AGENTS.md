# Status Page Serenade

Turns company status pages into AI-generated songs. A Cloudflare Workers app built with the Agents SDK.

## Architecture

- **Frontend** (`src/app.tsx`): React 19 + Tailwind CSS 4 + GSAP. Bureaucratic paper/envelope theme.
- **Agent** (`src/agent.ts`): `SerenadeAgent` Durable Object — receives RPC calls, finds status page URLs via AI + MCP tools, runs the workflow, broadcasts progress/results over WebSocket.
- **Workflow** (`src/workflow.ts`): `SerenadeWorkflow` — 4-step durable pipeline: scrape status page → build prompt → generate song → upload to R2.
- **Server** (`src/server.ts`): Worker entrypoint — routes `/agents/*`, `/api/songs`, and `/audio/*` requests. Rate-limits agent calls.

## Commands

| Command               | Purpose                   |
| --------------------- | ------------------------- |
| `npm run dev`         | Local development server  |
| `npm run deploy`      | Build + deploy to CF      |
| `npm run types`       | Generate TS types         |
| `npm run check`       | Format check + lint + tsc |
| `npm run lint`        | Oxlint only               |
| `npm run format`      | Oxfmt write               |

Run `npx wrangler types` after changing bindings in `wrangler.jsonc`.

## Key Patterns

- **Workflow steps**: Use `step.do()` for durable steps with retries. Non-idempotent/paid calls (music generation) should NOT be retried.
- **Agent RPC**: Use `@callable()` decorator for methods the frontend calls via `agent.stub.*`.
- **WebSocket broadcasts**: `this.broadcast()` sends JSON messages to connected clients. Frontend parses `workflow-progress`, `new-song`, and `error` types.
- **R2 storage**: Songs stored as `audio/{uuid}.mp3` with custom metadata (company, genre, statusSummary).
- **Rate limiting**: `GENERATE_RATE_LIMITER` binding (5 req/min per IP and per company).
- **AI models**: `@cf/zai-org/glm-4.7-flash` for LLM tasks, `minimax/music-2.6` for music generation. Music calls go through AI Gateway (`id: "status-qup"`).

## Cloudflare Docs

For API references and limits, retrieve from:
- Workers: `/workers/platform/limits`
- Durable Objects: `/durable-objects/best-practices/rules-of-durable-objects/`
- Workflows: `/workflows/build/rules-of-workflows/`
- R2: `/r2/`
- Workers AI: `/workers-ai/`
- Browser Rendering: `/browser-rendering/`
- AI Gateway: `/ai-gateway/`
- Agents SDK: `/agents/`
