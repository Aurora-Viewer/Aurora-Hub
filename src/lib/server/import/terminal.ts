import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

// What a script asks whoever started it. Only scripts/import uses it, on a PC.

interface Options {
	/** A key: nothing of it is shown while one types or pastes it. */
	hidden?: boolean;
	input?: NodeJS.ReadableStream;
	output?: NodeJS.WritableStream;
	terminal?: boolean;
}

export async function askInTerminal(
	question: string,
	{
		hidden = false,
		input = process.stdin,
		output = process.stdout,
		terminal = process.stdin.isTTY
	}: Options = {}
): Promise<string> {
	let isQuiet = false;
	const shown = new Writable({
		write(chunk: Buffer, _, done) {
			if (!isQuiet) output.write(chunk);
			done();
		}
	});
	const lines = createInterface({ input, output: shown, terminal, historySize: 0 });
	try {
		const answer = lines.question(question);
		// The question is there: from now on, what is typed is not.
		isQuiet = hidden;
		return (await answer).trim();
	} finally {
		lines.close();
		if (hidden) output.write('\n');
	}
}
