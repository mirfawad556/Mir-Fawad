import {
  buildSystemPromptForLLM,
  ChatTurn,
  retrieveKnowledge,
  synthesizeGroundedAnswer,
} from "../src/rag/ragEngine";

interface AiBinding {
  run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
}

interface AssetsBinding {
  fetch: (request: Request) => Promise<Response>;
}

interface WorkerEnv {
  AI?: AiBinding;
  ASSETS: AssetsBinding;
}

const PRIMARY_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const FALLBACK_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const MAX_QUERY_CHARS = 500;
const MAX_HISTORY_TURNS = 4;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function extractAiText(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "";
  const rec = raw as {
    response?: unknown;
    choices?: Array<{ message?: { content?: unknown } }>;
  };

  if (typeof rec.response === "string") {
    return rec.response.trim();
  }
  const choiceContent = rec.choices?.[0]?.message?.content;
  if (typeof choiceContent === "string") {
    return choiceContent.trim();
  }
  return "";
}

function sanitizeHistory(rawHistory: unknown): ChatTurn[] {
  if (!Array.isArray(rawHistory)) return [];
  const cleaned: ChatTurn[] = [];
  for (const item of rawHistory.slice(-MAX_HISTORY_TURNS)) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role === "user" || role === "assistant") && typeof content === "string") {
      const trimmed = content.trim().slice(0, 600);
      if (trimmed) {
        cleaned.push({ role, content: trimmed });
      }
    }
  }
  return cleaned;
}

async function handleRagRequest(request: Request, env: WorkerEnv): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse({ error: "Expected application/json body" }, 415);
  }

  let payload: { query?: unknown; history?: unknown };
  try {
    const rawBody = await request.text();
    if (rawBody.length > 8192) {
      return jsonResponse({ error: "Payload too large" }, 413);
    }
    payload = JSON.parse(rawBody) as { query?: unknown; history?: unknown };
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const query = typeof payload.query === "string" ? payload.query.trim().slice(0, MAX_QUERY_CHARS) : "";
  if (!query) {
    return jsonResponse({ error: "Missing query" }, 400);
  }

  const retrieved = retrieveKnowledge(query, 4);
  const localFallback = synthesizeGroundedAnswer(query, retrieved);

  // Fast-path trivial greetings without consuming AI neurons
  if (/^(hi|hey|hello|yo|yoo+|sup|hola|namaste|salam)[\s!?.]*$/i.test(query)) {
    return jsonResponse({
      answer: localFallback.answer,
      mode: "local-hybrid-rag",
      retrievedIds: localFallback.retrieved.map((r) => r.chunk.id),
    });
  }

  if (env.AI) {
    const systemPrompt = buildSystemPromptForLLM(retrieved);
    const history = sanitizeHistory(payload.history);
    const messages = [
      { role: "system", content: systemPrompt },
      ...history,
      { role: "user", content: query },
    ];

    for (const model of [PRIMARY_MODEL, FALLBACK_MODEL]) {
      try {
        const aiResult = await env.AI.run(model, {
          messages,
          max_tokens: 360,
          temperature: 0.2,
        });
        const answer = extractAiText(aiResult);
        if (answer) {
          console.log(
            JSON.stringify({
              event: "rag_query",
              mode: "workers-ai",
              model,
              chunks: retrieved.map((r) => r.chunk.id),
            })
          );
          return jsonResponse({
            answer,
            mode: "workers-ai",
            model,
            retrievedIds: retrieved.map((r) => r.chunk.id),
          });
        }
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "rag_ai_fallback",
            model,
            error: err instanceof Error ? err.message : String(err),
          })
        );
      }
    }
  }

  console.log(
    JSON.stringify({
      event: "rag_query",
      mode: "local-hybrid-rag",
      chunks: localFallback.retrieved.map((r) => r.chunk.id),
    })
  );

  return jsonResponse({
    answer: localFallback.answer,
    mode: "local-hybrid-rag",
    retrievedIds: localFallback.retrieved.map((r) => r.chunk.id),
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        service: "mir-fawad-rag",
        aiBound: Boolean(env.AI),
      });
    }

    if (url.pathname === "/api/rag") {
      return handleRagRequest(request, env);
    }

    if (url.pathname.startsWith("/api/")) {
      return jsonResponse({ error: "Not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
