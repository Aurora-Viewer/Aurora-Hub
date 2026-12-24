import type { Source } from '#lib/board.ts';
import type { BroughtArticle, BroughtPost } from '#lib/import.ts';
import { readBrought, type Named, type NotBrought } from '#lib/importing.ts';

// The folder that a founder chooses: posts.json, and the pictures beside it. The browser reads the first
// one only: the pictures stay where they are until their turn comes.

/** What did not come, and why. A picture that is not in the folder is "missing". */
export interface Failed extends Named {
	/** A picture of the post, or of one of its comments. */
	picture?: true;
	why: NotBrought | 'missing' | 'no-picture';
}

/** What a folder has. */
export interface Folder {
	project: string;
	posts: BroughtPost[];
	articles: BroughtArticle[];
	comments: number;
	pictures: number;
	/** What cannot come as it is. */
	refused: Failed[];
	/** The pictures by their name. */
	files: ReadonlyMap<string, File>;
}

const count = <One>(all: One[], of: (one: One) => number) =>
	all.reduce((sum, one) => sum + of(one), 0);

export const picturesOf = ({ pictures, comments }: BroughtPost): number =>
	pictures.length + count(comments, (one) => one.pictures.length);

/** The cover can be in the text too. */
export const picturesOfArticle = ({ cover, pictures }: BroughtArticle): number =>
	new Set([...pictures, ...(cover ? [cover.file] : [])]).size;

const way = (file: File) => (file.webkitRelativePath || file.name).split('/');

/** What was chosen, or why it is not the one: no posts.json, or one that is something else. */
export async function readFolder(files: File[]): Promise<Folder | 'none' | 'unreadable'> {
	// The nearest one, when someone chose the folder it is in.
	const [list] = files
		.filter((file) => file.name === 'posts.json')
		.sort((a, b) => way(a).length - way(b).length);
	if (!list) return 'none';
	const read = readBrought(await list.text().catch(() => ''), new Date());
	if (!read) return 'unreadable';
	const { posts, articles } = read;
	const beside = [...way(list).slice(0, -1), 'pictures'].join('/');
	const pictures = files.filter((file) => way(file).slice(0, -1).join('/') === beside);
	return {
		...read,
		comments: count(posts, (one) => one.comments.length),
		pictures: count(posts, picturesOf) + count(articles, picturesOfArticle),
		files: new Map(pictures.map((file) => [file.name, file]))
	};
}

/** How many of a folder came before. */
export function countHere(posts: BroughtPost[], here: Record<Source, number[]>): number {
	const known = { fider: new Set(here.fider), github: new Set(here.github) };
	return posts.filter(({ source, number }) => known[source].has(number)).length;
}

/** A file that someone moved meanwhile cannot be read any more. */
export async function isReadable(file: File): Promise<boolean> {
	try {
		await file.slice(0, 1).arrayBuffer();
		return true;
	} catch {
		return false;
	}
}
