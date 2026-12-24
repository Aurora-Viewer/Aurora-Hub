import { error, json } from '@sveltejs/kit';
import { HEAVIEST_PICTURE } from '#lib/board.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { bringArticlePicture } from '#lib/server/import/articles.ts';
import { bringPicture, readPlaceOfPicture, type PictureCame } from '#lib/server/import/pictures.ts';
import { readUpTo } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

// One picture of the import: the file is the request, and its address says where it goes.

const STATUS: Record<PictureCame, number> = {
	added: 201,
	there: 200,
	nowhere: 404,
	'no-picture': 422,
	open: 409
};

export const PUT: RequestHandler = async (event) => {
	allowed(event, 'settings');
	const at = readPlaceOfPicture(event.url.searchParams);
	if (!at) error(400, 'Which picture?');
	const db = await database();
	const read = () => readUpTo(HEAVIEST_PICTURE, event.request);
	const came = await ('slug' in at
		? bringArticlePicture(db, at, read)
		: bringPicture(db, at, read));
	return json({ came }, { status: STATUS[came] });
};
