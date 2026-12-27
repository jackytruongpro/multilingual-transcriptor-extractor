import type { LanguageCode } from './languages';
import { PipelineError } from './errors';

export type Engine = 'openai' | 'custom' | 'demo';

export type ServerStatus = {
  engine: Engine;
  model: string | null;
  maxChunkSeconds: number;
};

export async function fetchStatus(signal?: AbortSignal): Promise<ServerStatus> {
  const response = await fetch('/api/status', { signal, headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error('Statut du moteur indisponible.');
  const data = (await response.json()) as Partial<ServerStatus>;
  return {
    engine: data.engine ?? 'demo',
    model: data.model ?? null,
    maxChunkSeconds: data.maxChunkSeconds ?? 300,
  };
}

const OPENAI_MODELS_URL = 'https://api.openai.com/v1/models';
const OPENAI_TRANSCRIPTIONS_URL = 'https://api.openai.com/v1/audio/transcriptions';
const DEFAULT_MODEL = 'gpt-transcribe';

export type VerifyKeyResult = { valid: boolean; error?: string };

/** Vérifie directement auprès d'OpenAI qu'une clé fournie par l'utilisateur est acceptée. */
export async function verifyApiKey(apiKey: string, signal?: AbortSignal): Promise<VerifyKeyResult> {
  let response: Response;
  try {
    response = await fetch(OPENAI_MODELS_URL, {
      method: 'GET',
      signal,
      headers: { authorization: `Bearer ${apiKey}` },
    });
  } catch {
    throw new Error('Le service OpenAI est injoignable. Vérifiez votre connexion.');
  }
  if (response.ok) return { valid: true };
  if (response.status === 401 || response.status === 403) {
    return { valid: false, error: 'La clé OpenAI a été refusée.' };
  }
  if (response.status === 429) {
    return {
      valid: false,
      error: 'Le quota de cette clé OpenAI est atteint. Réessayez plus tard.',
    };
  }
  return { valid: false, error: "La clé OpenAI n'a pas pu être vérifiée." };
}

/** Traduit une erreur renvoyée directement par l'API OpenAI. */
function directError(status: number, payload: unknown): string {
  const raw = payload as { error?: { code?: string; message?: string } | string } | null;
  const upstream = raw && typeof raw.error === 'object' && raw.error ? raw.error : null;
  const detail = upstream?.message ?? '';
  const code = upstream?.code ?? '';

  if (status === 401 || status === 403) {
    return 'Votre clé OpenAI a été refusée. Vérifiez la clé saisie dans l’application.';
  }
  if (status === 402 || code === 'insufficient_quota') {
    return 'Le crédit de votre compte OpenAI est épuisé. Vérifiez votre facturation OpenAI.';
  }
  if (status === 429) {
    return 'Le quota de votre clé OpenAI est atteint. Réessayez dans quelques instants.';
  }
  if (status === 413) {
    return 'Le segment audio est trop volumineux pour le service de transcription.';
  }
  if (status === 400 || status === 422) {
    const hint = /model/i.test(detail) ? ' Vérifiez le modèle de transcription.' : '';
    return `Le service de transcription a refusé ce segment.${hint}`;
  }
  if (status >= 500) {
    return 'Le service de transcription est momentanément indisponible.';
  }
  return 'Le service de transcription n’a pas pu traiter ce segment.';
}

type TranscribeChunkOptions = {
  blob: Blob;
  filename: string;
  language: LanguageCode;
  signal: AbortSignal;
  apiKey?: string;
  model?: string;
  onUploadProgress?: (fraction: number) => void;
};

/** Envoie un segment au serveur ; XHR permet de suivre la progression de l'envoi et d'annuler. */
export function transcribeChunk(options: TranscribeChunkOptions): Promise<string> {
  const { blob, filename, language, signal, apiKey, model, onUploadProgress } = options;
  const direct = Boolean(apiKey);

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new PipelineError('canceled'));
      return;
    }

    const xhr = new XMLHttpRequest();
    // Avec la clé de l'utilisateur, l'appel part directement du navigateur vers
    // OpenAI : aucune route serveur n'est nécessaire en production.
    xhr.open('POST', direct ? OPENAI_TRANSCRIPTIONS_URL : '/api/transcribe');
    xhr.responseType = 'text';
    xhr.timeout = 10 * 60 * 1000;
    if (direct && apiKey) xhr.setRequestHeader('authorization', `Bearer ${apiKey}`);

    const onAbort = () => xhr.abort();
    signal.addEventListener('abort', onAbort);
    const cleanup = () => signal.removeEventListener('abort', onAbort);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onUploadProgress) onUploadProgress(event.loaded / event.total);
    };

    xhr.onerror = () => {
      cleanup();
      reject(new PipelineError('network'));
    };
    xhr.ontimeout = () => {
      cleanup();
      reject(
        new PipelineError('network', 'Le service de transcription met trop de temps à répondre.'),
      );
    };
    xhr.onabort = () => {
      cleanup();
      reject(new PipelineError('canceled'));
    };
    xhr.onload = () => {
      cleanup();
      let payload: { text?: string; error?: string } | null = null;
      try {
        payload = JSON.parse(xhr.responseText) as { text?: string; error?: string };
      } catch {
        payload = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(typeof payload?.text === 'string' ? payload.text : '');
        return;
      }
      if (direct) {
        reject(new PipelineError('network', directError(xhr.status, payload)));
        return;
      }
      reject(
        new PipelineError(
          'network',
          payload?.error ?? "Le service de transcription a renvoyé une erreur inattendue.",
        ),
      );
    };

    const form = new FormData();
    form.append('file', blob, filename);
    if (direct) form.append('model', model || DEFAULT_MODEL);
    if (language !== 'auto') form.append('language', language);
    xhr.send(form);
  });
}
