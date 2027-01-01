import { writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { callEntry } from '../../src/lib/archive.ts';
import { readArchiveFile } from '../../src/lib/importing.ts';
import { each } from '../../src/lib/server/import/asking.ts';
import {
	openPlan,
	PlanTrouble,
	toEntry,
	type PlanComment,
	type PlanIssue
} from '../../src/lib/server/import/plan.ts';

// Reads what is still to do in It's a Plan, and writes the file that a founder gives to the page
// /settings/archive (docs/SPEC.md, section 12):
//
//     node scripts/import/read-plan.ts .scratch/archive.json
//
// It only reads: nothing changes there. It needs, in the environment of the terminal, PLAN_API_URL,
// PLAN_PROJECT ("team.AV") and PLAN_API_KEY, a key of whoever starts it. The key is written nowhere.
// PLAN_NAMES, "Ada, Brass Fox", has the names to take out of the texts wherever they are said.
//
//     node scripts/import/read-plan.ts --try 801
//
// reads one task, writes nothing and says how many comments and links it has, to compare with its page.

const [first, second] = process.argv.slice(2);
const trying = first === '--try' ? Number(second) : undefined;

/** Ends here, with a sentence. */
function stop(why: string): never {
	console.error(why);
	process.exit(1);
}

const given = (name: string): string =>
	process.env[name]?.trim() || stop(`${name} is not in the environment of this terminal.`);

/** Where the file goes. It has the work of the team: it never goes in the repository. */
function readPlace(): string {
	if (!first) stop('Which file? node scripts/import/read-plan.ts .scratch/archive.json');
	const file = resolve(first);
	const inside = relative(resolve(import.meta.dirname, '../..'), file);
	const isOutside = isAbsolute(inside) || /^\.\.(?:[\\/]|$)/.test(inside);
	if (isOutside || /^\.scratch[\\/]/.test(inside)) return file;
	return stop('This file must not go in the repository. Put it in .scratch, which git ignores.');
}

const plan = () =>
	openPlan({
		api: given('PLAN_API_URL'),
		project: given('PLAN_PROJECT'),
		key: given('PLAN_API_KEY')
	});

async function tryOne(number: number) {
	const from = plan();
	const [setup, all] = await Promise.all([from.setup(), from.board()]);
	const one = all.find((each) => each.sequenceNumber === number);
	if (!one) return stop(`There is no ${callEntry(number)} there.`);
	const { comments, links } = await from.more(one.id);
	const column = setup.columns.find(({ id }) => id === one.columnId)?.name ?? '?';
	const counts = `${String(comments.length)} comments, ${String(links.length)} links`;
	console.log(`${callEntry(number)}: in "${column}", ${counts}.`);
	console.log(toEntry(one, setup, { comments, links }, []) ? 'It would come.' : 'It stays there.');
}

/** The names of who wrote there, to take them out of the texts. */
const namesIn = (comments: PlanComment[]) => comments.flatMap(({ actorName }) => actorName ?? []);

async function readAll(file: string) {
	const from = plan();
	const [setup, all] = await Promise.all([from.setup(), from.board()]);
	const nothing = { comments: [], links: [] };
	const open = all.filter((one) => toEntry(one, setup, nothing, []));
	const stays = all.length - open.length;
	console.log(`${String(open.length)} tasks are open. ${String(stays)} are done or cancelled.`);

	let done = 0;
	const read = await each(
		open,
		async (one): Promise<[PlanIssue, Awaited<ReturnType<typeof from.more>>]> => {
			const more = await from.more(one.id);
			if (++done % 250 === 0) console.log(`${String(done)} of ${String(open.length)} read`);
			return [one, more];
		},
		4
	);
	const wrote = read.flatMap(([, { comments }]) => namesIn(comments));
	const names = [...new Set([...setup.people, ...wrote])].sort();
	const always = (process.env.PLAN_NAMES ?? '').split(',').map((name) => name.trim());
	const everywhere = always.filter(Boolean);
	// For who looks at this terminal only. They know who else is called by a first name in the texts.
	console.log(`Names taken out after an "@": ${names.join(', ') || 'none'}`);
	console.log(`Names taken out everywhere (PLAN_NAMES): ${everywhere.join(', ') || 'none'}`);
	const entries = read.flatMap(([one, more]) => {
		const entry = toEntry(one, setup, more, names, everywhere);
		return entry ? [entry] : [];
	});

	const text = JSON.stringify({ entries });
	// As the page will read it: what it would refuse is said here already.
	const { refused = [] } = readArchiveFile(text) ?? {};
	for (const { number, why } of refused)
		console.warn(`${callEntry(number ?? 0)} cannot come: ${why}`);
	await writeFile(file, text);

	const columns = Map.groupBy(entries, ({ column }) => column);
	for (const [column, those] of columns) console.log(`  ${column}: ${String(those.length)}`);
	const comments = entries.reduce((sum, one) => sum + one.comments.length, 0);
	console.log(`${String(entries.length)} tasks and ${String(comments)} comments are in ${file}`);
}

try {
	if (trying === undefined) await readAll(readPlace());
	else if (Number.isInteger(trying) && trying > 0) await tryOne(trying);
	else stop('Which task? node scripts/import/read-plan.ts --try 801');
} catch (reason) {
	if (!(reason instanceof PlanTrouble)) throw reason;
	stop(reason.message);
}
