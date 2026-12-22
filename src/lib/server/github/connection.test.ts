import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { readActivity } from '../activity.ts';
import type { Database } from '../db/index.ts';
import { person, setting } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import {
	disconnect,
	findPlace,
	keepApp,
	readConnection,
	readState,
	type Means
} from './connection.ts';
import { pretendGitHub } from './pretend.ts';

let db: Database;
let founder: { id: string };
const means: Means = {
	out: pretendGitHub,
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true
};
const PROJECT = 'Aurora-Viewer/Made-Up';

beforeAll(async () => {
	db = await openForTests();
	const [added] = await db
		.insert(person)
		.values({ username: 'the.founder', role: 'founder' })
		.returning({ id: person.id });
	founder = added!;
});

const log = async () =>
	(await readActivity(db, 5)).rows.flatMap(({ deed, who }) =>
		deed.is === 'github' ? [`${who ?? 'GitHub'} ${String(deed.connected)} ${deed.project}`] : []
	);

describe('connecting the hub to GitHub', () => {
	it('needs a server that has a way out', async () => {
		expect(await readState(db, undefined, 'word')).toEqual({ is: 'unreachable' });
	});

	it('starts with a button that asks GitHub to make the app', async () => {
		const state = await readState(db, means, 'word');
		if (state.is !== 'none') throw new Error(state.is);
		expect(state.form.method).toBe('POST');
		expect(state.form.action).toBe(
			'https://github.com/organizations/Aurora-Viewer/settings/apps/new?state=word'
		);
		expect(JSON.parse(state.form.fields.manifest ?? '')).toMatchObject({
			name: 'Aurora Hub (test)',
			redirect_url: 'https://hub.example/settings/github/made'
		});
	});

	it('then asks for the project', async () => {
		await keepApp(db, means, 'word');
		expect(await readState(db, means, 'word')).toEqual({
			is: 'no-project',
			choose: 'https://github.com/apps/aurora-hub-made-up/installations/new'
		});
	});

	it('keeps no key that a copy of the database would give away', async () => {
		const kept = await db.select().from(setting).where(eq(setting.name, 'github-app'));
		expect(kept).toHaveLength(1);
		expect(JSON.stringify(kept)).not.toMatch(/PRIVATE|made up/);
		// On another server, there is no app.
		expect(await readConnection(db, { ...means, key: randomBytes(32) })).toBeUndefined();
	});

	it('is connected once GitHub says which project it is, and the log has it once', async () => {
		const connection = (await readConnection(db, means))!;
		await findPlace(db, connection, founder);
		await findPlace(db, (await readConnection(db, means))!, undefined);
		expect(await readState(db, means, 'word')).toMatchObject({
			is: 'connected',
			project: PROJECT,
			answers: true
		});
		expect(await log()).toEqual([`the.founder true ${PROJECT}`]);
	});

	it('is over when GitHub has no project for it any more', async () => {
		const connection = (await readConnection(db, means))!;
		connection.app.findPlace = () => Promise.resolve(undefined);
		await findPlace(db, connection, undefined);
		expect(await readState(db, means, 'word')).toMatchObject({ is: 'no-project' });
		expect(await log()).toEqual([`GitHub false ${PROJECT}`, `the.founder true ${PROJECT}`]);
	});

	it('forgets it all when a founder disconnects it', async () => {
		await disconnect(db, founder);
		expect(await readConnection(db, means)).toBeUndefined();
		expect(await readState(db, means, 'word')).toMatchObject({ is: 'none' });
	});
});
