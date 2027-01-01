import type { ArchivedEntry } from '#lib/archive.ts';
import {
	cutInParts,
	ENTRIES_IN_A_PART,
	readArchiveFile,
	type EntryArrived,
	type Refused
} from '#lib/importing.ts';
import { send } from '../import/sending.ts';

// Brings the old task list, seen from the page: it reads the file, then sends the entries a part after
// the other. The hub knows what it has already, so that everything can be sent again.

export type BringerIs =
	| 'waiting'
	/** The file is read: it can start. */
	| 'ready'
	| 'running'
	/** It waits for the last answer. */
	| 'stopping'
	/** Someone stopped it, or nothing answers. It goes on from there. */
	| 'stopped'
	| 'silent'
	| 'done';

export class Bringer {
	is = $state<BringerIs>('waiting');
	/** What was chosen is another file. */
	wrong = $state(false);
	entries = $state.raw<ArchivedEntry[]>([]);
	/** The hub does not answer, and it tries again by itself. */
	again = $state(false);
	/** Those that left, whatever became of them. */
	sent = $state(0);
	added = $state(0);
	/** They were here, and the file says something else of them. */
	changed = $state(0);
	failed = $state.raw<Refused[]>([]);

	readonly #address: string;
	/** One has to sign in again: the page says it. */
	readonly #onclosed: () => void;
	readonly #tries: number[] | undefined;
	#parts: ArchivedEntry[][] = [];
	#stop = new AbortController();

	constructor(address: string, onclosed: () => void, tries?: number[]) {
		this.#address = address;
		this.#onclosed = onclosed;
		this.#tries = tries;
	}

	async choose(file: File): Promise<void> {
		const read = readArchiveFile(await file.text().catch(() => ''));
		this.wrong = !read;
		this.entries = read?.entries ?? [];
		this.failed = read?.refused ?? [];
		this.#parts = cutInParts(this.entries, ENTRIES_IN_A_PART);
		this.sent = this.added = this.changed = 0;
		this.is = read ? 'ready' : 'waiting';
	}

	/** Starts, or goes on from where it was. */
	async go(): Promise<void> {
		this.#stop = new AbortController();
		this.is = 'running';
		let end: BringerIs | undefined;
		while (!end) end = this.#stop.signal.aborted ? 'stopped' : await this.#next();
		this.again = false;
		this.is = end;
	}

	stop(): void {
		if (this.is === 'running') this.is = 'stopping';
		this.#stop.abort();
	}

	/** The next part. Says where it ends, when it does. */
	async #next(): Promise<BringerIs | undefined> {
		const [part] = this.#parts;
		if (!part) return 'done';
		const sent = await send<EntryArrived[]>(
			this.#address,
			{
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ entries: part })
			},
			{
				signal: this.#stop.signal,
				onwait: (waiting) => (this.again = waiting),
				...(this.#tries && { again: this.#tries })
			}
		);
		if (sent.is === 'closed') this.#onclosed();
		if (sent.is === 'closed' || sent.is === 'stopped') return 'stopped';
		// The hub reads each entry by itself: it says no to a whole part only when it is not well.
		if (sent.is !== 'done') return 'silent';
		this.#parts.shift();
		this.sent += part.length;
		this.added += sent.answer.filter((one) => one.is === 'new').length;
		this.changed += sent.answer.filter((one) => one.is === 'changed').length;
		const refused = part.flatMap(({ number }, turn) => {
			const one = sent.answer[turn];
			return one?.is === 'refused' ? [{ number, why: one.why }] : [];
		});
		if (refused.length > 0) this.failed = [...this.failed, ...refused];
		return undefined;
	}
}
