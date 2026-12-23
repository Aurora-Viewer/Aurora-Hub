import { expect, it } from 'vitest';
import { asJson } from './fixtures.ts';
import { describe as describeApi, findTool, gather } from './rest.ts';
import { TOOLS } from './use.ts';

const find = (method: string, path: string) => {
	const { one, words } = findTool(method, path);
	return { name: one.name, words };
};

it('has an address for each tool', () => {
	expect(find('GET', 'posts')).toEqual({ name: 'search_posts', words: {} });
	expect(find('GET', 'posts/12')).toEqual({ name: 'read_post', words: { post: '12' } });
	expect(find('POST', 'posts/12/comments').name).toBe('comment_on_post');
	expect(find('PATCH', 'tasks/3').name).toBe('edit_task');
	expect(find('POST', 'tasks').name).toBe('create_task');
	for (const one of TOOLS) {
		expect(find(one.method, one.path.replace(/\{\w+\}/g, '7')).name).toBe(one.name);
	}
	expect(() => findTool('GET', 'nothing/here')).toThrow('There is nothing at this address');
	expect(() => findTool('DELETE', 'tasks/3')).toThrow('This address takes GET, PATCH.');
});

it('puts together what was sent', () => {
	const read = findTool('GET', 'posts/12');
	const query = new URLSearchParams('comments=5&post=99');
	// What the address says wins.
	expect(gather(read.one, read.words, query, undefined)).toEqual({ post: 12, comments: 5 });
	const write = findTool('POST', 'posts/12/comments');
	const none = new URLSearchParams('text=no');
	expect(gather(write.one, write.words, none, { text: 'Hi', post: 99 })).toEqual({
		post: 12,
		text: 'Hi'
	});
	expect(() => gather(write.one, write.words, none, undefined)).toThrow(
		'The body is a JSON object'
	);
});

it('describes itself for tools, without anything that is on the hub', () => {
	const api = asJson(describeApi('https://hub.example'));
	expect(api).toMatchObject({ openapi: '3.1.0', servers: [{ url: 'https://hub.example/api/v1' }] });
	const all = Object.values(api.paths ?? {}).flatMap((one) => Object.keys(one));
	expect(all).toHaveLength(TOOLS.length);
	expect(api.paths?.['/posts/{post}']?.get?.parameters).toMatchObject([
		{ name: 'post', in: 'path', required: true, schema: { type: 'integer' } },
		{ name: 'comments', in: 'query', required: false }
	]);
	const { content } = api.paths?.['/tasks/{task}']?.patch?.requestBody ?? {};
	const schema = content?.['application/json']?.schema;
	expect(schema?.required).toEqual(['version']);
	expect(schema?.properties).not.toHaveProperty('task');
});
