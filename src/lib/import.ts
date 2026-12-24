import type { BlogKind } from './blog.ts';
import type { Kind, Source, Status } from './board.ts';
import type { Locale } from './i18n/index.ts';

// What the import brings (docs/SPEC.md, section 12). scripts/import writes it on a PC, from the boards
// before the hub, and the page of the founders sends it here in small parts. It never has a name nor
// an e-mail address.

export interface BroughtComment {
	/** Its number on that board. */
	number: number;
	/** When it was written, as an ISO date. */
	at: string;
	/** Markdown, as people write it on the hub. */
	body: string;
	/** Someone of the team wrote it. */
	team: boolean;
	/** The number of the GitHub account that wrote it. */
	account?: number;
	/** The files of its pictures, in their order, beside the list. */
	pictures: string[];
}

export interface BroughtPost {
	source: Source;
	number: number;
	kind: Kind;
	status: Status;
	title: string;
	body: string;
	steps?: string;
	viewer?: string;
	why?: string;
	at: string;
	/** How many people voted for it there, its author too. */
	votes: number;
	team: boolean;
	account?: number;
	/** What the team said last there, with its status: why it is not planned, for one. */
	said?: { text: string; at: string };
	pictures: string[];
	comments: BroughtComment[];
}

/** An article of the former site. It is known by its address: it never comes twice. */
export interface BroughtArticle {
	/** The end of its address, that the hub keeps. */
	slug: string;
	kind: BlogKind;
	/** When it was published. */
	at: string;
	/** Free to share: CC BY 4.0. */
	free: boolean;
	cover?: { file: string; says: string };
	/** Markdown. A picture is a line of its own with its file: "![what it shows](picture:file.webp)". */
	texts: { language: Locale; title: string; summary: string; body: string }[];
	/** The files of its texts, without the cover. */
	pictures: string[];
}

/** posts.json: its pictures are in the folder "pictures" beside it. */
export interface Brought {
	/** The project of the issues, "Aurora-Viewer/Aurora-Viewer". */
	project: string;
	/** The oldest first: they get their numbers on the hub in that order. */
	posts: BroughtPost[];
	articles: BroughtArticle[];
}
