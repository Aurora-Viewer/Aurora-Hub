const HOUR = 3_600_000;

/** The part of an address that stands for one home: an IPv6 one has billions of its own. */
export function homeOf(address: string): string {
	if (!address.includes(':') || address.includes('.')) return address;
	const [start = '', end] = address.split('::');
	const first = start ? start.split(':') : [];
	const last = end ? end.split(':') : [];
	const zeros = Array<string>(Math.max(0, 8 - first.length - last.length)).fill('0');
	return [...first, ...(end === undefined ? [] : zeros), ...last].slice(0, 4).join(':');
}

/** Each one is made where it is used. */
const limits = new Set<HourlyLimit>();

/** So many times an hour from one address. Kept in memory: no address is ever written down. */
export class HourlyLimit {
	#times = new Map<string, number[]>();
	readonly #most: number;

	constructor(most: number) {
		this.#most = most;
		limits.add(this);
	}

	/** How many addresses it knows. */
	get size(): number {
		return this.#times.size;
	}

	/** Those that did nothing for an hour. */
	forget(now: number): void {
		for (const [known, times] of this.#times) {
			if ((times.at(-1) ?? 0) <= now - HOUR) this.#times.delete(known);
		}
	}

	/** Counts this time, or says how many minutes to wait. A founder can set how many are too many. */
	take(address: string, now = Date.now(), most = this.#most): { minutes: number } | undefined {
		const home = homeOf(address);
		const times = (this.#times.get(home) ?? []).filter((time) => time > now - HOUR);
		if (times.length >= most) {
			// Once enough of them are an hour old. Fewer may be allowed than when they were counted.
			const last = times[times.length - most] ?? now;
			return { minutes: Math.ceil((last + HOUR - now) / 60_000) };
		}
		this.#times.set(home, [...times, now]);
		return undefined;
	}
}

/** Every limit forgets the addresses that came more than an hour ago. */
export function forgetAddresses(now: Date): void {
	for (const limit of limits) limit.forget(now.getTime());
}

const MINUTE = 60_000;

/** So many times a minute for one key, like the token of an agent. */
export class MinuteLimit {
	#times = new Map<string, number[]>();

	/** Counts this time, or says how many seconds to wait. */
	take(key: string, most: number, now = Date.now()): { seconds: number } | undefined {
		for (const [known, times] of this.#times) {
			if ((times.at(-1) ?? 0) <= now - MINUTE) this.#times.delete(known);
		}
		const times = (this.#times.get(key) ?? []).filter((time) => time > now - MINUTE);
		if (times.length >= most) {
			const last = times[times.length - most] ?? now;
			return { seconds: Math.ceil((last + MINUTE - now) / 1000) };
		}
		this.#times.set(key, [...times, now]);
		return undefined;
	}
}
