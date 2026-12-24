import type { BroughtArticle, BroughtPost } from '#lib/import.ts';
import { cutInParts, type Arrived, type ArticleArrived, type Named } from '#lib/importing.ts';
import {
	isReadable,
	picturesOf,
	picturesOfArticle,
	readFolder,
	type Failed,
	type Folder
} from './folder.ts';
import { send, type Sent } from './sending.ts';

// The import, seen from the page: it reads the folder, then sends the posts a few at a time and the
// pictures one by one. The hub knows what it has already, so that everything can be sent again.

/** One that did not come after another: it is not about them any more. */
const TOO_MANY = 3;

/** A picture that the hub lacks: its file, what it is of, and what its address says. */
interface Waiting {
	file: string;
	of: Named;
	at: Record<string, string>;
}

export interface Addresses {
	posts: string;
	article: string;
	picture: (at: Record<string, string>) => string;
}

/** The words the page has for each. */
export type ImporterIs =
	| 'waiting'
	| 'reading'
	/** The folder is read: it can start. */
	| 'ready'
	| 'running'
	/** It waits for the last answer. */
	| 'stopping'
	/** Someone stopped it, or nothing answers. It goes on from there. */
	| 'stopped'
	| 'silent'
	| 'done';

export class Importer {
	is = $state<ImporterIs>('waiting');
	/** Why a folder is not the one. */
	wrong = $state<'none' | 'unreadable'>();
	folder = $state.raw<Folder>();
	/** The hub does not answer, and it tries again by itself. */
	again = $state(false);
	/** Those that left, whatever became of them. */
	posts = $state(0);
	pictures = $state(0);
	articles = $state(0);
	added = $state(0);
	changed = $state(0);
	addedArticles = $state(0);
	addedPictures = $state(0);
	failed = $state.raw<Failed[]>([]);
	/** What it works on. */
	readonly doing = $derived(this.posts < (this.folder?.posts.length ?? 0) ? 'posts' : 'pictures');
	/** How far it is, from 0 to 1. */
	readonly part = $derived.by(() => {
		if (!this.folder) return 0;
		const { posts, articles, pictures } = this.folder;
		const all = posts.length + articles.length + pictures;
		return all ? (this.posts + this.articles + this.pictures) / all : 1;
	});

	readonly #addresses: Addresses;
	/** The hub is open, or one has to sign in: the page says it. */
	readonly #onclosed: () => void;
	readonly #tries: number[] | undefined;
	#parts: BroughtPost[][] = [];
	#articles: BroughtArticle[] = [];
	#waiting: Waiting[] = [];
	#inARow = 0;
	#stop = new AbortController();

	constructor(addresses: Addresses, onclosed: () => void, tries?: number[]) {
		this.#addresses = addresses;
		this.#onclosed = onclosed;
		this.#tries = tries;
	}

	/** Reads what someone chose. The pictures stay where they are until their turn comes. */
	async choose(files: File[]): Promise<void> {
		if (files.length === 0) return;
		this.is = 'reading';
		this.wrong = undefined;
		this.folder = undefined;
		const folder = await readFolder(files);
		if (typeof folder === 'string') {
			this.wrong = folder;
			this.is = 'waiting';
			return;
		}
		this.folder = folder;
		this.restart();
	}

	/** The same folder, from its first post: what it had brought is not on the hub any more. */
	restart(): void {
		if (!this.folder) return;
		const { posts, articles, refused } = this.folder;
		this.#parts = cutInParts(posts);
		this.#articles = [...articles];
		this.#waiting = [];
		this.posts = this.articles = this.pictures = 0;
		this.added = this.changed = this.addedArticles = this.addedPictures = 0;
		this.failed = refused;
		this.is = 'ready';
	}

	/** Starts, or goes on from where it was. */
	async go(): Promise<void> {
		this.#stop = new AbortController();
		this.#inARow = 0;
		this.is = 'running';
		let end: ImporterIs | undefined;
		while (!end) end = this.#stop.signal.aborted ? 'stopped' : await this.#next();
		this.again = false;
		this.is = end;
	}

	stop(): void {
		if (this.is === 'running') this.is = 'stopping';
		this.#stop.abort();
	}

	/** The next part, or the next picture. Says where it ends, when it does. */
	#next(): Promise<ImporterIs | undefined> {
		const [part] = this.#parts;
		if (part) return this.#sendPosts(part);
		const [article] = this.#articles;
		if (article) return this.#sendArticle(article);
		const [picture] = this.#waiting;
		if (picture) return this.#sendPicture(picture);
		return Promise.resolve('done');
	}

	#send<Answer>(address: string, request: RequestInit): Promise<Sent<Answer>> {
		return send<Answer>(address, request, {
			signal: this.#stop.signal,
			onwait: (waiting) => (this.again = waiting),
			...(this.#tries && { again: this.#tries })
		});
	}

	/** What stops everything. Nothing when only this one did not go. */
	#ends(sent: Sent<unknown>): ImporterIs | undefined {
		if (sent.is === 'stopped') return 'stopped';
		if (sent.is === 'closed') {
			this.#onclosed();
			return 'stopped';
		}
		// "No" is an answer too: it is about this one only.
		if (sent.is === 'done' || sent.is === 'refused') this.#inARow = 0;
		else this.#inARow++;
		return sent.is === 'silent' || this.#inARow >= TOO_MANY ? 'silent' : undefined;
	}

	#sendJson<Answer>(address: string, what: unknown): Promise<Sent<Answer>> {
		const headers = { 'content-type': 'application/json' };
		return this.#send(address, { method: 'POST', headers, body: JSON.stringify(what) });
	}

	async #sendPosts(part: BroughtPost[]): Promise<ImporterIs | undefined> {
		const sent = await this.#sendJson<Arrived[]>(this.#addresses.posts, {
			project: this.folder?.project,
			posts: part
		});
		const end = this.#ends(sent);
		if (end) return end;
		if (sent.is !== 'done' && part.length > 1) {
			// One of them is why: each goes alone, and the others come.
			this.#parts.splice(0, 1, ...part.map((one) => [one]));
			this.#inARow = 0;
			return undefined;
		}
		this.#parts.shift();
		for (const [turn, one] of part.entries()) {
			this.#keep(one, sent.is === 'done' ? sent.answer[turn] : undefined);
		}
		return undefined;
	}

	#keep(one: BroughtPost, arrived: Arrived | undefined): void {
		const { source, number } = one;
		this.posts++;
		if (!arrived || arrived.is === 'refused') {
			this.pictures += picturesOf(one);
			this.#fail({ source, number, why: arrived?.why ?? 'failed' });
			return;
		}
		if (arrived.is === 'new') this.added++;
		if (arrived.is === 'changed') this.changed++;
		this.pictures += picturesOf(one) - arrived.lacks.length;
		for (const { comment, place } of arrived.lacks) {
			const files =
				comment === undefined
					? one.pictures
					: one.comments.find((each) => each.number === comment)?.pictures;
			const at: Record<string, string> = { source, number: String(number), place: String(place) };
			if (comment !== undefined) at.comment = String(comment);
			this.#waiting.push({ file: files?.[place] ?? '', of: { source, number }, at });
		}
	}

	async #sendArticle(one: BroughtArticle): Promise<ImporterIs | undefined> {
		const { slug } = one;
		const sent = await this.#sendJson<ArticleArrived>(this.#addresses.article, one);
		const end = this.#ends(sent);
		if (end) return end;
		this.#articles.shift();
		this.articles++;
		const arrived = sent.is === 'done' ? sent.answer : undefined;
		if (!arrived || arrived.is === 'refused') {
			this.pictures += picturesOfArticle(one);
			this.#fail({ slug, why: arrived?.why ?? 'failed' });
			return undefined;
		}
		if (arrived.is === 'new') this.addedArticles++;
		this.pictures += picturesOfArticle(one) - arrived.lacks.length;
		for (const { file, cover } of arrived.lacks) {
			const at = { article: slug, file, cover: cover ? 'yes' : 'no' };
			this.#waiting.push({ file, of: { slug }, at });
		}
		return undefined;
	}

	async #sendPicture({ file: name, of, at }: Waiting): Promise<ImporterIs | undefined> {
		const file = this.folder?.files.get(name);
		let why: Failed['why'] | undefined = file ? undefined : 'missing';
		if (file) {
			const headers = { 'content-type': 'application/octet-stream' };
			const sent = await this.#send<{ came: string }>(this.#addresses.picture(at), {
				method: 'PUT',
				headers,
				body: file
			});
			// A file that someone moved meanwhile cannot be read any more: it is not the network.
			const isGone = sent.is === 'silent' && !(await isReadable(file));
			const end = isGone ? undefined : this.#ends(sent);
			if (end) return end;
			if (sent.is === 'done') this.addedPictures += sent.answer.came === 'added' ? 1 : 0;
			else why = isGone ? 'missing' : sent.is === 'refused' ? 'no-picture' : 'failed';
		}
		this.#waiting.shift();
		this.pictures++;
		if (why) this.#fail({ ...of, picture: true, why });
		return undefined;
	}

	#fail(one: Failed): void {
		this.failed = [...this.failed, one];
	}
}
