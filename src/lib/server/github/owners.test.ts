import { describe, expect, it } from 'vitest';
import { isOwned, readOwners } from './owners.ts';

const owned = (text: string, ...paths: string[]) => isOwned(readOwners(text), paths);

describe('the files only some can approve', () => {
	it('are named from the start of the project, or anywhere', () => {
		expect(owned('/AGENTS.md @o/team', 'AGENTS.md')).toBe(true);
		expect(owned('/AGENTS.md @o/team', 'docs/AGENTS.md')).toBe(false);
		expect(owned('AGENTS.md @o/team', 'docs/AGENTS.md')).toBe(true);
		expect(owned('/AGENTS.md @o/team', 'AGENTSxmd')).toBe(false);
	});

	it('can be whole folders', () => {
		expect(owned('/.github/ @o/team', '.github/workflows/ci.yml')).toBe(true);
		expect(owned('/.github/ @o/team', 'docs/.github/ci.yml')).toBe(false);
		expect(owned('/.github/ @o/team', '.github')).toBe(false);
		expect(owned('apps/ @o/team', 'one/apps/two/three.ts')).toBe(true);
		expect(owned('/crates/net @o/team', 'crates/net/src/lib.rs')).toBe(true);
	});

	it('can have a star in their name', () => {
		const text = '/crates/*/Cargo.toml @o/team';
		expect(owned(text, 'crates/net/Cargo.toml')).toBe(true);
		expect(owned(text, 'crates/net/src/Cargo.toml')).toBe(false);
		expect(owned(text, 'crates/Cargo.toml')).toBe(false);
		expect(owned('*.js @o/team', 'one/two.js')).toBe(true);
		expect(owned('* @o/team', 'one/two/three')).toBe(true);
		expect(owned('docs/* @o/team', 'docs/one.md')).toBe(true);
		expect(owned('docs/* @o/team', 'docs/one/two.md')).toBe(false);
		expect(owned('**/logs @o/team', 'one/two/logs/three')).toBe(true);
		expect(owned('/one/**/two.md @o/team', 'one/two.md', 'x')).toBe(true);
		expect(owned('/one/** @o/team', 'one/two/three')).toBe(true);
	});

	it('are what the last line about them says', () => {
		const text = '# Everything\n* @o/team # says who\n\n/docs/\n/docs/legal.md @someone\n';
		expect(owned(text, 'src/one.ts')).toBe(true);
		expect(owned(text, 'docs/one.md')).toBe(false);
		expect(owned(text, 'docs/legal.md')).toBe(true);
		expect(owned(text, 'docs/one.md', 'src/one.ts')).toBe(true);
		expect(owned('', 'src/one.ts')).toBe(false);
		expect(owned(text)).toBe(false);
	});

	it('leaves out what GitHub does not read', () => {
		expect(owned('* @o/team\n!docs/ @o/team', 'docs/one.md')).toBe(true);
		expect(owned('[ab].md @o/team', 'a.md')).toBe(false);
		expect(owned('/a\\ b.md @o/team', 'a b.md')).toBe(true);
	});
});
