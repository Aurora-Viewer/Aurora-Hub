import { plainText } from '../writing/written.ts';

// The words of a text that say what it is about, the same way for a post that is kept and for one
// that is being written (src/lib/server/similar.ts).

/** Words that say nothing about a problem or an idea, in English and in French. */
const SMALL = new Set(
	`a about add after again all also always am an and any are aren as at aurora back be because been
	before bug but by can cannot could couldn did didn do does doesn don each even every feature for
	from get gets getting go goes gone had has have he her here his how i idea if in into is isn issue
	it its just keep keeps let like me mode more most my need no not nothing now of off on one only
	option or other our out over please possible problem request same see she should sl so some
	something sometimes still such than that the their them then there these they thing this time to
	too try two up us use using very viewer want was wasn way we were what when where which while who
	why will with without won work working works would you your
	au aux avec ca car ce cela ces cette ceux chaque comme dans de des du elle elles en encore est et
	etait etre eu fait il ils je la le les leur lors lorsque lui ma mais meme mes moi mon ne nos notre
	nous on ont ou par parfois pas peu peut plus pour probleme quand que quel quelle qui quoi sa sans
	se ses si son sont sur ta tes toi ton toujours tous tout toute toutes tres tu un une vos votre vous
	y`.split(/\s+/)
);

/** What residents shorten. */
const SHORT: Record<string, string> = {
	av: 'avatar',
	avi: 'avatar',
	inv: 'inventory',
	lm: 'landmark',
	mic: 'microphone',
	nc: 'notecard',
	pic: 'picture',
	tp: 'teleport'
};

/** The most words of one text that are kept or looked for. */
export const MOST_WORDS = 80;

const segmenter = new Intl.Segmenter('en', { granularity: 'word' });

/** "Freezes", "freezing" and "freeze" are one word. */
function stem(word: string): string {
	let short = SHORT[word] ?? SHORT[word.replace(/s$/, '')] ?? word;
	if (!/^[a-z]+$/.test(short)) return short;
	if (short.length > 4) short = short.replace(/ies$/, 'y').replace(/([^aeious])s$|(e)s$/, '$1$2');
	if (short.length > 5) short = short.replace(/ing$/, '');
	if (short.length > 4) short = short.replace(/ed$/, '');
	// "Stopping" has one more p than "stop".
	short = short.replace(/([bdgklmnprt])\1$/, '$1');
	return short.length > 3 ? short.replace(/e$/, '') : short;
}

/** The words of a text that say something: how they are looked for, and how they were typed. */
export function wordsOf(text: string): Map<string, string> {
	const words = new Map<string, string>();
	// "Mini-map" is one word, and so is "minimap".
	const joined = text.replace(/(?<=\p{L})[-\u2010\u2011](?=\p{L})/gu, '');
	for (const { segment, isWordLike } of segmenter.segment(joined)) {
		if (!isWordLike) continue;
		const plain = segment
			.toLowerCase()
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.normalize('NFKC')
			.replace(/^(?:[cdjlmnst]|qu)['\u2019](?=\w)|['\u2019]\w{1,2}$/g, '');
		// One letter alone, and the small words of Japanese.
		if (/^(\w|\p{Script=Hiragana}{1,3})$/u.test(plain) || SMALL.has(plain)) continue;
		const word = stem(plain);
		if (word && !words.has(word)) words.set(word, segment);
		if (words.size === MOST_WORDS) break;
	}
	return words;
}

/** What a post keeps to be found again. */
export function wordsToKeep(title: string, body: string) {
	return {
		titleWords: [...wordsOf(title).keys()],
		bodyWords: [...wordsOf(plainText(body)).keys()]
	};
}
