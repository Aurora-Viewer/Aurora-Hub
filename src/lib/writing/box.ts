/** What the page around Editor.svelte can ask of it. */
export interface WritingBox {
	focus: () => void;
	/** Empties it, once it is sent. */
	clear: () => void;
	/** Puts a text in it, in the place of the one it has. */
	open: (text: string) => void;
}

/** What the page of a private request can ask of ReplyBox.svelte. */
export interface AnsweringBox {
	focus: () => void;
	/** Puts a text after the one that is there. */
	add: (text: string) => void;
}

/** What is in it, to know that there is something to lose. */
export interface Written {
	text: string;
	pictures: number;
}
