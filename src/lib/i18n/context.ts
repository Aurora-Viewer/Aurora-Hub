import { createContext } from 'svelte';
import type { Messages } from './en.ts';

/** The texts of the language on screen. Read them as `i18n.t.…` in a page, never by taking them apart. */
export interface I18n {
	readonly t: Messages;
}

/** `getI18n()` in any component; the layout sets it once. */
export const [getI18n, setI18n] = createContext<I18n>();
