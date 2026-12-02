export type LanguageCode =
  | 'auto'
  | 'fr'
  | 'en'
  | 'es'
  | 'de'
  | 'it'
  | 'pt'
  | 'ar'
  | 'ja'
  | 'zh'
  | 'vi';

export type Language = {
  code: LanguageCode;
  label: string;
  native: string;
};

export const LANGUAGES: Language[] = [
  { code: 'auto', label: 'Détection automatique', native: '' },
  { code: 'fr', label: 'Français', native: 'Français' },
  { code: 'en', label: 'Anglais', native: 'English' },
  { code: 'es', label: 'Espagnol', native: 'Español' },
  { code: 'de', label: 'Allemand', native: 'Deutsch' },
  { code: 'it', label: 'Italien', native: 'Italiano' },
  { code: 'pt', label: 'Portugais', native: 'Português' },
  { code: 'ar', label: 'Arabe', native: 'العربية' },
  { code: 'ja', label: 'Japonais', native: '日本語' },
  { code: 'zh', label: 'Chinois', native: '中文' },
  { code: 'vi', label: 'Vietnamien', native: 'Tiếng Việt' },
];

export function languageLabel(code: LanguageCode): string {
  return LANGUAGES.find((language) => language.code === code)?.label ?? 'Détection automatique';
}

export function isRtl(code: LanguageCode): boolean {
  return code === 'ar';
}
