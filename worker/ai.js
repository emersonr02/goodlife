// Cloudflare Worker (free plan): the bridge between Avida and the Gemini API, and the game stats
// (Steam and League of Legends), so their keys never reach the app.
// The Gemini key lives only here, as a secret (never in the app, never in the repository).
// Every request must carry the Firebase ID token of an allowed account; anything else is refused.
//
//   POST /ai  { kind: "parse" | "photo" | "ask", text?, image?: { mime, data(base64) }, context? }
//   -> { ok: true, result } with JSON shaped by `kind`
//
// Secrets and variables (wrangler secret put / dashboard):
//   GEMINI_API_KEY  the key from Google AI Studio (project with the Cloud credits)
//   ALLOWED_UIDS    comma-separated Firebase user ids allowed to use it (yours)
//   MODEL           optional, tried before the list below
//   APP_ORIGINS     optional, comma-separated origins for CORS (default: the app's sites)
const PROJECT = "goodlife-49327";
const VERSION = "2026-12-22a";
// Tried in order until one answers: the MODEL variable first, then aliases that Google keeps
// pointing at a current model (so a retired model name never breaks the app).
const MODELS = ["gemini-3.1-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.5-flash"];
const JWKS = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const ORIGINS = ["https://goodlife-49327.web.app", "https://emersonr02.github.io", "https://localhost", "capacitor://localhost", "http://localhost:5173"];
const MAX_IMAGE = 4_500_000; // base64 chars, ~3.3 MB

const b64url = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), c => c.charCodeAt(0));

let keysCache = { at: 0, keys: [] };
async function googleKeys() {
  if (Date.now() - keysCache.at < 3600_000 && keysCache.keys.length) return keysCache.keys;
  const r = await fetch(JWKS);
  const j = await r.json();
  keysCache = { at: Date.now(), keys: j.keys || [] };
  return keysCache.keys;
}

/** Verifies a Firebase ID token (RS256, issuer and audience of this project, not expired). */
async function verifyIdToken(token) {
  const [h, p, s] = String(token || "").split(".");
  if (!h || !p || !s) throw new Error("token");
  const header = JSON.parse(new TextDecoder().decode(b64url(h)));
  const payload = JSON.parse(new TextDecoder().decode(b64url(p)));
  const jwk = (await googleKeys()).find(k => k.kid === header.kid);
  if (!jwk || header.alg !== "RS256") throw new Error("key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(s), new TextEncoder().encode(h + "." + p));
  const now = Math.floor(Date.now() / 1000);
  if (!ok || payload.aud !== PROJECT || payload.iss !== "https://securetoken.google.com/" + PROJECT || payload.exp < now || !payload.sub) throw new Error("invalid");
  return payload.sub;
}

const FOOD_ITEM = { type: "object", properties: { name: { type: "string" }, grams: { type: "number" }, kcal: { type: "number" }, protein: { type: "number" }, carbs: { type: "number" }, fat: { type: "number" } }, required: ["name", "grams", "kcal", "protein", "carbs", "fat"] };
const SCHEMAS = {
  parse: {
    type: "object",
    properties: {
      food: { type: "array", items: FOOD_ITEM },
      meal: { type: "string", enum: ["breakfast", "lunch", "snack", "dinner", "extra", "none"] },
      expenses: { type: "array", items: { type: "object", properties: { amount: { type: "number" }, category: { type: "string" }, note: { type: "string" } }, required: ["amount", "category", "note"] } },
      sets: { type: "array", items: { type: "object", properties: { exercise: { type: "string" }, sets: { type: "number" }, reps: { type: "number" }, kg: { type: "number" } }, required: ["exercise", "sets", "reps", "kg"] } },
      events: { type: "array", items: { type: "object", properties: { title: { type: "string" }, date: { type: "string" }, start: { type: "string" }, end: { type: "string" } }, required: ["title", "date", "start", "end"] } },
      activities: { type: "array", items: { type: "object", properties: { what: { type: "string", enum: ["treino", "outro"] }, title: { type: "string" }, date: { type: "string" }, start: { type: "string" }, end: { type: "string" } }, required: ["what", "title", "date", "start", "end"] } },
      routine: { type: "array", items: { type: "object", properties: {
        action: { type: "string", enum: ["move_gym", "skip_gym", "move_work", "gym_days"] },
        from: { type: "string" }, to: { type: "string" },
        start: { type: "string" }, end: { type: "string" },
        relative: { type: "string", enum: ["none", "after_work", "before_work"] },
        days: { type: "array", items: { type: "number" } }
      }, required: ["action", "from", "to", "start", "end", "relative", "days"] } }
    },
    required: ["food", "meal", "expenses", "sets", "events", "activities", "routine"]
  },
  photo: {
    type: "object",
    properties: {
      kind: { type: "string", enum: ["meal", "receipt", "other"] },
      food: { type: "array", items: FOOD_ITEM },
      expenses: { type: "array", items: { type: "object", properties: { amount: { type: "number" }, category: { type: "string" }, note: { type: "string" } }, required: ["amount", "category", "note"] } },
      store: { type: "string" }
    },
    required: ["kind", "food", "expenses", "store"]
  },
  ask: { type: "object", properties: { answer: { type: "string" } }, required: ["answer"] },
  label: {
    type: "object",
    properties: {
      found: { type: "boolean" }, name: { type: "string" }, servingGrams: { type: "number" },
      kcal: { type: "number" }, protein: { type: "number" }, carbs: { type: "number" }, fat: { type: "number" }
    },
    required: ["found", "name", "servingGrams", "kcal", "protein", "carbs", "fat"]
  },
  coach: {
    type: "object",
    properties: {
      headline: { type: "string" },
      good: { type: "array", items: { type: "string" } },
      watch: { type: "array", items: { type: "string" } },
      next: { type: "array", items: { type: "string" } }
    },
    required: ["headline", "good", "watch", "next"]
  }
};

const COACH = {
  nutri: "Você é o nutri do app Avida: analisa só alimentação (kcal contra a meta, proteína, carboidratos, gordura, água, regularidade dos registros) e a relação com o peso.",
  personal: "Você é o personal do app Avida: analisa só treino e movimento (frequência, volume, evolução de cargas por exercício, passos, descanso) e a relação com o sono."
};

function prompt(body) {
  const cats = Array.isArray(body.categories) ? body.categories.join(", ") : "";
  if (body.kind === "parse") return [
    "Você lê uma frase em português (do Brasil ou de Portugal) sobre o dia de alguém e devolve só o que ela diz, em JSON.",
    "Comida: cada alimento com gramas estimadas pela porção caseira portuguesa (1 pão = 50 g, 1 ovo = 55 g, 1 prato de arroz = 180 g) e valores totais dessa quantidade.",
    "Gastos: valor em euros e uma categoria desta lista: " + cats + ". Treino: exercício, séries, repetições e kg.",
    "Refeição: a indicada ou deduzida (café da manhã = breakfast, almoço = lunch, lanche = snack, jantar = dinner), senão none.",
    "Hoje é " + String(body.today || "") + " (" + String(body.weekday || "") + "). Datas sempre em AAAA-MM-DD e horas em HH:MM (24 h).",
    "Compromissos futuros ou marcados (jantar, consulta, reunião) vão em events, com data, início e fim (sem fim dito: início + 1 h).",
    "Coisas que a pessoa já fez com hora (treinei às 7:30, corri das 18 às 19) vão em activities; what = treino para treino, ginásio, corrida ou esporte, senão outro. Sem fim dito: end vazio.",
    "Pedidos para MUDAR a rotina (passe, mude, não vou, semana que vem treino às 7) vão em routine, nunca em events nem activities:",
    "- move_gym: o treino muda de hora. Hora dita: start (e end se dito), relative = none. 'depois do trabalho' sem hora: relative = after_work e start vazio. 'antes do trabalho' sem hora: relative = before_work e start vazio. Com hora e 'antes do trabalho': start = a hora.",
    "- skip_gym: não treina nesses dias. - move_work: o trabalho começa (start) ou acaba (end) a outra hora; o que não for dito fica vazio.",
    "- gym_days: no período, só treina em certos dias da semana: days com 0 = domingo, 1 = segunda ... 6 = sábado. Nas outras ações days = [].",
    "from e to são o primeiro e o último dia: um só dia tem from = to. Sem dia dito: hoje. 'amanhã' = o dia seguinte. 'esta semana' = de hoje até domingo. 'semana que vem' = de segunda a sexta da próxima semana (até domingo se falar do fim de semana). 'sexta' = a próxima sexta.",
    "Exemplos: 'passe o treino para depois do trabalho' = move_gym, from e to hoje, relative after_work. 'amanhã não treino' = skip_gym, from e to amanhã. 'semana que vem treinarei às 7h, antes de ir trabalhar' = move_gym, segunda a sexta da próxima semana, start 07:00, relative none.",
    "Não invente o que a frase não diz; listas vazias quando não houver.",
    "Frase: " + String(body.text || "").slice(0, 600)
  ].join("\n");
  if (body.kind === "photo") return [
    "Você vê uma foto. Se for um prato de comida: lista os alimentos visíveis com gramas estimadas e os valores dessa quantidade (kind = meal).",
    "Se for um recibo de compras: lista as linhas agrupadas por categoria desta lista: " + cats + ", com o total de cada uma, e a loja (kind = receipt).",
    "Senão kind = other. Português do Brasil. Estimativas prudentes."
  ].join("\n");
  if (body.kind === "label") return [
    "Você vê a foto de uma tabela nutricional (rótulo). Leia os valores POR 100 g ou 100 ml: kcal, proteína, carboidratos (sem fibras) e gordura, em gramas.",
    "Se a tabela só tiver valores por porção, converta para 100 g usando o tamanho da porção. servingGrams = tamanho da porção indicado (0 se não houver). name = nome do produto se aparecer, senão vazio.",
    "Copie os números da tabela; não estime. Se não for uma tabela nutricional legível: found = false e números 0."
  ].join("\n");
  if (body.kind === "coach") return [
    COACH[body.role === "personal" ? "personal" : "nutri"],
    "Escreva em português do Brasil, tom neutro e informativo, sem exclamações nem elogios vazios. Use só os números dados; não calcule valores novos nem invente dados.",
    "headline: uma frase que resume o período (" + (body.period === "month" ? "o mês" : "a semana") + "). good: até 3 pontos que foram bem, com o número. watch: até 3 pontos de atenção, com o número. next: 1 ou 2 ações concretas e pequenas para " + (body.period === "month" ? "o próximo mês" : "a próxima semana") + ". Dias incompletos de comida já estão fora das médias.",
    "Não dê diagnóstico, dieta fechada, medicação nem nada sobre doenças. Se houver poucos dados, diga isso no headline e deixe as listas curtas.",
    "Dados (" + (body.period === "month" ? "mês, comparado com o mês anterior" : "semana, comparada com a anterior") + ", JSON): " + JSON.stringify(body.context || {}).slice(0, 30000)
  ].join("\n");
  return [
    "Você é o assistente do app Avida. Responda em português do Brasil, em tom neutro e informativo, curto e direto (até 6 frases), só com base nos dados dados abaixo.",
    "Se os dados não bastarem para responder, diga o que falta. Não dê conselhos médicos nem financeiros definitivos.",
    "Dados (JSON): " + JSON.stringify(body.context || {}).slice(0, 60000),
    "Pergunta: " + String(body.text || "").slice(0, 600)
  ].join("\n");
}

/* ---------- games: Steam playtime and League of Legends matches ---------- */
// Secrets: STEAM_API_KEY, STEAM_ID; RIOT_API_KEY, RIOT_ID ("Name#TAG"), RIOT_REGION (europe, americas, asia, sea)
async function steam(env) {
  if (!env.STEAM_API_KEY || !env.STEAM_ID) return { configured: false };
  const u = "https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?include_appinfo=1&include_played_free_games=1&format=json&key=" + encodeURIComponent(env.STEAM_API_KEY) + "&steamid=" + encodeURIComponent(env.STEAM_ID);
  const r = await fetch(u);
  if (!r.ok) return { configured: true, error: r.status === 403 || r.status === 401 ? "steam-key" : "steam-" + r.status };
  const j = await r.json();
  const games = ((j.response && j.response.games) || []).filter(g => g.playtime_forever > 0)
    .map(g => ({ appid: g.appid, name: g.name, forever: g.playtime_forever, twoWeeks: g.playtime_2weeks || 0 }));
  if (!games.length && !(j.response && j.response.game_count)) return { configured: true, error: "steam-private", games: [] };
  return { configured: true, games };
}

async function lol(env, body) {
  if (!env.RIOT_API_KEY || !env.RIOT_ID) return { configured: false };
  const region = env.RIOT_REGION || "europe";
  const H = { "X-Riot-Token": env.RIOT_API_KEY };
  const [name, tag] = String(env.RIOT_ID).split("#");
  const acc = await fetch("https://" + region + ".api.riotgames.com/riot/account/v1/accounts/by-riot-id/" + encodeURIComponent(name) + "/" + encodeURIComponent(tag || ""), { headers: H });
  if (!acc.ok) return { configured: true, error: acc.status === 401 || acc.status === 403 ? "riot-key" : acc.status === 404 ? "riot-id" : "riot-" + acc.status };
  const { puuid } = await acc.json();
  const since = Math.max(0, Math.floor(Number(body.since) || 0));
  const ids = await fetch("https://" + region + ".api.riotgames.com/lol/match/v5/matches/by-puuid/" + puuid + "/ids?count=50" + (since ? "&startTime=" + since : ""), { headers: H });
  if (!ids.ok) return { configured: true, error: ids.status === 429 ? "riot-limit" : "riot-" + ids.status };
  const known = new Set(Array.isArray(body.known) ? body.known : []);
  const todo = (await ids.json()).filter(id => !known.has(id)).slice(0, 15);
  const matches = [];
  for (const id of todo) {
    const m = await fetch("https://" + region + ".api.riotgames.com/lol/match/v5/matches/" + id, { headers: H });
    if (m.status === 429) break;
    if (!m.ok) continue;
    const x = await m.json();
    const info = x.info || {}, me = (info.participants || []).find(p => p.puuid === puuid) || {};
    matches.push({ id, start: info.gameStartTimestamp || info.gameCreation, seconds: info.gameDuration || 0, queue: info.queueId, mode: info.gameMode, champion: me.championName || "", win: !!me.win, kills: me.kills || 0, deaths: me.deaths || 0, assists: me.assists || 0 });
  }
  return { configured: true, matches, more: todo.length > matches.length };
}

async function games(env, body) {
  const out = {};
  try { out.steam = await steam(env) } catch (_) { out.steam = { configured: true, error: "steam-offline" } }
  try { out.lol = await lol(env, body || {}) } catch (_) { out.lol = { configured: true, error: "riot-offline" } }
  return out;
}

function cors(origin, env) {
  const allowed = (env.APP_ORIGINS ? env.APP_ORIGINS.split(",") : ORIGINS).map(s => s.trim());
  const ok = origin && allowed.includes(origin);
  return { "Access-Control-Allow-Origin": ok ? origin : allowed[0], "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
}
const json = (data, status, headers) => new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });

export default {
  async fetch(request, env) {
    const headers = cors(request.headers.get("Origin"), env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/version") return json({ ok: true, version: VERSION, key: !!env.GEMINI_API_KEY, uids: String(env.ALLOWED_UIDS || "").split(",").filter(Boolean).length, steam: !!(env.STEAM_API_KEY && env.STEAM_ID), lol: !!(env.RIOT_API_KEY && env.RIOT_ID) }, 200, headers);
    if (request.method !== "POST" || (url.pathname !== "/ai" && url.pathname !== "/games")) return json({ ok: false, error: "not-found" }, 404, headers);
    let uid;
    try { uid = await verifyIdToken((request.headers.get("Authorization") || "").replace(/^Bearer /, "")) } catch (_) { return json({ ok: false, error: "auth" }, 401, headers) }
    const allowed = String(env.ALLOWED_UIDS || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(uid)) return json({ ok: false, error: "not-allowed", uid }, 403, headers);
    let body;
    try { body = await request.json() } catch (_) { return json({ ok: false, error: "bad-request" }, 400, headers) }
    if (url.pathname === "/games") return json({ ok: true, ...(await games(env, body)) }, 200, headers);
    if (!SCHEMAS[body.kind]) return json({ ok: false, error: "bad-request" }, 400, headers);
    const parts = [{ text: prompt(body) }];
    if (body.kind === "photo" || body.kind === "label") {
      const img = body.image || {};
      if (!/^image\/(jpeg|png|webp)$/.test(img.mime || "") || !img.data || img.data.length > MAX_IMAGE) return json({ ok: false, error: "image" }, 400, headers);
      parts.push({ inline_data: { mime_type: img.mime, data: img.data } });
    }
    const models = [...new Set([env.MODEL, ...MODELS].filter(Boolean))];
    let r, last = { status: 0, message: "" }, used = "";
    const payload = JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMAS[body.kind], temperature: 0.2, maxOutputTokens: 4096 } });
    const ask = model => fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY || "" }, body: payload
    });
    const wait = ms => new Promise(res => setTimeout(res, ms));
    for (const model of models) {
      r = await ask(model);
      // overloaded (503) or a server error: one more try on the same model after a short pause
      if (r.status === 503 || r.status === 500) { await wait(1200); r = await ask(model) }
      if (r.ok) { used = model; break }
      const err = await r.json().catch(() => ({}));
      last = { status: r.status, message: String((err.error && err.error.message) || "").slice(0, 200) };
      // Next model when this one is missing, overloaded or out of its own daily quota (the free
      // quotas are per model); a key problem stops here.
      const next = r.status === 404 || r.status === 429 || r.status >= 500 || (r.status === 400 && /model/i.test(last.message));
      if (!next) break;
    }
    if (!used) {
      const code = !env.GEMINI_API_KEY ? "no-key" : last.status === 429 ? "quota" : last.status === 503 ? "busy" : last.status === 400 && /api key/i.test(last.message) ? "bad-key" : last.status === 403 ? "key-denied" : "gemini";
      return json({ ok: false, error: code, status: last.status, detail: last.message }, 502, headers);
    }
    const out = await r.json();
    const text = out && out.candidates && out.candidates[0] && out.candidates[0].content && out.candidates[0].content.parts && out.candidates[0].content.parts.map(p => p.text || "").join("");
    try {
      const result = JSON.parse(text || "{}");
      if (result.meal === "none") result.meal = ""; // the app picks the meal by the hour
      return json({ ok: true, result, model: used }, 200, headers);
    } catch (_) {
      const why = out && out.candidates && out.candidates[0] && out.candidates[0].finishReason;
      return json({ ok: false, error: "format", status: 200, detail: "resposta incompleta do modelo " + used + (why ? " (" + why + ")" : "") + ": " + String(text || "").slice(0, 120) }, 502, headers);
    }
  }
};
