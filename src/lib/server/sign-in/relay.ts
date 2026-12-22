import { randomUUID } from 'node:crypto';

// How the hub talks to its object in Second Life, "Aurora Hub Login".
//
// The object calls the hub, never the other way round: the address of an object changes each time
// its region or its script restarts, and the hub has no way out to the network anyway. The object
// asks "is there something to do?", the hub keeps that question open until there is, and the object
// asks again at once with its answers. Several objects, in several regions, can share the work.

export interface Avatar {
	key: string;
	username: string;
	/** The day the account was made. An older script of the object does not say it. */
	born?: string | undefined;
	/** It has payment info on file, as anyone reads on a profile. */
	paymentInfo?: boolean | undefined;
}

export interface InWorld {
	/** The avatar who has this name, or had it before; nothing when nobody does. */
	who(name: string): Promise<Avatar | null>;
	/** Says something to one avatar, in their local chat. */
	tell(avatarKey: string, text: string): Promise<void>;
	/** The same, once nobody waits for a name or a code. */
	tellLater(avatarKey: string, text: string): Promise<void>;
	/** Is an object there, and when did one last call? Nothing when none did since the hub started. */
	presence(): Presence;
}

export interface Presence {
	here: boolean;
	last: Date | undefined;
}

/** No object came to do it. */
export class ObjectAway extends Error {}

export type Task = { id: string; who: string } | { id: string; tell: string; text: string };

/** How long a question stays open. The object gives up after 60 seconds. */
export const HOLD = 25_000;
/** How long someone waits in front of "Sending your code…". */
export const PATIENCE = 12_000;
/** How long the news waits for its turn. */
export const NEWS_PATIENCE = 60_000;
/**
 * An object leaves once a second at most: Second Life refuses its calls after 25 in 20 seconds, for
 * as long as it keeps trying.
 */
export const PACE = 1_000;
/** After this, a name nobody answered for is given to the next object that calls. */
const ASK_AGAIN = 5_000;
/** An object calls much more often than that. */
export const SILENCE = 60_000;
/** The object can read 16 KB, and a message has 1 KB at most: src/lib/server/chat-news.ts. */
const TASKS_AT_ONCE = 10;
const LONGEST_QUEUE = 100;

interface Job {
	task: Task;
	done: (avatar: Avatar | null) => void;
	/** Nobody will do it. */
	drop: () => void;
}

export class Relay implements InWorld {
	#queue: Job[] = [];
	/** What can wait. */
	#later: Job[] = [];
	/** Names given to an object that has not answered yet. */
	#given = new Map<string, Job>();
	/** Ends the questions left open. */
	#open = new Set<() => void>();
	/** Those of the objects that came back too soon. */
	#early = new Set<() => void>();
	/** When each object left. */
	#left = new Map<string, number>();
	#lastCall = Date.now();
	#called = false;
	#closed = false;

	who(name: string): Promise<Avatar | null> {
		return this.#ask({ id: randomUUID(), who: name });
	}

	async tell(avatarKey: string, text: string): Promise<void> {
		await this.#ask({ id: randomUUID(), tell: avatarKey, text });
	}

	async tellLater(avatarKey: string, text: string): Promise<void> {
		await this.#ask({ id: randomUUID(), tell: avatarKey, text }, true);
	}

	presence(): Presence {
		return {
			here: this.#called && !this.#isSilent(),
			last: this.#called ? new Date(this.#lastCall) : undefined
		};
	}

	#isSilent(): boolean {
		return this.#open.size === 0 && Date.now() - this.#lastCall > SILENCE;
	}

	#ask(task: Task, later = false): Promise<Avatar | null> {
		if (this.#isSilent() || this.#closed || this.#queue.length >= LONGEST_QUEUE) {
			return Promise.reject(new ObjectAway());
		}
		return new Promise((resolve, reject) => {
			const job: Job = {
				task,
				done: (avatar) => {
					clearTimeout(giveUp);
					resolve(avatar);
				},
				drop: () => {
					clearTimeout(giveUp);
					reject(new ObjectAway());
				}
			};
			const giveUp = setTimeout(
				() => {
					this.#queue = this.#queue.filter((other) => other !== job);
					this.#later = this.#later.filter((other) => other !== job);
					this.#given.delete(task.id);
					job.drop();
				},
				later ? NEWS_PATIENCE : PATIENCE
			);
			this.#wait(job, later);
		});
	}

	#wait(job: Job, later = false): void {
		(later ? this.#later : this.#queue).push(job);
		const [first] = this.#open;
		first?.();
	}

	/** What an object answers about a name. Answers nobody waits for any more are ignored. */
	answer(id: string, avatar: Avatar | null): void {
		this.#given.get(id)?.done(avatar);
		this.#given.delete(id);
	}

	/** An object asks for work: at once when there is some, else when it comes. */
	async next(gone: AbortSignal, object = ''): Promise<Task[]> {
		this.#lastCall = Date.now();
		this.#called = true;
		const soon = (this.#left.get(object) ?? 0) + PACE - Date.now();
		if (soon > 0) await this.#keep(soon, gone, this.#early);
		if (this.#queue.length + this.#later.length === 0) await this.#keep(HOLD, gone, this.#open);
		this.#lastCall = Date.now();
		this.#left.set(object, Date.now());
		return gone.aborted ? [] : this.#give();
	}

	/** Keeps a question open for a while, or until its end in `ends` is called. */
	async #keep(time: number, gone: AbortSignal, ends: Set<() => void>): Promise<void> {
		if (this.#closed || gone.aborted) return;
		await new Promise<void>((resolve) => {
			const end = () => {
				clearTimeout(timer);
				ends.delete(end);
				gone.removeEventListener('abort', end);
				resolve();
			};
			const timer = setTimeout(end, time);
			ends.add(end);
			gone.addEventListener('abort', end);
		});
	}

	#give(): Task[] {
		// A message stops the object for two seconds: one news at a time, so that a code never waits
		// behind several.
		const jobs =
			this.#queue.length > 0 ? this.#queue.splice(0, TASKS_AT_ONCE) : this.#later.splice(0, 1);
		for (const job of jobs) {
			const { task } = job;
			if ('who' in task) {
				this.#given.set(task.id, job);
				// It must not keep a hub that stops alive.
				setTimeout(() => {
					if (this.#given.delete(task.id)) this.#wait(job);
				}, ASK_AGAIN).unref();
			} else {
				// Said once: twice would be two messages.
				job.done(null);
			}
		}
		return jobs.map((job) => job.task);
	}

	/** The hub stops: nobody has to wait for it, neither the objects nor the people. */
	close(): void {
		this.#closed = true;
		const waiting = [...this.#queue.splice(0), ...this.#later.splice(0), ...this.#given.values()];
		for (const job of waiting) job.drop();
		this.#given.clear();
		for (const end of [...this.#early, ...this.#open]) end();
	}
}
