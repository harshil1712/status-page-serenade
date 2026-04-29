<p align="center">
  <img src="public/og-image.png" alt="Status Page Serenade" width="600" />
</p>

# Status Page Serenade

Turn boring company status pages into hilarious AI-generated songs.

Built on [Cloudflare Workers](https://workers.cloudflare.com) with the [Agents SDK](https://developers.cloudflare.com/agents/), this app scrapes a company's live status page, summarizes the current incidents with an LLM, and generates a custom song using the Minimax Music 2.6 model. The result is an envelope you can open and play right in your browser.

## Architecture

```
Frontend (React + Tailwind)
        |
        | WebSocket (agents/react)
        v
SerenadeAgent (Durable Object)
        |
        | findStatusPage() via AI + MCP tools
        | runWorkflow()
        v
SerenadeWorkflow (Workflows)
    |-- fetch-status-data  → Puppeteer scrapes status page, LLM extracts structured data
    |-- build-prompt       → Assembles a witty song prompt from status data
    |-- generate-song      → Minimax Music 2.6 generates audio (via AI Gateway)
    |-- upload-song        → Upload to R2 for persistent storage

Server (Worker entrypoint)
    |-- /agents/*    → Agent WebSocket + RPC (rate-limited)
    |-- /api/songs   → List all generated songs from R2
    |-- /audio/*     → Serve audio files from R2
```

## Prerequisites

You need a Cloudflare account with the following bindings configured in `wrangler.jsonc`:

| Binding             | Product                                                                   | Purpose                                 |
| ------------------- | ------------------------------------------------------------------------- | --------------------------------------- |
| `AI`                | [Workers AI](https://developers.cloudflare.com/workers-ai/)               | LLM summarization + music generation    |
| `MYBROWSER`         | [Browser Rendering](https://developers.cloudflare.com/browser-rendering/) | Headless browser to scrape status pages |
| `SONGS_BUCKET`      | [R2](https://developers.cloudflare.com/r2/)                               | Persistent storage for generated audio  |
| `SERENADE_WORKFLOW` | [Workflows](https://developers.cloudflare.com/workflows/)                 | Durable, retried orchestration          |
| `SerenadeAgent`     | [Durable Objects](https://developers.cloudflare.com/durable-objects/)     | Real-time state + WebSocket             |

### Required R2 buckets

```bash
npx wrangler r2 bucket create status-page-serenades
npx wrangler r2 bucket create status-page-serenades-preview
```

## Local development

```bash
npm install
npx wrangler types   # generate TypeScript types from wrangler.jsonc
npm run dev          # starts Vite dev server with local Workflows/DO simulation
```

Open [http://localhost:5173](http://localhost:5173).

## Deploy

```bash
npm run deploy
```

Your app will be live at `https://status-page-serenade.<your-subdomain>.workers.dev`.

## Project structure

```
src/
  app.tsx       # React UI — bureaucratic paper theme with envelopes & stamps
  agent.ts      # SerenadeAgent — orchestrates workflows, broadcasts progress
  workflow.ts   # SerenadeWorkflow — 4-step durable pipeline
  server.ts     # Worker entrypoint — routes agent, API, and audio requests
  client.tsx    # React entrypoint
  styles.css    # Tailwind + custom paper/bureau theme
```

## Tech stack

- [Cloudflare Workers](https://workers.cloudflare.com) — edge compute
- [Agents SDK](https://developers.cloudflare.com/agents/) — Durable Objects, Workflows, WebSockets
- [Workers AI](https://developers.cloudflare.com/workers-ai/) — `@cf/zai-org/glm-4.7-flash` (LLM) + `minimax/music-2.6` (music)
- [AI Gateway](https://developers.cloudflare.com/ai-gateway/) — observability for music generation calls
- [Browser Rendering](https://developers.cloudflare.com/browser-rendering/) — Puppeteer
- [R2](https://developers.cloudflare.com/r2/) — object storage
- React 19 + Tailwind CSS 4 + GSAP

## License

MIT
