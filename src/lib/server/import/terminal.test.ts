import { PassThrough } from 'node:stream';
import { expect, it } from 'vitest';
import { askInTerminal } from './terminal.ts';

/** A terminal where someone types this, and all that it showed. */
function aTerminal(typed: string) {
	const [input, output] = [new PassThrough(), new PassThrough()];
	let shown = '';
	output.on('data', (chunk: Buffer) => (shown += chunk.toString()));
	setTimeout(() => input.write(`${typed}\r`), 10);
	return { given: { input, output, terminal: true }, shown: () => shown };
}

it('asks, and gives what was typed', async () => {
	const { given, shown } = aTerminal(' plan.example ');
	expect(await askInTerminal('Address: ', given)).toBe('plan.example');
	expect(shown()).toContain('Address: ');
	expect(shown()).toContain('plan.example');
});

it('never shows what is typed when it is a secret', async () => {
	const { given, shown } = aTerminal('made-up-secret');
	expect(await askInTerminal('Key: ', { ...given, hidden: true })).toBe('made-up-secret');
	expect(shown()).toContain('Key: ');
	expect(shown()).not.toContain('made');
	expect(shown()).not.toContain('secret');
});
