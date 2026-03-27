const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const crypto = require("crypto");

dotenv.config({ path: ".env.server" });

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "0.0.0.0";

// Cost controls (defaults tuned for "cheap like ChatGPT")
const DEFAULT_MODEL = process.env.DEFAULT_MODEL || "gpt-4o-mini";
const MAX_TOKENS = Number(process.env.MAX_TOKENS || 220);
const CONTEXT_MESSAGES = Number(process.env.CONTEXT_MESSAGES || 12);
const CACHE_MAX_ITEMS = Number(process.env.CACHE_MAX_ITEMS || 200);
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS || 60 * 60 * 1000);

/** @type {Map<string, { value: any; expiresAt: number }>} */
const cache = new Map();

function stableStringify(obj) {
  return JSON.stringify(obj, Object.keys(obj).sort());
}

function hashPayload(payload) {
  return crypto.createHash("sha256").update(stableStringify(payload)).digest("hex");
}

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  // refresh LRU order
  cache.delete(key);
  cache.set(key, entry);
  return entry.value;
}

function cacheSet(key, value) {
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  // basic LRU eviction
  while (cache.size > CACHE_MAX_ITEMS) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "psyduck-chat-api" });
});

// Nice for Render's root URL (avoids confusing 404)
app.get("/", (_req, res) => {
  res.json({ ok: true, service: "psyduck-chat-api", endpoints: ["/health", "/chat"] });
});

app.post("/chat", async (req, res) => {
  if (!OPENAI_API_KEY) {
    res.status(500).json({ error: "Missing OPENAI_API_KEY on server." });
    return;
  }

  const { model, systemPrompt, messages, temperature } = req.body || {};
  if (!Array.isArray(messages)) {
    res.status(400).json({ error: "messages must be an array." });
    return;
  }

  // Only send relevant context (last N messages)
  const slicedMessages = messages.slice(-Math.max(1, CONTEXT_MESSAGES));

  // Keep answers short (system rule)
  const shortSystem =
    (systemPrompt ? `${systemPrompt}\n\n` : "") +
    "Hold svaret kort: maks 3-5 saetninger, medmindre brugeren beder om detaljer.";

  // Cache repeated answers
  const cacheKey = hashPayload({
    model: model || DEFAULT_MODEL,
    system: shortSystem,
    messages: slicedMessages,
    max_tokens: MAX_TOKENS,
    temperature: typeof temperature === "number" ? temperature : 0.7,
  });
  const cached = cacheGet(cacheKey);
  if (cached) {
    res.json({ content: cached.content, cached: true });
    return;
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        // Use a cheaper model by default
        model: model || DEFAULT_MODEL,
        messages: [
          { role: "system", content: shortSystem },
          ...slicedMessages,
        ],
        // Limit max response length
        max_tokens: MAX_TOKENS,
        temperature: typeof temperature === "number" ? temperature : 0.7,
      }),
    });

    const text = await response.text();
    if (!response.ok) {
      res.status(response.status).send(text);
      return;
    }

    const data = JSON.parse(text);
    const content = data?.choices?.[0]?.message?.content || "";
    const result = { content };
    cacheSet(cacheKey, result);
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error.";
    res.status(500).json({ error: message });
  }
});

app.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`Psyduck API running on http://${HOST}:${PORT}`);
});
