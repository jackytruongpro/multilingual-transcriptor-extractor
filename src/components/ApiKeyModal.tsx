import { useEffect, useRef, useState } from 'react';
import { verifyApiKey } from '../lib/api';
import { IconAlert, IconCheck, IconClose, IconKey } from './icons';

type Props = {
  open: boolean;
  currentKey: string;
  onClose: () => void;
  onSave: (key: string) => void;
  onClear: () => void;
};

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'valid' }
  | { status: 'invalid'; message: string };

export function ApiKeyModal({ open, currentKey, onClose, onSave, onClear }: Props) {
  const [draft, setDraft] = useState('');
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(currentKey);
    setTest({ status: 'idle' });
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, currentKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = draft.trim();
  const canValidate = trimmed.length > 0;
  const testing = test.status === 'testing';

  const runTest = async () => {
    if (!trimmed || testing) return;
    setTest({ status: 'testing' });
    try {
      const result = await verifyApiKey(trimmed);
      if (result.valid) setTest({ status: 'valid' });
      else setTest({ status: 'invalid', message: result.error ?? 'La clé OpenAI a été refusée.' });
    } catch (error) {
      setTest({
        status: 'invalid',
        message: error instanceof Error ? error.message : "La clé OpenAI n'a pas pu être vérifiée.",
      });
    }
  };

  const validate = () => {
    if (!canValidate) return;
    onSave(trimmed);
    onClose();
  };

  return (
    <div className="modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="api-key-title">
        <div className="modal-head">
          <div className="modal-title-wrap">
            <span className="modal-icon" aria-hidden="true">
              <IconKey size={17} />
            </span>
            <h2 className="modal-title" id="api-key-title">
              Clé API OpenAI
            </h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <IconClose size={16} />
          </button>
        </div>

        <p className="modal-text">
          Saisissez votre clé OpenAI pour utiliser la transcription. Elle reste dans ce navigateur
          et n’est envoyée qu’au serveur de ce site pour appeler OpenAI.
        </p>

        <label className="field-label" htmlFor="openai-api-key">
          Votre clé
        </label>
        <div className="api-key-input">
          <IconKey size={15} />
          <input
            ref={inputRef}
            id="openai-api-key"
            type="password"
            value={draft}
            placeholder="sk-..."
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onChange={(event) => {
              setDraft(event.target.value);
              if (test.status !== 'idle') setTest({ status: 'idle' });
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                validate();
              }
            }}
          />
        </div>

        {test.status === 'valid' && (
          <p className="key-test key-test-valid" role="status">
            <IconCheck size={15} strokeWidth={2.2} />
            Clé valide : OpenAI a accepté cette clé.
          </p>
        )}
        {test.status === 'invalid' && (
          <p className="key-test key-test-invalid" role="alert">
            <IconAlert size={15} />
            {test.message}
          </p>
        )}

        <div className="modal-actions">
          {currentKey && (
            <button
              type="button"
              className="btn btn-ghost btn-sm modal-clear"
              disabled={testing}
              onClick={() => {
                onClear();
                onClose();
              }}
            >
              Supprimer la clé
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={!trimmed || testing}
            onClick={runTest}
          >
            {testing ? 'Vérification…' : 'Tester la clé'}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!canValidate || testing}
            onClick={validate}
          >
            Utiliser cette clé
          </button>
        </div>
      </div>
    </div>
  );
}
