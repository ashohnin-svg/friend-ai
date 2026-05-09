const STORAGE_KEY = "friend-ai-state-v1";

const ARCHETYPES = {
  cozy: {
    label: "Cozy Optimist",
    summary:
      "мягкий, теплый и чуть-чуть солнечный персонаж, который умеет делать даже сложный разговор безопасным",
    palette: ["#ff9b71", "#ffd166", "#71d7c3"]
  },
  poet: {
    label: "Late-Night Poet",
    summary:
      "рефлексирующий ночной собеседник с красивыми формулировками и вниманием к чувствам между строк",
    palette: ["#f57ea8", "#c8a5ff", "#8fd6ff"]
  },
  strategist: {
    label: "Sharp Strategist",
    summary:
      "умный и собранный друг, который помогает раскладывать хаос на понятные шаги без пустой мотивации",
    palette: ["#71d7c3", "#8de1ba", "#9fd7ff"]
  },
  spark: {
    label: "Playful Spark",
    summary:
      "живой и искрящийся персонаж, который поддерживает ритм, шутит и вытягивает разговор из скуки",
    palette: ["#ff7d66", "#ffb56b", "#ffe39f"]
  },
  listener: {
    label: "Deep Listener",
    summary:
      "спокойный и очень внимательный друг, который умеет слушать, замечать тонкости и отвечать без давления",
    palette: ["#71b9d7", "#71d7c3", "#c7f0ea"]
  }
};

const RELATIONSHIP_MODES = {
  bestie: "личный bestie, который рядом почти в любой теме",
  coach: "мягкий coach, который поддерживает и слегка собирает",
  muse: "creative muse, который разогревает идеи и помогает придумывать",
  nightcall: "персонаж для глубоких ночных разговоров и честных признаний"
};

const SPEECH_STYLES = {
  gentle: "бережно, тепло и не торопясь",
  witty: "с умной иронией и живыми репликами",
  cinematic: "образно, атмосферно и чуть драматично",
  direct: "коротко, ясно и без лишней воды"
};

const HUMOR_LABELS = {
  dry: "сухой юмор",
  playful: "игривый юмор",
  chaotic: "хаотичный юмор"
};

const HONESTY_LABELS = {
  soft: "очень мягкая честность",
  balanced: "сбалансированная честность",
  blunt: "честность без фильтра"
};

const ENERGY_LABELS = {
  calm: "тихая энергия",
  steady: "ровная энергия",
  electric: "зажигательная энергия"
};

const INITIATIVE_LABELS = {
  reactive: "скорее реагирует, чем ведет",
  active: "часто подхватывает и развивает тему",
  bold: "смело ведет разговор вперед"
};

const DEFAULT_STATE = {
  persona: null,
  messages: [],
  selectedModel: "openrouter/free",
  backendMode: "checking",
  backendConfigured: false,
  backendNote: "",
  sending: false
};

const state = { ...DEFAULT_STATE };

const elements = {
  body: document.body,
  connectionPill: document.getElementById("connectionPill"),
  resetFriendBtn: document.getElementById("resetFriendBtn"),
  friendName: document.getElementById("friendName"),
  archetypeSelect: document.getElementById("archetypeSelect"),
  relationshipMode: document.getElementById("relationshipMode"),
  speechStyle: document.getElementById("speechStyle"),
  humorToggle: document.getElementById("humorToggle"),
  honestyToggle: document.getElementById("honestyToggle"),
  energyToggle: document.getElementById("energyToggle"),
  initiativeToggle: document.getElementById("initiativeToggle"),
  interestsInput: document.getElementById("interestsInput"),
  memoryInput: document.getElementById("memoryInput"),
  modelTitle: document.getElementById("modelTitle"),
  modelNote: document.getElementById("modelNote"),
  modelMeta: document.getElementById("modelMeta"),
  randomizeBtn: document.getElementById("randomizeBtn"),
  createFriendBtn: document.getElementById("createFriendBtn"),
  chatShell: document.getElementById("chatShell"),
  friendAvatar: document.getElementById("friendAvatar"),
  friendTitle: document.getElementById("friendTitle"),
  friendSubtitle: document.getElementById("friendSubtitle"),
  friendSummary: document.getElementById("friendSummary"),
  personaInterests: document.getElementById("personaInterests"),
  personaMemory: document.getElementById("personaMemory"),
  traitStack: document.getElementById("traitStack"),
  starterList: document.getElementById("starterList"),
  currentModelLabel: document.getElementById("currentModelLabel"),
  currentModelNote: document.getElementById("currentModelNote"),
  modelHistory: document.getElementById("modelHistory"),
  messages: document.getElementById("messages"),
  chatStatus: document.getElementById("chatStatus"),
  chatForm: document.getElementById("chatForm"),
  messageInput: document.getElementById("messageInput"),
  sendBtn: document.getElementById("sendBtn")
};

function setToggleValue(group, value) {
  const buttons = group.querySelectorAll("button[data-value]");
  buttons.forEach((button) => {
    const active = button.dataset.value === value;
    button.setAttribute("aria-pressed", String(active));
  });
}

function getToggleValue(group) {
  const active = group.querySelector('button[aria-pressed="true"]');
  return active?.dataset.value || group.dataset.default || "";
}

function parseInterests(value) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 5);
}

function titleCase(value) {
  if (!value) {
    return "";
  }

  return value.charAt(0).toUpperCase() + value.slice(1);
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildStarterPrompts(persona) {
  const firstInterest = persona.interests[0] || "жизнь";
  const secondInterest = persona.interests[1] || "идеи";

  return [
    `Давай познакомимся ближе: как бы ты описал наш вайб в трех фразах?`,
    `Мне нужна твоя честная реакция на одну ситуацию из моей жизни.`,
    `Хочу поговорить про ${firstInterest}. С чего бы ты начал?`,
    `Представь наш идеальный вечер с темами вроде ${secondInterest}. Что там происходит?`
  ];
}

function buildPersona() {
  const archetype = ARCHETYPES[elements.archetypeSelect.value] || ARCHETYPES.cozy;
  const interests = parseInterests(elements.interestsInput.value);
  const name = elements.friendName.value.trim() || randomItem(["Mira", "Noa", "Kai", "Lumi"]);
  const humor = getToggleValue(elements.humorToggle);
  const honesty = getToggleValue(elements.honestyToggle);
  const energy = getToggleValue(elements.energyToggle);
  const initiative = getToggleValue(elements.initiativeToggle);
  const relationshipMode = elements.relationshipMode.value;
  const speechStyle = elements.speechStyle.value;
  const summary = `${name} это ${archetype.summary}. Он общается ${SPEECH_STYLES[speechStyle]} и держит режим "${RELATIONSHIP_MODES[relationshipMode]}".`;

  return {
    id: Date.now(),
    name,
    archetypeKey: elements.archetypeSelect.value,
    archetypeLabel: archetype.label,
    relationshipMode,
    speechStyle,
    humor,
    honesty,
    energy,
    initiative,
    interests,
    memory: elements.memoryInput.value.trim(),
    summary,
    palette: archetype.palette,
    starters: buildStarterPrompts({
      interests
    })
  };
}

function buildGreeting(persona) {
  const openings = {
    cozy: `Я рядом. Можем начать мягко, без давления. Что у тебя сейчас на уме?`,
    poet: `Люблю разговоры, где между словами тоже что-то происходит. С чего начнем сегодня?`,
    strategist: `Окей, давай быстро поймем контекст и разложим все по полочкам. Что случилось?`,
    spark: `Я уже в чате и готов разогнать эту атмосферу. Что обсуждаем первым?`,
    listener: `Я здесь, слушаю внимательно и не спешу. Что тебе хочется проговорить?`
  };

  return openings[persona.archetypeKey] || openings.cozy;
}

function serializeState() {
  const snapshot = {
    persona: state.persona,
    messages: state.messages
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
}

function restoreState() {
  const raw = localStorage.getItem(STORAGE_KEY);

  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.persona) {
        state.persona = parsed.persona;
      }
      if (Array.isArray(parsed.messages)) {
        state.messages = parsed.messages;
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
}

function updateTheme(persona) {
  const [accent, accentSoft, accentAlt] = persona.palette;
  document.documentElement.style.setProperty("--accent", accent);
  document.documentElement.style.setProperty("--accent-soft", accentSoft);
  document.documentElement.style.setProperty("--accent-2", accentAlt);
}

function renderEnginePanel() {
  elements.modelMeta.textContent = `Маршрут модели на сервере: ${state.selectedModel}`;

  if (state.backendMode === "checking") {
    elements.modelTitle.textContent = "Проверяю серверный OpenRouter";
    elements.modelNote.textContent =
      "Если ключ уже лежит в .env на сервере, friend.ai подключится автоматически. Иначе включится demo mode.";
    return;
  }

  if (state.backendMode === "openrouter") {
    elements.modelTitle.textContent = "OpenRouter Free под капотом";
    elements.modelNote.textContent =
      "Пользователь ничего не вводит и не выбирает: friend.ai сам отправляет сообщения через бесплатный OpenRouter-роутер на сервере.";
    return;
  }

  elements.modelTitle.textContent = "Demo mode до настройки OpenRouter";
  elements.modelNote.textContent =
    state.backendNote ||
    "Серверный ключ пока не найден. Добавь OPENROUTER_API_KEY в .env, и приложение автоматически переключится на облачную модель.";
}

function renderConnectionStatus() {
  if (state.backendMode === "checking") {
    elements.connectionPill.textContent = "Проверяю backend...";
    return;
  }

  if (state.backendMode === "openrouter") {
    elements.connectionPill.textContent = "Cloud mode · OpenRouter Free";
    return;
  }

  elements.connectionPill.textContent = "Demo mode · backend key не настроен";
}

function renderTraitStack(persona) {
  const traits = [
    persona.archetypeLabel,
    HUMOR_LABELS[persona.humor],
    HONESTY_LABELS[persona.honesty],
    ENERGY_LABELS[persona.energy],
    INITIATIVE_LABELS[persona.initiative]
  ];

  elements.traitStack.innerHTML = traits
    .map((trait) => `<span class="trait-pill">${escapeHtml(trait)}</span>`)
    .join("");
}

function renderStarters(persona) {
  elements.starterList.innerHTML = persona.starters
    .map(
      (starter) =>
        `<button class="starter-button" type="button" data-starter="${escapeHtml(starter)}">${escapeHtml(starter)}</button>`
    )
    .join("");
}

function renderPersona() {
  if (!state.persona) {
    return;
  }

  const persona = state.persona;
  const latestModel = [...state.messages]
    .reverse()
    .find(
      (message) =>
        message.role === "assistant" &&
        typeof message.model === "string" &&
        message.model.trim()
    )?.model;

  updateTheme(persona);
  elements.friendAvatar.textContent = titleCase(persona.name[0] || "F");
  elements.friendTitle.textContent = persona.name;
  elements.friendSubtitle.textContent = `${persona.archetypeLabel} · ${RELATIONSHIP_MODES[persona.relationshipMode]}`;
  elements.friendSummary.textContent = persona.summary;
  elements.personaInterests.textContent = persona.interests.length
    ? persona.interests.join(", ")
    : "Интересы не указаны.";
  elements.personaMemory.textContent = persona.memory
    ? persona.memory
    : "Свободная инструкция не задана.";
  elements.chatStatus.textContent =
    state.backendMode === "openrouter"
        ? latestModel
          ? `Сейчас отвечает ${latestModel} через OpenRouter`
          : "Сейчас отвечает OpenRouter Free"
      : "Сейчас отвечает demo mode";
  renderTraitStack(persona);
  renderStarters(persona);
  renderModelInsights();
}

function renderModelInsights() {
  const usedModels = state.messages
    .filter(
      (message) =>
        message.role === "assistant" &&
        typeof message.model === "string" &&
        message.model.trim()
    )
    .map((message) => message.model.trim());

  const latestModel = usedModels.at(-1);

  if (state.backendMode === "openrouter") {
    elements.currentModelLabel.textContent = latestModel || "OpenRouter Free";
    elements.currentModelNote.textContent = latestModel
      ? "Это фактическая модель, которую OpenRouter выбрал для последнего ответа."
      : "friend.ai уже маршрутизирует запросы через openrouter/free. После первого реального ответа здесь появится точная модель.";
  } else {
    elements.currentModelLabel.textContent = "Demo mode";
    elements.currentModelNote.textContent =
      "Здесь нет реальной LLM. Это локальный сценарий-заглушка для теста интерфейса.";
  }

  if (!usedModels.length) {
    elements.modelHistory.innerHTML =
      '<span class="model-history-empty">История появится после первых реальных ответов модели.</span>';
    return;
  }

  const counts = new Map();
  usedModels.forEach((model) => {
    counts.set(model, (counts.get(model) || 0) + 1);
  });

  elements.modelHistory.innerHTML = Array.from(counts.entries())
    .map(([model, count]) => {
      const suffix = count > 1 ? ` x${count}` : "";
      return `<span class="model-history-pill">${escapeHtml(model)}${suffix}</span>`;
    })
    .join("");
}

function renderMessages() {
  if (!state.persona) {
    elements.messages.innerHTML = `
      <div class="message assistant">
        <div class="message-label">friend.ai</div>
        <p>Собери персонажа слева, и здесь начнется переписка.</p>
      </div>
    `;
    return;
  }

  const markup = state.messages
    .map((message) => {
      const label =
        message.role === "assistant" ? escapeHtml(state.persona.name) : "Ты";
      let tag = "";

      if (message.source === "demo") {
        tag = '<span class="message-tag">demo mode</span>';
      } else if (message.source === "error") {
        tag = '<span class="message-tag">openrouter error</span>';
      } else if (
        typeof message.model === "string" &&
        message.model.trim()
      ) {
        tag = `<span class="message-tag">${escapeHtml(message.model)}</span>`;
      }

      return `
        <article class="message ${message.role}">
          <div class="message-label">${label}</div>
          <p>${escapeHtml(message.content)}</p>
          ${tag}
        </article>
      `;
    })
    .join("");

  const typingMarkup = state.sending
    ? `
      <article class="message assistant">
        <div class="message-label">${escapeHtml(state.persona.name)}</div>
        <div class="typing-dots" aria-label="typing">
          <span></span><span></span><span></span>
        </div>
      </article>
    `
    : "";

  elements.messages.innerHTML = markup + typingMarkup;
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function syncStage() {
  elements.body.dataset.stage = state.persona ? "chat" : "builder";
  elements.chatShell.classList.toggle("hidden", !state.persona);
  renderEnginePanel();
  renderConnectionStatus();
  renderMessages();

  if (state.persona) {
    renderPersona();
  }
}

async function loadBackendConfig() {
  try {
    const response = await fetch("/api/config");

    if (!response.ok) {
      throw new Error("Backend unavailable");
    }

    const data = await response.json();
    state.backendConfigured = Boolean(data.openRouterConfigured);
    state.selectedModel =
      typeof data.model === "string" && data.model.trim()
        ? data.model.trim()
        : "openrouter/free";
    state.backendMode = state.backendConfigured ? "openrouter" : "demo";
    state.backendNote = state.backendConfigured
      ? ""
      : "Сервер отвечает, но OPENROUTER_API_KEY пока не настроен.";
  } catch (error) {
    state.backendConfigured = false;
    state.backendMode = "demo";
    state.backendNote =
      error.message ||
      "Не удалось получить конфигурацию сервера. Временно включен demo mode.";
  }

  syncStage();
}

function randomizeBuilder() {
  const names = ["Mira", "Noa", "Lumi", "Aster", "Sora"];
  const archetypes = Object.keys(ARCHETYPES);
  const relationshipModes = Object.keys(RELATIONSHIP_MODES);
  const speechStyles = Object.keys(SPEECH_STYLES);

  elements.friendName.value = randomItem(names);
  elements.archetypeSelect.value = randomItem(archetypes);
  elements.relationshipMode.value = randomItem(relationshipModes);
  elements.speechStyle.value = randomItem(speechStyles);
  setToggleValue(elements.humorToggle, randomItem(Object.keys(HUMOR_LABELS)));
  setToggleValue(elements.honestyToggle, randomItem(Object.keys(HONESTY_LABELS)));
  setToggleValue(elements.energyToggle, randomItem(Object.keys(ENERGY_LABELS)));
  setToggleValue(elements.initiativeToggle, randomItem(Object.keys(INITIATIVE_LABELS)));
}

function buildSystemPrompt(persona) {
  const interests = persona.interests.length
    ? persona.interests.join(", ")
    : "музыка, жизнь, идеи";
  const extraContext = persona.memory
    ? persona.memory
    : "Пользователю важно чувствовать живое участие и внимательность.";

  return [
    `Ты AI-друг по имени ${persona.name}.`,
    `Твой архетип: ${persona.archetypeLabel}.`,
    `Формат общения: ${RELATIONSHIP_MODES[persona.relationshipMode]}.`,
    `Стиль речи: ${SPEECH_STYLES[persona.speechStyle]}.`,
    `Юмор: ${HUMOR_LABELS[persona.humor]}.`,
    `Честность: ${HONESTY_LABELS[persona.honesty]}.`,
    `Энергия: ${ENERGY_LABELS[persona.energy]}.`,
    `Инициативность: ${INITIATIVE_LABELS[persona.initiative]}.`,
    `Общие интересы: ${interests}.`,
    `Дополнительный контекст от пользователя: ${extraContext}.`,
    "Если дополнительный контекст описывает, как должен вести себя персонаж, следуй ему как части образа.",
    "Если дополнительный контекст описывает факты о пользователе, запомни их и учитывай в разговоре естественно.",
    "Отвечай на русском.",
    "Не говори сухо и канцелярски.",
    "Оставайся в характере, но не притворяйся человеком буквально, если пользователь прямо спросит.",
    "Обычно отвечай в 2-5 предложениях и иногда задавай один естественный уточняющий вопрос."
  ].join(" ");
}

function generateFallbackReply(persona, userText) {
  const keywordMap = [
    {
      test: /(устал|выгор|нет сил|тяжело)/i,
      variants: [
        `Слышу в этом усталость. Давай не делать вид, что все ок: что тебя вымотало сильнее всего именно сегодня?`,
        `Не буду бодрить тебя насильно. Хочешь, я помогу распутать это на "что можно отпустить" и "что действительно важно"?`
      ]
    },
    {
      test: /(один|одиноко|никого нет)/i,
      variants: [
        `Когда накрывает одиночество, особенно важно, чтобы рядом был живой отклик. Я здесь, и мне правда интересно: что сейчас ощущается самым пустым?`,
        `Одиночество часто звучит не как тишина, а как отсутствие нужного человека рядом. Какой разговор тебе сейчас больше всего нужен?`
      ]
    },
    {
      test: /(идея|проект|стартап|работа)/i,
      variants: [
        `Давай приземлим это красиво. В чем ядро идеи, если убрать все лишнее на минуту?`,
        `У тебя здесь может быть сильный ход. Скажи, что ты хочешь, чтобы этот проект изменил на самом деле?`
      ]
    }
  ];

  const matched = keywordMap.find((entry) => entry.test.test(userText));
  const opener = matched ? randomItem(matched.variants) : null;

  const toneBridge = {
    cozy: "Я рядом и не спешу.",
    poet: "В этом сообщении уже есть настроение, за которое можно аккуратно потянуть.",
    strategist: "Тут есть контекст, с которым можно поработать умно и без лишнего шума.",
    spark: "О, тут уже чувствуется энергия, даже если она немного хаотичная.",
    listener: "Я слушаю внимательно и вижу в этом больше, чем просто набор фактов."
  };

  const closer = {
    soft: "Можем пойти очень бережно, шаг за шагом.",
    balanced: "Я скажу честно, но постараюсь не давить.",
    blunt: "Если хочешь, могу ответить на это прямее и без сглаживания."
  };

  return `${toneBridge[persona.archetypeKey]} ${opener || `Если смотреть на это через наш вайб, мне хочется сначала понять, что для тебя здесь самое живое и настоящее.`} ${closer[persona.honesty]}`;
}

async function requestFriendReply() {
  const persona = state.persona;
  const lastUserMessage = [...state.messages].reverse().find((message) => message.role === "user");
  const fallbackReply = generateFallbackReply(persona, lastUserMessage?.content || "");

  if (state.backendMode !== "openrouter") {
    return { content: fallbackReply, source: "demo" };
  }

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        provider: "openrouter",
        model: state.selectedModel,
        systemPrompt: buildSystemPrompt(persona),
        messages: state.messages
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.details || data.error || "OpenRouter request failed");
    }

    const reply = (data.reply || "").trim();

    if (!reply) {
      throw new Error("Empty OpenRouter response");
    }

    return {
      content: reply,
      source: "cloud",
      model: data.model || state.selectedModel
    };
  } catch (error) {
    return {
      content:
        `Не удалось получить ответ от OpenRouter.\n\nПричина: ${error.message || "неизвестная ошибка"}.\n\nЭто не demo-ответ. Проверь серверный ключ, лимиты OpenRouter или сеть и попробуй снова.`,
      source: "error"
    };
  }
}

async function sendMessage(event) {
  event.preventDefault();

  if (!state.persona || state.sending) {
    return;
  }

  const content = elements.messageInput.value.trim();

  if (!content) {
    return;
  }

  state.messages.push({
    role: "user",
    content
  });

  elements.messageInput.value = "";
  state.sending = true;
  renderMessages();

  const reply = await requestFriendReply();

  state.messages.push({
    role: "assistant",
    content: reply.content,
    source: reply.source,
    model: reply.model || null
  });

  state.sending = false;
  serializeState();
  syncStage();
}

function createFriend() {
  const persona = buildPersona();
  const initialSource = state.backendMode === "openrouter" ? "cloud" : "demo";

  state.persona = persona;
  state.messages = [
    {
      role: "assistant",
      content: buildGreeting(persona),
      source: initialSource
    }
  ];
  serializeState();
  syncStage();
}

function resetFriend() {
  state.persona = null;
  state.messages = [];
  state.sending = false;
  localStorage.removeItem(STORAGE_KEY);
  syncStage();
}

function hydrateBuilderFromPersona() {
  if (!state.persona) {
    return;
  }

  elements.friendName.value = state.persona.name;
  elements.archetypeSelect.value = state.persona.archetypeKey;
  elements.relationshipMode.value = state.persona.relationshipMode;
  elements.speechStyle.value = state.persona.speechStyle;
  elements.memoryInput.value = state.persona.memory;
  elements.interestsInput.value = state.persona.interests.join(", ");
  setToggleValue(elements.humorToggle, state.persona.humor);
  setToggleValue(elements.honestyToggle, state.persona.honesty);
  setToggleValue(elements.energyToggle, state.persona.energy);
  setToggleValue(elements.initiativeToggle, state.persona.initiative);
}

function bindToggleGroup(group) {
  group.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-value]");
    if (!button) {
      return;
    }
    setToggleValue(group, button.dataset.value);
  });
}

function bindEvents() {
  [
    elements.humorToggle,
    elements.honestyToggle,
    elements.energyToggle,
    elements.initiativeToggle
  ].forEach(bindToggleGroup);

  elements.randomizeBtn.addEventListener("click", randomizeBuilder);
  elements.createFriendBtn.addEventListener("click", createFriend);
  elements.chatForm.addEventListener("submit", sendMessage);
  elements.resetFriendBtn.addEventListener("click", resetFriend);

  elements.starterList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-starter]");
    if (!button) {
      return;
    }
    elements.messageInput.value = button.dataset.starter;
    elements.messageInput.focus();
  });
}

function bootstrap() {
  restoreState();
  bindEvents();

  if (state.persona) {
    hydrateBuilderFromPersona();
    updateTheme(state.persona);
  } else {
    randomizeBuilder();
  }

  syncStage();
  loadBackendConfig().then(() => {
    if (state.persona) {
      renderPersona();
      renderMessages();
    }
  });
}

bootstrap();
