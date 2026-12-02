import { formatBytes, formatDuration } from '../lib/format';
import { IconClose, IconFilm, IconMusic } from './icons';

type Props = {
  fileName: string;
  fileSize: number;
  duration: number | null;
  isVideo: boolean;
  busy: boolean;
  onRemove: () => void;
};

export function FileSummary({ fileName, fileSize, duration, isVideo, busy, onRemove }: Props) {
  const durationLabel = formatDuration(duration);
  const meta = [formatBytes(fileSize), durationLabel].filter(Boolean).join('  ·  ');

  return (
    <div className="file-row">
      <span className="file-thumb" aria-hidden="true">
        {isVideo ? <IconFilm size={19} /> : <IconMusic size={19} />}
      </span>
      <div className="file-body">
        <p className="file-name" title={fileName}>
          {fileName}
        </p>
        <p className="file-meta">
          {meta}
          {!durationLabel && '  ·  durée en cours d’analyse'}
        </p>
      </div>
      {!busy && (
        <button type="button" className="icon-btn" onClick={onRemove} aria-label="Retirer ce fichier">
          <IconClose size={16} />
        </button>
      )}
    </div>
  );
}
