import type { ToolLine } from '../../agents.ts';
import { can, type Holder } from '../../roles.ts';
import { MinuteLimit } from '../limit.ts';
import { archiveTools } from './archive.ts';
import { readsPosts } from './read-posts.ts';
import { readsWork } from './read-work.ts';
import { Refused } from './refused.ts';
import { readTaken } from './takes.ts';
import type { Desk, Tool } from './tool.ts';
import { writes } from './write.ts';

/** Everything an agent can do on the hub (docs/SPEC.md, section 11). What is not here stays with people. */
export const TOOLS: readonly Tool[] = [
	...readsPosts,
	...readsWork,
	...archiveTools,
	...writes
].sort((a, b) => (a.writes === b.writes ? 0 : a.writes ? 1 : -1));

/** Of all the agents of one person, in a minute. */
export const MOST_READS = 60;
export const MOST_CHANGES = 10;
const reads = new MinuteLimit();
const changes = new MinuteLimit();

interface User {
	person: Holder;
	writes: boolean;
}

/** Whether this agent has it: nothing else is in its list. */
export const mayUse = ({ person, writes }: User, one: Tool): boolean =>
	(!one.writes || writes) && (!one.right || can(person, one.right));

/** Does what an agent asks for, or says why not. */
export async function use(desk: Desk, one: Tool, given: unknown): Promise<object> {
	const { agent, now } = desk;
	if (one.writes && !agent.writes) {
		throw new Refused(403, 'This token only reads. Its owner can make one that writes.');
	}
	if (!mayUse(agent, one)) {
		throw new Refused(403, 'The role of the person you work for does not open this.');
	}
	const taken = readTaken(one.takes, given);
	const [limit, most] = one.writes ? [changes, MOST_CHANGES] : [reads, MOST_READS];
	const wait = limit.take(agent.person.id, most, now.getTime());
	if (wait) {
		const what = one.writes ? 'changes' : 'reads';
		const { seconds } = wait;
		throw new Refused(
			429,
			`At most ${String(most)} ${what} a minute. Wait ${String(seconds)} seconds.`,
			seconds
		);
	}
	return one.run(desk, taken);
}

/** The same list, for the page a person reads. */
export const toolLines = (): ToolLine[] =>
	TOOLS.map(({ name, title, about, method, path, writes = false, takes }) => ({
		name,
		title,
		about,
		method,
		path: `/api/v1${path}`,
		writes,
		takes: Object.entries(takes).map(([name, { about, needed = false }]) => ({
			name,
			about,
			needed
		}))
	}));
