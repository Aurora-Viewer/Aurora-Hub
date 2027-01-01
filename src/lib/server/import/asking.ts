// How the scripts of the import ask another site: a few things at a time, and again when it fails. Only
// scripts/import uses it, on a PC.

/** A few at a time: these places have other people to answer. */
export async function each<Item, Read>(
	items: Item[],
	read: (item: Item) => Promise<Read>,
	most = 6
): Promise<Read[]> {
	const done: Read[] = [];
	const left = items.entries();
	await Promise.all(
		Array.from({ length: most }, async () => {
			for (const [turn, item] of left) done[turn] = await read(item);
		})
	);
	return done;
}

export const pause = (time: number): Promise<void> => new Promise((over) => setTimeout(over, time));

export async function again<Read>(ask: () => Promise<Read>, wait = pause): Promise<Read> {
	for (let turn = 1; ; turn++) {
		try {
			return await ask();
		} catch (reason) {
			if (turn === 4) throw reason;
			await wait(turn * 2000);
		}
	}
}
