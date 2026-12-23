// Signs in on a built hub, playing both the resident and the object "Aurora Hub Login", with a
// made-up avatar. Never on the real site. server/test.sh runs it.
//   LOGIN_KEY=<the object's key> node server/sign-in-test.js <where the hub answers> <its address>
import assert from 'node:assert/strict';

const [hub = '', origin = ''] = process.argv.slice(2);
const key = process.env.LOGIN_KEY;
if (!hub || !origin || !key) throw new Error('usage: LOGIN_KEY=… sign-in-test.js <hub> <origin>');

const AVATAR = 'a0000000-0000-4000-8000-000000000001';
/** @param {number} ms */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What the object was told to say. @type {{ to: string, text: string }[]} */
const said = [];
const stop = new AbortController();
/** @param {unknown} body */
const callHub = (body) =>
	fetch(`${hub}/in-world`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', 'x-forwarded-for': '192.0.2.1' },
		body: typeof body === 'string' ? body : JSON.stringify(body),
		signal: stop.signal
	});
async function object() {
	/** @type {{ id: string, avatar: string, username: string }[]} */
	let answers = [];
	while (!stop.signal.aborted) {
		const response = await callHub({ key, answers });
		assert.equal(response.status, 200);
		// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- it does not see the cast
		const { tasks } =
			/** @type {{ tasks: { id: string, who?: string, tell?: string, text?: string }[] }} */ (
				await response.json()
			);
		answers = [];
		for (const { id, who, tell, text } of tasks) {
			if (tell) said.push({ to: tell, text: text ?? '' });
			else if (who === 'nova.wren') answers.push({ id, avatar: AVATAR, username: 'nova.wren' });
			else answers.push({ id, avatar: '', username: '' });
		}
	}
}

/** The cookies of the resident, who has a browser without JavaScript. @type {Map<string, string>} */
const cookies = new Map();
/**
 * @param {string} path
 * @param {Record<string, string>} [form]
 * @param {string} from
 */
async function visit(path, form, from = origin) {
	const response = await fetch(hub + path, {
		method: form ? 'POST' : 'GET',
		redirect: 'manual',
		headers: {
			accept: 'text/html',
			'accept-language': 'en',
			cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
			'x-forwarded-for': '192.0.2.2',
			...(form && { origin: from })
		},
		...(form && { body: new URLSearchParams(form) })
	});
	const set = response.headers.getSetCookie();
	for (const line of set) {
		const [pair = ''] = line.split(';');
		const at = pair.indexOf('=');
		if (/max-age=0/i.test(line)) cookies.delete(pair.slice(0, at));
		else cookies.set(pair.slice(0, at), pair.slice(at + 1));
	}
	return { status: response.status, headers: response.headers, set, text: await response.text() };
}

console.log('The hub refuses an object that does not have the key');
assert.equal((await callHub({ key: 'not the key', answers: [] })).status, 401);
assert.equal((await callHub('hello')).status, 400);
assert.equal((await callHub({ key, answers: [{ id: 1 }] })).status, 400);

const working = object().catch((/** @type {unknown} */ error) => {
	if (!stop.signal.aborted) throw error;
});

console.log('A name nobody has');
const unknown = await visit('/sign-in?/send', { name: 'Nobody Here' });
assert.equal(unknown.status, 400);
assert.match(unknown.text, /We can’t find “Nobody Here” in Second Life/);
assert.equal(said.length, 0);

console.log('A code is said in Second Life, to the right avatar');
const [post = ''] = /\/problems\/\d+/.exec((await visit('/problems')).text) ?? [];
assert.ok(post, 'No post to vote for');
const back = `to=${encodeURIComponent(post)}&why=vote`;
assert.match((await visit(`/sign-in?${back}`)).text, /Sign in to say “Me too” on this problem/);
const sent = await visit(`/sign-in?/send&${back}`, { name: ' Nova Wren ' });
assert.equal(sent.status, 200);
assert.match(sent.text, /Check your local chat/);
while (said.length === 0) await wait(50);
const [message] = said;
assert.ok(message);
assert.equal(message.to, AVATAR);
const code = message.text.replace(/\D/g, '').slice(0, 6);
assert.match(message.text, /^Your Aurora Hub code is \d{3}\D\d{3}\./);

console.log('The code of a PC does not work here, and a wrong one neither');
if (code !== '482913') {
	const wrong = await visit(`/sign-in?/check&${back}`, { code: '482913' });
	assert.equal(wrong.status, 400);
	assert.match(wrong.text, /4 tries left/);
}

console.log('The right one signs in, counts the vote and comes back to the post');
const entered = await visit(`/sign-in?/check&${back}`, { code });
assert.equal(entered.status, 303);
assert.equal(entered.headers.get('location'), post);
const session = entered.set.find((line) => line.startsWith('__Host-session=')) ?? '';
for (const part of [
	/; Path=\/(;|$)/,
	/; HttpOnly/,
	/; Secure/,
	/; SameSite=Lax/,
	/; Max-Age=2592000/
]) {
	assert.match(session, part);
}
const browser = entered.set.find((line) => line.startsWith('browser=')) ?? '';
for (const part of [/; Path=\/sign-in(;|$)/, /; HttpOnly/, /; Secure/, /; Max-Age=31536000/]) {
	assert.match(browser, part);
}
const page = await visit(post);
assert.match(page.text, /nova\.wren/);
assert.match(page.text, /aria-pressed="true"/);
assert.match(page.headers.get('cache-control') ?? '', /private/);
assert.ok(!page.text.includes(AVATAR), 'The key of the avatar is on the page');

console.log('A vote is taken back, and another site cannot give one');
assert.equal(
	(await visit(`${post}?/vote`, { wanted: 'yes' }, 'https://elsewhere.example')).status,
	403
);
assert.match((await visit(`${post}?/vote`, { wanted: 'no' })).text, /aria-pressed="false"/);

console.log('Signing out ends the session, not only the cookie');
const before = new Map(cookies);
assert.equal((await visit('/sign-out', {})).status, 303);
assert.doesNotMatch((await visit(post)).text, /nova\.wren/);
for (const [name, value] of before) cookies.set(name, value);
assert.doesNotMatch((await visit(post)).text, /nova\.wren/);

stop.abort();
await working;
console.log('Sign-in works.');
