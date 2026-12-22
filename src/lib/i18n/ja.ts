import { agoIn } from './ago.ts';
import type { Messages } from './en.ts';

// The hub's texts in Japanese. No plural: the count takes 件.

const number = new Intl.NumberFormat('ja');
const cases = (count: number) => `${number.format(count)}件`;

export const ja: Messages = {
	siteName: 'Aurora Hub',
	ago: agoIn('ja', 'たった今'),
	testSite: (version) =>
		`テストサイトです。内容は予告なく消えることがあります。バージョン ${version}`,

	header: {
		sections: 'ハブのセクション',
		skip: '本文へ移動',
		problems: '不具合',
		ideas: 'アイデア',
		language: '言語',
		post: '投稿する',
		signIn: 'サインイン',
		signOut: 'サインアウト',
		account: 'アカウント',
		menu: 'メニュー'
	},

	roles: {
		resident: '住人',
		tester: 'テスター',
		qa: 'QA チーム',
		moderator: 'モデレーター',
		community: 'コミュニティマネージャー',
		developer: '開発者',
		manager: 'プロジェクトマネージャー',
		founder: '創設者'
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
		post: '投稿する',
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
		vote: {
			problem: (count) => `私も：${number.format(count)} 人`,
			idea: (count) => `これがほしい：${number.format(count)} 人`
		},
		voteToSignIn: {
			problem: (count) =>
				`${number.format(count)} 人が「私も」と言っています。サインインして伝える`,
			idea: (count) =>
				`${number.format(count)} 人が「これがほしい」と言っています。サインインして伝える`
		},
		by: {
			problem: (name) => `報告者：${name}`,
			idea: (name) => `提案者：${name}`
		},
		byDeleted: { problem: '報告者：削除されたアカウント', idea: '提案者：削除されたアカウント' },
		body: { problem: '起きたこと', idea: 'アイデアの内容' },
		steps: '同じ状態にする手順',
		why: '役立つ理由',
		viewer: 'Aurora のバージョン：',
		whyVote: {
			problem: '同じことが起きていますか？人数が多いほど、チームは早く修正します。',
			idea: 'これがほしいですか？人数が多いほど、チームは早く作ります。'
		},
		stillVote: {
			problem: '「私も」は今も数えられます。チームの考えが変わることもあります。',
			idea: '「これがほしい」は今も数えられます。チームの考えが変わることもあります。'
		},
		signInToVote: {
			problem: 'サインインして「私も」と伝える',
			idea: 'サインインして「これがほしい」と伝える'
		},
		follow: 'フォロー',
		following: 'フォロー中',
		followThis: { problem: 'この不具合をフォロー', idea: 'このアイデアをフォロー' },
		followingThis: { problem: 'この不具合をフォロー中', idea: 'このアイデアをフォロー中' },
		signInToFollow: {
			problem: 'この不具合をフォロー（先にサインイン）',
			idea: 'このアイデアをフォロー（先にサインイン）'
		},
		done: {
			voted: 'ありがとうございます。数に入りました。動きがあったらお知らせします。',
			unvoted: '取り消しました。',
			followed: '動きがあったらお知らせします。',
			unfollowed: '今後はお知らせしません。',
			created: 'ありがとうございます。投稿しました。動きがあったらお知らせします。',
			joined: 'ありがとうございます。数に入りました。書いた内容はコメントにあります。'
		}
	},

	posting: {
		step: (step) => `ステップ ${String(step)} / 2`,
		kind: '何を投稿しますか？',
		kinds: { problem: '不具合を報告する', idea: 'アイデアを提案する' },
		name: '短い言葉で説明してください',
		nameHint: '一文で十分です。くわしくは次のステップで書けます。',
		nameExample: {
			problem: '例：大きなフォルダーを開くとインベントリが固まる',
			idea: '例：各アウトフィットの横に小さな画像を表示する'
		},
		nameEmpty: '先に少し書いてください。似た投稿を探します。',
		similar: 'この中にありますか？',
		similarHint: {
			problem:
				'同じものがあれば、矢印を押して「私も」と伝えてください。もう一度投稿する必要はありません。',
			idea: '同じものがあれば、矢印を押して「これがほしい」と伝えてください。もう一度投稿する必要はありません。'
		},
		similarFound: (count) => `似た投稿がタイトルの下に${cases(count)}あります。`,
		very: 'とても似ています',
		maybe: '関連するかもしれません',
		shared: (words) => `どちらにも${words.map((word) => `「${word}」`).join('')}があります`,
		counted: 'ありがとうございます。数に入りました。もう一度投稿する必要はありません。',
		next: '次へ',
		noneOfThese: 'この中にはない：次へ',
		anyway: 'それでも投稿する',
		ask: '次へ進む前に：これと同じですか？',
		askLast: '投稿する前に：これと同じ内容ですか？',
		askLastHint: '「はい」を選ぶと、書いた内容はその投稿のコメントになります。',
		yes: 'はい、そこに一票入れる',
		yesAgain: 'はい、そこに詳細を追加する',
		no: 'いいえ、違う内容です',

		details: 'くわしく教えてください',
		change: 'タイトルを変更',
		body: { problem: '何が起きましたか？', idea: 'アイデアを説明してください' },
		bodyHint: {
			problem: '何をして、何が見えましたか？',
			idea: '何ができるようになるとよいですか？'
		},
		bodyExample: {
			problem: '例：「オブジェクト」フォルダーを開いたら、ビューアが 5 秒間反応しなくなりました。',
			idea: '例：「容姿」ウィンドウで、保存した各アウトフィットに画像が付きます。'
		},
		optional: '（任意）',
		steps: '同じ状態にするには？',
		stepsHint: '短い手順を 1 行に 1 つずつ書いてください。',
		stepsExample: '1. インベントリを開く\n2. 数千個のアイテムがあるフォルダーを開く',
		viewer: 'Aurora のバージョン',
		viewerHint:
			'Aurora の「ヘルプ › Auroraビューアについて › クリップボードにコピー」を押して、ここに貼り付けてください。保存するのはバージョンとパソコンの情報だけで、あなたの居場所は保存しません。',
		viewerExample: '例：Aurora Viewer 0.9.16',
		why: 'どのように役立ちますか？',
		whyExample: '例：アウトフィットが 200 着あり、名前だけではわかりません。',
		back: '戻る',
		send: { problem: '不具合を投稿する', idea: 'アイデアを投稿する' },
		sending: '投稿しています…',
		empty: {
			problem: '先に何が起きたか書いてください。',
			idea: '先にアイデアを説明してください。'
		},
		tooMany: (minutes) =>
			`短い時間に多くの投稿を送りました。${number.format(minutes)} 分後にもう一度お試しください。`,
		signedOut:
			'サインアウトしています。別のタブでもう一度サインインしてから、ここに戻って投稿してください。',
		leave: 'このページを離れますか？書いた内容はまだ投稿されていません。',
		after: {
			title: 'このあとの流れ',
			problem: [
				'だれでも読めて、「私も」と伝えられます。',
				'チームが確認します。',
				'修正されたらお知らせします。'
			],
			idea: [
				'だれでも読めて、「これがほしい」と伝えられます。',
				'チームが確認します。',
				'使えるようになったらお知らせします。'
			]
		}
	},

	editor: {
		tools: '書式',
		ctrl: 'Ctrl',
		shift: 'Shift',
		bold: '太字',
		italic: '斜体',
		strike: '取り消し線',
		link: 'リンク',
		bullets: 'リスト',
		numbers: '番号付きリスト',
		quote: '引用',
		code: 'コード',
		picture: '画像を追加',
		linkAddress: 'リンクのアドレス',
		linkExample: 'https://…',
		linkAdd: 'リンクを追加',
		linkRemove: 'リンクを外す',
		linkWrong: 'ウェブのアドレスではありません。',
		close: '閉じる',
		paste: '画像はここに貼り付けたり、ドロップしたりもできます。',
		drop: '画像をドロップして追加',
		pictures: '追加した画像',
		pictureAt: (place) => `画像 ${String(place)}`,
		removePicture: (place) => `画像 ${String(place)} を外す`,
		adult: 'アダルトコンテンツ',
		adultHint: '読む人が「表示」を押すまで、ぼかして表示します。',
		adultAll: 'これらの画像にはアダルトコンテンツが含まれます',
		tooManyPictures: (most) => `画像は ${number.format(most)} 枚までです。`,
		wrongPicture: (name) =>
			`「${name}」を読み込めません。4 MB 未満の PNG か JPEG でお試しください。`,
		still: '動く画像は、ここでは静止画になります。'
	},

	pictures: {
		alt: (place, count) => `画像 ${String(place)} / ${String(count)}`,
		open: (place, count) => `画像 ${String(place)} / ${String(count)} を大きく表示`,
		adult: 'アダルトコンテンツ',
		show: '表示',
		hide: '隠す',
		close: '閉じる',
		previous: '前の画像',
		next: '次の画像'
	},

	comments: {
		title: 'コメント',
		none: 'コメントはまだありません。',
		older: '前のコメントを見る',
		team: 'Aurora チーム',
		deleted: '削除されたアカウント',
		edited: '編集済み',
		add: 'コメントする',
		hint: {
			problem:
				'同じことが起きていますか？パソコン、場所、時間など、あなたの場合の違いを教えてください。',
			idea: 'どのように使いますか？短い例があるとチームの助けになります。'
		},
		example: {
			problem: '例：Linux でも同じです。フォルダーの中身は 2,000 個ほどです。',
			idea: '例：イベントの前に毎回使うと思います。'
		},
		send: 'コメント',
		sending: '送信しています…',
		posted: 'ありがとうございます。コメントを投稿しました。',
		signIn: 'サインインしてコメントする',
		edit: 'コメントを編集',
		save: '保存',
		saving: '保存しています…',
		cancel: 'キャンセル',
		saved: 'コメントを変更しました。',
		remove: 'コメントを削除',
		removed: 'このコメントを削除しました。',
		undo: '元に戻す',
		empty: '先に何か書いてください。',
		long: (most) => `長すぎます。${number.format(most)} 文字以内で書いてください。`,
		tooMany: (minutes) =>
			`短い時間に多くのコメントを送りました。${number.format(minutes)} 分後にもう一度お試しください。`,
		gone: 'このコメントはもうありません。',
		failed: 'うまくいきませんでした。書いた文章は残っています。少ししてからもう一度お試しください。'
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

	signIn: {
		title: 'Second Life でサインイン',
		step: (step) => `ステップ ${String(step)} / 2`,
		toVote: {
			problem: 'サインインして、この不具合に「私も」と伝えましょう。',
			idea: 'サインインして、このアイデアに「これがほしい」と伝えましょう。'
		},
		toFollow: {
			problem: 'サインインして、この不具合をフォローしましょう。',
			idea: 'サインインして、このアイデアをフォローしましょう。'
		},
		toComment: {
			problem: 'サインインして、この不具合にコメントしましょう。',
			idea: 'サインインして、このアイデアにコメントしましょう。'
		},
		toPost: {
			problem: 'サインインして、不具合を報告しましょう。',
			idea: 'サインインして、アイデアを提案しましょう。'
		},
		intro: 'パスワードもメールも不要です。Second Life の中でコードをお送りします。',
		name: 'Second Life のユーザー名',
		nameExample: '例：nova.wren',
		nameHint: '表示名ではありません。「Nova Wren」のような昔の名前も使えます。',
		send: 'コードを送る',
		sending: 'コードを送っています…',
		noPassword: 'パスワードをお聞きすることはありません。',
		justLooking: '見るだけですか？',
		browse: 'ハブを見る',

		checkChat: 'Second Life の近くのチャットを確認してください',
		sentTo: 'コードの送信先：',
		change: '変更',
		changeName: 'ユーザー名を変更',
		code: '6 桁のコード',
		submit: 'サインイン',
		checking: 'コードを確認しています…',
		notReceived: '届きませんか？',
		help: 'Second Life にログインしていてください。1 分たっても届かないときは、近くのチャットを上にさかのぼってみてください。',
		again: '新しいコードを送る',
		againIn: (time) => `${time} 後に新しいコードを送れます`,
		sentAgain: '新しいコードを送りました。使えるのは最新のコードだけです。',

		empty: 'まず Second Life のユーザー名を入力してください。',
		format: 'nova.wren や Nova Wren のように、英数字だけで入力してください。',
		unknown: (name) => `「${name}」は Second Life で見つかりません。つづりを確認してください。`,
		away: 'Second Life にあるハブのオブジェクトが応答しないため、コードを送れません。数分後にもう一度お試しください。',
		tooMany: (minutes) =>
			`短い時間に多くのコードを送りました。${number.format(minutes)} 分後にもう一度お試しください。`,
		short: 'コードの 6 桁をすべて入力してください。',
		wrong: 'コードが違います。近くのチャットを確認して、もう一度お試しください。',
		triesLeft: (count) => `あと ${number.format(count)} 回です。`,
		over: 'コードの有効期限が切れました。コードは 10 分間だけ使えます。',
		locked: '間違ったコードが多すぎます。アカウントを守るため、10 分お待ちください。',

		how: {
			title: '使い方',
			steps: [
				'どのビューアでもかまいません。Second Life にログインしておきます。',
				'ユーザー名を入力して「コードを送る」を押します。',
				'近くのチャットにコードが表示されます。ここに入力すれば完了です。'
			],
			chat: 'Second Life の近くのチャット',
			example: '例',
			look: 'この行を探してください',
			before: ['みなさん、こんにちは！', 'こんにちは、toma さん']
		},

		message: (code) =>
			`Aurora Hub のコードは ${code} です。10 分間有効です。誰にも教えないでください。`
	},

	soon: {
		titles: {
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
		notYoursTitle: 'このページは、あなたの役割では開けません。',
		notYoursText: '必要な場合は、創設者に相談してください。',
		title: 'こちらで問題が発生しました。',
		text: '少し待ってからもう一度お試しください。',
		back: 'ハブに戻る'
	}
};
