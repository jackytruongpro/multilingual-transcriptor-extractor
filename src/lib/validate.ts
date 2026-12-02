const EXTENSION = /\.(mp3|mp4)$/i;
const MIME_TYPES = new Set(['audio/mp3', 'audio/mpeg', 'audio/mp4', 'audio/x-mpeg', 'video/mp4']);

export const ACCEPTED_FILES = '.mp3,.mp4,audio/mpeg,audio/mp3,video/mp4';

export function validateFile(file: File): { ok: true } | { ok: false; message: string } {
  if (!EXTENSION.test(file.name) && !MIME_TYPES.has(file.type)) {
    return {
      ok: false,
      message: 'Format non pris en charge. Importez un fichier .mp3 ou .mp4.',
    };
  }
  if (file.size === 0) {
    return { ok: false, message: 'Ce fichier est vide. Choisissez un autre fichier.' };
  }
  return { ok: true };
}
