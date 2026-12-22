import { error, json } from '@sveltejs/kit';
import { database } from '#lib/server/db/index.ts';
import { loginObjects } from '#lib/server/sign-in/in-world.ts';
import { isLoginObject, readCall } from '#lib/server/sign-in/object.ts';
import { readSmallJson } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

// The object "Aurora Hub Login" calls here, all day long: it brings its answers and leaves with
// what it has to do next (src/lib/server/sign-in/relay.ts).
export const POST: RequestHandler = async ({ request }) => {
	const call = readCall(await readSmallJson(request));
	if (!call) error(400, 'Not a call of the login object');
	if (!(await isLoginObject(await database(), call.key))) error(401, 'Not the key of the hub');
	const relay = loginObjects();
	for (const { id, avatar } of call.answers) relay.answer(id, avatar);
	// Without the charset, Second Life would read the accents and the Japanese wrong. And a connection
	// kept after the answer would make a hub that stops wait for it.
	return json(
		{
			tasks: await relay.next(request.signal, request.headers.get('x-secondlife-object-key') ?? '')
		},
		{ headers: { 'content-type': 'application/json; charset=utf-8', connection: 'close' } }
	);
};
