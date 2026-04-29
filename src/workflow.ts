import { AgentWorkflow } from "agents/workflows";
import type { AgentWorkflowEvent, AgentWorkflowStep } from "agents/workflows";
import type { SerenadeAgent } from "./agent";
import puppeteer from "@cloudflare/puppeteer";

// ── Types ───────────────────────────────────────────────────────────

interface SerenadeParams {
  company: string;
  genre?: string;
  statusUrl: string;
}

interface StatusData {
  overallStatus: string;
  activeIncidents: Array<{
    title: string;
    status: string;
    affectedServices?: string[];
  }>;
  recentUpdates: string[];
  summary: string;
}

interface SongEntry {
  id: string;
  company: string;
  genre: string;
  statusSummary: string;
  audioUrl: string;
  createdAt: string;
}

interface GeneratedSong {
  audioId: string;
  providerAudioUrl: string;
}

// ── Workflow ───────────────────────────────────────────────────────

export class SerenadeWorkflow extends AgentWorkflow<
  SerenadeAgent,
  SerenadeParams
> {
  async run(
    event: AgentWorkflowEvent<SerenadeParams>,
    step: AgentWorkflowStep,
  ) {
    const { company, genre, statusUrl } = event.payload;

    // Step 1: Fetch status page data (durable, with retries)
    const statusData = await step.do(
      "fetch-status-data",
      {
        retries: { limit: 3, delay: "5 seconds", backoff: "exponential" },
        timeout: "2 minutes",
      },
      async () => {
        return this.fetchStatusData(statusUrl);
      },
    );

    this.reportProgress({
      step: "fetch",
      status: "complete",
      percent: 0.33,
      message: `Fetched ${company} status: ${statusData.overallStatus}`,
    });

    // Step 2: Build song prompt (durable)
    const prompt = await step.do("build-prompt", async () => {
      return this.buildSongPrompt(statusData, company, genre);
    });

    this.reportProgress({
      step: "prompt",
      status: "complete",
      percent: 0.66,
      message: "Song lyrics written",
    });

    // Step 3: Generate song. Do not retry this paid/non-idempotent call.
    const generatedSong = await step.do(
      "generate-song",
      {
        timeout: "10 minutes",
      },
      async () => {
        return this.generateSong(prompt);
      },
    );

    const song = await step.do(
      "upload-song",
      {
        retries: { limit: 3, delay: "10 seconds", backoff: "exponential" },
        timeout: "2 minutes",
      },
      async () => {
        return this.uploadGeneratedSong(
          generatedSong,
          company,
          statusData.summary,
          genre,
        );
      },
    );

    this.reportProgress({
      step: "generate",
      status: "complete",
      percent: 1.0,
      message: "Serenade ready!",
    });

    await step.reportComplete(song);
    return song;
  }

  // ── Step 1: Fetch status data ────────────────────────────────────

  private async fetchStatusData(statusPageUrl: string): Promise<StatusData> {
    if (!statusPageUrl) {
      throw new Error(
        "statusUrl is required but was undefined. Check that runWorkflow() params are passed directly (not nested under 'payload').",
      );
    }
    const browser = await puppeteer.launch(this.env.MYBROWSER);
    try {
      const page = await browser.newPage();
      await page.goto(statusPageUrl, { waitUntil: "networkidle2" });

      const rawText = await page.evaluate(() => {
        const clone = document.body.cloneNode(true) as HTMLElement;
        clone
          .querySelectorAll("script, style, nav, footer, header")
          .forEach((el) => el.remove());
        return clone.innerText;
      });

      // Use LLM to extract structured data
      let statusData: StatusData;
      try {
        const extraction = await this.env.AI.run("@cf/zai-org/glm-4.7-flash", {
          messages: [
            {
              role: "system",
              content:
                "Extract structured status data. Only include active incidents and recent updates from the last 7 days (ignore anything older). Return ONLY valid JSON with these fields: overallStatus (string), activeIncidents (array of {title, status, affectedServices}), recentUpdates (array of strings), summary (string, 1-2 sentences, witty).",
            },
            {
              role: "user",
              content: `Status page text:\n${rawText.slice(0, 6000)}`,
            },
          ],
        });

        const responseText =
          typeof extraction === "object" && extraction !== null
            ? (extraction as { response?: string }).response || ""
            : String(extraction);
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        statusData = jsonMatch
          ? JSON.parse(jsonMatch[0])
          : {
              overallStatus: "Unknown",
              summary: rawText.slice(0, 200),
              activeIncidents: [],
              recentUpdates: [],
            };
      } catch (llmErr) {
        console.warn("[Workflow] LLM extraction failed:", llmErr);
        statusData = {
          overallStatus: "Unknown",
          summary: rawText.slice(0, 200),
          activeIncidents: [],
          recentUpdates: [],
        };
      }

      return {
        overallStatus: statusData.overallStatus || "Unknown",
        activeIncidents: statusData.activeIncidents || [],
        recentUpdates: statusData.recentUpdates || [],
        summary: statusData.summary || "Status unknown",
      };
    } finally {
      await browser.close();
    }
  }

  // ── Step 2: Build song prompt ────────────────────────────────────

  private buildSongPrompt(
    statusData: StatusData,
    company: string,
    genre?: string,
  ): string {
    const chosenGenre = genre || "pop";

    // Build incident details string
    let incidentDetails = "";
    if (statusData.activeIncidents?.length) {
      const incidentTexts = statusData.activeIncidents.map((inc) => {
        const services = inc.affectedServices?.length
          ? ` [${inc.affectedServices.join(", ")}]`
          : "";
        return `"${inc.title}" (status: ${inc.status})${services}`;
      });
      incidentDetails = `Active incidents: ${incidentTexts.join("; ")}.`;
    }

    // Build recent updates string
    let updatesDetails = "";
    if (statusData.recentUpdates?.length) {
      updatesDetails = `Recent updates: ${statusData.recentUpdates.join("; ")}.`;
    }

    // Assemble base prompt
    let prompt = `A ${chosenGenre} song about ${company}'s current infrastructure status. Overall status: "${statusData.overallStatus}". ${statusData.summary}`;

    if (incidentDetails) {
      prompt += ` ${incidentDetails}`;
    }
    if (updatesDetails) {
      prompt += ` ${updatesDetails}`;
    }

    prompt += ` The song should reflect the actual tone of this situation and include references to server outages, status pages, engineering teams scrambling, and the absurdity of modern infrastructure. Make it funny, catchy, and relatable to anyone who has ever been on-call.`;

    // Respect minimax/music-2.6 prompt maxLength: 2000
    const MAX_PROMPT_LENGTH = 1900;
    if (prompt.length > MAX_PROMPT_LENGTH) {
      // Truncate incident details first, then updates
      const overflow = prompt.length - MAX_PROMPT_LENGTH;
      if (updatesDetails && updatesDetails.length > overflow + 20) {
        updatesDetails =
          updatesDetails.slice(0, updatesDetails.length - overflow - 20) +
          "...[truncated].";
      } else if (incidentDetails && incidentDetails.length > overflow + 20) {
        incidentDetails =
          incidentDetails.slice(0, incidentDetails.length - overflow - 20) +
          "...[truncated].";
      }

      // Reassemble
      prompt = `A ${chosenGenre} song about ${company}'s current infrastructure status. Overall status: "${statusData.overallStatus}". ${statusData.summary}`;
      if (incidentDetails) {
        prompt += ` ${incidentDetails}`;
      }
      if (updatesDetails) {
        prompt += ` ${updatesDetails}`;
      }
      prompt += ` The song should reflect the actual tone of this situation and include references to server outages, status pages, engineering teams scrambling, and the absurdity of modern infrastructure. Make it funny, catchy, and relatable to anyone who has ever been on-call.`;

      // Final safety truncate
      if (prompt.length > MAX_PROMPT_LENGTH) {
        prompt = prompt.slice(0, MAX_PROMPT_LENGTH - 3) + "...";
      }
    }

    return prompt;
  }

  // ── Step 3: Generate and upload song ─────────────────────────────

  private async generateSong(prompt: string): Promise<GeneratedSong> {
    // Generate music
    const musicResult = await this.env.AI.run(
      "minimax/music-2.6",
      {
        prompt,
        lyrics_optimizer: true,
        is_instrumental: false,
      },
      {
        gateway: { id: "status-qup" },
      },
    );

    // Extract audio URL defensively
    const audioUrl = ((musicResult as Record<string, unknown>)?.audio ??
      (
        (musicResult as Record<string, unknown>)?.result as
          | Record<string, unknown>
          | undefined
      )?.audio ??
      (musicResult as Record<string, unknown>)?.url ??
      (typeof musicResult === "string" ? musicResult : undefined)) as
      | string
      | undefined;

    if (!audioUrl) {
      throw new Error("Minimax response did not contain an audio URL.");
    }

    return {
      audioId: crypto.randomUUID(),
      providerAudioUrl: audioUrl,
    };
  }

  private async uploadGeneratedSong(
    generatedSong: GeneratedSong,
    company: string,
    statusSummary: string,
    genre?: string,
  ): Promise<SongEntry> {
    const r2Key = `audio/${generatedSong.audioId}.mp3`;
    const existingObject = await this.env.SONGS_BUCKET.head(r2Key);
    if (existingObject) {
      return {
        id: generatedSong.audioId,
        company,
        genre: genre || "Auto",
        statusSummary,
        audioUrl: `/${r2Key}`,
        createdAt:
          existingObject.uploaded?.toISOString() || new Date().toISOString(),
      };
    }

    let audioBlob: Blob;
    try {
      const audioResponse = await fetch(generatedSong.providerAudioUrl);
      if (!audioResponse.ok) {
        throw new Error(
          `Failed to fetch audio from Minimax: ${audioResponse.status} ${audioResponse.statusText}`,
        );
      }
      audioBlob = await audioResponse.blob();
    } catch (fetchErr) {
      throw new Error(
        `Failed to download generated audio: ${fetchErr instanceof Error ? fetchErr.message : String(fetchErr)}`,
      );
    }

    await this.env.SONGS_BUCKET.put(r2Key, audioBlob, {
      httpMetadata: { contentType: "audio/mpeg" },
      customMetadata: {
        company,
        genre: genre || "Auto",
        statusSummary,
      },
    });

    const entry: SongEntry = {
      id: generatedSong.audioId,
      company,
      genre: genre || "Auto",
      statusSummary,
      audioUrl: `/${r2Key}`,
      createdAt: new Date().toISOString(),
    };

    return entry;
  }
}
