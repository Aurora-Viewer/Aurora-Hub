import type { Answered, WayOut } from '../way-out.ts';

// A made-up Claude, for a PC and for the tests: it knows a few posts of src/lib/server/db/made-up.ts
// said in other words, what a new post looks like by the words in it, and what a crash could be called.
// It is not in the version that goes online.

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
		when: /noisy|\bloud|souffle|bruyant|うるさ/i,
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
		when: /favourite landmarks/i,
		post: /^Mini-map forgets/,
		close: 'very',
		why: {
			English: 'Both want the mini-map to stay the way they set it.',
			French: 'Les deux veulent que la mini-carte reste comme ils l’ont réglée.',
			Japanese: 'どちらも、ミニマップを自分の設定のままにしたいという内容です。'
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

const SPAM = /casino|free linden/i;
/** What to write to see its first picture asked about. */
const ADULT = /bare skin/i;
const ENGLISH = [
	{
		when: /^日本語入力の候補/,
		title: 'Japanese input suggestions show outside the screen',
		body: 'When the chat bar is at the bottom of the screen, the list of suggestions can’t be seen.'
	},
	{
		when: /^Le tapis volant penche/,
		title: 'The flying carpet leans to one side',
		body: 'It leans **a little** more after each teleport.'
	}
];

interface Look {
	title: string;
	body: string;
}

/** What the look of src/lib/server/ai/look.ts hears. */
function look({ title, body }: Look, pictures: number) {
	const { title: said = '', body: text = '' } = ENGLISH.find(({ when }) => when.test(title)) ?? {};
	return {
		spam: SPAM.test(`${title} ${body}`)
			? 'It sells something that has nothing to do with the viewer.'
			: '',
		adult: ADULT.test(title) && pictures > 0 ? [1] : [],
		english: { title: said, body: text, steps: '', why: '' }
	};
}

interface Crash {
	kind: string;
	where: string[];
}

/** What a group of crashes is called: src/lib/server/ai/crash.ts. */
function name({ kind, where }: Crash) {
	const place = where.find((one) => !one.startsWith('unsymbolized')) ?? 'an unknown place';
	return {
		title: `The viewer stops at ${place}`,
		says: `All its reports are of the kind “${kind}” and stop at the same place.`
	};
}

interface Listed {
	id: number;
	title: string;
}

/** Posts of the site, one on each line. The model that picks does not get what each one is. */
const readPosts = (list = ''): Listed[] =>
	list
		.split('\n')
		.filter((line) => line.startsWith('['))
		.map((line) => {
			const [id, ...more] = JSON.parse(line) as [number, ...string[]];
			return { id, title: more.at(-2) ?? '' };
		});

/** Those of the posts that say the same. */
function findSame(written: string, posts: Listed[], language = 'English') {
	return KNOWS.filter(({ when }) => when.test(written)).flatMap(({ post, close, why }) => {
		const { id } = posts.find(({ title }) => post.test(title)) ?? {};
		return id ? [{ post: id, why: why[language as keyof typeof why], close }] : [];
	});
}

const answer = (status: number, body: object): Answered => ({
	status,
	headers: { 'content-type': 'application/json' },
	text: JSON.stringify(body)
});
const refuse = (status: number, type: string, message: string) =>
	answer(status, { type: 'error', error: { type, message } });

interface Sent {
	model: string;
	system: { text: string }[];
	messages: { content: { type: string; text?: string }[] }[];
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
		const { model, system, messages } = JSON.parse(body ?? '') as Sent;
		const content = messages[0]?.content ?? [];
		const asked = content.at(-1)?.text ?? '';
		const [, seen] = /^The post:\n(.*)$/.exec(asked) ?? [];
		const [, crashed] = /^The crash:\n(.*)$/.exec(asked) ?? [];
		const pictures = content.filter(({ type }) => type === 'image').length;
		const answered = () => {
			if (crashed) return name(JSON.parse(crashed) as Crash);
			if (seen) return look(JSON.parse(seen) as Look, pictures);
			if (model.includes('haiku')) {
				// A few more posts can come before the new one.
				const at = asked.search(/^(?:The new post|One of them):$/m);
				const posts = [system.at(-1)?.text, asked.slice(0, at)].flatMap(readPosts);
				return { posts: findSame(asked.slice(at), posts).map(({ post }) => post) };
			}
			const [, list, written = '', language] =
				/^(.*)\n\nThe new post:\n(.*)\n\nWrite each "why" in (\w+)\.$/s.exec(asked) ?? [];
			return { same: findSame(written, readPosts(list), language) };
		};
		return answer(200, {
			id: 'msg_made_up',
			type: 'message',
			role: 'assistant',
			model: 'made-up',
			content: [{ type: 'text', text: JSON.stringify(answered()) }],
			stop_reason: 'end_turn',
			usage: {
				input_tokens: 200,
				output_tokens: 150,
				cache_creation_input_tokens: 0,
				cache_read_input_tokens: 0
			}
		});
	};
	return Promise.resolve(say());
};
