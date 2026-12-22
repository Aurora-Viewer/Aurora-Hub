import type { Messages } from './en.ts';

// The hub's texts in Japanese. No plural: the count takes 件.

const number = new Intl.NumberFormat('ja');
const cases = (count: number) => `${number.format(count)}件`;

export const ja: Messages = {
	siteName: 'Aurora Hub',
	testSite: (version) =>
		`テストサイトです。内容は予告なく消えることがあります。バージョン ${version}`,

	header: {
		sections: 'ハブのセクション',
		skip: '本文へ移動',
		problems: '不具合',
		ideas: 'アイデア',
		language: '言語',
		signIn: 'サインイン',
		menu: 'メニュー'
	},

	footer: {
		label: 'フッター',
		disclaimer:
			'Aurora Viewer は Second Life® のサードパーティ製ビューアです。Linden Lab とは提携していません。',
		help: 'ヘルプ',
		privacy: 'プライバシー',
		legal: '法的表示'
	},

	board: {
		title: 'どうしましたか？',
		intro: 'Aurora Viewer の不具合を報告したり、アイデアを共有したりできます。',
		searchExample: { problem: '例：インベントリが固まる', idea: '例：チャットの文字を大きく' },
		searchHint: {
			problem: 'いくつか単語を入力してください。すでに報告されているか表示します。',
			idea: 'いくつか単語を入力してください。すでに要望があるか表示します。'
		},
		clearSearch: '検索をクリア',
		sort: '並べ替え：',
		sorts: {
			problem: { popular: '人気順', new: '新着順', fixed: '修正済み' },
			idea: { popular: '人気順', new: '新着順', fixed: '利用可能' }
		},
		matches: (kind, count, text) =>
			`「${text}」に一致する${kind === 'problem' ? '不具合' : 'アイデア'}：${cases(count)}`,
		showMore: 'もっと見る',
		notFound: {
			problem: '同じ不具合が見つかりませんか？',
			idea: '同じアイデアが見つかりませんか？'
		},
		signInToPost: 'サインインして投稿する',
		emptySearch: '該当するものはまだありません。',
		empty: 'まだ何もありません。',
		emptyText: {
			problem: '最初に気づいたのはあなたかもしれません。簡単な手順でお知らせください。',
			idea: '最初に思いついたのはあなたかもしれません。簡単な手順でお知らせください。'
		},
		seeNotFixedYet: {
			problem: (count) => `まだ修正されていない不具合を見る（${cases(count)}）`,
			idea: (count) => `まだ利用できないアイデアを見る（${cases(count)}）`
		},
		seeInOther: {
			problem: (count) => `「アイデア」の検索結果を見る（${cases(count)}）`,
			idea: (count) => `「不具合」の検索結果を見る（${cases(count)}）`
		},
		how: {
			title: '使い方',
			problem: ['まず検索する', '「私も」と伝える', '修正されたらお知らせします'],
			idea: ['まず検索する', '「これがほしい」と伝える', '使えるようになったらお知らせします']
		}
	},

	post: {
		comments: (count) => `コメント ${cases(count)}`,
		back: { problem: '不具合の一覧', idea: 'アイデアの一覧' },
		voteToSignIn: {
			problem: (count) =>
				`${number.format(count)} 人が「私も」と言っています。サインインして伝える`,
			idea: (count) =>
				`${number.format(count)} 人が「これがほしい」と言っています。サインインして伝える`
		}
	},

	status: (kind, status, version) => {
		const problem = kind === 'problem';
		switch (status) {
			case 'new':
				return '新規';
			case 'review':
				return '確認中';
			case 'planned':
				return '対応予定';
			case 'working':
				return problem ? '修正中' : '開発中';
			case 'fixed':
				return problem ? '修正済み · 次のリリース' : '完成 · 次のリリース';
			case 'released':
				if (!version) return problem ? '修正済み' : '利用可能';
				return problem ? `${version} で修正済み` : `${version} で利用可能`;
			case 'declined':
				return '対応予定なし';
		}
	},

	soon: {
		titles: {
			'sign-in': 'サインイン',
			help: 'ヘルプ',
			privacy: 'プライバシー',
			legal: '法的表示'
		},
		text: 'このページはまだ準備中です。',
		back: 'ハブに戻る'
	},

	error: {
		notFoundTitle: 'このページは存在しません。',
		notFoundText: 'アドレスが間違っているか、ページが移動した可能性があります。',
		title: 'こちらで問題が発生しました。',
		text: '少し待ってからもう一度お試しください。',
		back: 'ハブに戻る'
	}
};
