import { can, leads } from '../../roles.ts';
import { readIssueNumber, type NotOnGitHub, type OnGitHub, type Subject } from '../../github.ts';
import { isTaskOver } from '../../tasks.ts';
import type { Database } from '../db/index.ts';
import { lockEpic } from '../epics.ts';
import { isFrozen } from '../freeze.ts';
import type { Person } from '../sign-in/sessions.ts';
import { lockTask } from '../tasks.ts';
import { SiteAway } from '../way-out.ts';
import { readConnection, readPlace, type Means } from './connection.ts';
import { giveIssue, isOpenIssue, readIssue, whoHas, type Given } from './issues.ts';

// How a task or an epic gets its issue on GitHub (docs/SPEC.md, 7.4). For a post, the team says yes to
// it at the same time: startWork, in steps.ts.

type By = Pick<Person, 'id' | 'role' | 'rights'>;
type Planned = Exclude<Subject, number>;

/** An epic is changed by who manages epics, and by nobody else. */
const mayChange = (by: By, about: Planned) => can(by, 'task' in about ? 'tasks' : 'epics');

/** Why not, and the status of the answer. */
type Refused = NotOnGitHub & { status: number };

/** Someone wants an issue that is on GitHub already: the one with that number, or why not. */
export async function findIssue(
	db: Database,
	means: Means | undefined,
	typed: string
): Promise<Refused | (Given & { number: number })> {
	const number = readIssueNumber(typed);
	if (!number) return { status: 400, why: 'issue' };
	const connection = means && (await readConnection(db, means));
	if (!connection?.place) return { status: 409, why: 'failed' };
	const { place } = connection;
	const { project } = place;
	const by = await whoHas(db, { project, number });
	if (by) return { status: 409, why: 'taken', by };
	try {
		const isThere = await isOpenIssue({ ...connection, place }, number);
		return isThere ? { project, number } : { status: 400, why: 'issue' };
	} catch (reason) {
		if (reason instanceof SiteAway) return { status: 503, why: 'away' };
		throw reason;
	}
}

/** How it went, or why not. */
type Put = 'done' | 'gone' | 'changed' | 'not-theirs' | Refused;

/** "Create issue", on the page of a task or of an epic. `anyway` is for a founder, during a freeze. */
export async function createIssue(
	db: Database,
	by: By,
	about: Planned,
	anyway: boolean,
	now = new Date()
): Promise<Put> {
	const place = await readPlace(db);
	if (!place) return { status: 409, why: 'failed' };
	return give(db, by, about, { project: place.project, anyway }, now);
}

/** "Link it": the issue is there already, and someone typed its number or its address. */
export async function linkIssue(
	db: Database,
	means: Means | undefined,
	by: By,
	about: Planned,
	typed: string,
	now = new Date()
): Promise<Put> {
	const found = await findIssue(db, means, typed);
	return 'why' in found ? found : give(db, by, about, found, now);
}

async function give(db: Database, by: By, about: Planned, given: Given, now: Date): Promise<Put> {
	return db.transaction(async (step) => {
		const may = given.number ? can(by, 'link-github') : leads(by.role);
		if (!may || !mayChange(by, about)) return 'not-theirs';
		const found =
			'task' in about ? await lockTask(step, about.task) : await lockEpic(step, about.epic);
		if (!found) return 'gone';
		if ('column' in found ? isTaskOver(found.column) : found.closedAt) return 'changed';
		// An issue that is there already starts nothing new.
		const frozen = !given.number && (await isFrozen(step, about, now));
		const anyway = frozen && !!given.anyway && can(by, 'freeze');
		if (frozen && !anyway) return { status: 409, why: 'frozen' };
		return (await giveIssue(step, about, by, { ...given, anyway }, now)) ? 'done' : 'changed';
	});
}

/** What the page of a task or of an epic says of GitHub. Nothing until the hub is connected to it. */
export async function readOnGitHub(
	db: Database,
	about: Planned,
	by: By,
	/** Someone can still work on it. */
	isOpen: boolean,
	now = new Date()
): Promise<OnGitHub | undefined> {
	const [place, issue, frozen] = await Promise.all([
		readPlace(db),
		readIssue(db, about, by, now),
		isFrozen(db, about, now)
	]);
	if (!place && !issue) return undefined;
	const may = !!place && isOpen && !issue?.open && mayChange(by, about);
	return {
		issue,
		mayStart: may && leads(by.role),
		mayLink: may && can(by, 'link-github'),
		frozen
	};
}
