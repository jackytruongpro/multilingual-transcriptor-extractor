import { CHUNK_SECONDS, SAMPLE_RATE, decodeToMonoSamples, encodeWav } from './audio';
import { transcribeChunk, type Engine } from './api';
import { PipelineError } from './errors';
import { languageLabel, type LanguageCode } from './languages';

export type StepId = 'extract' | 'chunk' | 'transcribe' | 'finalize';
export type StepState = 'pending' | 'active' | 'done';

export type PipelineCallbacks = {
  onStep: (id: StepId, state: StepState) => void;
  onProgress: (percent: number, note: string) => void;
};

export type PipelineResult = {
  text: string;
  demo: boolean;
  chunkCount: number;
};

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

type RunOptions = {
  file: File;
  language: LanguageCode;
  engine: Engine;
  apiKey?: string;
  model?: string | null;
  signal: AbortSignal;
  callbacks: PipelineCallbacks;
};

export async function runPipeline({ file, language, engine, apiKey = '', model = null, signal, callbacks }: RunOptions): Promise<PipelineResult> {
  const userKey = apiKey.trim();
  const useDemo = engine === 'demo' && !userKey;
  const { onStep, onProgress } = callbacks;
  const guard = () => {
    if (signal.aborted) throw new PipelineError('canceled');
  };

  // 1. Extraction de la piste audio et rééchantillonnage mono 16 kHz.
  onStep('extract', 'active');
  onProgress(3, 'Extraction de la piste audio');

  let samples: Float32Array;
  try {
    samples = await decodeToMonoSamples(file);
  } catch {
    guard();
    throw new PipelineError('decode');
  }
  guard();

  if (samples.length === 0) throw new PipelineError('empty');
  const durationSeconds = samples.length / SAMPLE_RATE;
  onStep('extract', 'done');

  // 2. Découpage en segments indépendants (aucune limite de taille de fichier).
  onStep('chunk', 'active');
  onProgress(8, 'Découpage en segments audio');
  const chunkFrames = CHUNK_SECONDS * SAMPLE_RATE;
  const chunkCount = Math.max(1, Math.ceil(samples.length / chunkFrames));
  await sleep(0);
  guard();
  onStep('chunk', 'done');

  // Mode démonstration : le fichier est réellement décodé et découpé, mais aucun
  // moteur distant n'est configuré. Le texte produit est explicitement signalé.
  if (useDemo) {
    onStep('transcribe', 'active');
    for (let index = 0; index < chunkCount; index += 1) {
      guard();
      onProgress(10 + (index / chunkCount) * 82, `Segment ${index + 1} sur ${chunkCount}`);
      await sleep(360);
    }
    onStep('transcribe', 'done');

    onStep('finalize', 'active');
    onProgress(96, 'Assemblage du texte');
    await sleep(320);
    guard();
    onStep('finalize', 'done');
    onProgress(100, 'Transcription terminée');

    return {
      text: buildDemoTranscript(file.name, language, durationSeconds, chunkCount),
      demo: true,
      chunkCount,
    };
  }

  // 3. Envoi segment par segment au moteur de transcription.
  onStep('transcribe', 'active');
  const parts: string[] = [];

  for (let index = 0; index < chunkCount; index += 1) {
    guard();
    const start = index * chunkFrames;
    const end = Math.min(samples.length, start + chunkFrames);
    const blob = encodeWav(samples.subarray(start, end));
    const label = `Segment ${index + 1} sur ${chunkCount}`;

    onProgress(10 + (index / chunkCount) * 82, label);
    const text = await transcribeChunk({
      blob,
      filename: `segment-${String(index + 1).padStart(3, '0')}.wav`,
      language,
      apiKey: userKey || undefined,
      model: model || undefined,
      signal,
      onUploadProgress: (fraction) =>
        onProgress(10 + ((index + fraction) / chunkCount) * 82, label),
    });
    if (text.trim()) parts.push(text.trim());
  }
  onStep('transcribe', 'done');

  // 4. Assemblage du document.
  onStep('finalize', 'active');
  onProgress(96, 'Assemblage du texte');
  const text = parts.join('\n\n').trim();
  await sleep(120);
  guard();
  onStep('finalize', 'done');
  onProgress(100, 'Transcription terminée');

  if (!text) throw new PipelineError('silent');

  return { text, demo: false, chunkCount };
}

function buildDemoTranscript(
  fileName: string,
  language: LanguageCode,
  durationSeconds: number,
  chunkCount: number,
): string {
  const minutes = Math.floor(durationSeconds / 60);
  const seconds = Math.round(durationSeconds % 60);
  const duration = minutes > 0 ? `${minutes} min ${String(seconds).padStart(2, '0')} s` : `${seconds} s`;

  return [
    'Mode démonstration — aucun moteur de transcription n’est configuré sur le serveur.',
    `Ce texte est un exemple généré localement. Il vous permet de tester la relecture, la correction, la copie et l’export en .TXT ou .DOCX.`,
    `Le fichier « ${fileName} » a bien été lu, décodé puis découpé en ${chunkCount} segment${chunkCount > 1 ? 's' : ''} audio mono 16 kHz (durée : ${duration}, langue demandée : ${languageLabel(language)}).`,
    'Pour obtenir la transcription réelle de cet enregistrement, renseignez votre clé OpenAI dans le champ « Clé API OpenAI » de l’application, puis relancez l’import.',
  ].join('\n\n');
}
