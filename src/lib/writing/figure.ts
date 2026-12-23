import type { Node } from 'prosemirror-model';
import type { EditorView, NodeView } from 'prosemirror-view';
import { LONGEST_DESCRIPTION } from '../blog.ts';
import type { ArticlePicture } from './markdown.ts';

/** What an article needs besides its text. Its pictures are between its paragraphs. */
export interface Article {
	/** Whether a picture of this number was added to it. */
	has: (id: string) => boolean;
	/** Where this browser finds one. */
	address: (id: string) => string;
	words: { describe: string; remove: string };
}

/** A picture where it is written: under it, what it shows, for who cannot see it. */
export class Figure implements NodeView {
	readonly dom = document.createElement('figure');
	readonly #says = document.createElement('input');

	constructor(
		node: Node,
		view: EditorView,
		at: () => number | undefined,
		{ address, words }: Article
	) {
		const { id, says } = node.attrs as ArticlePicture;
		const image = document.createElement('img');
		image.src = address(id);
		image.alt = '';
		// Dragged, a browser takes it for a new file.
		image.draggable = false;
		this.#says.type = 'text';
		this.#says.maxLength = LONGEST_DESCRIPTION;
		this.#says.value = says;
		this.#says.placeholder = words.describe;
		this.#says.ariaLabel = words.describe;
		this.#says.addEventListener('input', () => {
			const place = at();
			if (place === undefined) return;
			view.dispatch(view.state.tr.setNodeAttribute(place, 'says', this.#says.value));
		});
		this.#says.addEventListener('keydown', (event) => {
			// It would send the form around it.
			if (event.key === 'Enter') event.preventDefault();
		});
		const remove = document.createElement('button');
		remove.type = 'button';
		remove.textContent = words.remove;
		remove.addEventListener('click', () => {
			const place = at();
			if (place === undefined) return;
			view.dispatch(view.state.tr.delete(place, place + 1));
			view.focus();
		});
		const under = document.createElement('div');
		under.append(this.#says, remove);
		this.dom.contentEditable = 'false';
		this.dom.append(image, under);
	}

	update(node: Node): boolean {
		const { says } = node.attrs as Partial<ArticlePicture>;
		if (says === undefined) return false;
		// Undone, or changed from elsewhere. The cursor of who types in it does not move.
		if (this.#says.value !== says) this.#says.value = says;
		return true;
	}

	/** What happens under the picture is not for the text. */
	stopEvent(event: Event): boolean {
		return event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement;
	}

	ignoreMutation(): boolean {
		return true;
	}
}
