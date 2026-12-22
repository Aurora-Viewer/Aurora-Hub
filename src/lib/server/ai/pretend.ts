import type { Answered, WayOut } from '../way-out.ts';

// A made-up Claude, for a PC and for the tests: it knows a few posts of src/lib/server/db/made-up.ts
// said in other words. It is not in the version that goes online.

interface Knows {
	/** What someone writes. */
	when: RegExp;
	/** The post that says it already. */
	post: RegExp;
	close: 'very' | 'maybe';
	why: Record<'English' | 'French' | 'Japanese', string>;
}

const KNOWS: Knows[] = [
	{
		when: /noisy|loud|souffle|bruyant|うるさ/i,
		post: /^Fans spin up/,
		close: 'very',
		why: {
			English: 'In both, the computer works hard while the window is hidden.',
			French: 'Dans les deux, l’ordinateur force alors que la fenêtre est cachée.',
			Japanese: 'どちらも、ウィンドウを隠している間にパソコンの負荷が上がります。'
		}
	},
	{
		when: /arriv.*nothing|noir après|真っ暗/i,
		post: /^Teleport sometimes ends/,
		close: 'very',
		why: {
			English: 'In both, the world does not show after going somewhere else.',
			French: 'Dans les deux, le monde ne s’affiche pas après un déplacement.',
			Japanese: 'どちらも、移動したあとに世界が表示されません。'
		}
	},
	{
		when: /concert|calme|静か/i,
		post: /^A quiet mode/,
		close: 'maybe',
		why: {
			English: 'Both want fewer interruptions during a show.',
			French: 'Les deux veulent moins d’interruptions pendant un spectacle.',
			Japanese: 'どちらも、イベント中の邪魔を減らしたいという内容です。'
		}
	}
];

const answer = (status: number, body: object): Answered => ({
	status,
	headers: { 'content-type': 'application/json' },
	text: JSON.stringify(body)
});
const refuse = (status: number, type: string, message: string) =>
	answer(status, { type: 'error', error: { type, message } });

interface Sent {
	system: { text: string }[];
	messages: { content: string }[];
}

/** A key with "wrong" in it opens nothing, and one with "empty" has nothing left. */
export const pretendClaude: WayOut = (_, { path, headers = {}, body }) => {
	const key = headers.authorization ?? headers['x-api-key'] ?? '';
	const say = (): Answered => {
		if (key.includes('wrong')) return refuse(401, 'authentication_error', 'invalid x-api-key');
		if (path.startsWith('/v1/models/')) {
			return answer(200, { type: 'model', id: path.split('/').at(-1), display_name: 'Made up' });
		}
		if (key.includes('empty')) {
			return refuse(400, 'invalid_request_error', 'Your credit balance is too low');
		}
		const { system, messages } = JSON.parse(body ?? '') as Sent;
		const posts = (system.at(-1)?.text ?? '')
			.split('\n')
			.slice(1)
			.map((line) => JSON.parse(line) as [number, string, string]);
		const [, written = '', language = ''] =
			/^The new post:\n(.*)\n\nWrite each "why" in (\w+)\.$/.exec(messages[0]?.content ?? '') ?? [];
		const same = KNOWS.filter(({ when }) => when.test(written)).flatMap(({ post, close, why }) => {
			const [id] = posts.find(([, , title]) => post.test(title)) ?? [];
			return id ? [{ post: id, why: why[language as keyof typeof why], close }] : [];
		});
		return answer(200, {
			id: 'msg_made_up',
			type: 'message',
			role: 'assistant',
			model: 'made-up',
			content: [{ type: 'text', text: JSON.stringify({ same }) }],
			stop_reason: 'end_turn',
			usage: {
				input_tokens: 200,
				output_tokens: 150,
				cache_creation_input_tokens: 0,
				cache_read_input_tokens: 40 * posts.length
			}
		});
	};
	return Promise.resolve(say());
};
