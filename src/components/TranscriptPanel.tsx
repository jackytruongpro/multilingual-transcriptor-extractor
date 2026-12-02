import { useEffect, useRef, useState } from 'react';
import { countWords, formatDuration } from '../lib/format';
import { downloadDocx, downloadTxt } from '../lib/export';
import { isRtl, languageLabel, type LanguageCode } from '../lib/languages';
import { IconCheck, IconCopy, IconDownload, IconFileText } from './icons';

type Props = {
  text: string;
  onChange: (value: string) => void;
  sourceName: string;
  language: LanguageCode;
  duration: number | null;
  demo: boolean;
  onReset: () => void;
};

export function TranscriptPanel({
  text,
  onChange,
  sourceName,
  language,
  duration,
  demo,
  onReset,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState<'txt' | 'docx' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
  }, []);

  const words = countWords(text);
  const characters = text.length;
  const hasText = text.trim().length > 0;
  const durationLabel = formatDuration(duration);
  const meta = [languageLabel(language), durationLabel].filter(Boolean).join('  ·  ');

  const copy = async () => {
    if (!hasText) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const helper = document.createElement('textarea');
      helper.value = text;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      helper.remove();
    }
    setCopied(true);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2200);
  };

  const exportTxt = () => {
    setExportError(null);
    try {
      downloadTxt(text, sourceName);
    } catch {
      setExportError("L'export en .TXT a échoué. Réessayez dans un instant.");
    }
  };

  const exportDocx = async () => {
    setExportError(null);
    setExporting('docx');
    try {
      await downloadDocx({ text, sourceName, language, duration, demo });
    } catch {
      setExportError("L'export en .DOCX a échoué. Réessayez dans un instant.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="transcript">
      <div className="transcript-head">
        <div className="transcript-titles">
          <p className="eyebrow">Transcription</p>
          <h2 className="transcript-file" title={sourceName}>
            {sourceName}
          </h2>
          {meta && <p className="transcript-meta">{meta}</p>}
        </div>
        <div className="transcript-tools">
          <button type="button" className="btn btn-ghost btn-sm" onClick={copy} disabled={!hasText}>
            {copied ? <IconCheck size={15} strokeWidth={2.2} /> : <IconCopy size={15} />}
            {copied ? 'Copié' : 'Copier'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>
            Nouveau fichier
          </button>
        </div>
      </div>

      {demo && (
        <p className="demo-note">
          <span className="engine-dot" aria-hidden="true" />
          Mode démonstration — ce texte est un exemple, généré localement.
        </p>
      )}

      <label className="visually-hidden" htmlFor="transcript-area">
        Texte de la transcription, modifiable
      </label>
      <textarea
        id="transcript-area"
        className="transcript-area"
        value={text}
        onChange={(event) => onChange(event.target.value)}
        spellCheck
        dir={isRtl(language) ? 'rtl' : 'ltr'}
        placeholder="La transcription apparaîtra ici."
      />

      {exportError && (
        <p className="export-error" role="alert">
          {exportError}
        </p>
      )}

      <div className="transcript-foot">
        <span className="transcript-count">
          {words} mot{words > 1 ? 's' : ''} · {characters} caractère{characters > 1 ? 's' : ''}
        </span>
        <div className="downloads">
          <button type="button" className="btn btn-soft" onClick={exportTxt} disabled={!hasText}>
            <IconDownload size={16} />
            Télécharger en .TXT
          </button>
          <button
            type="button"
            className="btn btn-soft"
            onClick={exportDocx}
            disabled={!hasText || exporting === 'docx'}
          >
            <IconFileText size={16} />
            {exporting === 'docx' ? 'Préparation…' : 'Télécharger en .DOCX'}
          </button>
        </div>
      </div>
    </div>
  );
}
