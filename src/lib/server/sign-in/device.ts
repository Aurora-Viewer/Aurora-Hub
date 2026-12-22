// What "Where you're signed in" says about a browser (docs/SPEC.md, section 3). Only words of the
// lists below are ever kept, never what the browser wrote about itself.

export const DEVICES = ['computer', 'phone', 'tablet'] as const;
export type DeviceKind = (typeof DEVICES)[number];

export interface Device {
	kind: DeviceKind;
	browser: string | null;
	system: string | null;
}

// In this order: most browsers also say the name of the one they are made from.
const BROWSERS: [RegExp, string][] = [
	[/SecondLife\//, 'Second Life'],
	[/Edg(e|A|iOS)?\//, 'Edge'],
	[/OPR\/|OPX\/|Opera/, 'Opera'],
	[/SamsungBrowser\//, 'Samsung Internet'],
	[/Vivaldi\//, 'Vivaldi'],
	[/DuckDuckGo\/|Ddg\//, 'DuckDuckGo'],
	[/Firefox\/|FxiOS\//, 'Firefox'],
	[/Chrome\/|Chromium\/|CriOS\//, 'Chrome'],
	[/Safari\//, 'Safari']
];

const SYSTEMS: [RegExp, string][] = [
	[/iPhone|iPod/, 'iPhone'],
	[/iPad/, 'iPad'],
	[/Android/, 'Android'],
	[/Windows/, 'Windows'],
	[/CrOS/, 'ChromeOS'],
	[/Macintosh|Mac OS X/, 'Mac'],
	[/Linux|X11/, 'Linux']
];

const nameIn = (names: [RegExp, string][], text: string) =>
	names.find(([sign]) => sign.test(text))?.[1] ?? null;

/** What a browser says it is. A browser can say anything: it is a help, never a proof. */
export function readDevice(userAgent: string): Device {
	const system = nameIn(SYSTEMS, userAgent);
	let kind: DeviceKind = 'computer';
	// An Android tablet is the one that does not say "Mobile".
	if (system === 'iPad' || /Tablet/.test(userAgent)) kind = 'tablet';
	else if (system === 'Android') kind = userAgent.includes('Mobile') ? 'phone' : 'tablet';
	else if (system === 'iPhone' || userAgent.includes('Mobile')) kind = 'phone';
	return { kind, browser: nameIn(BROWSERS, userAgent), system };
}

let countries: Map<string, string> | undefined;

/** The country each time zone belongs to, as the language data of Node has them. */
function readCountries(): Map<string, string> {
	const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
	const found = new Map<string, string>();
	for (const code of letters.flatMap((one) => letters.map((two) => one + two))) {
		const place = new Intl.Locale(`und-${code}`);
		// Old codes give today's: "UK" is GB, "DD" is DE.
		const { region = code } = place;
		for (const zone of place.getTimeZones() ?? []) {
			if (region === code || !found.has(zone)) found.set(zone, region);
		}
	}
	return found;
}

/**
 * The country of a device, from the time zone its browser says: "FR" for "Europe/Paris". No address
 * is looked up anywhere, and none is kept.
 */
export function countryOf(zone: string): string | undefined {
	if (!/^[A-Za-z]+(\/[A-Za-z0-9_+-]+){1,2}$/.test(zone)) return undefined;
	try {
		// A zone has several names; one of them is the one the list has.
		const { timeZone } = new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions();
		countries ??= readCountries();
		return countries.get(timeZone);
	} catch {
		// No such zone.
		return undefined;
	}
}
