import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { LANGUAGES, languageLabel, type LanguageCode } from '../lib/languages';
import { IconCheck, IconChevronDown, IconSearch } from './icons';

type Props = {
  value: LanguageCode;
  onChange: (value: LanguageCode) => void;
  disabled?: boolean;
};

export function LanguagePicker({ value, onChange, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return LANGUAGES;
    return LANGUAGES.filter((language) =>
      `${language.label} ${language.native} ${language.code}`.toLowerCase().includes(needle),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(Math.max(0, LANGUAGES.findIndex((language) => language.code === value)));
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const choose = (code: LanguageCode) => {
    onChange(code);
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => Math.min(results.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = results[active];
      if (option) choose(option.code);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className={`picker${open ? ' is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="picker-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Langue de la bande sonore"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="picker-value">{languageLabel(value)}</span>
        <IconChevronDown size={16} className="chevron" />
      </button>

      {open && (
        <div className="picker-menu">
          <div className="picker-search">
            <IconSearch size={15} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              role="combobox"
              aria-expanded="true"
              aria-controls="language-listbox"
              aria-autocomplete="list"
              aria-activedescendant={results[active] ? `language-${results[active].code}` : undefined}
              aria-label="Rechercher une langue"
              placeholder="Rechercher une langue"
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
            />
          </div>
          <ul className="picker-list" id="language-listbox" role="listbox" aria-label="Langues" ref={listRef}>
            {results.map((language, index) => {
              const selected = language.code === value;
              return (
                <li
                  key={language.code}
                  id={`language-${language.code}`}
                  role="option"
                  aria-selected={selected}
                  data-index={index}
                  className={`picker-option${index === active ? ' is-active' : ''}`}
                  onPointerEnter={() => setActive(index)}
                  onClick={() => choose(language.code)}
                >
                  <span className="picker-option-label">{language.label}</span>
                  <span className="picker-option-side">
                    {language.native && language.native !== language.label && (
                      <span className="picker-option-native">{language.native}</span>
                    )}
                    {selected && <IconCheck size={15} strokeWidth={2.1} />}
                  </span>
                </li>
              );
            })}
            {results.length === 0 && <li className="picker-empty">Aucune langue trouvée</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
