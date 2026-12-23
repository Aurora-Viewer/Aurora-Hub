import { slugFor, type BlogKind } from '../../blog.ts';
import { clockAt, instantOf, plusDays, TEAM_ZONE } from '../../days.ts';
import type { Locale } from '../../i18n/index.ts';
import type { Database } from './index.ts';
import { blogPost, blogText } from './schema.ts';

// Made-up posts of the blog, for src/lib/server/db/made-up.ts: one is on the site, one is to come, and
// one is being written. Never copy a real one that is not published into this file.

interface MadeUpArticle {
	kind: BlogKind;
	tags: string[];
	/** Days from today, at 18:00 in Paris. None for a draft. */
	day?: number;
	/** The whole team is its author. */
	byTeam?: boolean;
	texts: Partial<Record<Locale, { title: string; summary?: string; body: string }>>;
}

const ARTICLES: MadeUpArticle[] = [
	{
		kind: 'news',
		tags: ['release', 'photo mode'],
		day: -9,
		byTeam: true,
		texts: {
			en: {
				title: 'Aurora 0.9.16 is out',
				summary: 'The snapshot window remembers its size, and teleports are steadier.',
				body: 'This version is a small one, and it repairs what you told us about most.\n\n## What is new\n\n- The snapshot window **remembers its size**\n- The camera sliders stay where you leave them\n- Teleports to busy places are steadier\n\n## How to get it\n\nAurora tells you by itself. You can also close it and open it again.\n\n> Thank you to everyone who sent a report: this version is yours.'
			},
			fr: {
				title: 'Aurora 0.9.16 est sortie',
				summary: 'La fenêtre de photo garde sa taille, et les téléportations sont plus sûres.',
				body: 'Cette version est petite, et elle répare ce dont vous nous avez le plus parlé.\n\n## Ce qui change\n\n- La fenêtre de photo **garde sa taille**\n- Les curseurs de la caméra restent où vous les laissez\n- Les téléportations vers les lieux très fréquentés sont plus sûres\n\n## Comment l’avoir\n\nAurora vous le dit toute seule. Vous pouvez aussi la fermer et la rouvrir.\n\n> Merci à tous ceux qui ont envoyé un rapport : cette version est la vôtre.'
			},
			ja: {
				title: 'Aurora 0.9.16 を公開しました',
				body: '今回は小さな更新です。皆さんから特に多く寄せられた不具合を直しました。\n\n## 変わったこと\n\n- スナップショットの画面が**大きさを覚えます**\n- カメラのスライダーが元に戻らなくなりました\n\n報告を送ってくださった皆さん、ありがとうございました。'
			}
		}
	},
	{
		kind: 'blog',
		tags: ['weather', 'behind the scenes'],
		day: 4,
		texts: {
			en: {
				title: 'How the rain learned to follow the wind',
				summary: 'Three weeks of work, one wet avatar, and a sky that finally moves as one.',
				body: 'For a long time the rain in Aurora fell straight down, whatever the clouds were doing.\n\n## The first try\n\nWe leaned every drop by the same amount. It looked fine from the front, and *very* strange from the side.\n\n## What works now\n\n1. The wind moves the clouds\n2. The clouds say where the rain goes\n3. The rain leans, and so do its splashes\n\nYou can try it with the next version.'
			},
			fr: {
				title: 'Comment la pluie a appris à suivre le vent',
				body: 'Longtemps, la pluie d’Aurora est tombée tout droit, quoi que fassent les nuages.\n\n## Le premier essai\n\nNous avons penché toutes les gouttes de la même façon.'
			}
		}
	},
	{
		kind: 'blog',
		tags: [],
		texts: {
			en: {
				title: 'Five small settings that change your photos',
				body: 'You do not need a studio to take a good picture. Start with these five settings.\n\n### 1. The time of day\n\nAn hour before sunset, everything looks softer.\n\n### 2. The lens\n\n'
			}
		}
	}
];

const DAY = 24 * 60 * 60 * 1000;

/** Adds them. Those of the edition before went with who wrote them. */
export async function addMadeUpArticles(db: Database, writer: string, now: number): Promise<void> {
	const today = clockAt(new Date(now), TEAM_ZONE).day;
	for (const { kind, tags, day, byTeam, texts } of ARTICLES) {
		const on = day === undefined ? undefined : plusDays(today, day);
		const [made] = await db
			.insert(blogPost)
			.values({
				kind,
				tags,
				free: kind === 'news',
				madeBy: writer,
				authorId: byTeam ? null : writer,
				publishedAt: on ? instantOf(on, '18:00', TEAM_ZONE) : null,
				slug: on ? slugFor(on, texts.en?.title ?? '') : null,
				createdAt: new Date(now - 12 * DAY)
			})
			.returning({ id: blogPost.id });
		if (!made) continue;
		// What is on the site was written before it went there.
		const editedAt = new Date(now - (day && day < 0 ? 10 : 1) * DAY);
		await db.insert(blogText).values(
			Object.entries(texts).map(([language, { title, summary = '', body }]) => ({
				blogPostId: made.id,
				language: language as Locale,
				title,
				summary,
				body: body.trim(),
				editedAt
			}))
		);
	}
}
