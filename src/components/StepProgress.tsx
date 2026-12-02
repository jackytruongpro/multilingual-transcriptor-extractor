import type { StepState } from '../lib/pipeline';
import { IconCheck, IconSpinner } from './icons';

export type StepItem = {
  id: string;
  label: string;
  state: StepState;
};

type Props = {
  items: StepItem[];
  percent: number;
  note: string;
};

export function StepProgress({ items, percent, note }: Props) {
  const rounded = Math.round(percent);

  return (
    <div className="progress-block">
      <div className="progress-head">
        <span className="progress-note" aria-live="polite">
          {note}
        </span>
        <span className="progress-percent">{rounded} %</span>
      </div>
      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rounded}
        aria-label="Progression de la transcription"
      >
        <div className="progress-bar" style={{ width: `${Math.min(100, Math.max(3, percent))}%` }} />
      </div>
      <ol className="steps">
        {items.map((item, index) => (
          <li key={item.id} className="step" data-state={item.state}>
            <span className="step-dot">
              {item.state === 'done' ? (
                <IconCheck size={13} strokeWidth={2.6} />
              ) : item.state === 'active' ? (
                <IconSpinner size={13} strokeWidth={2.4} className="spin" />
              ) : (
                index + 1
              )}
            </span>
            <span className="step-label">{item.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
