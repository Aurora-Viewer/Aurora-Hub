import { onMount } from 'svelte';
import type { SubmitFunction } from '$app/forms';
import { beforeNavigate, goto } from '$app/navigation';
import type { BlogRefusal } from '#lib/blog.ts';

// Saves a form while one writes in it. What the hub does not have yet stays in the page: it tries
// again by itself, and nobody leaves the page before it is saved without being asked.

/** Where what is written is. */
export type Saving =
	| 'saved'
	/** One is still writing. */
	| 'waiting'
	| 'sending'
	| 'failed'
	| 'signed-out'
	/** Not like this. What is wrong is said where it is. */
	| 'refused'
	/** Someone else changed it: nothing is saved until one chooses. */
	| 'changed';

/** What the hub answers. */
export interface Answer {
	version?: string;
	why?: BlogRefusal;
}

interface Options<Known extends Answer> {
	/** What it was when it was read. */
	version: string;
	form: () => HTMLFormElement | undefined;
	/** How long after the last letter, in milliseconds. */
	wait: () => number;
	/** What the fields do not say by themselves. */
	fill?: (form: FormData) => void;
	onsaved?: (answer: Known) => void | Promise<void>;
	onrefused?: (answer: Known) => void;
	/** The question before leaving what is not saved. */
	leave: () => string;
}

/** Before it tries again: in 3 seconds, then in 10, then every 30. */
const AGAIN = [3_000, 10_000, 30_000];
/** An answer that takes longer does not come any more. */
const LONGEST = 60_000;

export class Saver<Known extends Answer = Answer> {
	is = $state<Saving>('saved');
	why = $state<BlogRefusal>();
	readonly #options: Options<Known>;
	#version: string;
	/** Something was written since the last time it left. */
	#dirty = false;
	#busy = false;
	#tries = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;
	/** Who waits for the next answer. */
	#waiting: (() => void)[] = [];

	/** Only while a component starts: it follows the page as long as the component is there. */
	constructor(options: Options<Known>) {
		this.#options = options;
		this.#version = options.version;
		this.#guard();
		onMount(() => {
			const online = () => {
				if (this.#dirty && !this.#busy) this.#send();
			};
			const hidden = () => {
				if (document.visibilityState === 'hidden') online();
			};
			const press = (event: KeyboardEvent) => {
				if (event.key !== 's' || !(event.ctrlKey || event.metaKey) || event.altKey) return;
				event.preventDefault();
				online();
			};
			addEventListener('online', online);
			addEventListener('keydown', press);
			document.addEventListener('visibilitychange', hidden);
			return () => {
				clearTimeout(this.#timer);
				removeEventListener('online', online);
				removeEventListener('keydown', press);
				document.removeEventListener('visibilitychange', hidden);
			};
		});
	}

	/** Something was written. */
	touched(): void {
		this.#dirty = true;
		if (this.#busy || !['saved', 'waiting', 'refused'].includes(this.is)) return;
		this.is = 'waiting';
		this.why = undefined;
		this.#sendIn(this.#options.wait());
	}

	/** Saves what is left, and says whether all of it is saved. */
	async flush(): Promise<boolean> {
		while (this.#dirty || this.#busy) {
			if (this.is === 'changed') return false;
			const answered = new Promise<void>((done) => this.#waiting.push(done));
			if (!this.#busy) this.#send();
			await answered;
			if (this.is !== 'saved' && this.is !== 'waiting') return false;
		}
		return true;
	}

	/** Someone else changed it: one's own goes over it, once one has seen it. */
	keepMine(version: string): void {
		this.#version = version;
		this.is = 'waiting';
		this.#send();
	}

	takeTheirs(version: string): void {
		this.#version = version;
		this.#dirty = false;
		this.is = 'saved';
		this.why = undefined;
	}

	/** For the form that it saves. */
	submit: SubmitFunction = ({ formData, cancel, controller }) => {
		if (this.#busy || this.is === 'changed') {
			cancel();
			return;
		}
		clearTimeout(this.#timer);
		this.#busy = true;
		this.#dirty = false;
		// What went wrong stays in sight until it goes well.
		if (this.is !== 'failed' && this.is !== 'signed-out') this.is = 'sending';
		formData.set('version', this.#version);
		this.#options.fill?.(formData);
		const late = setTimeout(() => {
			controller.abort();
			this.#fail('failed');
			this.#answer();
		}, LONGEST);
		return async ({ result }) => {
			clearTimeout(late);
			if (result.type === 'success') await this.#save(result.data as Known);
			else if (result.type === 'failure') this.#refuse(result.data as Known);
			// The hub sends to the sign-in page.
			else this.#fail(result.type === 'redirect' ? 'signed-out' : 'failed');
			this.#answer();
		};
	};

	/** For another form of the page: what is written is saved first. */
	first: SubmitFunction = async ({ cancel }) => {
		if (!(await this.flush())) cancel();
	};

	async #save(answer: Known): Promise<void> {
		if (answer.version) this.#version = answer.version;
		this.#tries = 0;
		this.is = 'saved';
		this.why = undefined;
		await this.#options.onsaved?.(answer);
	}

	#refuse(answer: Known): void {
		// It is saved, but the rest of what was asked is not done.
		if (answer.version) this.#version = answer.version;
		else this.#dirty = true;
		this.#tries = 0;
		this.why = answer.why;
		if (answer.why === 'changed') this.is = 'changed';
		else this.is = answer.version ? 'saved' : 'refused';
		this.#options.onrefused?.(answer);
	}

	#fail(is: 'failed' | 'signed-out'): void {
		this.#dirty = true;
		this.is = is;
		this.#sendIn(AGAIN[Math.min(this.#tries, AGAIN.length - 1)] ?? 0);
		this.#tries++;
	}

	#answer(): void {
		this.#busy = false;
		if (this.#dirty && this.is === 'saved') {
			this.is = 'waiting';
			this.#sendIn(this.#options.wait());
		}
		for (const done of this.#waiting.splice(0)) done();
	}

	#send(): void {
		clearTimeout(this.#timer);
		this.#options.form()?.requestSubmit();
	}

	#sendIn(time: number): void {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => {
			this.#send();
		}, time);
	}

	/** Another page waits until it is saved. */
	#guard(): void {
		let going = false;
		beforeNavigate((navigation) => {
			if (going || !(this.#dirty || this.#busy)) return;
			navigation.cancel();
			const { type, to, willUnload } = navigation;
			void this.flush().then((done) => {
				// The browser asks by itself.
				if (type === 'leave' || !to || (!done && !confirm(this.#options.leave()))) return;
				going = true;
				if (type === 'popstate') history.go(navigation.delta);
				else if (willUnload) location.assign(to.url);
				// It is where they were going.
				// eslint-disable-next-line svelte/no-navigation-without-resolve
				else void goto(to.url, { reset: !isHere(to.url) }).finally(() => (going = false));
			});
		});
	}
}

/** The same step of the same post: the page does not move. */
const isHere = ({ pathname, searchParams }: URL) =>
	pathname === location.pathname &&
	searchParams.get('step') === new URLSearchParams(location.search).get('step');
