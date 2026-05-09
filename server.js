const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT_DIR = __dirname;
loadEnvFile(path.join(ROOT_DIR, ".env"));
loadEnvFile(path.join(ROOT_DIR, ".env.local"));

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "";
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "openrouter/free";
const PUBLIC_HOST = HOST === "0.0.0.0" ? "127.0.0.1" : HOST;
const PUBLIC_APP_URL = process.env.PUBLIC_APP_URL || `http://${PUBLIC_HOST}:${PORT}`;
const OPENROUTER_TIMEOUT_MS = Number(process.env.OPENROUTER_TIMEOUT_MS || 30000);

const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp"
};

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const source = fs.readFileSync(filePath, "utf8");

  source.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex <= 0) {
      return;
    }

    const key = trimmed.slice(0, separatorIndex).trim();

    if (!key || process.env[key] !== undefined) {
      return;
    }

    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  });
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, statusCode, text) {
  response.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8"
  });
  response.end(text);
}

async function readJsonBody(request) {
  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of request) {
    totalBytes += chunk.length;
    if (totalBytes > 1024 * 1024) {
      throw new Error("Request body is too large.");
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString("utf8");

  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("Request body must be valid JSON.");
  }
}

async function ollamaRequest(endpoint, options = {}) {
  const response = await fetch(`${OLLAMA_BASE_URL}${endpoint}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json"
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const text = await response.text();
  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!response.ok) {
    const message =
      data.error ||
      data.status ||
      `Ollama request failed with status ${response.status}.`;
    const error = new Error(message);
    error.statusCode = response.status;
    error.payload = data;
    throw error;
  }

  return data;
}

async function openRouterRequest(endpoint, options = {}) {
  const attempts = options.attempts || 2;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(`${OPENROUTER_BASE_URL}${endpoint}`, {
        method: options.method || "GET",
        headers: {
          Authorization: `Bearer ${options.apiKey || OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": PUBLIC_APP_URL,
          "X-Title": "friend.ai"
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: AbortSignal.timeout(OPENROUTER_TIMEOUT_MS)
      });

      const text = await response.text();
      let data = {};

      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { raw: text };
        }
      }

      if (!response.ok) {
        const message =
          data.error?.message ||
          data.error ||
          `OpenRouter request failed with status ${response.status}.`;
        const error = new Error(message);
        error.statusCode = response.status;
        error.payload = data;
        throw error;
      }

      return data;
    } catch (error) {
      const networkLikeError =
        error.name === "TimeoutError" ||
        error.name === "AbortError" ||
        error.message === "fetch failed";
      const retryableStatus =
        typeof error.statusCode === "number" && error.statusCode >= 500;
      const canRetry = attempt < attempts && (networkLikeError || retryableStatus);

      if (!canRetry) {
        throw error;
      }

      await wait(450 * attempt);
    }
  }
}

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function extractOpenRouterText(messageContent) {
  if (typeof messageContent === "string") {
    return messageContent;
  }

  if (!Array.isArray(messageContent)) {
    return "";
  }

  return messageContent
    .map((part) => {
      if (!part || typeof part !== "object") {
        return "";
      }
      if (typeof part.text === "string") {
        return part.text;
      }
      if (typeof part.content === "string") {
        return part.content;
      }
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

async function openRouterChat({ apiKey, model, messages, systemPrompt }) {
  const data = await openRouterRequest("/chat/completions", {
    method: "POST",
    apiKey,
    body: {
      model,
      messages: systemPrompt
        ? [{ role: "system", content: systemPrompt }, ...messages]
        : messages,
      temperature: 0.45,
      top_p: 0.85,
      stream: false
    }
  });

  return {
    reply: extractOpenRouterText(data.choices?.[0]?.message?.content),
    model: data.model || model,
    usage: data.usage || null
  };
}

async function openRouterKeyInfo(apiKey) {
  const data = await openRouterRequest("/key", { apiKey });
  return data.data || {};
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages)) {
    return [];
  }

  return messages
    .filter((message) => {
      return (
        message &&
        typeof message.role === "string" &&
        typeof message.content === "string" &&
        message.content.trim()
      );
    })
    .map((message) => ({
      role: message.role,
      content: message.content.trim()
    }))
    .slice(-18);
}

async function handleApi(request, response, pathname) {
  if (request.method === "GET" && pathname === "/api/config") {
    sendJson(response, 200, {
      ok: true,
      mode: OPENROUTER_API_KEY ? "openrouter" : "demo",
      openRouterConfigured: Boolean(OPENROUTER_API_KEY),
      model: OPENROUTER_MODEL,
      userKeyRequired: false
    });
    return;
  }

  if (request.method === "GET" && pathname === "/api/health") {
    try {
      const models = await ollamaRequest("/api/tags");
      sendJson(response, 200, {
        ok: true,
        ollama: true,
        models: models.models || [],
        openRouterConfigured: Boolean(OPENROUTER_API_KEY),
        model: OPENROUTER_MODEL
      });
    } catch (error) {
      sendJson(response, 200, {
        ok: true,
        ollama: false,
        error: error.message,
        openRouterConfigured: Boolean(OPENROUTER_API_KEY),
        model: OPENROUTER_MODEL
      });
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/models") {
    try {
      const data = await ollamaRequest("/api/tags");
      sendJson(response, 200, { models: data.models || [] });
    } catch (error) {
      sendJson(response, error.statusCode || 503, {
        error:
          "Ollama недоступен. Запусти Ollama локально или используй demo mode.",
        details: error.message
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/pull") {
    try {
      const body = await readJsonBody(request);
      const model = typeof body.model === "string" ? body.model.trim() : "";

      if (!model) {
        sendJson(response, 400, { error: "Нужно передать имя модели." });
        return;
      }

      const data = await ollamaRequest("/api/pull", {
        method: "POST",
        body: {
          model,
          stream: false
        }
      });

      sendJson(response, 200, {
        ok: true,
        status: data.status || "success",
        model
      });
    } catch (error) {
      sendJson(response, error.statusCode || 503, {
        error:
          "Не удалось загрузить модель через Ollama. Проверь, что Ollama установлен и запущен.",
        details: error.message
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/validate-key") {
    try {
      const body = await readJsonBody(request);
      const apiKey =
        typeof body.apiKey === "string" && body.apiKey.trim()
          ? body.apiKey.trim()
          : OPENROUTER_API_KEY;

      if (!apiKey) {
        sendJson(response, 400, {
          error: "OpenRouter API key не найден ни в запросе, ни на сервере."
        });
        return;
      }

      const keyInfo = await openRouterKeyInfo(apiKey);

      sendJson(response, 200, {
        ok: true,
        label: keyInfo.label || "",
        limitRemaining: keyInfo.limit_remaining ?? null,
        isFreeTier: Boolean(keyInfo.is_free_tier),
        expiresAt: keyInfo.expires_at || null
      });
    } catch (error) {
      sendJson(response, error.statusCode || 503, {
        error: "Не удалось проверить OpenRouter API key.",
        details: error.message
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/chat") {
    let provider = "ollama";

    try {
      const body = await readJsonBody(request);
      provider =
        typeof body.provider === "string" ? body.provider.trim() : "ollama";
      const requestedModel =
        typeof body.model === "string" ? body.model.trim() : "";
      const systemPrompt =
        typeof body.systemPrompt === "string" ? body.systemPrompt.trim() : "";
      const messages = normalizeMessages(body.messages);

      if (!messages.length) {
        sendJson(response, 400, { error: "История чата пуста." });
        return;
      }

      if (provider === "openrouter") {
        const apiKey =
          typeof body.apiKey === "string" && body.apiKey.trim()
            ? body.apiKey.trim()
            : OPENROUTER_API_KEY;
        const model = requestedModel || OPENROUTER_MODEL;

        if (!apiKey) {
          sendJson(response, 400, {
            error:
              "OpenRouter API key не настроен на сервере. Добавь OPENROUTER_API_KEY в .env."
          });
          return;
        }

        const data = await openRouterChat({
          apiKey,
          model,
          messages,
          systemPrompt
        });

        sendJson(response, 200, {
          reply: data.reply,
          model: data.model,
          provider: "openrouter",
          usage: data.usage
        });
        return;
      }

      const model = requestedModel;

      if (!model) {
        sendJson(response, 400, { error: "Нужно выбрать локальную модель." });
        return;
      }

      const payload = {
        model,
        stream: false,
        keep_alive: "10m",
        messages: systemPrompt
          ? [{ role: "system", content: systemPrompt }, ...messages]
          : messages,
        options: {
          temperature: 0.9,
          top_p: 0.95
        }
      };

      const data = await ollamaRequest("/api/chat", {
        method: "POST",
        body: payload
      });

      sendJson(response, 200, {
        reply: data.message?.content || "",
        model: data.model,
        done: data.done
      });
    } catch (error) {
      const genericError =
        provider === "openrouter"
          ? "Не удалось получить ответ от OpenRouter. Проверь серверный ключ, лимиты OpenRouter или сеть."
          : "Не удалось получить ответ от локальной модели. Временно можно переключиться в demo mode.";

      sendJson(response, error.statusCode || 503, {
        error: genericError,
        details: error.message
      });
    }
    return;
  }

  sendJson(response, 404, { error: "API route not found." });
}

function getFilePath(pathname) {
  const resolvedPath = pathname === "/" ? "/index.html" : pathname;
  const fullPath = path.join(ROOT_DIR, decodeURIComponent(resolvedPath));
  const relativePath = path.relative(ROOT_DIR, fullPath);

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return null;
  }

  return fullPath;
}

function serveStaticFile(response, pathname) {
  const filePath = getFilePath(pathname);

  if (!filePath) {
    sendText(response, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, buffer) => {
    if (error) {
      if (error.code === "ENOENT") {
        sendText(response, 404, "Not found");
        return;
      }

      sendText(response, 500, "Internal server error");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": CONTENT_TYPES[extension] || "application/octet-stream",
      "Cache-Control": extension === ".html" ? "no-cache" : "public, max-age=60"
    });
    response.end(buffer);
  });
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const pathname = requestUrl.pathname;

  if (pathname.startsWith("/api/")) {
    await handleApi(request, response, pathname);
    return;
  }

  serveStaticFile(response, pathname);
});

server.listen(PORT, HOST, () => {
  const activeMode = OPENROUTER_API_KEY
    ? `OpenRouter (${OPENROUTER_MODEL})`
    : "demo fallback";
  console.log(`friend.ai running on http://${HOST}:${PORT} · ${activeMode}`);
});
