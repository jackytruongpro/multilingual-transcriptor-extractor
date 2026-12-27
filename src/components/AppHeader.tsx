type Props = {
  keyActive: boolean;
  onOpenKey: () => void;
};

export function AppHeader({ keyActive, onOpenKey }: Props) {
  return (
    <header className="app-header">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M5 10v4" />
          <path d="M9.5 6.75v10.5" />
          <path d="M14 8.75v6.5" />
          <path d="M18.5 11v2" />
        </svg>
      </span>
      <span className="brand-name">AudioScribe</span>
      <button
        type="button"
        className="key-status"
        onClick={onOpenKey}
        aria-label={keyActive ? 'Clé API active — modifier la clé' : 'Clé API inactive — configurer la clé'}
      >
        <span className={`key-status-dot${keyActive ? ' is-active' : ''}`} aria-hidden="true" />
        Clé API
      </button>
    </header>
  );
}
