/**
 * Endpoint de transcription, écrit en standard web (Request / Response) pour
 * fonctionner aussi bien sur le Worker Cloudflare que dans le serveur de dev Vite.
 *
 * Moteur configurable par variables d'environnement :
 *   TRANSCRIPTION_API_KEY / OPENAI_API_KEY   clé serveur (jamais exposée au navigateur)
 *   TRANSCRIPTION_API_URL                    endpoint dédié compatible multipart
 *   TRANSCRIPTION_MODEL                      modèle (gpt-transcribe par défaut)
 */

const OPENAI_TRANSCRIPTIONS_URL = 'https://api.openai.com/v1/audio/transcriptions';
const MAX_UPLOAD_BYTES = 24 * 1024 * 1024;
const MAX_CHUNK_SECONDS = 300;

/**
 * @typedef {Record<string, string | undefined>} ApiEnv
 * @typedef {{ engine: 'openai' | 'custom' | 'demo', url: string | null, key: string, model: string | null }} EngineConfig
 */

/** @param {ApiEnv} [env] @returns {EngineConfig} */
export function resolveEngine(env = {}) {
  const read = (key) => (typeof env[key] === 'string' ? env[key].trim() : '');
  const key = read('TRANSCRIPTION_API_KEY') || read('OPENAI_API_KEY');
  const customUrl = read('TRANSCRIPTION_API_URL');
  const model = read('TRANSCRIPTION_MODEL');

  if (customUrl) {
    return { engine: 'custom', url: customUrl, key, model: model || null };
  }
  if (key) {
    return { engine: 'openai', url: OPENAI_TRANSCRIPTIONS_URL, key, model: model || 'gpt-transcribe' };
  }
  return { engine: 'demo', url: null, key: '', model: null };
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

  return jsonError(404, 'Ressource introuvable.');
}

/** @param {Request} request @param {ApiEnv} env */
async function handleTranscribe(request, env) {
  if (!isSameOrigin(request)) {
    return jsonError(403, "Cette requête n'est pas autorisée.");
  }

  const config = resolveEngine(env);
  if (config.engine === 'demo') {
    return jsonError(
      503,
      "Aucun moteur de transcription n'est configuré sur ce serveur.",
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
    return upstreamError(response.status, detail);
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

/** @param {number} status @param {string} [detail] */
function upstreamError(status, detail = '') {
  if (status === 401 || status === 403) {
    return jsonError(
      502,
      "La clé de transcription a été refusée. Vérifiez la variable TRANSCRIPTION_API_KEY sur le serveur.",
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
  if (status >= 500) {
    return jsonError(503, 'Le service de transcription est momentanément indisponible.');
  }
  return jsonError(502, "Le service de transcription n'a pas pu traiter ce segment.");
}
