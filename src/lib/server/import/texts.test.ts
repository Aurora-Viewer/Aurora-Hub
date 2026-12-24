import { describe, expect, it } from 'vitest';
import { readArticleText } from './texts.ts';
import {
	LONGEST,
	readForm,
	readIssue,
	readMoved,
	readText,
	shorten,
	withoutNames
} from './texts.ts';

const nobody = { names: [] };

describe('a text of a board before the hub', () => {
	it('leaves its pictures beside it, whatever they were written with', () => {
		const typed =
			'Look:\n![Shot](https://github.com/user-attachments/assets/a-1)\nand <img width="20" src="https://github.com/user-attachments/assets/b-2" />\n\nhttps://github.com/user-attachments/assets/c-3\n![same](https://github.com/user-attachments/assets/a-1)';
		expect(readText(typed, nobody)).toEqual({
			text: 'Look:\n\nand',
			pictures: [
				'https://github.com/user-attachments/assets/b-2',
				'https://github.com/user-attachments/assets/a-1',
				'https://github.com/user-attachments/assets/c-3'
			]
		});
	});

	it('takes the links that name a picture for pictures, unless a sentence needs them', () => {
		const at = 'https://github.com/user-attachments/assets';
		const typed = `Look:\n[a.png](${at}/a-1) [b 2.JPG](${at}/b-2)\n- [](https://i.example.org/c.webp)\n\nLike [d.png](${at}/d-4) does\n[log.txt](${at}/e-5)\n[f.png](${at}/f-6), [log.txt](${at}/e-5)`;
		expect(readText(typed, nobody)).toEqual({
			text: `Look:\n\nLike [d.png](${at}/d-4) does\n[log.txt](${at}/e-5)\n[f.png](${at}/f-6), [log.txt](${at}/e-5)`,
			pictures: [`${at}/a-1`, `${at}/b-2`, 'https://i.example.org/c.webp']
		});
	});

	it('has the marks of the hub instead of HTML, titles and tables', () => {
		const typed =
			'### What <strong>I</strong> see\r\n<p>One<br>two</p>\n\n| Setting | Value |\n|---|:--:|\n| Shadows | on |\n| Water | |\n\n---\n- [x] done\n<!-- a note -->';
		expect(readText(typed, nobody).text).toBe(
			'**What I see**\n\nOne\ntwo\n\n- Shadows: on\n- Water\n\n- done'
		);
	});

	it('leaves the code as it is', () => {
		const typed = '```\n#12 <img src="a"> @jo\n```\nand `#34 @jo`';
		expect(readText(typed, { names: ['jo'], project: 'a/b' }).text).toBe(typed);
	});

	it('leads to the issue a number speaks of, on GitHub only', () => {
		expect(
			readText('Like #712, not [#713](x) nor &#160;', { ...nobody, project: 'a/b' }).text
		).toBe('Like [#712](https://github.com/a/b/issues/712), not [#713](x) nor &#160;');
		expect(readText('My #712 idea', nobody).text).toBe('My #712 idea');
	});

	it('has no e-mail address', () => {
		expect(readText('Write to me at jo.doe+sl@mail.example.org please', nobody).text).toBe(
			'Write to me at … please'
		);
	});

	it('is cut when it is a log, and says where the rest is', () => {
		const log = `Here:\n\`\`\`\n${'one line of a log\n'.repeat(2000)}\`\`\``;
		const short = shorten(log, 'https://example.org/1');
		expect(short.length).toBeLessThan(LONGEST + 100);
		expect(short).toMatch(/log\n```\n\n…\n\n\[The rest\]\(https:\/\/example\.org\/1\)$/);
		expect(shorten('Short', 'https://example.org/1')).toBe('Short');
	});
});

describe('the names in a text', () => {
	it('leaves out who is called, and keeps what is said', () => {
		const names = ['Jo-Doe', 'Lantern Ashfall'];
		expect(withoutNames('Thanks @Jo-Doe! I agree', names)).toBe('Thanks! I agree');
		expect(withoutNames('@jo-doe, can you try?', names)).toBe('can you try?');
		expect(withoutNames('Hi Lantern, it works', names)).toBe('Hi, it works');
		expect(withoutNames('What Lantern Ashfall said', names)).toBe('What someone said');
	});

	it('does not take a word for a name', () => {
		expect(withoutNames('My shadow is gone, and @shadow too', ['shadow'])).toBe(
			'My shadow is gone, and someone too'
		);
		expect(readText('Ask @Mira, not @sittp', { names: [], called: new Set(['mira']) }).text).toBe(
			'Ask someone, not @sittp'
		);
	});
});

describe('an issue of GitHub', () => {
	const body = [
		'### Steps to reproduce',
		'1. Open it',
		'### Expected behavior',
		'It opens',
		'### Actual behavior',
		'It does not',
		'### Viewer version',
		'0.9.15',
		'### System information',
		'_No response_',
		'### Attachments (Logs, Screenshots, or Files)',
		'![a](https://github.com/user-attachments/assets/a-1)'
	].join('\n\n');

	it('goes in the fields of a post, what went wrong first', () => {
		expect(readIssue(body, false, nobody)).toEqual({
			body: 'It does not\n\n**Expected:** It opens',
			steps: '1. Open it',
			viewer: '0.9.15',
			pictures: ['https://github.com/user-attachments/assets/a-1']
		});
	});

	it('says what is wrong with its steps when it says nothing else', () => {
		const said =
			'### Steps to reproduce\nIt blinks\n### Expected behavior\nn/a\n### Actual behavior\nsee above';
		expect(readIssue(said, false, nobody)).toEqual({ body: 'It blinks', pictures: [] });
	});

	it('is an idea with why it would help', () => {
		const said =
			'### What you would like\nA lamp\n### Why it would help\nIt is dark\n### Notes\nSmall';
		expect(readIssue(said, true, nobody)).toEqual({
			body: 'A lamp\n\n**Notes**\n\nSmall',
			why: 'It is dark',
			pictures: []
		});
	});

	it('is read as it is when nobody used a form', () => {
		expect(readForm('It fell\n## Cause\nWind').rest).toBe('It fell\n## Cause\nWind');
	});
});

it('knows whose an idea is that the team moved from one board to the other', () => {
	const typed =
		'A lamp\n\n---\n_Moved from GitHub [#716](https://example.org/716), posted by @Jo-Doe._';
	expect(readMoved(typed)).toEqual({ text: 'A lamp', login: 'Jo-Doe' });
	expect(readMoved('A lamp\n\n---\nand a table')).toEqual({ text: 'A lamp\n\n---\nand a table' });
});

it('has an article of the former site as the editor of the hub writes one', () => {
	const html =
		'<h2>A <strong>living</strong> sea</h2><p>It moves, &amp; <a href="https://example.org/a">more</a>.</p><ul><li>One</li><li>Two</li></ul><figure><img src="/media/sea.jpg" alt="The &quot;sea&quot; [day]"><figcaption>By day.</figcaption></figure><h3>Snow</h3><p>Cold.</p>';
	expect(readArticleText(html, (address) => address.replace('/media/', 'new-'))).toBe(
		[
			'## A **living** sea',
			'It moves, & [more](https://example.org/a).',
			'- One\n- Two',
			'![The "sea" \\[day\\]](picture:new-sea.jpg)',
			'*By day.*',
			'### Snow',
			'Cold.'
		].join('\n\n')
	);
});
