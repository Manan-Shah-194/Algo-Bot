// LLM Abstraction Layer — provider-independent interface for chatbot responses.
// Swap providers by changing the adapter. Router/context never depend on Gemini directly.

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMResponse {
  content: string;
  finish_reason: "stop" | "length" | "error";
  usage?: { input_tokens: number; output_tokens: number };
}

export interface LLMConfig {
  temperature?: number;
  max_tokens?: number;
  model?: string;
}

export interface LLMProvider {
  name: string;
  generate(messages: LLMMessage[], config?: LLMConfig): Promise<LLMResponse>;
}

// ── Gemini Provider ────────────────────────────────────────────────────────────

const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function getGeminiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");
  return key;
}

export const geminiProvider: LLMProvider = {
  name: "gemini",

  async generate(messages: LLMMessage[], config?: LLMConfig): Promise<LLMResponse> {
    const model = config?.model ?? GEMINI_DEFAULT_MODEL;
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
      },
    };

    const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "unknown error");
      throw new Error(`Gemini API error (${res.status}): ${errText}`);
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

const GROQ_DEFAULT_MODEL = "llama-4-scout-17b-16e-instruct";
const GROQ_API_BASE = "https://api.groq.com/openai/v1/chat/completions";

function getGroqKey(): string {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY not set");
  return key;
}

export const groqProvider: LLMProvider = {
  name: "groq",

  async generate(messages: LLMMessage[], config?: LLMConfig): Promise<LLMResponse> {
    const model = config?.model ?? GROQ_DEFAULT_MODEL;
    const apiKey = getGroqKey();

    const body = {
      model,
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      temperature: config?.temperature ?? 0.3,
      max_tokens: config?.max_tokens ?? 4096,
    };

    const res = await fetch(GROQ_API_BASE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "unknown error");
      throw new Error(`Groq API error (${res.status}): ${errText}`);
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
  try {
    return await activeProvider.generate(messages, config);
  } catch (primaryErr) {
    const fallback = activeProvider.name === "gemini" && process.env.GROQ_API_KEY
      ? groqProvider
      : activeProvider.name === "groq" && process.env.GEMINI_API_KEY
        ? geminiProvider
        : null;

    if (!fallback) throw primaryErr;

    console.warn(`${activeProvider.name} failed, falling back to ${fallback.name}:`, (primaryErr as Error).message);
    return fallback.generate(messages, config);
  }
}
