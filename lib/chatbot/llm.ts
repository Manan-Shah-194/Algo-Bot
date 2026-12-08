// LLM Abstraction Layer — provider-independent interface for chatbot responses.
// Swap providers by changing the adapter. Router/context never depend on Gemini directly.

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMResponse {
  content: string;
  finish_reason: "stop" | "length" | "error";
  provider?: string;
  usage?: { input_tokens: number; output_tokens: number };
}

export interface LLMConfig {
  temperature?: number;
  max_tokens?: number;
  model?: string;
  response_mime_type?: "application/json" | "text/plain";
}

export interface LLMProvider {
  name: string;
  generate(messages: LLMMessage[], config?: LLMConfig): Promise<LLMResponse>;
}

// ── Gemini Provider ────────────────────────────────────────────────────────────

const GEMINI_DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_MODEL_CANDIDATES = Array.from(
  new Set([GEMINI_DEFAULT_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash"])
);
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function getGeminiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");
  return key;
}

export const geminiProvider: LLMProvider = {
  name: "gemini",

  async generate(messages: LLMMessage[], config?: LLMConfig): Promise<LLMResponse> {
    const models = config?.model ? [config.model] : GEMINI_MODEL_CANDIDATES;
    const apiKey = getGeminiKey();

    const systemInstruction = messages
      .filter(m => m.role === "system")
      .map(m => m.content)
      .join("\n\n");

    const contents = messages
      .filter(m => m.role !== "system")
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

    const body = {
      ...(systemInstruction ? { system_instruction: { parts: [{ text: systemInstruction }] } } : {}),
      contents,
      generationConfig: {
        temperature: config?.temperature ?? 0.3,
        maxOutputTokens: config?.max_tokens ?? 4096,
        ...(config?.response_mime_type ? { responseMimeType: config.response_mime_type } : {}),
      },
    };

    let res: Response | null = null;
    let lastErrText = "unknown error";
    for (const model of models) {
      const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`;
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) break;
      lastErrText = await res.text().catch(() => "unknown error");
      if (res.status !== 404) {
        throw new Error(`Gemini API error (${res.status}): ${lastErrText}`);
      }
    }

    if (!res || !res.ok) {
      throw new Error(`Gemini API error (${res?.status ?? 404}): ${lastErrText}`);
    }

    const json = await res.json() as any;
    const candidate = json.candidates?.[0];

    if (!candidate) {
      return { content: "", finish_reason: "error" };
    }

    const text = candidate.content?.parts
      ?.map((p: any) => p.text ?? "")
      .join("") ?? "";

    const finishReason = candidate.finishReason === "MAX_TOKENS" ? "length" : "stop";

    const usage = json.usageMetadata ? {
      input_tokens: json.usageMetadata.promptTokenCount ?? 0,
      output_tokens: json.usageMetadata.candidatesTokenCount ?? 0,
    } : undefined;

    return { content: text, finish_reason: finishReason, usage };
  },
};

// ── Groq Provider ─────────────────────────────────────────────────────────────

// Llama 4 Scout was deprecated by Groq on 2026-07-17. Keep this configurable
// so a model rotation does not require another code change.
const GROQ_DEFAULT_MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";
const GROQ_MODEL_CANDIDATES = Array.from(
  new Set([GROQ_DEFAULT_MODEL, "llama-3.1-8b-instant", "openai/gpt-oss-120b"])
);
const GROQ_API_BASE = "https://api.groq.com/openai/v1/chat/completions";

function getGroqKey(): string {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY not set");
  return key;
}

export const groqProvider: LLMProvider = {
  name: "groq",

  async generate(messages: LLMMessage[], config?: LLMConfig): Promise<LLMResponse> {
    const models = config?.model ? [config.model] : GROQ_MODEL_CANDIDATES;
    const apiKey = getGroqKey();

    let res: Response | null = null;
    let lastErrText = "unknown error";
    for (const model of models) {
      const body = {
        model,
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        temperature: config?.temperature ?? 0.3,
        max_tokens: config?.max_tokens ?? 4096,
      };

      res = await fetch(GROQ_API_BASE, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (res.ok) break;
      lastErrText = await res.text().catch(() => "unknown error");
      if (res.status !== 404) {
        throw new Error(`Groq API error (${res.status}): ${lastErrText}`);
      }
    }

    if (!res || !res.ok) {
      throw new Error(`Groq API error (${res?.status ?? 404}): ${lastErrText}`);
    }

    const json = await res.json() as any;
    const choice = json.choices?.[0];

    if (!choice) {
      return { content: "", finish_reason: "error" };
    }

    const text = choice.message?.content ?? "";
    const finishReason = choice.finish_reason === "length" ? "length" : "stop";

    const usage = json.usage ? {
      input_tokens: json.usage.prompt_tokens ?? 0,
      output_tokens: json.usage.completion_tokens ?? 0,
    } : undefined;

    return { content: text, finish_reason: finishReason, usage };
  },
};

// ── Provider Registry (with automatic fallback) ──────────────────────────────

let activeProvider: LLMProvider = geminiProvider;
let geminiBlockedUntil = 0;
const GEMINI_RATE_LIMIT_COOLDOWN_MS = 60 * 60 * 1000;

function getRateLimitCooldown(message: string): number {
  const match = message.match(/retry in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i);
  if (!match) return GEMINI_RATE_LIMIT_COOLDOWN_MS;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return Math.max(GEMINI_RATE_LIMIT_COOLDOWN_MS, (hours * 3600 + minutes * 60 + seconds) * 1000);
}

export function setLLMProvider(provider: LLMProvider): void {
  activeProvider = provider;
}

export function getLLMProvider(): LLMProvider {
  return activeProvider;
}

export async function generateResponse(
  messages: LLMMessage[],
  config?: LLMConfig
): Promise<LLMResponse> {
  const geminiCoolingDown = activeProvider.name === "gemini" && Date.now() < geminiBlockedUntil;
  try {
    if (geminiCoolingDown) {
      throw new Error("Gemini is temporarily rate-limited; using fallback provider");
    }
    const response = await activeProvider.generate(messages, config);
    return { ...response, provider: activeProvider.name };
  } catch (primaryErr) {
    const primaryMessage = (primaryErr as Error).message || "";
    if (activeProvider.name === "gemini" && /(429|quota|rate.?limit)/i.test(primaryMessage)) {
      geminiBlockedUntil = Date.now() + getRateLimitCooldown(primaryMessage);
    }
    const fallback = activeProvider.name === "gemini" && process.env.GROQ_API_KEY
      ? groqProvider
      : activeProvider.name === "groq" && process.env.GEMINI_API_KEY
        ? geminiProvider
        : null;

    if (!fallback) throw primaryErr;

    if (!geminiCoolingDown) {
      console.warn(`${activeProvider.name} failed, falling back to ${fallback.name}:`, (primaryErr as Error).message);
    }
    try {
      const response = await fallback.generate(messages, config);
      return { ...response, provider: fallback.name };
    } catch (fallbackErr) {
      console.error(`${fallback.name} fallback failed; caller will use its deterministic fallback:`, (fallbackErr as Error).message);
      throw fallbackErr;
    }
  }
}
