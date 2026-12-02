export type ErrorReason =
  | 'unsupported'
  | 'decode'
  | 'empty'
  | 'silent'
  | 'network'
  | 'canceled'
  | 'not-configured'
  | 'unknown';

export class PipelineError extends Error {
  reason: ErrorReason;

  constructor(reason: ErrorReason, message?: string) {
    super(message ?? reason);
    this.name = 'PipelineError';
    this.reason = reason;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof PipelineError) {
    switch (error.reason) {
      case 'decode':
        return "Impossible d'extraire la piste audio de ce fichier. Il est peut-être corrompu, protégé par un mot de passe, ou il ne contient aucune piste audio (certaines vidéos MP4 n'en ont pas).";
      case 'empty':
        return "La piste audio de ce fichier est vide. Essayez avec un autre enregistrement.";
      case 'silent':
        return "Aucune parole n'a été détectée dans cet enregistrement. Vérifiez que le son n'est pas muet, puis réessayez.";
      case 'network':
        return "La transcription n'a pas abouti. Vérifiez votre connexion internet, puis réessayez.";
      case 'not-configured':
        return "Le moteur de transcription n'est pas configuré sur ce serveur.";
      case 'unsupported':
        return 'Ce format de fichier n’est pas pris en charge.';
      default:
        return 'Une erreur inattendue est survenue pendant la transcription.';
    }
  }
  if (error instanceof DOMException && error.name === 'EncodingError') {
    return "Impossible de lire ce fichier audio. Il est peut-être corrompu ou encodé dans un format non pris en charge par votre navigateur.";
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Une erreur inattendue est survenue.';
}
