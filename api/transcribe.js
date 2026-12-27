/**
 * Endpoint de transcription, écrit en standard web (Request / Response) pour
 * fonctionner aussi bien sur le Worker Cloudflare que dans le serveur de dev Vite.
 *
 * Moteur configurable par variables d'environnement :
 *   TRANSCRIPTION_API_KEY / OPENAI_API_KEY   clé serveur (jamais exposée au navigateur)
 *   TRANSCRIPTION_API_URL                    endpoint dédié compatible multipart
 *   TRANSCRIPTION_MODEL                      modèle (gpt-transcribe par défaut)
 *
 * Sans clé serveur, l'utilisateur peut fournir sa propre clé OpenAI via l'en-tête
 * `x-openai-key` : elle n'est utilisée que pour la requête en cours et n'est jamais stockée.
 */

const OPENAI_TRANSCRIPTIONS_URL = 'https://api.openai.com/v1/audio/transcriptions';
const OPENAI_MODELS_URL = 'https://api.openai.com/v1/models';
const MAX_UPLOAD_BYTES = 24 * 1024 * 1024;
const MAX_CHUNK_SECONDS = 300;

/**
 * @typedef {Record<string, string | undefined>} ApiEnv
 * @typedef {'server' | 'client' | 'none'} KeySource
 * @typedef {{ engine: 'openai' | 'custom' | 'demo', url: string | null, key: string, model: string | null, keySource: KeySource }} EngineConfig
 */

/** @param {ApiEnv} [env] @param {string} [clientKey] @returns {EngineConfig} */
export function resolveEngine(env = {}, clientKey = '') {
  const read = (key) => (typeof env[key] === 'string' ? env[key].trim() : '');
  const serverKey = read('TRANSCRIPTION_API_KEY') || read('OPENAI_API_KEY');
  const customUrl = read('TRANSCRIPTION_API_URL');
  const model = read('TRANSCRIPTION_MODEL');
  const userKey = clientKey.trim();

  if (customUrl) {
    return {
      engine: 'custom',
      url: customUrl,
      key: serverKey,
      model: model || null,
      keySource: serverKey ? 'server' : 'none',
    };
  }
  if (userKey) {
    return {
      engine: 'openai',
      url: OPENAI_TRANSCRIPTIONS_URL,
      key: userKey,
      model: model || 'gpt-transcribe',
      keySource: 'client',
    };
  }
  if (serverKey) {
    return {
      engine: 'openai',
      url: OPENAI_TRANSCRIPTIONS_URL,
      key: serverKey,
      model: model || 'gpt-transcribe',
      keySource: 'server',
    };
  }
  return { engine: 'demo', url: null, key: '', model: null, keySource: 'none' };
}

/** @param {unknown} body @param {number} [status] */
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

/** @param {number} status @param {string} message @param {string} [code] */
function jsonError(status, message, code) {
  return json(code ? { error: message, code } : { error: message }, status);
}

/** @param {Request} request */
function isSameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** @param {Request} request @param {ApiEnv} [env] */
export async function handleApiRequest(request, env = {}) {
  const { pathname } = new URL(request.url);

  if (pathname === '/api/status') {
    const config = resolveEngine(env);
    return json({
      engine: config.engine,
      model: config.model,
      maxChunkSeconds: MAX_CHUNK_SECONDS,
    });
  }

  if (pathname === '/api/transcribe') {
    if (request.method !== 'POST') {
      return jsonError(405, 'Méthode non autorisée.');
    }
    return handleTranscribe(request, env);
  }

  if (pathname === '/api/verify-key') {
    if (request.method !== 'POST') {
      return jsonError(405, 'Méthode non autorisée.');
    }
    return handleVerifyKey(request);
  }

  return jsonError(404, 'Ressource introuvable.');
}

/** Vérifie qu'une clé OpenAI fournie par l'utilisateur est acceptée par l'API. */
/** @param {Request} request */
async function handleVerifyKey(request) {
  if (!isSameOrigin(request)) {
    return jsonError(403, "Cette requête n'est pas autorisée.");
  }

  const key = (request.headers.get('x-openai-key') || '').trim();
  if (!key || !/^[\x21-\x7e]{8,512}$/.test(key)) {
    return json({ valid: false, error: 'La clé saisie est invalide.' });
  }

  /** @type {Response} */
  let response;
  try {
    response = await fetch(OPENAI_MODELS_URL, {
      method: 'GET',
      headers: { authorization: `Bearer ${key}` },
    });
  } catch {
    return jsonError(502, 'Le service OpenAI est injoignable. Vérifiez votre connexion.');
  }

  if (response.ok) {
    return json({ valid: true });
  }
  if (response.status === 401 || response.status === 403) {
    return json({ valid: false, error: 'La clé OpenAI a été refusée.' });
  }
  if (response.status === 429) {
    return json({
      valid: false,
      error: 'Le quota de cette clé OpenAI est atteint. Réessayez plus tard.',
    });
  }
  if (response.status >= 500) {
    return jsonError(503, 'Le service OpenAI est momentanément indisponible.');
  }
  return json({ valid: false, error: "La clé OpenAI n'a pas pu être vérifiée." });
}

/** @param {Request} request @param {ApiEnv} env */
async function handleTranscribe(request, env) {
  if (!isSameOrigin(request)) {
    return jsonError(403, "Cette requête n'est pas autorisée.");
  }

  const clientKey = (request.headers.get('x-openai-key') || '').trim();
  if (clientKey && !/^[\x21-\x7e]{8,512}$/.test(clientKey)) {
    return jsonError(400, 'La clé OpenAI fournie est invalide.', 'invalid_key');
  }

  const config = resolveEngine(env, clientKey);
  if (config.engine === 'demo') {
    return jsonError(
      503,
      "Aucun moteur de transcription n'est configuré sur ce serveur. Renseignez votre clé OpenAI dans l'application.",
      'not_configured',
    );
  }

  const contentType = request.headers.get('content-type') || '';
  if (!contentType.includes('multipart/form-data')) {
    return jsonError(415, "Le fichier audio n'a pas été reçu correctement.");
  }

  /** @type {FormData} */
  let form;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Le fichier audio n'a pas pu être lu.");
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return jsonError(400, "Aucun fichier audio n'a été reçu.");
  }
  if (file.size === 0) {
    return jsonError(400, 'Le segment audio est vide.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return jsonError(413, 'Le segment audio dépasse la taille maximale autorisée.');
  }

  const rawLanguage = String(form.get('language') || 'auto').trim();
  const language = /^[a-z]{2,3}$/i.test(rawLanguage) ? rawLanguage.toLowerCase() : '';

  const upstream = new FormData();
  if (config.model) upstream.append('model', config.model);
  upstream.append('file', file, file.name || 'segment.wav');
  if (language && language !== 'auto') upstream.append('language', language);
  // Les modèles récents renvoient déjà du JSON : on ne force le format que pour
  // un endpoint dédié, qui peut l'exiger explicitement.
  if (config.engine === 'custom') upstream.append('response_format', 'json');

  /** @type {Response} */
  let response;
  try {
    response = await fetch(config.url, {
      method: 'POST',
      headers: config.key ? { authorization: `Bearer ${config.key}` } : {},
      body: upstream,
    });
  } catch {
    return jsonError(502, 'Le service de transcription est injoignable.');
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    return upstreamError(response.status, detail, config.keySource === 'client');
  }

  const payloadType = response.headers.get('content-type') || '';
  /** @type {string} */
  let text = '';
  if (payloadType.includes('application/json')) {
    /** @type {any} */
    let data = {};
    try {
      data = await response.json();
    } catch {
      return jsonError(502, "Le service de transcription a renvoyé une réponse illisible.");
    }
    text = typeof data?.text === 'string' ? data.text : typeof data?.transcription === 'string' ? data.transcription : '';
  } else {
    text = await response.text();
  }

  return json({ text: text.trim(), model: config.model });
}

/** @param {number} status @param {string} [detail] @param {boolean} [usedClientKey] */
function upstreamError(status, detail = '', usedClientKey = false) {
  if (status === 401 || status === 403) {
    return jsonError(
      502,
      usedClientKey
        ? 'Votre clé OpenAI a été refusée. Vérifiez la clé saisie dans l’application.'
        : 'La clé de transcription a été refusée. Vérifiez la variable TRANSCRIPTION_API_KEY sur le serveur.',
      'upstream_auth',
    );
  }
  if (status === 413) {
    return jsonError(413, 'Le segment audio est trop volumineux pour le service de transcription.');
  }
  if (status === 400 || status === 422) {
    const hint = /model/i.test(detail)
      ? 'Vérifiez le nom du modèle dans TRANSCRIPTION_MODEL.'
      : 'Le segment a peut-être un format non pris en charge.';
    return jsonError(502, `Le service de transcription a refusé ce segment. ${hint}`);
  }
  if (status === 429) {
    return jsonError(
      429,
      'Le quota du service de transcription est atteint. Réessayez dans quelques instants.',
    );
  }
  if (status === 402) {
    return jsonError(
      402,
      usedClientKey
        ? 'Le crédit de votre compte OpenAI est épuisé. Vérifiez votre facturation OpenAI.'
        : 'Le quota du service de transcription est atteint. Réessayez dans quelques instants.',
    );
  }
  if (status >= 500) {
    return jsonError(503, 'Le service de transcription est momentanément indisponible.');
  }
  return jsonError(502, "Le service de transcription n'a pas pu traiter ce segment.");
}
