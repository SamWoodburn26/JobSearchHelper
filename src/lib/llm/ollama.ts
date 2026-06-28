export interface OllamaMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OllamaChatOptions {
  model?: string;
  temperature?: number;
  timeoutMs?: number;
}

function getOllamaConfig() {
  return {
    baseUrl: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434",
    model: process.env.OLLAMA_MODEL ?? "llama3.2",
    timeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS ?? 120_000),
  };
}

/** Strip markdown code fences models sometimes wrap around plain-text output */
export function stripMarkdownFences(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/^```(?:\w+)?\s*([\s\S]*?)```$/);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

/**
 * Call Ollama's /api/chat endpoint (non-streaming).
 * Requires Ollama running locally: https://ollama.com
 */
export async function ollamaChat(
  messages: OllamaMessage[],
  options: OllamaChatOptions = {}
): Promise<string> {
  const config = getOllamaConfig();
  const model = options.model ?? config.model;
  const timeoutMs = options.timeoutMs ?? config.timeoutMs;
  const url = `${config.baseUrl.replace(/\/$/, "")}/api/chat`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        options: {
          temperature: options.temperature ?? 0.7,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `Ollama request failed (${res.status}): ${body || res.statusText}`
      );
    }

    const data = (await res.json()) as {
      message?: { content?: string };
    };

    const content = data.message?.content?.trim();
    if (!content) {
      throw new Error("Ollama returned an empty response");
    }

    return stripMarkdownFences(content);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(
        `Ollama timed out after ${timeoutMs}ms — try a smaller model or increase OLLAMA_TIMEOUT_MS`
      );
    }
    if (error instanceof TypeError) {
      throw new Error(
        `Cannot reach Ollama at ${config.baseUrl}. Is it running? Try: ollama serve`
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function getOllamaModelName(): string {
  return getOllamaConfig().model;
}
