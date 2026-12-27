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

export type VerifyKeyResult = { valid: boolean; error?: string };

/** Vérifie auprès du serveur qu'une clé OpenAI fournie par l'utilisateur est acceptée. */
export async function verifyApiKey(apiKey: string, signal?: AbortSignal): Promise<VerifyKeyResult> {
  const response = await fetch('/api/verify-key', {
    method: 'POST',
    signal,
    headers: { accept: 'application/json', 'x-openai-key': apiKey },
  });
  const data = (await response.json().catch(() => null)) as
    | { valid?: boolean; error?: string }
    | null;
  if (!response.ok) {
    throw new Error(data?.error ?? "La clé OpenAI n'a pas pu être vérifiée.");
  }
  return { valid: data?.valid === true, error: data?.error };
}

type TranscribeChunkOptions = {
  blob: Blob;
  filename: string;
  language: LanguageCode;
  signal: AbortSignal;
  apiKey?: string;
  onUploadProgress?: (fraction: number) => void;
};

/** Envoie un segment au serveur ; XHR permet de suivre la progression de l'envoi et d'annuler. */
export function transcribeChunk(options: TranscribeChunkOptions): Promise<string> {
  const { blob, filename, language, signal, apiKey, onUploadProgress } = options;

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new PipelineError('canceled'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/transcribe');
    xhr.responseType = 'text';
    xhr.timeout = 10 * 60 * 1000;
    if (apiKey) xhr.setRequestHeader('x-openai-key', apiKey);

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
      reject(
        new PipelineError(
          'network',
          payload?.error ?? "Le service de transcription a renvoyé une erreur inattendue.",
        ),
      );
    };

    const form = new FormData();
    form.append('file', blob, filename);
    if (language !== 'auto') form.append('language', language);
    xhr.send(form);
  });
}
