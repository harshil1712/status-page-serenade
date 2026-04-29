import { routeAgentRequest } from "agents";
import { SerenadeAgent } from "./agent";
import { SerenadeWorkflow } from "./workflow";

export { SerenadeAgent, SerenadeWorkflow };

interface SongEntry {
  id: string;
  company: string;
  genre: string;
  statusSummary: string;
  audioUrl: string;
  createdAt: string;
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/agents/")) {
      const ip = request.headers.get("cf-connecting-ip") || "unknown";
      const { success } = await env.GENERATE_RATE_LIMITER.limit({
        key: `agent:${ip}`
      });
      if (!success) {
        return new Response("Rate limit exceeded", { status: 429 });
      }
    }

    if (url.pathname === "/api/songs") {
      const listed = await env.SONGS_BUCKET.list({
        prefix: "audio/",
        limit: 100
      });
      const keys = listed.objects
        .filter((obj) => obj.key.endsWith(".mp3"))
        .map((obj) => obj.key);
      const songs: SongEntry[] = await Promise.all(
        keys.map(async (key) => {
          const obj = await env.SONGS_BUCKET.head(key);
          const id = key.replace("audio/", "").replace(".mp3", "");
          const meta = obj?.customMetadata || {};
          return {
            id,
            company: meta.company || "Unknown",
            genre: meta.genre || "Auto",
            statusSummary: meta.statusSummary || "",
            audioUrl: `/${key}`,
            createdAt:
              obj?.uploaded?.toISOString() || new Date().toISOString()
          };
        })
      );
      songs.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      return new Response(JSON.stringify(songs), {
        headers: { "Content-Type": "application/json" }
      });
    }

    // Serve audio files from R2
    if (url.pathname.startsWith("/audio/")) {
      const key = url.pathname.slice(1); // strip leading "/"
      const object = await env.SONGS_BUCKET.get(key);
      if (!object) {
        return new Response("Not found", { status: 404 });
      }
      return new Response(object.body, {
        headers: {
          "Content-Type": object.httpMetadata?.contentType || "audio/mpeg",
          "Cache-Control": "public, max-age=86400"
        }
      });
    }

    return (
      (await routeAgentRequest(request, env)) ||
      new Response("Not found", { status: 404 })
    );
  }
} satisfies ExportedHandler<Env>;
