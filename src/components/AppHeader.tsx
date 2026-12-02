export function AppHeader() {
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
    </header>
  );
}
