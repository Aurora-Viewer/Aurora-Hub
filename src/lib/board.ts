// What a list of posts is made of, shared by the pages and the server.

/** The two lists residents see. The word is also the page's address. */
export const BOARDS = ['problems', 'ideas'] as const;
export type Board = (typeof BOARDS)[number];

export const KINDS = ['problem', 'idea'] as const;
export type Kind = (typeof KINDS)[number];

/** The life of a post, in order (docs/DESIGN.md, "Statuses"). */
export const STATUSES = [
	'new',
	'review',
	'planned',
	'working',
	'fixed',
	'released',
	'declined'
] as const;
export type Status = (typeof STATUSES)[number];

export const SORTS = ['popular', 'new', 'fixed'] as const;
export type Sort = (typeof SORTS)[number];

/** One line of a list. */
export interface PostRow {
	id: number;
	kind: Kind;
	title: string;
	excerpt: string;
	status: Status;
	/** The version that has it, once released. */
	releasedIn: string | null;
	votes: number;
	/** The person who reads this said "Me too" or "I want this". */
	voted: boolean;
	comments: number;
}

export const ROWS_PER_PAGE = 20;
/** The longest list one address can ask for: "Show more" stops there. */
export const MOST_ROWS = 400;
export const LONGEST_SEARCH = 100;

export function kindOf(board: Board): Kind {
	return board === 'ideas' ? 'idea' : 'problem';
}

export function boardOf(kind: Kind): Board {
	return kind === 'idea' ? 'ideas' : 'problems';
}

export function otherBoard(board: Board): Board {
	return board === 'ideas' ? 'problems' : 'ideas';
}

export interface BoardSearch {
	/** What was typed, as shown in the search box. */
	text: string;
	sort: Sort;
	rows: number;
}

/** Reads a list's address. Whatever is odd in it becomes the default, never an error. */
export function readSearch(params: URLSearchParams): BoardSearch {
	const sort = SORTS.find((known) => known === params.get('sort')) ?? 'popular';
	const asked = Number(params.get('rows'));
	const rows =
		Number.isInteger(asked) && asked > ROWS_PER_PAGE ? Math.min(asked, MOST_ROWS) : ROWS_PER_PAGE;
	return { text: (params.get('q') ?? '').trim().slice(0, LONGEST_SEARCH), sort, rows };
}

/** The end of a list's address, without what is already the default. */
export function writeSearch(search: Partial<BoardSearch>): '' | `?${string}` {
	const params = new URLSearchParams();
	if (search.text) params.set('q', search.text);
	if (search.sort && search.sort !== 'popular') params.set('sort', search.sort);
	if (search.rows && search.rows > ROWS_PER_PAGE) params.set('rows', String(search.rows));
	const text = params.toString();
	return text ? `?${text}` : '';
}
