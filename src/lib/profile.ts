/** The browser of a line of "Where you're signed in", in what is known of it. */
export interface DeviceName {
	device: 'computer' | 'phone' | 'tablet' | null;
	browser: string | null;
	system: string | null;
}

/** What the last button of the settings did, or why it did not. */
export type SettingsAnswer =
	| { did: 'photo' | 'no-photo'; before: string | null }
	| { did: 'photo-back' | 'others' | 'unlinked' }
	| { did: 'signed-out'; device: DeviceName }
	| { why: 'picture'; name: string }
	| { why: 'too-many'; minutes: number }
	| { why: 'photo-gone' | 'only-founder' | 'blocked' | 'failed' };

/** The devices shown at first, besides the one that looks. */
export const DEVICES_SHOWN = 3;
