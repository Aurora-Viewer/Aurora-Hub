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
}

/** No object came to do it. */
export class ObjectAway extends Error {}

export type Task = { id: string; who: string } | { id: string; tell: string; text: string };

/** How long a question stays open. The object gives up after 60 seconds. */
export const HOLD = 25_000;
/** How long someone waits in front of "Sending your code…". */
export const PATIENCE = 12_000;
/** After this, a name nobody answered for is given to the next object that calls. */
const ASK_AGAIN = 5_000;
/** An object calls much more often than that. */
export const SILENCE = 60_000;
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
	/** Names given to an object that has not answered yet. */
	#given = new Map<string, Job>();
	/** Ends the questions left open. */
	#open = new Set<() => void>();
	#lastCall = Date.now();
	#closed = false;

	who(name: string): Promise<Avatar | null> {
		return this.#ask({ id: randomUUID(), who: name });
	}

	async tell(avatarKey: string, text: string): Promise<void> {
		await this.#ask({ id: randomUUID(), tell: avatarKey, text });
	}

	#ask(task: Task): Promise<Avatar | null> {
		const silent = this.#open.size === 0 && Date.now() - this.#lastCall > SILENCE;
		if (silent || this.#closed || this.#queue.length >= LONGEST_QUEUE) {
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
			const giveUp = setTimeout(() => {
				this.#queue = this.#queue.filter((other) => other !== job);
				this.#given.delete(task.id);
				job.drop();
			}, PATIENCE);
			this.#wait(job);
		});
	}

	#wait(job: Job): void {
		this.#queue.push(job);
		const [first] = this.#open;
		first?.();
	}

	/** What an object answers about a name. Answers nobody waits for any more are ignored. */
	answer(id: string, avatar: Avatar | null): void {
		this.#given.get(id)?.done(avatar);
		this.#given.delete(id);
	}

	/** An object asks for work: at once when there is some, else when it comes. */
	async next(gone: AbortSignal): Promise<Task[]> {
		this.#lastCall = Date.now();
		if (this.#queue.length === 0 && !this.#closed && !gone.aborted) {
			await new Promise<void>((resolve) => {
				const end = () => {
					clearTimeout(timer);
					this.#open.delete(end);
					gone.removeEventListener('abort', end);
					resolve();
				};
				const timer = setTimeout(end, HOLD);
				this.#open.add(end);
				gone.addEventListener('abort', end);
			});
			this.#lastCall = Date.now();
		}
		return gone.aborted ? [] : this.#give();
	}

	#give(): Task[] {
		const jobs = this.#queue.splice(0, TASKS_AT_ONCE);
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
		for (const job of [...this.#queue.splice(0), ...this.#given.values()]) job.drop();
		this.#given.clear();
		for (const end of [...this.#open]) end();
	}
}
