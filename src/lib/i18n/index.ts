import type { Messages } from './en.ts';

// The hub's three languages. Every text a person reads is in en.ts, fr.ts and ja.ts, never in a
// page. English says which texts exist: `npm run check` fails when another language lacks one.

export const LOCALES = ['en', 'fr', 'ja'] as const;
export type Locale = (typeof LOCALES)[number];

/** Each language in its own words, for the language menu. */
export const LOCALE_NAMES: Record<Locale, string> = {
	en: 'English',
	fr: 'Français',
	ja: '日本語'
};

/** The cookie that keeps the language someone chose. */
export const LOCALE_COOKIE = 'language';

export function isLocale(value: unknown): value is Locale {
	return LOCALES.some((locale) => locale === value);
}

/** The language of a visit: the one chosen, else the first one the browser asks for that we have. */
export function pickLocale(chosen: string | undefined, acceptLanguage: string | null): Locale {
	if (isLocale(chosen)) return chosen;
	const asked = (acceptLanguage ?? '')
		.split(',')
		.map((entry) => {
			const [tag = '', ...options] = entry.trim().split(';');
			const quality = options
				.map((option) => /^\s*q=([0-9.]+)\s*$/.exec(option)?.[1])
				.find(Boolean);
			return { language: tag.toLowerCase().split('-')[0], weight: Number(quality ?? 1) };
		})
		.filter(({ weight }) => weight > 0)
		.sort((a, b) => b.weight - a.weight);
	for (const { language } of asked) if (isLocale(language)) return language;
	return 'en';
}

// One file per language, so that a browser only loads the one it shows.
const FILES: Record<Locale, () => Promise<Messages>> = {
	en: async () => (await import('./en.ts')).en,
	fr: async () => (await import('./fr.ts')).fr,
	ja: async () => (await import('./ja.ts')).ja
};

export function loadMessages(locale: Locale): Promise<Messages> {
	return FILES[locale]();
}
