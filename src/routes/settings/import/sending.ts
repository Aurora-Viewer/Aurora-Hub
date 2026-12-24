// Sends one thing after the other to the hub, and tries again by itself: a lost network or an update of
// the server lasts a moment, and an import a while.

/** How long to wait before each new try, in milliseconds. Then it stops, and a person goes on. */
export const AGAIN = [2_000, 5_000, 10_000, 20_000, 30_000];
/** An answer that takes longer does not come any more. */
const LONGEST = 120_000;

export type Sent<Answer> =
	| { is: 'done'; answer: Answer }
	/** The hub does not want this one: the next ones may go. */
	| { is: 'refused'; status: number }
	/** Something went wrong with this one, each time. */
	| { is: 'failed' }
	/** Nothing answers. */
	| { is: 'silent' }
	/** The maintenance is over, or one is not signed in any more. */
	| { is: 'closed' }
	| { is: 'stopped' };

interface Options {
	/** Someone pressed "Stop", or left the page. */
	signal: AbortSignal;
	/** It waits before the next try, or not any more. */
	onwait: (waiting: boolean) => void;
	again?: number[];
}

/** Waits a while, or until someone stops it. */
const wait = (time: number, signal: AbortSignal) =>
	new Promise<void>((over) => {
		const end = () => {
			clearTimeout(timer);
			signal.removeEventListener('abort', end);
			over();
		};
		const timer = setTimeout(end, time);
		signal.addEventListener('abort', end);
	});

export async function send<Answer>(
	address: string,
	request: RequestInit,
	{ signal, onwait, again = AGAIN }: Options
): Promise<Sent<Answer>> {
	let last: 'failed' | 'silent';
	for (let turn = 0; ; turn++) {
		if (signal.aborted) return { is: 'stopped' };
		try {
			// What left is not taken back by "Stop": its answer says what became of it.
			const answer = await fetch(address, {
				...request,
				redirect: 'manual',
				signal: AbortSignal.timeout(LONGEST)
			});
			onwait(false);
			if (answer.ok) return { is: 'done', answer: (await answer.json()) as Answer };
			// The page to sign in, another role, an open hub.
			if (answer.type === 'opaqueredirect' || [401, 403, 409].includes(answer.status)) {
				return { is: 'closed' };
			}
			if (answer.status < 500) return { is: 'refused', status: answer.status };
			// What stands in front of the hub answers for it while it starts again.
			last = answer.status === 500 ? 'failed' : 'silent';
		} catch {
			last = 'silent';
		}
		const time = again[turn];
		if (time === undefined) {
			onwait(false);
			return { is: last };
		}
		onwait(true);
		await wait(time, signal);
	}
}
