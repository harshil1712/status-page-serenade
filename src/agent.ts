import { Agent, callable } from "agents";
import { generateText, stepCountIs } from "ai";
import { createWorkersAI } from "workers-ai-provider";

// ── Types ───────────────────────────────────────────────────────────

interface SongEntry {
  id: string;
  company: string;
  genre: string;
  statusSummary: string;
  audioUrl: string;
  createdAt: string;
}

type State = Record<string, never>;

// ── Agent ──────────────────────────────────────────────────────────

export class SerenadeAgent extends Agent<Env, State> {
  initialState = {};

  // ── Callable RPC ─────────────────────────────────────────────────

  @callable()
  async generateSerenade(
    company: string,
    genre?: string
  ): Promise<{ instanceId: string; statusUrl: string }> {
    const normalizedCompany = company.trim();
    if (!normalizedCompany) {
      throw new Error("Company name is required");
    }

    const { success } = await this.env.GENERATE_RATE_LIMITER.limit({
      key: `company:${normalizedCompany.toLowerCase()}`
    });
    if (!success) {
      throw new Error("Rate limit exceeded. Please wait before trying again.");
    }

    // Find status page URL (uses tools/MCP)
    const statusUrl = await this.findStatusPage(normalizedCompany);

    // Start the workflow with the concrete URL
    const instanceId = await this.runWorkflow("SERENADE_WORKFLOW", {
      company: normalizedCompany,
      genre,
      statusUrl
    });

    return { instanceId, statusUrl };
  }

  @callable()
  async getHallOfFame(): Promise<SongEntry[]> {
    return [];
  }

  // ── Private: Find status page ────────────────────────────────────

  private async findStatusPage(company: string): Promise<string> {
    const workersai = createWorkersAI({ binding: this.env.AI });
    const mcpTools = this.mcp.getAITools();

    const result = await generateText({
      model: workersai("@cf/zai-org/glm-4.7-flash"),
      tools: mcpTools,
      system:
        "You find official status page URLs for companies. Use web search to find the exact status page. Return ONLY the raw URL string. No explanation, no markdown, no quotes.",
      prompt: `Find the official status page URL for ${company}.`,
      stopWhen: stepCountIs(5)
    });

    const url = result.text.trim();

    if (!url.startsWith("http")) {
      throw new Error(
        `Could not find a valid status page URL for ${company}. Got: "${url}"`
      );
    }

    return url;
  }

  // ── Workflow Lifecycle Callbacks ─────────────────────────────────

  async onWorkflowProgress(
    _workflowName: string,
    instanceId: string,
    progress: unknown
  ) {
    this.broadcast(
      JSON.stringify({
        type: "workflow-progress",
        instanceId,
        progress
      })
    );
  }

  async onWorkflowComplete(
    _workflowName: string,
    instanceId: string,
    result?: unknown
  ) {
    const song = result as SongEntry | undefined;
    if (song) {
      this.broadcast(
        JSON.stringify({
          type: "new-song",
          song
        })
      );
    }

    this.deleteWorkflow(instanceId);
  }

  async onWorkflowError(
    workflowName: string,
    instanceId: string,
    _error: string
  ) {
    console.error("[Agent] Workflow error:", workflowName, instanceId);
    this.broadcast(
      JSON.stringify({
        type: "error",
        message: "Failed to generate serenade"
      })
    );
  }
}
