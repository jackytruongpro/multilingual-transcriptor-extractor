import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { AppHeader } from './components/AppHeader';
import { DropZone } from './components/DropZone';
import { FileSummary } from './components/FileSummary';
import { LanguagePicker } from './components/LanguagePicker';
import { StepProgress } from './components/StepProgress';
import { TranscriptPanel } from './components/TranscriptPanel';
import { IconAlert } from './components/icons';
import { fetchStatus, type Engine } from './lib/api';
import { getMediaDuration } from './lib/audio';
import { errorMessage } from './lib/errors';
import { runPipeline, type StepId, type StepState } from './lib/pipeline';
import type { LanguageCode } from './lib/languages';
import { validateFile } from './lib/validate';

type Stage = 'idle' | 'ready' | 'processing' | 'done' | 'error';
type SelectedMedia = { file: File; duration: number | null };

const STEP_DEFS: { id: StepId; label: string }[] = [
  { id: 'extract', label: 'Extraction de la piste audio' },
  { id: 'chunk', label: 'Découpage en segments' },
  { id: 'transcribe', label: 'Transcription' },
  { id: 'finalize', label: 'Finalisation du document' },
];

const API_KEY_STORAGE = 'audioscribe.openai-key';

function readStoredKey(): string {
  try {
    return window.localStorage.getItem(API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

const IDLE_STEPS: Record<StepId, StepState> = {
  extract: 'pending',
  chunk: 'pending',
  transcribe: 'pending',
  finalize: 'pending',
};

export default function App() {
  const [stage, setStage] = useState<Stage>('idle');
  const [media, setMedia] = useState<SelectedMedia | null>(null);
  const [language, setLanguage] = useState<LanguageCode>('auto');
  const [steps, setSteps] = useState<Record<StepId, StepState>>(IDLE_STEPS);
  const [percent, setPercent] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [demo, setDemo] = useState(false);
  const [engine, setEngine] = useState<Engine>('demo');
  const [model, setModel] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState(readStoredKey);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  const persistApiKey = useCallback((value: string) => {
    setApiKey(value);
    try {
      const trimmed = value.trim();
      if (trimmed) window.localStorage.setItem(API_KEY_STORAGE, trimmed);
      else window.localStorage.removeItem(API_KEY_STORAGE);
    } catch {
      // Stockage local indisponible : la clé reste en mémoire pour la session.
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchStatus(controller.signal)
      .then((status) => {
        setEngine(status.engine);
        setModel(status.model);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const pickFile = useCallback(async (selected: File) => {
    const check = validateFile(selected);
    if (!check.ok) {
      setMedia(null);
      setTranscript('');
      setError(check.message);
      setStage('error');
      return;
    }

    setError(null);
    setTranscript('');
    setDemo(false);
    setPercent(0);
    setNote('');
    setSteps(IDLE_STEPS);
    setMedia({ file: selected, duration: null });
    setStage('ready');

    const duration = await getMediaDuration(selected);
    setMedia((current) => (current && current.file === selected ? { file: selected, duration } : current));
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStage('idle');
    setMedia(null);
    setTranscript('');
    setDemo(false);
    setError(null);
    setPercent(0);
    setNote('');
    setSteps(IDLE_STEPS);
  }, []);

  const start = useCallback(async () => {
    if (!media) return;

    const controller = new AbortController();
    controllerRef.current = controller;
    setStage('processing');
    setError(null);
    setPercent(0);
    setNote('Préparation');
    setSteps(IDLE_STEPS);

    try {
      const result = await runPipeline({
        file: media.file,
        language,
        engine,
        apiKey,
        model,
        signal: controller.signal,
        callbacks: {
          onStep: (id, state) => setSteps((current) => ({ ...current, [id]: state })),
          onProgress: (value, message) => {
            setPercent(value);
            if (message) setNote(message);
          },
        },
      });
      setTranscript(result.text);
      setDemo(result.demo);
      setStage('done');
    } catch (caught) {
      if (controller.signal.aborted) {
        setStage('ready');
        setPercent(0);
        setNote('');
        setSteps(IDLE_STEPS);
        return;
      }
      setError(errorMessage(caught));
      setStage('error');
      setSteps(IDLE_STEPS);
    } finally {
      controllerRef.current = null;
    }
  }, [apiKey, engine, language, media, model]);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  const stepItems = useMemo(
    () => STEP_DEFS.map((definition) => ({ ...definition, state: steps[definition.id] })),
    [steps],
  );

  const processing = stage === 'processing';
  const hasUserKey = apiKey.trim().length > 0;
  const needsUserKey = engine === 'demo' && !hasUserKey;
  const showDemoNote = needsUserKey && stage !== 'done' && !error;
  const keyActive = hasUserKey;

  return (
    <div className="page">
      <div className="shell">
        <AppHeader keyActive={keyActive} onOpenKey={() => setKeyModalOpen(true)} />

        <ApiKeyModal
          open={keyModalOpen}
          currentKey={apiKey}
          onClose={() => setKeyModalOpen(false)}
          onSave={persistApiKey}
          onClear={() => persistApiKey('')}
        />

        <main>
          <section className="hero">
            <h1 className="headline">
              Extrayez la transcription de vos fichiers{' '}
              <span className="gradient-word">MP3 et MP4</span> en quelques secondes.
            </h1>
          </section>

          <section className="card" aria-busy={processing}>
            <div className="stage" key={stage}>
              {stage === 'done' ? (
                <TranscriptPanel
                  text={transcript}
                  onChange={setTranscript}
                  sourceName={media?.file.name ?? 'transcription.mp3'}
                  language={language}
                  duration={media?.duration ?? null}
                  demo={demo}
                  onReset={reset}
                />
              ) : (
                <>
                  {media ? (
                    <FileSummary
                      fileName={media.file.name}
                      fileSize={media.file.size}
                      duration={media.duration}
                      isVideo={media.file.type.startsWith('video') || /\.mp4$/i.test(media.file.name)}
                      busy={processing}
                      onRemove={reset}
                    />
                  ) : (
                    <DropZone onSelect={pickFile} disabled={processing} />
                  )}

                  <div className="field-row">
                    <span className="field-label" id="language-label">
                      Langue de la bande sonore
                    </span>
                    <LanguagePicker value={language} onChange={setLanguage} disabled={processing} />
                  </div>

                  {error && (
                    <div className="alert" role="alert">
                      <IconAlert size={17} />
                      <span>{error}</span>
                    </div>
                  )}

                  {processing && <StepProgress items={stepItems} percent={percent} note={note} />}

                  {showDemoNote && (
                    <p className="engine-note">
                      <span className="engine-dot" aria-hidden="true" />
                      Clé API inactive — cliquez sur « Clé API » en haut à droite pour saisir votre
                      clé OpenAI.
                    </p>
                  )}

                  <div className="actions">
                    {processing ? (
                      <button type="button" className="btn btn-ghost btn-lg" onClick={cancel}>
                        Interrompre
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary btn-lg"
                        onClick={start}
                        disabled={!media || needsUserKey}
                      >
                        {error && media ? 'Réessayer la transcription' : 'Lancer la transcription'}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          <p className="subtext">
            Déposez un fichier audio ou vidéo : l’application extrait la piste sonore, la découpe en
            segments et restitue une transcription fidèle, prête à être relue, corrigée puis exportée.
          </p>

          <ul className="assurances">
            <li>Formats MP3 &amp; MP4</li>
            <li>Aucune limite de taille</li>
            <li>Export TXT &amp; DOCX</li>
            <li>Multi-langues</li>
          </ul>
        </main>
      </div>
    </div>
  );
}
