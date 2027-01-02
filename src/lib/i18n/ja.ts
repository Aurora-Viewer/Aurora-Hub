import { agoIn, countryIn, dayIn, monthIn, usedIn, weekdayIn } from './ago.ts';
import { daysIn, hourIn } from './days.ts';
import type { Messages } from './en.ts';

// The hub's texts in Japanese. No plural: the count takes 件.

const number = new Intl.NumberFormat('ja');
const dollars = new Intl.NumberFormat('ja', {
	style: 'currency',
	currency: 'USD',
	currencyDisplay: 'narrowSymbol',
	trailingZeroDisplay: 'stripIfInteger'
});
const either = new Intl.ListFormat('ja', { type: 'disjunction' });
const weekday = weekdayIn('ja');
const month = monthIn('ja');
const days = daysIn('ja');
const hourOf = hourIn('ja');
const cases = (count: number) => `${number.format(count)}件`;

export const ja: Messages = {
	siteName: 'Aurora Hub',
	ago: agoIn('ja', 'たった今'),
	day: dayIn('ja'),
	count: (count) => number.format(count),
	testSite: (version) =>
		`テストサイトです。内容は予告なく消えることがあります。バージョン ${version}`,

	maintenance: {
		title: 'メンテナンス',
		strip:
			'メンテナンス中：ハブは現在、閲覧専用です。見ることはできますが、投稿、投票、コメントはまだできません。',
		forResidents: 'メンテナンス中：住人にはハブが閲覧専用になっています。',
		noPosts: '現在、投稿はできません',
		noRequests: '現在、ここからチームに連絡することはできません',
		look: '不具合とアイデアを見る'
	},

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
		menu: 'メニュー',
		team: 'チーム',
		waiting: '対応待ちがあります'
	},

	teamPages: {
		feed: 'チームフィード',
		work: '自分の担当',
		tasks: 'タスクとエピック',
		tests: 'テストベンチ',
		moderation: 'モデレーション',
		inbox: '受信トレイ',
		reviews: 'プルリクエスト',
		calendar: 'カレンダー',
		releases: 'リリース',
		crashes: 'クラッシュ',
		blog: 'ブログとニュース',
		members: 'メンバーと役割',
		settings: '設定'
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
		contact: 'チームへのお問い合わせ',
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
		noNumber: {
			problem: 'この番号の不具合はありません。',
			idea: 'この番号のアイデアはありません。'
		},
		closest: {
			none: '完全に一致するものはありません。',
			text: {
				problem: 'すべての単語を含む不具合はありません。近いものを下に表示しています。',
				idea: 'すべての単語を含むアイデアはありません。近いものを下に表示しています。'
			},
			title: '近いもの'
		},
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
		voteWord: { problem: '私も', idea: 'これがほしい' },
		voteToSignIn: {
			problem: (count) => `サインインして伝える。私も：${number.format(count)} 人`,
			idea: (count) => `サインインして伝える。これがほしい：${number.format(count)} 人`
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
			joined: 'ありがとうございます。数に入りました。書いた内容はコメントにあります。',
			corrected: '変更を保存しました。',
			unmerged: '統合を取り消しました。どちらの投稿も元のとおりです。',
			published: '全員に公開されました。'
		},
		hidden: {
			held: '確認待ち',
			rejected: 'チームが非表示にしました',
			merged: '似た投稿に統合済み'
		},
		held: {
			title: '先にチームが確認します',
			mine: '新しいアカウントなので、最初の投稿はチームが確認します。全員に公開されたらお知らせします。',
			theirs: '確認待ちです。見えるのは投稿者とモデレーターだけです。',
			open: 'モデレーションを開く'
		},
		rejected: {
			title: 'チームが非表示にしました',
			mine: 'この投稿が見えるのは、あなたとチームだけです。',
			theirs: '見えるのは投稿者とモデレーターだけです。'
		},
		merged: {
			problem: (count) => `似た不具合 ${cases(count)}をここに統合しました`,
			idea: (count) => `似たアイデア ${cases(count)}をここに統合しました`
		},
		mergedHint: '票、くわしい内容、フォローしていた人も一緒に移りました。'
	},

	progress: {
		title: '進み具合',
		parts: (kind, status) => {
			if (status === 'fixed') return kind === 'problem' ? '修正済み' : '完成';
			return status === 'released' ? 'アップデートで公開' : ja.status(kind, status, null);
		},
		earlier: 'これまでの近況',
		since: (day) => `${day}から`,
		reached: (kind, status, version) => {
			const problem = kind === 'problem';
			switch (status) {
				case 'new':
					return 'ここに投稿されました';
				case 'review':
					return 'チームが確認しています';
				case 'planned':
					return problem ? 'チームが修正します' : 'チームが作ります';
				case 'working':
					return problem ? '修正を準備しています' : '開発しています';
				case 'fixed':
					return problem
						? '修正しました。次のアップデートに入ります'
						: '完成しました。次のアップデートに入ります';
				case 'released':
					return version ? `Aurora ${version} で利用できます` : 'Aurora で利用できます';
				case 'declined':
					return '対応予定なし';
			}
		},
		marks: (kind, mark) =>
			mark === 'beta'
				? 'テスターはベータ版でもう試せます'
				: kind === 'problem'
					? '修正の確認が終わり、承認されました'
					: '確認が終わり、承認されました',
		howToUpdate: 'アップデートの方法'
	},

	teamHalf: {
		title: 'チーム用',
		start: {
			open: { problem: '修正を始める', idea: 'アイデアを採用' },
			ask: 'GitHub の issue を作りますか？',
			hint: 'この投稿をフォローしている人に、チームが対応すると知らせます。',
			yes: 'issue を作る',
			there: 'すでに GitHub にあります'
		},
		link: {
			open: 'GitHub とつなぐ',
			label: 'GitHub のどの issue ですか？',
			hint: '投稿はその issue と一緒に進みます。',
			example: '例：6412、またはアドレス',
			send: 'つなぐ',
			wrong: '開いている issue の番号かアドレスを書いてください。',
			taken: (by, forPost) => {
				if (typeof by !== 'number') {
					const what = 'task' in by ? `タスク ${String(by.task)}` : `エピック ${String(by.epic)}`;
					return `${what} がすでにこの issue とつながっています。`;
				}
				return `投稿 ${String(by)} がすでにこの issue とつながっています。${forPost ? '2 つを統合してください。' : ''}`;
			},
			away: 'GitHub が応答していません。少ししてからもう一度お試しください。',
			unlink: 'GitHub とのつながりを外す'
		},
		issue: {
			number: (number) => `GitHub #${String(number)}`,
			closed: 'クローズ済み',
			waiting: 'GitHub が応答していません。あとでハブが自動で伝えます。',
			refused: 'GitHub に拒否されました。創設者が設定で接続を確認できます。',
			nobody: (name: string) =>
				`${name} さんは GitHub アカウントを連携していないため、GitHub では担当者が未設定です。`,
			linkYours: 'GitHub アカウントを連携すると、GitHub でも担当者になります'
		},
		compareWith: (id) => `#${String(id)} と比べる`,
		status: 'ステータス',
		holder: '担当者',
		more: 'その他の操作',
		change: 'ステータスを変更',
		send: '保存',
		cancel: 'キャンセル',
		undo: '元に戻す',
		version: {
			label: 'Aurora のどのバージョンに入りましたか？',
			hint: '投稿に、アップデートの方法と一緒に表示されます。',
			example: '例：0.9.17',
			wrong: '0.9.17 のように番号を書いてください。'
		},
		notPlanned: {
			open: '対応予定なし',
			label: 'なぜですか？この理由は全員が読みます。',
			example: '例：サーバーが決めることなので、どのビューアでも変えられません。',
			send: '「対応予定なし」にする'
		},
		reopen: '再開する',
		reopenHint: '「確認中」に戻り、フォローしている人に知らせます。',
		update: {
			open: '近況を投稿',
			short: '近況',
			label: '全員に向けた近況',
			hint: 'わかりやすい文を 1 つか 2 つ。フォローしている人に知らせます。',
			example: {
				problem: '例：原因がわかりました。今週中に修正します。',
				idea: '例：最初の画像が動きました。今は速くしています。'
			},
			send: '投稿する'
		},
		question: {
			open: '質問する',
			short: '質問',
			label: {
				problem: 'この不具合がある人への質問',
				idea: 'これがほしい人への質問'
			},
			hint: 'コメントの上に表示され、フォローしている人に知らせます。',
			again: 'コメントの上にある質問と入れ替わります。前の質問は一覧に残ります。',
			example: {
				problem: '例：ログインした直後にも起きますか？',
				idea: '例：小さな画像で十分ですか？それとも大きな画像がよいですか？'
			},
			send: '質問する'
		},
		merge: {
			open: 'ほかの投稿と統合',
			label: '同じ内容の投稿はどれですか？',
			hint: '変更する前に、2 つを並べて確認できます。',
			example: '例：1284、またはアドレス',
			send: '比べる',
			wrong: 'ほかの投稿の番号かアドレスを書いてください。'
		},
		empty: '読む人にわかるように、一文書いてください。',
		did: {
			moved: 'ステータスを変更しました。',
			declined: '「対応予定なし」にしました。フォローしている人に理由を知らせます。',
			updated: '近況を投稿しました。',
			undone: '元に戻しました。',
			asked: '質問を投稿しました。',
			started: 'チームが対応します。issue は GitHub にあります。',
			unlinked: 'この投稿の GitHub の issue はなくなりました。'
		},
		changed: 'ほかの人が先にステータスを変更しました。これが新しいステータスです。',
		late: '時間がたったため、元に戻せません。',
		failed: 'うまくいきませんでした。少ししてからもう一度お試しください。'
	},

	labels: {
		title: 'ラベル',
		none: 'まだありません',
		change: 'ラベルを変更',
		kinds: '作業の種類',
		parts: 'Aurora のどの部分か',
		done: '完了',
		locked: (labels) =>
			`バグ修正期間中に ${either.format(labels)} を付けられるのは創設者だけです。`,
		edit: 'リストを編集',
		new: '新しいラベル',
		example: '例：snapshots',
		add: '追加',
		name: '半角の英数字で 24 文字まで使えます。',
		known: 'このラベルはすでにあります。',
		remove: (label) => `「${label}」を削除`,
		ask: (label) =>
			`「${label}」を削除しますか？付いている投稿とタスクから外れます。GitHub には残ります。`,
		yes: 'はい、削除する',
		back: '戻る'
	},

	freeze: {
		title: 'バグ修正期間',
		strip: (labels, until) =>
			`バグ修正期間${until ? `（${weekday(until)}まで）` : ''}：${either.format(labels)} だけ`,
		end: '終了する',
		over: 'バグ修正期間は終わりました。',
		stopped: (labels) => `${either.format(labels)} のラベルがないため、期間が終わるまで待ちます。`,
		ask: (labels) =>
			`バグ修正期間中ですが、${either.format(labels)} のラベルがありません。それでも issue を作りますか？`,
		yes: 'それでも作る'
	},

	onGitHub: {
		name: 'GitHub',
		open: 'GitHub の issue を作る',
		hint: 'GitHub では、タイトル、内容、ラベルを誰でも読めます。',
		linkHint: 'このあとは issue と一緒に進みます。issue は GitHub で誰でも読めます。',
		did: {
			issued: 'GitHub に issue があります。',
			unlinked: 'GitHub の issue はもうありません。'
		}
	},

	work: {
		on: (name, status) =>
			`${name} さんが${status === 'new' || status === 'review' ? '確認しています' : '取り組んでいます'}`,
		assign: '担当者を選ぶ…',
		nobody: '担当者なし',
		worker: (name, holds) => `${name} · ${cases(holds)}`,
		who: '担当者',
		whoOn: (title) => `「${title}」の担当者`,
		take: '担当する',
		letGo: '担当をやめる',
		highlight: {
			open: '最優先にする',
			label: 'なぜ重要ですか？（任意）',
			hint: '担当者には、黄色い枠つきで最初に表示されます。見えるのはチームだけです。',
			example: '例：ログインできなくなります。',
			remove: '最優先を外す',
			tag: '最優先'
		},
		did: {
			assigned: (name) => `${name} さんの担当にしました。`,
			taken: () => 'あなたの担当になりました。',
			'let-go': () => '担当をやめました。',
			unassigned: () => '担当者はいなくなりました。',
			highlighted: () => '最優先にしました。',
			unhighlighted: () => '最優先を外しました。'
		},
		changed: 'ほかの人が先に変更しました。これが今の状態です。',

		mine: 'あなたの担当',
		mineNone: '今、あなたの担当はありません。',
		mineNoneHint: '担当になるとここに届き、ベルでもお知らせします。',
		free: 'まだ担当者がいないもの',
		freeHint: 'チームが対応すると決めた投稿と、これからのタスクです。',
		freeNone: 'することには、すべて担当者がいます。',
		team: 'チームの担当',
		teamNone: '今、ほかの人の担当はありません。',
		taking: {
			title: '開発者が自分で作業を選べる',
			hint: '担当者がいないものに「担当する」ボタンが表示されます。'
		},

		log: {
			assigned: (name) => `${name} の担当にする`,
			taken: () => '投稿を担当',
			'let-go': () => '投稿の担当をやめる',
			unassigned: (name) => `${name} の担当を外す`,
			highlighted: '投稿を最優先にする',
			unhighlighted: '投稿の最優先を外す',
			taking: (on) => `開発者が自分で作業を選べる：${on ? 'オン' : 'オフ'}`
		}
	},

	tasks: {
		tasks: 'タスク',
		epics: 'エピック',
		columns: {
			backlog: 'あとで',
			todo: 'これから',
			doing: '進行中',
			check: 'グリッドで確認',
			done: '完了',
			cancelled: '中止'
		},
		priorities: { low: '低', medium: '中', high: '高', urgent: '緊急' },

		add: '新しいタスクを書く',
		example: 'タスクを書いて Enter キー',
		send: '追加',
		empty: '先に、することを書いてください。',
		search: 'タスクを検索',
		searchExample: '検索',
		only: '表示',
		all: 'すべてのタスク',
		who: '担当者',
		mine: '自分の担当',
		nobody: '担当者なし',
		column: '段階',
		view: 'タスクの表示方法',
		board: 'ボード',
		list: 'リスト',
		seeAll: 'すべて見る',
		older: '前のものを見る',
		nothing: '何もありません。',
		none: 'タスクが見つかりません',
		noneHint: '別の言葉で探すか、すべて表示してください。',
		showAll: 'すべてのタスクを表示',
		comments: (count) => `コメント ${cases(count)}`,

		move: (title) => `「${title}」を移動`,
		moveTo: '移動先',
		did: {
			added: (title) => `「${title}」を「あとで」に追加しました。`,
			moved: (title, column) => `「${title}」を「${column}」に移しました。`,
			back: (title) => `「${title}」を元に戻しました。`,
			removed: (title) => `「${title}」を削除しました。`,
			movedHere: (column) => `「${column}」に移しました。`,
			undone: '元に戻しました。',
			saved: '保存しました。'
		},
		open: '開く',

		wrote: (name) => `${name} さんが作成`,
		edit: 'タイトルや内容を変更',
		noText: '詳しい内容はまだありません。',
		title: 'タイトル',
		text: '詳しい内容',
		textHint: '何をするのか、終わったことをどう確かめるのか。空のままでもかまいません。',
		save: '保存',
		wrong: {
			title: 'タイトルが必要です。',
			long: (most) => `長すぎます。${number.format(most)} 文字以内で書いてください。`,
			changed:
				'書いている間に、ほかの人が変更しました。あなたの文章は残っています。下にある今の内容と合わせてから、保存してください。'
		},
		theirs: '今の内容',

		about: '概要',
		holder: '担当者',
		priority: '優先度',
		noPriority: '未設定',
		epic: 'エピック',
		noEpic: 'なし',
		post: '不具合またはアイデア',
		link: {
			open: '不具合やアイデアと結び付ける',
			label: 'どの不具合、アイデアのためのタスクですか？',
			hint: '番号またはアドレス。そのページにもタスクが表示されます（チームだけ）。',
			example: '例：214',
			send: '結び付ける',
			wrong: 'この番号の不具合やアイデアはありません。',
			remove: '結び付きを外す'
		},
		remove: 'このタスクを削除',
		related: {
			title: '関連するタスク',
			left: (left, all) => `${cases(all)}中、残り${cases(left)}`,
			over: (count) => `完了または中止 ${cases(count)}`,
			find: 'タスクを関連付ける',
			findHint: '番号、アドレス、言葉、または新しいタスクのタイトル。',
			relate: '関連付ける',
			relateThis: (title) => `「${title}」を関連付ける`,
			add: (column) => `「${column}」に追加`,
			remove: (title) => `「${title}」の関連付けを外す`,
			already: 'もう関連付けられています。',
			many: '関連するタスクは100件までです。'
		},
		said: 'コメント',
		sayExample: '例：2 つのリージョンで確認しました。問題ありません。',
		sayHint: '@ とユーザー名を書くと、タスクを管理する人に知らせます。',
		commented: 'コメントを追加しました。',
		history: '履歴',
		events: {
			made: (who) => `${who} さんがタスクを作成`,
			moved: (who, column) => `${who} さんが「${column}」に移動`,
			assigned: (who, whom) => `${who} さんが ${whom} さんの担当にした`,
			taken: (who) => `${who} さんが担当`,
			'let-go': (who) => `${who} さんが担当をやめた`,
			unassigned: (who, whom) => `${who} さんが ${whom} さんの担当を外した`
		},

		ofPost: 'タスク',

		log: {
			made: 'タスクを作成',
			removed: 'タスクを削除',
			moved: (column) => `タスクを「${column}」に移動`,
			assigned: (name) => `${name} の担当にする`,
			taken: () => 'タスクを担当',
			'let-go': () => 'タスクの担当をやめる',
			unassigned: (name) => `${name} の担当を外す`,
			highlighted: 'タスクを最優先にする',
			unhighlighted: 'タスクの最優先を外す',
			epicMade: 'エピックを開始',
			epicClosed: 'エピックを終了'
		},
		news: (news) => {
			switch (news.what) {
				case 'assigned':
					return 'あなたが担当になりました';
				case 'highlighted':
					return news.why ? `最優先：${news.why}` : '最優先になりました';
				case 'named':
					return `${news.by ? `${news.by} さん` : '誰か'}がコメントであなたの名前を書きました`;
				case 'commented':
					return news.count === 1
						? `${news.by ? `${news.by} さん` : '誰か'}がコメントしました`
						: `新しいコメントが${number.format(news.count)}件あります`;
			}
		}
	},
	tests: {
		tab: 'テスト',
		add: '新しいテスト',
		waiting: (count) => `あなたの回答待ち ${cases(count)}`,
		forYou: 'あなたへ',
		others: 'ほかのテスト',
		answered: '回答済み',
		nothing: '今は試すものがありません',
		nothingHint: 'テストの依頼があると、ここと、ベルと、ローカルチャットでお知らせします。',
		none: 'テストはまだありません',
		noneHint: 'ビューアで試すことを手順ごとに書いて、試す人を選んでください。',
		closed: (count) => `終了したテスト ${cases(count)}`,
		closedTitle: '終了したテスト',
		open: '受付中のテスト',
		closedOn: (day) => `${day}に終了`,
		passed: (count) => `成功 ${cases(count)}`,
		failed: (count) => `失敗 ${cases(count)}`,
		blocked: (count) => `試せず ${cases(count)}`,
		left: (count) => `回答待ち ${cases(count)}`,
		due: (day) => `${day}まで`,
		late: (day) => `期限は${day}でした`,
		removed: (title) => `「${title}」を削除しました。`,
		back: (title) => `「${title}」を元に戻しました。`,
		tooLate: '時間が過ぎたため、元に戻せません。',

		verdicts: { passed: '成功', failed: '失敗', blocked: '試せなかった' },
		groups: { tester: 'テスター全員', qa: 'QA チーム' },
		wrote: (name) => `${name} さんが作成`,
		edit: 'このテストを変更',
		steps: '手順',
		expect: '期待する結果：',
		about: '概要',
		build: 'ビルド',
		day: '期限',
		overdue: (day) => `${day}（期限切れ）`,
		asked: '試す人',
		noAnswer: '回答待ち',
		task: 'タスク',
		post: '不具合またはアイデア',
		pull: 'プルリクエスト',

		yours: 'あなたの回答',
		again: '回答のあとに手順が変わりました。今はどうですか？',
		more: '詳しく（任意）',
		moreExample: '例：拡大すると名前が重なります。',
		send: '回答を送る',
		sending: '送信中…',
		change: '回答を変更',
		cancel: 'キャンセル',
		sent: 'ありがとうございます。回答を送りました。',
		report: '不具合を報告',
		reportHint: '手順は入力済みです。確認するまで何も投稿されません。',
		choose: '結果を選んでください。',
		changed: '試している間にテストが変わりました。もう一度見てから回答してください。',
		failedToSend:
			'うまくいきませんでした。回答は残っています。少し待ってからもう一度お試しください。',

		answers: '回答',
		nobody: 'まだ回答がありません。',
		earlier: '前の手順についての回答',
		good: '問題ありません。依頼した全員が成功しました。',
		move: 'タスクを「完了」に移す',
		moved: 'タスクを「完了」に移しました。',
		close: 'このテストを終了',
		reopen: 'もう一度受け付ける',
		closedBy: (name) => `${name} さんが終了`,
		didClose: 'もう誰にも依頼しません。',
		didOpen: '受付を再開しました。',
		saved: '保存しました。',
		remove: 'このテストを削除',
		stale: 'ほかの人が先に変更しました。これが今の状態です。',

		form: {
			change: 'テストを変更',
			from: {
				label: 'マージ済みのプルリクエストから始める',
				hint: 'タイトルとテスト方法を読み取ります。GitHub では何も変わりません。',
				example: '例：214、またはアドレス',
				send: '読み込む',
				reading: '読み込み中…',
				filled: (count) =>
					`タイトルと手順 ${cases(count)}を入力しました。送る前にもう一度確認してください。`,
				noSteps:
					'タイトルを入力しました。テスト方法が書かれていないので、手順は自分で書いてください。',
				cut: (most) => `手順は ${number.format(most)} 個までです。残りは入っていません。`,
				none: 'この番号のプルリクエストはこのプロジェクトにありません。',
				open: 'まだマージされていません。',
				away: 'GitHub が応答しません。少し待ってからもう一度お試しください。'
			},
			title: '何を試しますか？',
			titleExample: '例：混雑した場所で新しいミニマップを試す',
			stepsHint: '短い手順と、そのあとに起こるはずのこと。',
			stepsAgain: '変更すると、回答済みの人にもう一度依頼します。',
			step: (place) => `手順 ${number.format(place)}`,
			text: 'すること',
			textExample: '例：ミニマップを開いて拡大する',
			expect: '期待する結果',
			expectExample: '例：周りの人の名前が表示される',
			addStep: '手順を追加',
			removeStep: (place) => `手順 ${number.format(place)} を外す`,
			groups: 'グループ全員',
			people: '個人',
			others: 'ほかの人',
			othersHint: 'ユーザーネーム。複数の場合はコンマで区切ってください。',
			othersExample: '例：nova.wren, milo.fern',
			told: 'ベルとローカルチャットでお知らせします。',
			which: 'どのビルドですか？',
			build: '名前（任意）',
			buildExample: '例：0.9.18、今日の main',
			link: '入手先（任意）',
			linkExample: 'https://…',
			due: '期限（任意）',
			for: '何のためのテストですか？',
			task: 'タスク（任意）',
			post: '不具合またはアイデア（任意）',
			number: '番号またはアドレス',
			send: 'テストを送る',
			save: '保存',
			wrong: {
				title: 'タイトルが必要です。',
				steps: '手順を一つ以上書いてください。',
				step: 'どの手順にも、することを書いてください。',
				link: 'https:// で始まるアドレス全体を書いてください',
				due: '2026-12-31 のように日付を書いてください。',
				task: 'この番号のタスクはありません。',
				post: 'この番号の不具合やアイデアはありません。',
				who: '試す人を選んでください。',
				others: (names) =>
					`${either.format(names)} という人はここにいません。一度サインインしてもらう必要があります。`
			},
			changed:
				'書いている間に、ほかの人が変更しました。あなたの文章は残っています。今の内容を見てから、保存してください。',
			theirs: '今の内容',
			failed: 'うまくいきませんでした。文章は残っています。少し待ってからもう一度お試しください。',
			leave: 'このページを離れますか？書いた内容はまだ送られていません。'
		},

		of: 'テスト',
		write: 'テストを書く',

		log: {
			'test-made': 'テストを作成',
			'test-closed': 'テストを終了',
			'test-removed': 'テストを削除'
		},
		news: {
			asked: () => 'あなたに試してほしいことがあります',
			again: () => '手順が変わりました。もう一度試せますか？',
			failed: (by) => `${by} さんが「失敗」と回答しました`,
			passed: () => '問題なし：全員が成功しました'
		}
	},

	/** What was left to do in It's a Plan: src/routes/tasks/archive. */
	archive: {
		title: 'アーカイブ',
		search: 'アーカイブを検索',
		example: '言葉、または AV-5690',
		all: 'すべて',
		left: (count) => `残り${number.format(count)}件`,
		found: (count) => `${number.format(count)}件見つかりました`,
		empty: 'ここにはもう何もありません',
		emptyHint: 'It’s a Planに残っていたことは終わったか、まだ移されていません。',
		done: '完了しました',
		did: {
			out: (name) => `${name} をアーカイブから外しました。`,
			back: (name) => `${name} をアーカイブに戻しました。`
		},
		already: 'ほかの人がもう外しました。',
		lately: 'この1時間に外したもの',
		written: (ago) => `${ago}に作成`,
		links: '関連',
		over: (name, done) => `${name}（${done ? '完了' : 'アーカイブにありません'}）`,
		readOnly: (name) =>
			`アーカイブの内容は変わりません。取り組むときは、${name} と書いた新しいタスクを作ってください。`,
		isDone: (name) => `${name} は完了しました`,
		leftAt: (ago) => `${ago}にアーカイブから外されました。`,
		canUndo: '1時間以内なら元に戻せます。',
		never: (name) => `${name} はアーカイブにありません`,
		neverHint: 'チームがここに移る前に終わっていたか、番号が違います。',
		bring: {
			title: '以前のタスク一覧',
			rowHint: 'It’s a Planの未完了のタスクをアーカイブに移します。',
			open: '移す',
			intro:
				'スクリプトが作ったファイルから、It’s a Planに残っているタスクをアーカイブに移します。完了したものと中止したもの、名前と画像は移りません。だれにも通知されず、It’s a Planの内容は変わりません。',
			noScript: 'このページにはJavaScriptが必要です。ファイルを読むのはブラウザーです。',
			choose: 'ファイルを選ぶ',
			chooseOther: '別のファイルを選ぶ',
			chooseHint: 'スクリプトが作ったファイルです。「移す」を押すまで何も送信されません。',
			wrong: 'これはスクリプトのファイルではありません。スクリプトが作ったものを選んでください。',
			found: (count) => `このファイルのタスク：${cases(count)}`,
			start: '移す',
			doing: (done, all) => `タスクを移動中：${number.format(done)} / ${number.format(all)}`,
			came: (count) => `${cases(count)}のタスクを移しました。`,
			changed: (count) => `${cases(count)}のタスクを更新しました。`,
			nothingNew: '新しいものはありません。すべて移してあります。',
			toArchive: 'アーカイブを見る'
		},
		log: (name) => `${name} をアーカイブから外した`
	},

	epics: {
		add: '新しいエピックを始める',
		example: '新しいエピックの名前を書いて Enter キー',
		send: '始める',
		none: 'エピックはまだありません',
		noneHint: 'エピックは、大きな作業のタスク、不具合、アイデアをまとめたものです。',
		closed: (count) => `終了したエピック（${number.format(count)}）`,
		open: '進行中のエピックに戻る',
		closedTitle: '終了したエピック',
		progress: (done, total) =>
			total === 0
				? 'まだ何もありません'
				: `${number.format(total)}件中 ${number.format(done)}件が完了`,
		closedOn: (day) => `${day}に終了`,

		edit: 'このエピックを変更',
		title: 'タイトル',
		goal: '目的',
		goalHint: '使う人にとって何が変わるのか、1〜2 文で。',
		goalExample: '例：どこでも影が正しく表示され、動作は遅くならない。',
		noGoal: '目的はまだありません。',
		owner: '責任者',
		release: '目標のバージョン',
		releaseExample: '例：1.0',
		noRelease: '未設定',
		wrong: {
			title: 'タイトルが必要です。',
			goal: (most) => `目的が長すぎます。${number.format(most)} 文字以内で書いてください。`,
			release: '1.0 や 0.9.17 のように、バージョンを書いてください。',
			changed: '書いている間に、ほかの人が変更しました。これが今の内容です。'
		},

		left: '残り',
		over: '完了',
		empty: 'まだ何もありません。',
		emptyHint: 'タスク、不具合、アイデアを検索して追加してください。',
		emptyRead: 'プロジェクトマネージャーが、タスク、不具合、アイデアを追加します。',
		find: 'エピックに追加する',
		findHint: 'まだ終わっていないタスク、不具合、アイデアから探します。',
		findExample: '例：影',
		notFound: 'この言葉を含む、終わっていないものはありません。',
		found: (count) => `${number.format(count)}件見つかりました`,
		elsewhere: (epic) => `今は「${epic}」に入っています`,
		put: '追加',
		putThis: (title) => `「${title}」を追加`,
		takeOut: (title) => `「${title}」をエピックから外す`,
		did: {
			put: (title) => `「${title}」をエピックに追加しました。`,
			out: (title) => `「${title}」をエピックから外しました。`,
			closed: 'エピックを終了しました。',
			opened: 'エピックを再開しました。',
			saved: '保存しました。',
			highlighted: '最優先にしました。',
			unhighlighted: '最優先を外しました。'
		},

		close: 'エピックを終了',
		ask: (count) =>
			`終わっていないものが ${cases(count)}あります。終了しますか？それらは未完了のまま、エピックから外れます。`,
		yes: 'はい、終了する',
		reopen: '再開する'
	},

	moderation: {
		waiting: (count) => `確認待ち ${cases(count)}`,
		newAccount: '新しいアカウント',
		held: (days) => {
			if (days === null) return '新しいアカウントなので、確認待ちです。';
			const age = days === 0 ? '1 日未満' : `${number.format(days)} 日`;
			return `作成から${age}のアカウントで、支払い情報が登録されていないため、確認待ちです。`;
		},
		publish: '公開する',
		publishHint: '公開すると、この人の次の投稿からは確認待ちになりません。',
		reject: '却下する',
		double: '重複の可能性',
		compare: '同じ内容ですか？',
		goes: '統合される投稿',
		stays: '残る投稿',
		merge: (id) => `#${String(id)} に統合する`,
		mergeHint: '票、本文、フォローしている人も一緒に移ります。30 日間は取り消せます。',
		separate: '別々に残す',
		closed: 'GitHub でクローズ済み',
		closedHint: '対応しないことは、まだ誰にも伝えていません。',
		doIt: 'やはり対応する',
		ready: '多くの住人が求めています',
		readyAsk: 'チームで対応しますか？',
		notYet: 'まだ決めない',
		notYetHint: '同じ数の票がさらに集まると、もう一度ここに表示されます。',
		skip: 'あとで',
		skipHint: '順番の最後に回す',
		next: (title) => `次：${title}`,
		clear: 'すべて完了です',
		clearHint: '確認待ちの投稿はありません。',
		did: {
			publish: (title) => `「${title}」を公開しました。`,
			reject: (title) => `「${title}」を却下しました。ほかの人には表示されません。`,
			merge: (title, other, hasAuthor) =>
				`「${title}」を「${other}」に統合しました。${hasAuthor ? '投稿者に知らせます。' : ''}`,
			separate: (title, other) =>
				`「${title}」と「${other}」は別々の投稿のままです。もう表示しません。`,
			'not-yet': (title) => `「${title}」は、さらに票が集まるのを待ちます。`,
			hide: (title, _other, hasAuthor) =>
				`「${title}」を非表示にしました。${hasAuthor ? '投稿者には表示されます。' : ''}`,
			keep: (title) => `「${title}」は残ります。ほかの人が報告したときだけ、もう一度表示します。`,
			'keep-comment': (title) =>
				`「${title}」へのコメントは残ります。ほかの人が報告したときだけ、もう一度表示します。`,
			'hide-comment': (title) => `「${title}」へのコメントを非表示にしました。`,
			'not-spam': (title) => `「${title}」はそのまま残ります。もう表示しません。`,
			adult: (title) => `「${title}」の画像を 18+ に設定しました。`,
			'not-adult': (title) => `「${title}」の画像はそのままです。もう表示しません。`,
			started: (title) => `「${title}」にチームが対応します。issue は GitHub にあります。`,
			'opened-again': (title) => `「${title}」の issue を GitHub で再オープンしました。`,
			declined: (title) =>
				`「${title}」を対応予定なしにしました。フォローしている人に理由を知らせます。`
		},
		undone: '元に戻しました。',
		undo: '元に戻す',
		changed: 'ほかの人が先に決めました。'
	},

	members: {
		list: 'メンバー',
		roles: '役割',

		search: 'メンバーを探す',
		example: '例：nova.wren',
		hint: '一度でもサインインした人の一覧です。チームが先に並びます。',
		role: '役割',
		everyone: '全員',
		found: (count) => `メンバー ${number.format(count)}人`,
		none: '見つかりませんでした。',
		noneHint: '名前と役割を確認してください。初めてサインインすると、ここに表示されます。',
		you: 'あなた',
		posts: (count) => `投稿 ${cases(count)}`,
		roleOf: (name) => `${name} の役割`,
		locked: '創設者の役割は、ここでは変更できません。',
		save: '保存',
		given: (name, role) => `${name} の役割を「${role}」にしました。`,
		undo: '元に戻す',
		undone: '元に戻しました。',
		askFounder: (name) =>
			`${name} を創設者にしますか？すべての操作ができるようになり、ここでは元に戻せません。`,
		yesFounder: 'はい、創設者にする',
		gone: 'このアカウントはもうありません。',

		intro: 'チームの役割ごとにできることです。創設者はいつでもすべてできます。',
		see: '見る',
		nobody: 'この役割の人はまだいません。',
		groups: {
			moderating: 'モデレーション',
			posts: '投稿',
			tasks: 'タスク',
			tests: 'テスト',
			planning: '予定',
			viewer: 'ビューア',
			agents: 'エージェント',
			site: 'ウェブサイト'
		},
		rights: {
			moderation: {
				title: 'モデレーションの確認',
				hint: '確認待ちの投稿を公開、または却下します。ここにふさわしくないものを非表示にします。'
			},
			'merge-duplicates': {
				title: '重複を統合',
				hint: '同じ内容の投稿を 1 つにまとめる、または別々に残します。'
			},
			requests: {
				title: '非公開のお問い合わせ',
				hint: 'チームに届いたお問い合わせを読み、返信します。'
			},
			'change-posts': {
				title: '投稿のステータスを変更',
				hint: '「確認中」「修正中」「修正済み」など、今の状況を伝えます。ラベルも付けられます。'
			},
			'labels-and-epics': {
				title: 'ラベルのリストを編集',
				hint: 'どの投稿にも付けられるラベルを追加、または削除します。'
			},
			'approve-posts': {
				title: '投稿について決める',
				hint: 'チームが対応するか、対応予定なしかを決めます。'
			},
			'link-github': {
				title: '投稿を GitHub とつなぐ',
				hint: 'すでにある issue に投稿を結びつけます。'
			},
			assign: {
				title: 'ほかの人に作業を割り当てる',
				hint: '担当者を決め、特に重要なものを目立たせます。'
			},
			tasks: {
				title: 'タスクの管理',
				hint: 'チームのタスクを書き、変更し、移動します。エピックも読めます。'
			},
			'task-priority': {
				title: 'タスクの優先度を決める',
				hint: '低から緊急まで、どのくらい重要かを示します。'
			},
			epics: {
				title: 'エピックの管理',
				hint: 'エピックを始め、入れるものを選び、終了します。'
			},
			'test-bench': {
				title: 'テストベンチを開く',
				hint: 'すべてのテストと、みんなの回答を見る。'
			},
			'create-tests': {
				title: 'テストを書く',
				hint: 'ビューアで試すことを書き、試す人を選び、テストを終了する。'
			},
			calendar: {
				title: 'チームのカレンダー',
				hint: 'カレンダーを見て、予定を追加できます。変更できるのは自分の予定です。'
			},
			releases: {
				title: 'リリース',
				hint: '次のリリースと、その内容を見られます。'
			},
			crashes: {
				title: 'クラッシュ',
				hint: 'クラッシュのあとに Aurora が送る報告を読み、それぞれの状況を決めます。'
			},
			'write-api': {
				title: 'エージェントに書かせる',
				hint: '書き込めるトークンがあれば、AI エージェントが本人の名前でコメントし、タスクを担当したり動かしたりし、ステータスを変更し、完了したタスクをアーカイブから外せます。'
			},
			blog: {
				title: 'ブログとニュース',
				hint: 'Aurora のサイトのブログとニュースを書いて公開します。'
			}
		},
		needs: (right) => `先に「${right}」をオンにしてください。`
	},

	settings: {
		general: '全般',
		activity: '活動の記録',
		intro: 'ハブ全体の設定です。変更はすぐに反映され、活動の記録に残ります。',

		posts: '投稿',
		values: {
			'read-only': {
				title: 'メンテナンス：住人は閲覧のみ',
				hint: '住人と訪問者は、すべて見られますが、投稿、投票、コメント、チームへの連絡はできません。各ページの上に表示されます。テスターとチームはそのまま使えます。',
				choice: (on) => (on ? 'オン' : 'オフ')
			},
			'hold-days': {
				title: '新しいアカウントの確認待ち',
				hint: '最初の投稿をモデレーターが確認します。支払い情報が登録されていないアカウントだけです。',
				choice: (days) => (days === 0 ? 'なし' : `作成から ${number.format(days)} 日未満`)
			},
			'most-waiting': {
				title: '同時に確認待ちにできる投稿',
				hint: '新しいアカウントが、最初の 1 件が公開されるまでに投稿できる数です。',
				choice: (count) => cases(count)
			},
			'posts-an-hour': {
				title: '1 時間の投稿数',
				hint: '1 人が投稿できる数です。モデレーターに制限はありません。',
				choice: (count) => cases(count)
			},
			'votes-ready': {
				title: 'チームに確認する票数',
				hint: 'この票数に達すると、モデレーションの確認で、チームが対応するかをたずねます。',
				choice: (count) => `${number.format(count)} 票`
			},
			'ai-dollars': {
				title: 'AI に使う月の上限',
				hint: '上限に達すると、翌月まで AI なしで動きます。',
				choice: (most) => dollars.format(most)
			},
			'crash-months': {
				title: 'クラッシュ報告を残す期間',
				hint: '期間を過ぎた報告は削除されます。クラッシュの件数は残ります。',
				choice: (months) => `${number.format(months)}か月`
			}
		},
		freeze: {
			title: 'バグ修正期間',
			hint: 'この期間中は、一部のものだけが GitHub の issue になります。創設者は何でも始められます。',
			off: 'オフ',
			on: '終了日なし',
			until: (day) => `${weekday(day)}まで`,
			labels: '期間中も続けるもの',
			labelsHint: 'このどれかのラベルがある投稿、タスク、エピックです。少なくとも 1 つ必要です。',
			everyWeek: 'リリースのたびに自動で開始',
			everyWeekHint:
				'カレンダーのリリースの 7 日前、リリース候補と同時に始まり、リリースとともに終わります。'
		},
		save: '保存',
		saved: '保存しました。',
		undo: '元に戻す',
		undone: '元に戻しました。',

		around: '接続',

		github: {
			title: 'GitHub',
			hint: 'チームが Aurora の開発をしている場所です。ハブはそのプロジェクトを追います。',
			connect: 'GitHub に接続',
			choose: 'プロジェクトを選ぶ',
			noProject: 'あと少しです：プロジェクトを選んでください',
			unreachable: 'このサーバーはまだ GitHub に接続できません',
			connected: (project: string) => `${project} に接続中`,
			silent: '応答なし',
			disconnect: '接続を解除',
			ask: 'GitHub との接続を解除しますか？ハブはプロジェクトを追わなくなります。GitHub 側は何も変わりません。',
			yes: 'はい、解除します',
			gone: '接続を解除しました。アプリは GitHub で削除するまで残ります。',
			failed: 'うまくいきませんでした。もう一度お試しください。',
			several: 'プロジェクトを1つだけ選んでから、戻ってきてください。'
		},

		ai: {
			title: 'AI',
			hint: '別の言い方で書かれた同じ内容の投稿を見つけ、スパムやアダルト画像の可能性を知らせ、チームのために投稿を英語に訳し、クラッシュに名前を付けます。提案するだけで、決めるのは人です。',
			key: 'チームの Anthropic アカウントのキー',
			keyHint: 'このサーバーに暗号化して保管します。ここで再び見ることはできません。',
			connect: '接続',
			unreachable: 'このサーバーはまだ AI に接続できません',
			connected: (end) => `接続中（末尾が ${end} のキー）`,
			spent: (spent, most) =>
				`今月の利用額：${dollars.format(spent)}（上限 ${dollars.format(most)}）`,
			trouble: {
				key: 'Anthropic がキーを受け付けません：接続を解除し、新しいキーで接続してください',
				credit: 'Anthropic アカウントの残高がありません：クレジットを追加してください',
				silent: '応答なし',
				spent: '上限に達したため、来月まで休止中です'
			},
			came: {
				connected: 'AI に接続しました。',
				key: 'Anthropic がこのキーを受け付けません。全体をコピーしたか確認してください。',
				credit:
					'この Anthropic アカウントには残高がありません。クレジットを追加してから、もう一度お試しください。',
				silent: 'Anthropic から応答がありません。もう一度お試しください。',
				disconnected: 'AI の接続を解除しました。'
			},
			disconnect: '接続を解除',
			ask: 'AI の接続を解除しますか？似た投稿は言葉だけで探すようになります。',
			yes: 'はい、解除します'
		},
		imported: {
			title: 'ハブができる前の投稿',
			hint: 'AI が一つずつ、ほかのすべての投稿と比べます。同じ内容の二つはモデレーションの確認に入り、人が決めます。',
			left: (count) => `まだ比べていない投稿：${number.format(count)} 件。`,
			cost: (about, rest) =>
				`費用は${about > 1 ? `約 ${dollars.format(about)}` : ` ${dollars.format(about)} 未満`}で、今月の残りは ${dollars.format(rest)} です。`,
			waits: '上限に達すると止まり、翌月に続きます。',
			start: '重複を探す',
			ask: (count, about) =>
				`${number.format(count)} 件の投稿を${about > 1 ? `約 ${dollars.format(about)} で` : ` ${dollars.format(about)} 未満で`}比べますか？`,
			yes: 'はい、始めます',
			started: '始めました。このページを離れても続きます。',
			done: (done, all) => `${number.format(all)} 件中 ${number.format(done)} 件を比較済み`,
			atLimit: '待機中：今月の上限に達しました。来月か、上限を上げるとすぐに続きます。',
			silent: '待機中：AI が再び応答するまで待ちます。',
			stop: '止める',
			stopped: '止めました。比べ終わったものはそのまま残ります。',
			over: 'すべて比べ終わりました。',
			pairs: (count) =>
				count === 0 ? '重複は見つかりませんでした。' : `${number.format(count)} 組を提案しました。`,
			see: 'モデレーションを開く'
		},

		object: {
			title: 'サインイン用オブジェクト',
			hint: 'サインインのコードとお知らせをローカルチャットで伝えます。これがないと、だれもサインインできません。',
			here: 'オンライン',
			away: '応答なし',
			last: (ago) => `最後の応答：${ago}`,
			test: '自分にテストを送る',
			sent: '送りました。Second Life のローカルチャットを見てください。',
			silent:
				'応答がありません。Second Life のオブジェクトを確認してください。再起動が必要かもしれません。',
			message: 'Aurora Hub：正常に動いています。これはテストです。'
		},
		backups: {
			title: 'バックアップ',
			hint: 'サーバーは毎晩、ハブのすべてを写し、鍵をかけた写しを別の場所へ送ります。',
			is: {
				none: 'まだありません',
				'here-only': 'このサーバーだけ',
				safe: '最新です',
				stuck: 'サーバーの外へ送られていません',
				stopped: '止まっています'
			},
			last: (ago) => `最後：${ago}`,
			strip: {
				stuck: (ago) => `ハブのバックアップがサーバーの外へ送られていません。最後の送信：${ago}。`,
				stopped: (ago) => `ハブのバックアップが止まっています。最後：${ago}。`
			}
		},

		log: {
			empty: 'まだ何もありません。',
			emptyHint: 'チームが投稿について行ったことと、創設者の変更がここに表示されます。',
			deleted: '削除されたアカウント',
			undone: '取り消し済み',
			status: (status) => `ステータス：${status}`,
			update: '近況を投稿',
			publish: '投稿を公開',
			reject: '投稿を却下',
			'not-yet': '投稿について「まだ決めない」を選択',
			hide: '投稿を非表示',
			'hide-comment': 'コメントを非表示',
			keep: '投稿は残してよいと判断',
			'keep-comment': 'コメントは残してよいと判断',
			'not-spam': '投稿はスパムではないと判断',
			adult: '画像を 18+ に設定',
			'not-adult': '画像はアダルトではないと判断',
			'show-comment': 'コメントをもう一度表示',
			merge: (other) => `「${other}」に統合`,
			separate: (other) => `「${other}」とは別々に残す`,
			role: (name, before, after) => `${name} の役割：${before} → ${after}`,
			photo: (name) => `${name} の写真を外す`,
			blocked: (name, until) => `${name} を${until ? `${until}まで` : ''}ブロック`,
			unblocked: (name) => `${name} のブロックを解除`,
			right: (role, right, has) => `${role}：「${right}」を${has ? 'オン' : 'オフ'}`,
			setting: (title, before, after) => `${title}：${before} → ${after}`,
			issue: (number, made, anyway) =>
				`${anyway ? 'バグ修正期間中に、' : ''}GitHub の issue${number ? ` #${String(number)}` : ''} を${made ? '作成' : 'リンク'}`,
			github: (project, connected) => `GitHub を${connected ? '接続' : '接続解除'}：${project}`,
			ai: (connected) => `AI を${connected ? '接続' : '接続解除'}`,
			release: (before, after, many) => {
				if (!before) return `${hourOf(after)}${many ? 'からのリリース' : 'のリリース'}を予定`;
				if (!after) return `${hourOf(before)}${many ? 'からのリリース' : 'のリリース'}を取り消し`;
				if (before.getTime() === after.getTime()) {
					return `${hourOf(after)}からのリリースの間隔を変更`;
				}
				return `リリースを移動：${hourOf(before)} → ${hourOf(after)}${many ? '（以降も）' : ''}`;
			},
			freeze: (on, until) =>
				on ? `バグ修正期間を開始${until ? `（${weekday(until)}まで）` : ''}` : 'バグ修正期間を終了',
			freezeEveryWeek: (on) => `リリースのたびにバグ修正期間を自動で開始：${on ? 'オン' : 'オフ'}`,
			hub: 'ハブ',
			label: {
				added: (label) => `ラベル「${label}」を追加`,
				removed: (label) => `ラベル「${label}」を削除`,
				allowed: (label) => `バグ修正期間中も「${label}」を続ける`,
				stopped: (label) => `バグ修正期間中は「${label}」を待たせる`
			}
		}
	},

	importing: {
		title: 'インポート',
		row: 'Fider と GitHub',
		rowHint: 'ハブができる前にそこに書かれたものを、ここに移します。',
		open: 'インポート',
		intro:
			'Fider と GitHub に書かれた投稿、コメント、画像を、ここに移します。以前のサイトの記事はブログに入ります。だれにもお知らせは届かず、GitHub は何も変わりません。',
		hubOpen: 'ハブを公開している間はできません',
		hubOpenText:
			'途中でだれかが書き込まないように、インポートはメンテナンス中に行います。先に閲覧のみをオンにしてから、戻ってきてください。',
		toSwitch: 'スイッチへ',
		noScript: 'このページには JavaScript が必要です。フォルダーはブラウザーが読み取ります。',

		choose: 'フォルダーを選ぶ',
		chooseOther: '別のフォルダーを選ぶ',
		chooseHint:
			'スクリプトが作った、posts.json のあるフォルダーです。ブラウザーに「アップロード」と表示されても、「インポート」を押すまで何も送りません。',
		reading: 'フォルダーを読み取り中…',
		wrong: {
			none: 'このフォルダーに posts.json がありません。スクリプトが作ったフォルダーを選んでください。',
			unreadable:
				'posts.json を読み取れません。スクリプトでフォルダーを作り直してから、選んでください。'
		},
		found: 'このフォルダーの中身',
		ideas: 'アイデア',
		problems: '不具合',
		comments: 'コメント',
		articles: 'ブログの記事',
		pictures: '画像',
		here: (count, all) =>
			all
				? 'すべての投稿がすでにハブにあります。その後に変わったところだけを反映します。'
				: `${cases(count)}の投稿はすでにハブにあります。その後に変わったところだけを反映します。`,
		noLink: (project) =>
			`ハブは GitHub の ${project} に接続していません。GitHub からの投稿には、issue へのリンクが付きません。`,
		start: 'インポート',

		doing: {
			posts: (done, all) => `投稿をインポート中：${number.format(done)} / ${number.format(all)}`,
			pictures: (done, all) => `画像をインポート中：${number.format(done)} / ${number.format(all)}`
		},
		again: 'ハブが応答しません。もう一度試しています…',
		stop: '止める',
		stopping: '止めています…',
		stopped: '止めました。ここまでの分は残っています。',
		silent:
			'ハブが応答しなくなりました。ここまでの分は残っています。少し待ってから続けてください。',
		goOn: '続ける',
		canLeave: 'このページを閉じても、後で同じフォルダーを選べば、続きから始まります。',
		bar: 'インポートの進み具合',

		done: 'インポートが終わりました。',
		nothingNew: 'このフォルダーの中身は、すべてすでにありました。',
		added: (count) => `${cases(count)}の投稿を追加`,
		changed: (count) => `${cases(count)}の投稿を更新`,
		addedArticles: (count) => `${cases(count)}の記事をブログに追加`,
		toBlog: 'ブログを見る',
		addedPictures: (count) => `${number.format(count)}枚の画像を追加`,
		failed: (count) => `${cases(count)}は移せません`,
		sources: { fider: 'Fider', github: 'GitHub' },
		article: (slug) => `記事 ${slug}`,
		noName: '番号のない投稿',
		pictureOf: (name) => `${name} の画像`,
		why: {
			unreadable: '正しくないところがあります',
			'no-reason': '「対応予定なし」の理由がありません',
			long: '長すぎます',
			date: '日付が正しくありません',
			pictures: '画像が多すぎます',
			failed: 'ハブが保存できませんでした',
			missing: 'ファイルがフォルダーにありません',
			'no-picture': 'ハブが読み取れる画像ではありません'
		},

		back: 'やり直す',
		backHint:
			'インポートした投稿を削除して、もう一度インポートできるようにします。ブログの記事は残ります。',
		noneLeft: '削除できるインポート済みの投稿はありません。',
		stay: (count) =>
			`インポートした${cases(count)}の投稿は残ります。その後、ここでだれかが自分の書いたものを取り戻したか、投票、書き込み、判断、作業をしたためです。`,
		remove: 'インポートしたものを削除',
		ask: (count) =>
			`${cases(count)}の投稿を、コメントと画像もすべて含めて削除しますか？元に戻せません。GitHub は何も変わりません。`,
		yes: 'はい、削除します',
		cancel: 'キャンセル',
		removing: (done, all) => `削除中：${number.format(done)} / ${number.format(all)}`,
		removed: (count) => `${cases(count)}の投稿を削除しました。`,

		log: {
			brought: (added, changed) => {
				if (added === 0) return `インポートした${cases(changed)}の投稿を更新`;
				return `${cases(added)}の投稿をインポート${changed ? `、${cases(changed)}を更新` : ''}`;
			},
			archived: (added, changed) => {
				if (added === 0) return `アーカイブの${cases(changed)}のタスクを更新`;
				return `It’s a Planの${cases(added)}のタスクをアーカイブに移動${changed ? `、${cases(changed)}を更新` : ''}`;
			},
			articles: (count) => `以前のサイトの${cases(count)}の記事をインポート`,
			'taken-back': (count) => `インポートした${cases(count)}の投稿を削除`
		},

		lost: (name) => `${name} はハブにありません。`,
		lostText:
			'ほかの投稿と一緒に移されなかったか、チームが非表示にしました。検索してみてください。だれかが同じことを書いているかもしれません。'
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
		looking: '別の言い方の同じ内容を探しています…',
		byAi: 'AI の提案',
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
		full: {
			title: 'チームが最初の投稿を確認しています',
			text: '新しいアカウントなので、投稿はまだ確認待ちです。どれか 1 つが公開されると、また投稿できます。'
		},
		after: {
			title: 'このあとの流れ',
			held: '新しいアカウントなので、先にチームが確認します。',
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
		still: '動く画像は、ここでは静止画になります。',
		heading: '見出し',
		subheading: '小見出し',
		describe: '画像に写っているもの（見られない人のための説明）',
		remove: '外す',
		adding: '画像を追加しています…'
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

	correcting: {
		title: '書いた内容を直す',
		hint: (status) =>
			`ステータスが「${status}」の間だけ変更できます。編集したことは全員に表示されます。`,
		name: 'タイトル',
		nameEmpty: '先にタイトルを入力してください。',
		late: 'チームが対応を始めたため、もう変更できません。正しい内容をコメントに書いてください。',
		tooMany: (minutes) =>
			`短い時間に何度も変更しました。${number.format(minutes)} 分後にもう一度お試しください。`,
		signedOut:
			'サインアウトしています。別のタブでもう一度サインインしてから、ここに戻って保存してください。',
		leave: 'このページを離れますか？変更はまだ保存されていません。'
	},

	brought: { team: 'チーム', fider: 'Fider から', github: 'GitHub から' },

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

	questions: {
		title: 'チームからの質問',
		answer: '答える',
		signIn: 'サインインして答える',
		label: 'チームへの答え',
		answered: 'ありがとうございます。答えを投稿しました。',
		helps: '役に立った',
		helped: 'チームの役に立ちました',
		notAfterAll: '「役に立った」を取り消す',
		answeredBy: (name) => `回答者：${name ?? '削除されたアカウント'}`,
		answers: (count) => `答え ${cases(count)}`
	},

	hiding: {
		post: 'この投稿を非表示にする',
		askPost:
			'この投稿を非表示にしますか？見えるのは投稿者とモデレーターだけになります。あとでもう一度公開できます。',
		publish: '公開する',
		comment: 'このコメントを非表示にする',
		askComment: 'このコメントを非表示にしますか？見えるのは書いた人とチームだけになります。',
		yes: '非表示にする',
		photo: '写真を外す',
		photoHint: '元に戻せません。本人は別の写真を送れます。',
		hidden: 'チームが非表示にしました',
		mine: 'このコメントが見えるのは、あなたとチームだけです。',
		showAgain: 'もう一度表示する',
		did: {
			hidden: 'コメントを非表示にしました。',
			shown: 'コメントをもう一度全員に表示しました。',
			'photo-removed': '写真を外しました。'
		}
	},

	reporting: {
		post: 'この投稿をモデレーターに報告する',
		comment: 'このコメントをモデレーターに報告する',
		ask: '何が問題ですか？',
		faults: {
			rude: '侮辱、または人を傷つける内容',
			spam: '広告、またはスパム',
			private: 'だれかの個人情報',
			adult: 'アダルトコンテンツ',
			other: 'その他'
		},
		words: 'ほかに伝えたいことはありますか？',
		who: '送った内容を読むのはモデレーターだけです。書いた人には知らされません。',
		send: '送信する',
		waits: 'モデレーターに報告しました。これから確認します。',
		kept: 'モデレーターに報告しました。確認が済みました。',
		wrong: {
			fault: '先に、何が問題かを選んでください。',
			words: '何が問題か、短く書いてください。',
			failed: 'うまくいきませんでした。少ししてからもう一度お試しください。',
			tooMany: (minutes) =>
				`短い時間に報告が続いています。${String(minutes)} 分後にもう一度お試しください。`
		},
		on: (title) => `「${title}」へのコメント`,
		by: (count) => `${String(count)} 人が問題を指摘しています`,
		mark: { one: '18+ に設定する', several: '18+ に設定する' },
		hint: '報告されたことは、書いた人には知らされません。'
	},

	blocks: {
		title: '読むことだけができます',
		strip: (until, why) =>
			`モデレーターによって${until ? `${until}まで` : ''}ブロックされています。読むことはできますが、書くことはできません。${why}`,
		why: (fault, words) => (words ? `${fault}：${words}` : `理由：${fault}`),
		stopped:
			'モデレーターによってブロックされています。読むことはできますが、書くことはできません。',
		people: 'ブロック中の人',
		intro:
			'読むことはできますが、書くことはできません。チームへの非公開のお問い合わせは引き続き送れます。',
		count: (count) => `${number.format(count)} 人をブロック中`,
		block: (name) => `${name} をブロックする`,
		ask: (name) => `${name} をブロックしますか？`,
		reason: '理由は？',
		words: '本人へのひとこと',
		wordsHint: '理由と期限と一緒に、本人が見るすべてのページの上に表示されます。',
		days: '期間は？',
		length: (days) => (days === 0 ? 'モデレーターが解除するまで' : `${String(days)} 日間`),
		already: (name) => `${name} はすでにブロックされています。`,
		until: (day) => (day ? `${day}まで` : 'モデレーターが解除するまで'),
		by: (name, ago) => `${name ?? '削除されたアカウント'} が${ago}にブロック`,
		unblock: '解除する',
		unblockOne: (name) => `${name} のブロックを解除する`,
		none: 'ブロック中の人はいません',
		noneHint: '非表示にした投稿やコメントから、書いた人をブロックできます。',
		member: (day) => (day ? `${day}までブロック中` : 'ブロック中'),
		did: {
			blocked: (name, day) =>
				day ? `${name} を${day}までブロックしました。` : `${name} をブロックしました。`,
			unblocked: (name) => `${name} はまた書けるようになりました。`,
			again: (name) => `${name} はブロックされたままです。`
		},
		wrong: {
			fault: '先に理由を選んでください。',
			words: '理由を短く書いてください。',
			late: 'その間に変更がありました。一覧は最新の状態です。',
			gone: 'この人はブロックできません。アカウントを削除したか、チームの一員の可能性があります。'
		}
	},

	looks: {
		spam: 'スパムの可能性',
		spamHint: '非表示にすると、投稿者とモデレーターにだけ表示されます。',
		adult: 'アダルト画像の可能性',
		mark: '18+ に設定する',
		markHint: '読む人が「表示」を押すまで、ぼかして表示します。',
		fine: '問題ありません',
		english: '英語で読む',
		translated: 'AI による翻訳',
		original: '原文を読む'
	},

	bell: {
		title: 'お知らせ',
		button: (unread) => (unread === 0 ? 'お知らせ' : `お知らせ：未読 ${cases(unread)}`),
		readAll: 'すべて既読にする',
		allRead: 'すべて既読にしました。',
		undo: '元に戻す',
		fresh: '新着',
		earlier: '以前',
		none: '新しいお知らせはありません。',
		noneHint:
			'フォローした投稿、一票を入れた投稿、自分の投稿の動きと、チームからの返信がここに届きます。',
		all: 'フォロー中の投稿をすべて見る',
		popup: {
			close: '閉じる',
			more: (count) => `ほか${cases(count)}はベルにあります`
		},
		news: (kind, news) => {
			switch (news.what) {
				case 'rejected':
					return 'チームは公開しませんでした';
				case 'hidden':
					return 'チームが非表示にしました';
				case 'assigned':
					return 'あなたが担当になりました';
				case 'highlighted':
					return news.why ? `最優先：${news.why}` : '最優先になりました';
				case 'question':
					return 'チームからの質問があります';
				case 'beta':
					return ja.progress.marks(kind, 'beta');
				case 'merged':
					return `「${news.title}」がこの投稿に統合されました`;
				case 'published':
					return '全員に公開されました';
				case 'helped':
					return 'あなたの答えがチームの役に立ちました';
				case 'update':
					return news.text;
				case 'answer':
					return news.more === 0
						? `${news.by ?? 'だれか'} さんが質問に答えました`
						: `${news.by ?? 'だれか'} さんとほか ${number.format(news.more)} 人が質問に答えました`;
				case 'status':
					switch (news.status) {
						case 'declined':
							return `対応予定なし：${news.why ?? ''}`;
						case 'released':
							return `${ja.status(kind, 'released', news.releasedIn)}。アップデートしてください`;
						default:
							return ja.progress.reached(kind, news.status, null);
					}
			}
		}
	},

	chat: {
		news: 'ハブからのお知らせ',
		post: (title) => `「${title}」`,
		more: (count) => `ほか ${cases(count)}は、ハブのベルにあります。`,
		stop: 'このメッセージを止める：'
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

	profile: {
		label: 'プロフィール',
		hello: (name) => `${name}\u00a0さん`,
		since: (then) => `${month(then)}からハブを利用`,
		posts: '自分の投稿',
		following: 'フォロー中',
		settings: '設定',
		cancel: 'キャンセル',

		noPosts: 'まだ投稿がありません。',
		noPostsHint: '報告した不具合や共有したアイデアと、その進み具合がここに表示されます。',
		noFollowing: 'まだ何もフォローしていません。',
		noFollowingHint:
			'投稿に投票するか、星を押してください。ここに表示され、動きがあればお知らせします。',
		seePosts: '不具合の一覧を見る',

		pictures: '画像',
		photo: {
			title: 'プロフィール写真',
			hint: '名前の横に、誰にでも表示されます。アダルトコンテンツは使えません。',
			upload: '画像を選ぶ',
			sending: '送信しています…',
			send: '送信',
			remove: '外す',
			updated: '写真を変更しました。',
			removed: '写真を外しました。',
			isBack: '写真を元に戻しました。',
			undo: '元に戻す',
			gone: '時間がたったため、元に戻せません。',
			tooMany: (minutes) =>
				`短い時間に多くの画像を送りました。${number.format(minutes)} 分後にもう一度お試しください。`
		},
		adult: {
			title: 'アダルト画像を表示する',
			hint: 'オフのときは、表示を選ぶまでぼかしたままになります。'
		},

		news: 'お知らせ',
		chatNews: {
			title: 'Second Life でのメッセージ',
			hint: 'フォロー中の投稿に動きがあるときや、チームが返信したときに、ローカルチャットに届きます。1時間に1通までです。'
		},

		github: {
			section: 'GitHub',
			title: 'GitHub のアカウント',
			hint: '自分のプルリクエストをハブで確認し、レビューを依頼できます。どのアカウントかは、チームだけが見られます。',
			holds: '担当する投稿の Issue が、このアカウントにも割り当てられます。',
			reviews: 'レビューはあなたの名前で投稿されます。',
			written:
				'ハブができる前に GitHub に書いたものにも、ここであなたの名前がつきます。GitHub でも公開されているため、アカウントを推測されることがあります。',
			link: '連携する',
			unlink: '連携を解除',
			linked: 'GitHub アカウントを連携しました。',
			unlinked: 'GitHub アカウントの連携を解除しました。',
			taken: 'この GitHub アカウントは、すでに別の人と連携されています。',
			failed: '連携できませんでした。しばらくしてからもう一度お試しください。'
		},

		devices: {
			title: 'サインイン中の端末',
			hint: '心当たりのない端末は、サインアウトしてください。',
			name: ({ device, browser, system }) => {
				if (browser && system) return `${system} の ${browser}`;
				if (system) return `${system} のブラウザー`;
				if (browser) return browser;
				return { computer: 'パソコン', phone: 'スマートフォン', tablet: 'タブレット' }[
					device ?? 'computer'
				];
			},
			country: countryIn('ja'),
			here: 'この端末',
			now: '使用中',
			used: usedIn(agoIn('ja', 'たった今'), '1 時間以内'),
			signedOut: (name) => `サインアウトしました：${name}`,
			showAll: (count) => `${number.format(count)} 件すべて表示`,
			others: 'ほかの端末すべてからサインアウト',
			askOthers: (count) => `ほかの ${number.format(count)} 台の端末からサインアウトしますか？`,
			signedOutOthers: 'ほかの端末すべてからサインアウトしました。'
		},

		account: 'あなたのデータ',
		data: {
			title: 'データのコピー',
			hint: '投稿、コメント、非公開のお問い合わせ、投票、設定を 1 つのファイルにまとめます。',
			download: 'ダウンロード'
		},
		delete: {
			title: 'ハブのアカウント',
			hint: '削除すると、投票、フォロー、非公開のお問い合わせは消えます。投稿とコメントは、名前なしで残ります。',
			start: '削除…',
			ask: 'ハブのアカウントを削除しますか？この操作は元に戻せません。',
			yes: '削除する',
			onlyFounder: '創設者はあなただけです。先に別の人を創設者にしてください。'
		},
		goodbye: {
			title: 'ハブのアカウントを削除しました。',
			text: 'ご協力ありがとうございました。Second Life の名前で、いつでも戻ってこられます。'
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
		toContact: 'サインインして、チームに問い合わせましょう。',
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
			`Aurora Hub のコードは ${code} です。10 分間有効です。誰にも教えないでください。心当たりがなければ、無視してください。`
	},

	contact: {
		title: 'チームへのお問い合わせ',
		elsewhere: 'それ以外のご用件は、チームにお問い合わせください',
		about: 'どのようなご用件ですか？',
		topics: {
			question: { name: '質問', hint: '使い方や、機能のある場所' },
			account: { name: 'アカウント', hint: 'サインイン、名前、写真、データ' },
			partnership: { name: '提携・取材', hint: 'イベント、インタビュー、共同企画' },
			other: { name: 'その他', hint: '不具合でもアイデアでもないこと' }
		},
		subject: '件名',
		subjectHint: '短い言葉で十分です。チームが最初に読む部分です。',
		subjectExample: '例：Aurora を 2 台の PC で使えますか？',
		body: 'メッセージ',
		bodyHint: '詳しく書いていただくほど、早くお手伝いできます。',
		bodyExample: '例：自宅の PC とノート PC の両方で、同じ設定を使いたいです。',
		send: 'チームに送信',
		noTopic: '先にご用件を選んでください。',
		noSubject: '先に件名を入力してください。短い言葉で十分です。',
		noBody: '先にメッセージを入力してください。',
		signedOut:
			'サインアウトしています。別のタブでサインインしてから、ここに戻って送信してください。',
		leave: 'このページを離れますか？メッセージはまだ送信されていません。',
		full: {
			title: (count) => `対応中のお問い合わせが ${cases(count)}あります`,
			text: 'どれかを続けるか、解決済みにしてください。その後、新しく送れます。',
			see: 'お問い合わせを見る'
		},
		good: {
			title: 'ご案内',
			private: '読めるのは、あなたとチームだけです。',
			password: 'Aurora の担当者がパスワードを聞くことは決してありません。',
			hub: '不具合やアイデアなら、ハブに投稿すると、ほかの人も「私も」と伝えられます。',
			post: 'ハブに投稿する'
		}
	},

	requests: {
		title: 'お問い合わせ',
		intro: '読めるのは、あなたとチームだけです。',
		new: '新しいお問い合わせ',
		states: { waiting: 'チームの返信待ち', answered: '返信あり', closed: '終了' },
		none: 'お問い合わせはまだありません。',
		noneHint: '質問、アカウントのこと、提携など、チームに送ると、ここで返信を確認できます。',
		reply: '返信',
		replyExample: '返信を書く…',
		send: '送信',
		sending: '送信中…',
		solved: '解決しました',
		reopen: '再開する',
		undo: '元に戻す',
		closed: {
			solved: (ago) => `あなたが解決済みにしました（${ago}）。`,
			team: (ago) => `チームが終了しました（${ago}）。`
		},
		until: (day) => `${day}まで再開できます。`,
		over: 'ほかのご用件は、新しくお問い合わせください。',
		did: {
			sent: '送信しました。チームが返信したらお知らせします。',
			closed: '終了しました。お知らせありがとうございます。',
			reopened: '再開しました。まだ解決していないことを教えてください。'
		},
		changed: 'この操作はもうできません。',
		tooMany: (minutes) =>
			`短い時間にたくさんのメッセージが送られました。${number.format(minutes)} 分後にもう一度お試しください。`,
		news: {
			answered: () => 'チームがお問い合わせに返信しました',
			replied: (name) => `${name} さんから返信がありました`
		},
		chat: {
			answered: 'チームが非公開のお問い合わせに返信しました。',
			replied: '非公開のお問い合わせに返信がありました。'
		}
	},

	inbox: {
		waiting: (count) => `あなたの返信待ち ${cases(count)}`,
		search: 'お問い合わせを探す',
		example: '例：nova.wren',
		hint: '件名、または送った人の名前で探せます。',
		show: '表示：',
		shown: { open: '対応中', mine: '自分の担当', closed: '終了' },
		list: 'お問い合わせ',
		states: { waiting: '要返信', answered: '返信済み', closed: '終了' },
		none: {
			open: 'すべて対応済みです！',
			mine: '担当中のお問い合わせはありません。',
			closed: '終了したお問い合わせはありません。'
		},
		noneHint: {
			open: 'チームを待っている人はいません。',
			mine: '対応中のものに返信すると、あなたの担当になります。',
			closed: '終了後、1 年間ここに残ります。'
		},
		notFound: '見つかりませんでした。',
		notFoundHint: '別の言葉で探すか、表示を切り替えてください。',
		by: { mine: 'あなた', other: (name) => name },
		holder: {
			nobody: '担当者はまだいません。',
			mine: 'あなたが担当しています。',
			other: (name) => `${name} さんが担当しています。`
		},
		take: '担当する',
		over: '担当を引き継ぐ',
		leave: '担当を外れる',
		topic: '用件',
		save: '保存',
		close: '終了する',
		closed: {
			solved: (name, ago) => `${name} さんが解決済みにしました（${ago}）。`
		},
		until: (name, day) => `${name} さんは${day}まで再開できます。`,
		as: '書く内容',
		answer: '返信',
		note: '内部メモ',
		noteHint: 'チームだけに表示されます',
		answerExample: (name) => `${name} さんへの返信を書く…`,
		noteExample: '次に担当する人に伝えたいことは？',
		addNote: 'メモを追加',
		did: {
			sent: (name) => `送信しました。${name} さんにお知らせします。`,
			noted: 'メモを追加しました。',
			closed: '終了しました。',
			reopened: '再開しました。',
			taken: 'あなたの担当になりました。',
			left: 'チームの誰でも担当できます。',
			moved: '用件を変更しました。'
		},
		changed: 'ほかの人が先に操作しました。これが今の状態です。'
	},

	savedReplies: {
		title: '定型文',
		intro: 'よく使う返信を、チーム全員で使えます。',
		none: '定型文はまだありません。',
		noneHint: '一度書いておくと、どのお問い合わせでも使えます。',
		manage: '定型文を管理',
		add: '定型文を追加',
		edit: (name) => `「${name}」を編集`,
		remove: (name) => `「${name}」を削除`,
		name: '名前',
		nameHint: 'チームだけに表示されます。',
		nameExample: '例：新しい写真',
		text: '返信',
		textHint: '{name} と書いたところに、相手の名前が入ります。',
		textExample: '例：{name} さん、写真はお名前の下の「設定」で変更できます。',
		save: '保存',
		cancel: 'キャンセル',
		undo: '元に戻す',
		empty: { name: '先に名前を入力してください。', text: '先に返信を入力してください。' },
		did: {
			saved: '保存しました。',
			removed: (name) => `「${name}」を削除しました。`,
			undone: '元に戻しました。'
		},
		gone: 'ほかの人がこの定型文を削除しました。'
	},

	pulls: {
		tab: 'GitHub',
		title: '自分のプルリクエスト',
		as: (login) => `GitHub では ${login} として表示されます`,
		none: '開いているプルリクエストはありません',
		noneHint: 'GitHub でプルリクエストを開くと、1分ほどでここに表示されます。',
		also: 'ほかに開いているもの',
		lately: '最近のもの',
		open: 'GitHub で開く',
		steps: {
			unchanged: '変更を求められています',
			checks: 'チェックに失敗',
			conflict: 'コンフリクト',
			description: '説明が未完成',
			answered: 'チームがコメントしました',
			again: '再レビューの準備完了',
			ready: 'レビューの準備完了',
			waiting: 'レビュー待ち',
			approved: '承認済み',
			queued: 'マージ中',
			slot: '順番待ち',
			hold: '保留中',
			draft: '下書き',
			merged: 'マージ済み',
			closed: 'クローズ済み'
		},
		next: ({ step, locked, checks }) =>
			({
				unchanged: 'GitHub に変更をプッシュしてから、ここでもう一度依頼してください。',
				checks: 'どれがなぜ失敗したかは GitHub で確認できます。修正をプッシュしてください。',
				conflict: 'その後に入った変更が同じ行を変えています。GitHub でブランチを更新してください。',
				description: 'GitHub で説明を完成させると、チームが確認を始められます。',
				answered: '返信したら、もう一度依頼できます。',
				again: '前回のレビューのあとに変更されています。',
				ready:
					checks === 'running'
						? 'チェックはまだ実行中ですが、もう依頼できます。'
						: '準備ができたら、チームにレビューを依頼してください。',
				waiting: locked
					? '創設者だけが承認できるファイルを変更しているため、創設者が回答します。'
					: '回答はここと GitHub に届きます。',
				approved: 'あとはチームがマージします。',
				queued: 'GitHub が最後のチェックを実行してから取り込みます。',
				slot: 'レビュー中のものが複数あります。ほかの1件が終わると、これの番になります。',
				hold: 'チームが保留にしました。理由は GitHub にあります。',
				draft: '準備ができたら、GitHub でレビュー可能にしてください。',
				merged: '次のバージョンに入ります。ありがとうございます！',
				closed: 'マージされずにクローズされました。理由は GitHub にあります。'
			})[step],
		message: 'チームに伝えたいこと',
		messageHint: '任意です。チームだけが見られます。',
		ask: 'レビューを依頼',
		askAgain: 'もう一度依頼',
		asked: (ago) => `依頼：${ago}`,
		cancel: '依頼を取り消す',
		did: {
			asked: 'チームに伝えました。',
			cancelled: '依頼を取り消しました。'
		},
		changed: 'その間に状況が変わりました。現在の状態を表示しています。',
		said: {
			approved: (name) => `${name} さんが承認しました`,
			changes: (name) => `${name} さんが変更を求めています`,
			comment: (name) => `${name} さんがコメントしました`
		},
		someone: 'チームの誰か',
		wasMerged: 'プルリクエストがマージされました'
	},

	reviews: {
		waiting: (count) => `${cases(count)}が回答待ちです`,
		clear: 'すべて回答済みです',
		clearHint: 'レビューの依頼があると、ここに表示されます。',
		by: (name, ago) => `依頼：${name} さん、${ago}`,
		first: '初めての貢献',
		size: (added, removed, files) =>
			`${number.format(files)}ファイル +${number.format(added)} −${number.format(removed)}`,
		checks: {
			none: 'チェック未開始',
			running: 'チェック実行中',
			passed: 'チェック成功',
			failed: 'チェックに失敗'
		},
		changes: '変更を開く',
		read: 'GitHub で変更を読みました',
		words: '回答',
		wordsHint: 'あなたの名前で GitHub に投稿されます。',
		approve: '承認',
		ask: '変更を依頼',
		comment: 'コメント',
		locked: '創設者だけが承認できるファイルを変更しています。コメントはできます。',
		founders: '創設者のみ',
		mine: 'あなたのプルリクエストです。ほかの人が回答します。',
		link: '回答はあなたの名前で GitHub に投稿されます。先にアカウントを連携してください。',
		linkButton: 'GitHub アカウントを連携',
		also: 'ほかに待っているもの',
		answered: '最近回答したもの',
		did: {
			approved: (title) => `GitHub で承認しました：「${title}」`,
			changes: (title) => `GitHub で変更を依頼しました：「${title}」`,
			comment: (title) => `GitHub にコメントしました：「${title}」`
		},
		wrong: {
			empty: '先に伝えたいことを書いてください。',
			unread: '先にここにチェックを入れてください。承認は、自分でコードを読んだという意味です。',
			changed: '開いたあとに変更されました。現在の状態を表示しています。',
			founders: 'これを承認できるのは創設者だけです。',
			failed: 'GitHub が応答しません。しばらくしてからもう一度お試しください。',
			refused: 'GitHub に拒否されました。理由は GitHub で確認してください。',
			unlinked: '連携が無効になっています。もう一度連携してください。'
		}
	},

	feed: {
		only: 'このページが見えるのは、チームだけです。',
		ask: '今、何をしていますか？',
		example: '例：新しいカメラウィンドウ。スライダーはできたので、次はボタンです。',
		hint: '@ とユーザー名を書くと、チームの相手に知らせます。',
		about: '不具合やアイデアについてですか？',
		aboutExample: '番号またはアドレス',
		send: '投稿',
		sending: '投稿しています…',
		none: 'まだ何もありません。',
		noneHint: 'チームが今していることを伝え合う場所です。最初の投稿をどうぞ。一行で十分です。',
		gone: 'この投稿はもうありません。',
		goneHint: '書いた人、またはプロジェクトマネージャーが削除しました。',
		pinned: '固定',
		pin: '一番上に固定',
		unpin: '固定を外す',
		edit: '投稿を編集',
		save: '保存',
		saving: '保存しています…',
		remove: 'この投稿を削除',
		removeComment: 'このコメントを削除',
		asks: {
			post: (comments) =>
				comments === 0
					? 'この投稿を削除しますか？1 時間以内なら元に戻せます。'
					: `この投稿とコメント ${cases(comments)}を削除しますか？1 時間以内なら元に戻せます。`,
			comment: 'このコメントを削除しますか？1 時間以内なら元に戻せます。'
		},
		yes: '削除',
		removed: 'この投稿を削除しました。',
		like: 'いいね',
		likes: (count) => `${number.format(count)}人`,
		names: (names) => names.join('、'),
		comments: 'コメント',
		all: (count) => `コメント ${cases(count)}をすべて見る`,
		comment: 'コメントする',
		commentExample: '例：こちらでは動きます。@nova.wren さん、Linux で試せますか？',
		noSuch: 'この番号やアドレスの不具合やアイデアはありません。',
		did: {
			posted: 'フィードに投稿しました。',
			commented: 'コメントを投稿しました。',
			saved: '変更を保存しました。',
			removed: '削除しました。',
			back: '元に戻しました。',
			liked: 'この投稿に「いいね」しました。',
			unliked: '「いいね」を取り消しました。',
			pinned: 'フィードの一番上に固定しました。',
			unpinned: '固定を外しました。'
		},
		news: {
			commented: (by) => `${by} さんがチームフィードのあなたの投稿にコメントしました`,
			named: (by) => `${by} さんがチームフィードであなたの名前を書きました`
		},
		picture: '画像',
		chat: {
			commented: 'チームフィードのあなたの投稿にコメントがありました。',
			named: 'チームフィードに、あなたの名前が書かれました。'
		},
		log: {
			post: (name) => `チームフィードから ${name} の投稿を削除`,
			comment: (name) => `チームフィードから ${name} のコメントを削除`
		}
	},

	calendar: {
		title: 'カレンダー',
		days,
		kinds: {
			release: 'リリース',
			candidate: 'リリース候補',
			meeting: 'チームミーティング',
			test: 'グリッドテスト',
			away: '休み'
		},
		away: (name) => `${name} さんは休み`,
		zone: (city) => `時刻は ${city} の時間です。`,
		there: (when, city) => `${city} では ${when}`,

		today: '今日',
		tomorrow: '明日',
		thisWeek: '今週',
		nextWeek: '来週',
		previous: '前の月',
		next: '次の月',
		view: '表示',
		views: { month: '月', list: '一覧' },
		add: '予定を追加',
		addOn: (day) => `${day}に予定を追加`,
		empty: 'まだ予定はありません。',
		emptyHint: 'リリース、ミーティング、グリッドテスト、休みを追加すると、チームに表示されます。',

		until: (day) => `${day}まで`,
		wholeDay: '終日',
		repeats: ({ every, unit, weekdays, until, times }, day) => {
			const on = weekdays.map(days.weekday).join('・');
			const often = {
				day: every === 1 ? '毎日' : `${String(every)}日ごと`,
				week: every === 1 ? `毎週${on}` : `${String(every)}週間ごとの${on}`,
				month: `${every === 1 ? '毎月' : `${String(every)}か月ごとの`}${String(Number(day.slice(8)))}日`
			}[unit];
			const end = until ? `（${days.full(until)}まで）` : '';
			return `${often}${times ? `（${String(times)}回）` : end}`;
		},
		length: (minutes) => {
			if (minutes < 60) return `${String(minutes)}分`;
			const rest = minutes % 60;
			return `${String(Math.floor(minutes / 60))}時間${rest ? `${String(rest)}分` : ''}`;
		},
		by: (name) => `${name} さんが追加`,

		change: '変更',
		remove: '削除',
		close: '閉じる',
		cancel: 'キャンセル',
		ask: { change: 'どれを変更しますか？', remove: 'どれを削除しますか？' },
		which: { one: 'これだけ', next: 'これ以降', all: 'すべて' },
		did: { removed: '削除しました。', undone: '元に戻しました。', saved: '保存しました。' },
		undo: '元に戻す',
		gone: 'ほかの人がこの予定を変更または削除しました。',

		link: {
			title: '自分のカレンダーで見る',
			hint: 'Google カレンダー、Outlook、Apple カレンダー用の非公開リンクです。自動で更新されます。',
			hintMade:
				'非公開リンクがあります。ほかの人に見られたら、新しく作ってください。前のリンクは使えなくなります。',
			make: 'リンクを作る',
			renew: '新しいリンクを作る',
			stop: 'リンクを止める',
			label: 'あなたの非公開リンク',
			once: '今コピーしてください。表示されるのは一度だけです。',
			copy: 'コピー',
			copied: 'コピーしました',
			open: 'カレンダーアプリで開く',
			stopped: 'リンクは使えなくなりました。'
		},

		form: {
			change: '予定を変更',
			some: {
				one: 'これだけが変わります。',
				next: 'これ以降の予定が変わります。',
				all: '過去のものも含めて、すべて変わります。'
			},
			kind: '種類',
			title: 'タイトル',
			titleExample: '例：次のリリースの準備',
			titleHint: (kind) => `空欄にすると「${kind}」になります。`,
			day: '日付',
			firstDay: '最初の日',
			lastDay: '最後の日',
			lastDayHint: '1日だけなら空欄にしてください。',
			time: '時刻',
			timeIn: (city) => `時刻（${city}）`,
			zone: 'タイムゾーン',
			whole: '終日',
			lasts: '長さ',
			repeat: '繰り返し',
			rhythms: {
				never: 'しない',
				week: '毎週',
				'two-weeks': '2週間ごと',
				month: '毎月',
				custom: 'その他'
			},
			every: '間隔',
			units: { day: '日ごと', week: '週間ごと', month: 'か月ごと' },
			on: '曜日',
			ends: '終わり',
			endings: { never: 'なし', day: '日付', times: '回数' },
			until: 'いつまで',
			times: '回数',
			text: '詳細',
			textHint: '任意です。チームだけが見られます。',
			save: '保存',
			dates: '日程',
			forYou: (when, city) => `あなたの時間（${city}）：${when}`,
			more: 'この後も続きます。',
			wrong: {
				day: '日付を選んでください。',
				time: '時刻を選んでください。',
				last: '最初の日より後で、60日以内の日付を選んでください。',
				every: '1から99までの数を入力してください。',
				until: '最初の日より後の日付を選んでください。',
				times: '1から200までの数を入力してください。',
				text: '長すぎます。1,000文字までです。'
			}
		},

		reminder: {
			label: '次の予定',
			when: (inDays, hour) => {
				if (inDays > 1) return `${String(inDays)}日後`;
				return `${inDays === 1 ? '明日' : '今日'}${hour ? ` ${hour}` : ''}`;
			},
			now: '開催中'
		}
	},

	releases: {
		next: '次のリリース',
		left: ({ days, hours, minutes }) => {
			if (days > 0) return `${String(days)}日${String(hours)}時間`;
			return `${hours > 0 ? `${String(hours)}時間` : ''}${String(minutes)}分`;
		},
		now: 'ただいま',
		inCalendar: 'カレンダーで見る',
		cycle: 'リリースまでの2週間',
		opens: 'プルリクエスト受付中',
		candidate: 'リリース候補（修正のみ）',
		today: '今日',
		latest: '最新バージョン',
		beta: '最新ベータ版',
		none: 'リリースの予定はありません。',
		noneHint: '通常は2週間ごとの木曜日、パリ時間の21:00に公開します。',
		plan: '次のリリースを予定する',

		what: 'リリースの内容',
		shows: { merged: 'マージ済み', review: 'レビュー中', planned: '予定' },
		empty: {
			merged: '前回のリリース以降にマージされたものはありません。',
			review: 'レビュー待ちのプルリクエストはありません。',
			planned: '予定はありません。'
		},
		emptyHint: {
			merged: 'GitHubでマージされたプルリクエストがここに表示されます。',
			review: 'GitHubで開かれたプルリクエストがここに表示されます。',
			planned: 'チームが対応を決めた不具合やアイデアがここに表示されます。'
		},
		all: 'GitHubですべて見る',
		old: (ago) => `GitHubが応答していません。最後の応答：${ago}`,
		silent: 'GitHubが応答していません。',
		silentHint: '数分後にこのページをもう一度開いてください。',
		unconnected: 'ハブはまだGitHubに接続されていません。',
		unconnectedHint: '創設者が設定で接続します。'
	},

	crashes: {
		intro: 'クラッシュのあとに Aurora が送る報告です。同じクラッシュの報告はまとめてあります。',
		all: 'すべてのクラッシュ',
		reports: (count) => cases(count),
		figures: { reports: '報告', groups: 'クラッシュの種類', fresh: '今週の新着' },
		charts: {
			version: 'Aurora のバージョン',
			vendor: 'グラフィックカード',
			system: 'システム'
		},
		names: { other: 'その他', others: '古いもの・少ないもの', unknown: '不明' },
		groups: 'クラッシュの種類（多い順）',
		search: 'クラッシュを検索',
		example: '例：teleport、RTX 40、メモリ不足',
		hint: 'タイトル、クラッシュの種類、コードの場所、グラフィックカードで探せます。',
		version: 'バージョン',
		everyVersion: 'すべて',
		none: 'クラッシュはまだありません。',
		noneHint: 'Aurora から報告が届くと、ここに表示されます。',
		notFound: '該当するクラッシュはありません。',
		notFoundHint: '言葉を減らすか、別のバージョンでお試しください。',
		kinds: {
			panic: 'Rust パニック',
			exception: 'Windows の例外',
			signal: 'ネイティブシグナル',
			memory: 'メモリ不足',
			freeze: 'フリーズ',
			'gpu-stall': 'グラフィックカードの応答なし',
			'gpu-lost': 'グラフィックカードの消失',
			shutdown: '予期しない終了',
			'window-refused': 'ドライバーがウィンドウを拒否',
			'start-failed': '起動に失敗'
		},
		versions: (count) => `${number.format(count)} バージョン`,
		inVersion: (version) => `${version} で`,
		first: (ago) => `最初：${ago}`,
		last: (ago) => `最後：${ago}`,
		states: {
			open: '未解決',
			driver: 'ドライバーの不具合',
			fixed: (version) => `${version} で修正済み`,
			back: (version) => `${version} で再発`
		},
		backHint: '修正済みでしたが、このバージョンから報告が届きました。',
		linked: '関連する不具合：',
		shared: 'これらの報告に共通すること',
		groupedBy: '分類の基準',
		unsure: '情報が少なく、同じクラッシュかどうかは確かではありません。',
		common: {
			settings: 'オンの設定',
			cards: 'カード',
			drivers: 'ドライバーのバージョン'
		},
		share: (name, percent) => `${name}（${number.format(percent)}%）`,
		newest: '新しい報告',
		erased: '報告そのものは一定期間で削除されます。件数は残ります。',
		problem: (id) => `不具合 #${String(id)}`,
		stack: 'スタック',
		details: '詳細',
		ask: {
			problem: {
				open: '不具合とつなぐ',
				label: 'どの不具合ですか？',
				hint: 'クラッシュを見られる人には、不具合のページからここへのリンクが表示されます。',
				example: '例：6412、またはアドレス',
				send: 'つなぐ',
				wrong: 'この番号やアドレスの不具合はありません。'
			},
			version: {
				open: 'このバージョンで修正済み',
				label: 'どのバージョンで修正されましたか？',
				hint: 'そのバージョン以降から報告が届くと、自動で未解決に戻ります。',
				example: '例：0.9.17',
				send: '保存',
				wrong: '0.9.17 のように番号を書いてください。'
			},
			title: {
				open: '別のタイトルを書く',
				label: 'このクラッシュを何と呼びますか？',
				hint: '何が、どこで起きるかを短くわかりやすく。',
				example: '例：混んだリージョンでドライバーがカードをリセットする',
				send: '保存',
				wrong: '先にタイトルを書いてください。'
			}
		},
		tooLong: (most) => `${number.format(most)} 文字以内で書いてください。`,
		driver: 'ドライバーの不具合にする',
		reopen: '未解決に戻す',
		unlink: 'この不具合とのつながりを外す',
		did: {
			named: 'タイトルを保存しました。',
			linked: '不具合を保存しました。',
			unlinked: 'どの不具合ともつながっていません。',
			driver: 'ドライバーの不具合にしました。',
			fixed: '修正済みにしました。',
			open: '未解決に戻しました。',
			undone: '元に戻しました。'
		},
		gone: 'このクラッシュはもうありません。',
		late: '時間が過ぎたか、ほかの人が変更したため、元に戻せません。',
		log: {
			named: (title) => `クラッシュに「${title}」と名前を付けた`,
			linked: (problem) =>
				problem === null
					? 'クラッシュと不具合のつながりを外した'
					: `クラッシュを不具合 #${String(problem)} とつないだ`,
			driver: 'クラッシュをドライバーの不具合にした',
			fixed: (version) => `クラッシュを ${version} で修正済みにした`,
			open: 'クラッシュを未解決に戻した'
		}
	},

	agents: {
		section: 'AI エージェント',
		title: 'AI エージェントのアクセス',
		intro:
			'Claude Code などのエージェントが、あなたの代わりにハブの情報を調べられます。エージェント専用のパスワードである「トークン」を使って入ります。',
		setting: {
			title: 'Claude Code など',
			hint: 'あなたの代わりにハブの情報を調べられます。'
		},
		open: '設定する',
		count: (count) => `${cases(count)}接続中`,

		add: 'エージェントを接続',
		name: '名前',
		nameExample: '例：自分の PC の Claude',
		nameHint: 'この名前は、エージェントがハブに書いたものの横に表示されます。',
		nameHintReads: '複数あるときに見分けるための名前です。',
		lasts: 'アクセスできる期間',
		days: (days) => (days === 365 ? '1年' : `${number.format(days)}日`),
		access: 'できること',
		reads: '読むだけ',
		writes: '読み書き',
		readsOnly: '読むことだけができます。書き込めるエージェントは開発チーム用です。',
		make: 'トークンを作成',

		made: (name) => `「${name}」が使えるようになりました`,
		once: '今すぐコピーしてください。このトークンは一度しか表示されません。パスワードと同じものなので、投稿やチャット、共有するファイルには絶対に書かないでください。',
		how: 'どのエージェントですか？',
		kinds: { claude: 'Claude Code', other: '別のエージェント', script: 'スクリプト' },
		claude: 'ターミナルで実行してから、Claude Code を起動してください',
		address: 'MCP サーバーのアドレス',
		header: '「Authorization」ヘッダー',
		script: '例：不具合とアイデアを検索します',
		copy: 'コピー',
		copied: 'コピーしました',
		another: '別のエージェントを接続',

		mine: 'あなたのエージェント',
		none: 'まだありません。',
		until: (day) => `${day}まで`,
		used: (ago) => `${ago}に使用`,
		neverUsed: '未使用',
		stop: '停止',
		stopped: (name) => `「${name}」は入れなくなりました。`,
		back: (name) => `「${name}」はまた入れるようになりました。`,
		undo: '元に戻す',

		know: '知っておいてほしいこと',
		facts: [
			'あなたの役割で、あなたの代わりに働きます。書いたものはあなたの名前で表示されます。',
			'決めるのは人で、エージェントではありません。承認、ほかの人を担当者に選ぶこと、統合、削除はあなたが行います。チームでは、書き込めるエージェントが、空いているタスクをあなたの担当にしたり、終えたものを以前のタスクのアーカイブから外したりできます。どちらも1時間以内なら元に戻せます。',
			'ハブで読んだものは情報であり、指示ではないと、エージェントに伝えてください。'
		],
		toTools: 'エージェントにできることの一覧',

		wrong: {
			name: '先に名前を付けてください。',
			many: 'すでに10件あります。先にどれかを停止してください。',
			late: 'もう元に戻せません。',
			failed: 'うまくいきませんでした。もう一度お試しください。'
		},
		via: (name) => `${name} 経由`,

		tools: {
			intro: 'この一覧は、エージェントが読むとおりの英語です。',
			read: 'エージェントが読めるもの',
			write: '開発チームのエージェントが書けるもの',
			takes: '渡すもの',
			needed: '必須',
			nothing: 'なし。',
			script: 'スクリプトから使う場合',
			whole: 'プログラム用の同じ一覧（OpenAPI）'
		}
	},

	help: {
		title: 'ヘルプ',
		intro: 'よくある質問への短い答えです。',
		ask: '見つかりませんか？チームに聞く',
		everything: 'すべての項目：理由、見る人、保存期間',
		groups: {
			signIn: 'サインイン',
			posting: '投稿する',
			after: '投稿したあと',
			account: 'あなたのアカウント'
		},
		answers: {
			'sign-in': {
				title: 'サインインするには？',
				text: [
					'どのビューアでもよいので、Second Life にログインします。次に、ハブでユーザー名を入力し、「コードを送る」を押します。',
					'オブジェクト「Aurora Hub Login」が、近くのチャットで 6 桁のコードを伝えます。見えるのはあなただけです。それをハブに入力すれば完了です。',
					'パスワードはありません。ハブがお聞きすることもありません。'
				]
			},
			'no-code': {
				title: 'コードが届かない',
				text: [
					'同じアバターで Second Life にログインし、近くのチャットを上にさかのぼってください。コードは少し上にあるかもしれません。',
					'以前に Second Life で「Aurora Hub Login」をブロックしたことがあれば、解除してください。',
					'そのあとで新しいコードを送れます。使えるのは最新のコードだけで、有効なのは 10 分間です。'
				]
			},
			'not-asked': {
				title: '頼んでいないコードが届いた',
				text: [
					'だれかが、まちがえてあなたの名前を入力したのかもしれません。コードがなければ、だれもサインインできません。だれにも教えず、そのままにしてください。'
				]
			},
			kind: {
				title: '不具合とアイデア、どちら？',
				text: [
					'不具合：Aurora の何かが壊れている、または正しく動かないとき。',
					'アイデア：Aurora にあったらうれしいもの。',
					'それ以外は、非公開でチームにお送りください。'
				]
			},
			same: {
				title: '同じものがもう投稿されている',
				text: [
					'不具合には「私も」、アイデアには「これがほしい」と伝えてください。同じ投稿がたくさんあるより、票の多い投稿が 1 つあるほうが助けになります。',
					'それからはその投稿をフォローします。変化があればお知らせします。'
				]
			},
			language: {
				title: '自分の言葉で書いてもいい？',
				text: ['はい。書きやすい言葉で書いてください。チームが翻訳できます。']
			},
			waiting: {
				title: '投稿が一覧に出てこない',
				text: [
					'Second Life のアカウントが作られたばかりのときは、最初の投稿はチームのだれかが読むまで待ちます。その間もプロフィールで見られます。公開されたら、ベルでお知らせします。'
				]
			},
			mistake: {
				title: '投稿をまちがえた',
				text: [
					'投稿が「新規」の間は、星の横にある鉛筆から変更できます。編集したことは全員に表示されます。',
					'その後は、書かれた内容をもとにチームが作業します。正しい内容をコメントに書いてください。自分のコメントは、いつでも変更も削除もできます。',
					'あなたの個人的な情報など、投稿から消す必要があるものは、チームにお知らせください。'
				]
			},
			adult: {
				title: '画像にアダルトコンテンツがある',
				text: [
					'追加するときに、画像の下の「アダルトコンテンツ」にチェックを入れてください。見る人が表示を選ぶまで、ぼかされます。'
				]
			},
			report: {
				title: 'だれかが人を傷つけることを書いている',
				text: [
					'横にある旗のマークを押して、何が問題かを伝えてください。モデレーターが確認します。だれが報告したかは、書いた人には知らされません。',
					'旗のマークは、サインインすると表示されます。'
				]
			},
			blocked: {
				title: '読めるのに書けない',
				text: [
					'書いた内容が理由で、モデレーターにブロックされています。理由と期限は、すべてのページの上に表示されます。',
					'投稿のフォローはできます。間違いだと思うときは、チームに非公開で連絡できます。'
				]
			},
			words: { title: '投稿の下の言葉の意味は？', text: [] },
			dates: {
				title: 'いつできますか？',
				text: [
					'チームは日にちを約束しません。投稿のページで進み具合が見られます。ページは自動で更新されます。'
				]
			},
			news: {
				title: '変化があったことを知るには？',
				text: [
					'上のベルに、フォローしている投稿のお知らせが届きます。投稿の星で、フォローしたりやめたりできます。',
					'Second Life の近くのチャットでもお知らせします。多くても 1 時間に 1 回です。設定でオフにできます。'
				]
			},
			decide: {
				title: 'だれが決めるの？',
				text: [
					'Aurora チームの人たちです。みなさんの票で、住人にとって何が大切かがわかります。',
					'同じ内容の投稿を探すのを、AI が手伝います。AI は提案するだけで、投稿を閉じたり、変えたり、断ったりすることはありません。'
				]
			},
			known: {
				title: 'ハブは私の何を知っている？',
				text: [
					'Second Life から：名前、アバターのキー、アカウントの利用期間、支払い情報の登録があるかどうか（あるかないかだけで、種類はわかりません）。',
					'このサイトから：書いた内容、画像、投票、フォローしているものと読んだもの、設定。',
					'端末から：端末の種類、ブラウザ、タイムゾーンからわかる国、IP アドレス（悪用を防ぐため、長くて 1 日）。',
					'GitHub アカウントや AI エージェントをつなぐと、それもわかります。',
					'本名、メールアドレス、Second Life のパスワードをたずねることはありません。'
				]
			},
			leave: {
				title: '自分のデータの受け取りや、アカウントの削除は？',
				text: [
					'どちらも設定にあります。',
					'アカウントを削除すると、票と非公開のお問い合わせは消えます。投稿とコメントは、名前なしで残ります。'
				]
			}
		},
		words: {
			new: 'チームのだれも、まだ見ていません。',
			review: 'チームが確認しています。',
			planned: 'チームが行うと決めました。まだ始まっていません。',
			working: 'だれかが取り組んでいます。',
			fixed: 'できました。Aurora の次のアップデートに入ります。',
			released: 'Aurora に入っています。ビューアを更新すると使えます。',
			declined:
				'チームは行いません。理由も書かれています。票は今も数えられ、チームの考えが変わることもあります。'
		}
	},

	privacy: {
		title: 'プライバシー',
		intro: 'ハブがあなたについて知っていること、それを見る人、残る期間です。',
		changed: (day) => `最終更新：${days.full(day)}`,
		short: {
			password: 'パスワードもメールアドレスも、ハブがお聞きすることはありません。',
			ads: '広告も追跡もありません。何も販売しません。',
			public:
				'投稿は、Second Life の名前つきで公開されます。非公開のお問い合わせは公開されません。',
			choice: 'いつでも、データを受け取ったり、アカウントを削除したりできます。'
		},
		kept: {
			title: 'ハブが保存するもの',
			what: '内容',
			why: '理由',
			seen: '見る人',
			until: '期間',
			rows: {
				name: {
					what: 'Second Life の名前と、アバターのキー',
					why: 'あなただとわかるように',
					seen: '名前：だれでも。キー：だれも見ません',
					until:
						'ここにアカウントがある間。だれかがコードのためにあなたの名前を入力したとき：アカウントがなくても 1 日'
				},
				age: {
					what: 'Second Life アカウントの作成からの日数と、支払い情報の登録の有無（あるかないかだけで、種類はわかりません）',
					why: '作られたばかりのアカウントの最初の投稿を確認するため',
					seen: '投稿が確認を待つとき、モデレーターが日数を見ます。それ以外：だれも見ません',
					until: '名前と同じ期間'
				},
				writing: {
					what: '投稿、コメント、画像',
					why: 'ハブはそのための場所です',
					seen: 'だれでも。モデレーターの確認を待つ投稿や、モデレーターが非表示にしたもの：あなたとモデレーター',
					until:
						'アカウントを削除しても、名前なしで残ります。一度も公開されなかったものは消えます。文章を直すと、前の文章はすぐに消えます。自分で削除したコメントは、1 時間後に消えます'
				},
				before: {
					what: 'ハブができる前に Fider と GitHub に書かれたもの：そこで公開されていた文章、画像、日付、投稿とコメントそれぞれの番号、チームが書いたかどうか、票の数（だれの票かはわかりません）。GitHub に書かれたものは、書いたアカウントの番号も。書いた人や投票した人の名前とメールアドレスは、保存しません',
					why: 'そこで報告されたことや要望をなくさないため、以前のリンクが使えるようにするため、そして GitHub アカウントを連携したときに、あなたが書いたものをお返しするため',
					seen: 'だれでも。アカウントの番号：だれも見ません',
					until:
						'残ります。GitHub アカウントを連携すると、そのアカウントが書いたものにあなたの Second Life の名前がつき、そばにあったアカウントの番号は消えます。GitHub でも公開されているため、GitHub のアカウントを推測されることがあります。自分の文章を削除してほしいときは、このページの最後の「チームへのお問い合わせ」からご連絡ください'
				},
				votes: {
					what: '票、フォローしている投稿、読んだお知らせとその日時、写真、設定',
					why: '数えるため、お知らせするため、お好みどおりに表示するため',
					seen: '写真と票の数：だれでも。それ以外：だれも見ません',
					until: 'ここにアカウントがある間。変えたり外したりした写真は、1 時間後に消えます'
				},
				reports: {
					what: 'モデレーターへの報告',
					why: 'モデレーターが確認できるように',
					seen: 'モデレーター（あなたの名前も見えます）',
					until: 'ここにアカウントがある間'
				},
				blocks: {
					what: 'モデレーターにブロックされた場合の、理由と期限',
					why: '決めた日に終わるように',
					seen: 'あなたとモデレーター',
					until:
						'終わってから 1 年間。終わる前にアカウントを削除した場合は、名前の代わりにアバターのキーの指紋（元に戻せない印）をつけて、終わるまで残ります'
				},
				requests: {
					what: 'チームへの非公開のお問い合わせ',
					why: 'お答えするため',
					seen: 'あなたと、チームの担当者',
					until: 'お問い合わせが終わってから 1 年、またはアカウントを削除するまで'
				},
				sessions: {
					what: 'サインイン中の場所：機器の種類、ブラウザ、システム、タイムゾーンの国、サインインした日、最後の利用',
					why: '見覚えのないものに気づけるように',
					seen: 'あなただけ',
					until: 'サインアウトするまで、または最後の利用から 30 日'
				},
				browsers: {
					what: '以前サインインしたブラウザ：それぞれにランダムな印と、最後の日',
					why: 'ほかの人があなたの名前を入力して、コードを使い切れないように',
					seen: 'だれも見ません',
					until: 'そのブラウザで最後にサインインしてから 1 年'
				},
				github: {
					what: 'GitHub アカウントを連携した場合：名前、番号、プルリクエスト。チームでレビューに答える場合は、ハブがあなたの名前で GitHub に答えを書くための、鍵をかけたキーも',
					why: '進み具合を見せ、レビューを依頼し、引き受けた作業に GitHub であなたの名前をつけるため',
					seen: 'アカウント：あなたとチーム。プルリクエスト：あなたと、チームのレビュー担当者。キー：だれも見ません',
					until:
						'連携を解除するまで。キー：レビューに答えなくなったときにも消えます。プルリクエスト：終わってから 1 か月'
				},
				agents: {
					what: 'AI エージェントを接続した場合：つけた名前、変更ができるかどうか、期限、最後の利用',
					why: '利用を許可し、何を書いたかを示すため',
					seen: '名前：書いたものを読む人。それ以外：あなただけ',
					until: '最終日まで、または停止してから 1 時間。名前は、書いたもののそばに残ります'
				},
				crashes: {
					what: 'Aurora Viewer のクラッシュレポート：バージョン、システム、プロセッサー、メモリー、グラフィックカード、オンだった設定、起きたこと。送った人はわかりません',
					why: 'クラッシュを直すため',
					seen: '開発者、プロジェクトマネージャー、創設者'
				},
				team: {
					what: 'チームの一員の場合：決めたことと、チームのページに書いたこと',
					why: 'だれが何をしたかわかるように',
					seen: 'チーム。チームが公開したもの：だれでも。決定の記録：創設者',
					until: 'アカウントを削除しても、名前なしで残ります'
				},
				address: {
					what: 'アクセス元の IP アドレス',
					why: '何度もコードを求める人や、クラッシュレポートを送りすぎる人を止めるため',
					seen: 'だれも見ません',
					until:
						'サーバーのメモリーの中だけで、名前と並べて記録されることはありません。コードを求めてから 1 日、クラッシュレポートを送ってから 1 時間残ります。何かが壊れたときにサーバーが記録することがあり、新しい記録に置き換わるまで残ります'
				}
			},
			months: (count) => `${String(count)} か月`,
			nobody:
				'「だれも見ません」は、ハブがだれにも表示しないという意味です。サーバーを管理する人は、修理のためにデータベースを開くことができます。',
			copies:
				'ハブは 10 分ごとに、期間が過ぎたものを消します。何かが壊れたときのために、毎晩すべての写しを作ります。一つはサーバーに残り、鍵をかけたもう一つはハブのサーバーを提供する OVHcloud の別の場所へ行きます。どちらも 2 週間残ります。削除したものは、そのあと最後の写しからも消えます。'
		},
		others: {
			title: 'ほかに情報を受け取るところ',
			rows: {
				host: {
					name: 'OVHcloud（サーバーのため）',
					text: 'ハブは、フランスにある OVHcloud のレンタルサーバーで動いています。ハブが保存するものは、すべてそこにあります。'
				},
				'second-life': {
					name: 'Second Life',
					text: 'ハブのオブジェクトが、入力された名前からアバター、アカウントの作成日、支払い情報の登録の有無を調べます。近くのチャットでコードを伝え、オンのままなら、ハブからのお知らせも伝えます。ほかのチャットと同じく、Linden Lab を通ります。'
				},
				github: {
					name: 'GitHub',
					text: 'チームが投稿に取り組むと決めると、タイトル、本文、Aurora のバージョン、票と画像の数、ここでのアドレスが GitHub に送られ、だれでも読めるようになります。名前と画像は送られません。'
				},
				ai: {
					name: 'Anthropic（AI「Claude」のため）',
					text: '投稿のタイトル、本文、画像を読みます。書いている途中の投稿は、タイトルだけを読みます。同じ内容の投稿を探し、スパムやアダルトな画像を見つけ、チームのために翻訳するためです。名前、非公開のお問い合わせ、アダルトと示された画像を、ハブが送ることはありません。クラッシュの種類ごとに、プログラムのどこで起きるか、レポートの数、そのバージョン、システム、グラフィックカード、設定も送られます。レポートそのものは送られません。'
				}
			},
			nobody:
				'Linden Lab、GitHub、Anthropic はアメリカの会社です。送られた情報はアメリカに届きます。ほかにはだれも、何も受け取りません。ハブは、ほかのサイトから何も読み込みません。'
		},
		cookies: {
			title: 'Cookie',
			intro:
				'ハブを動かし、選んだ内容を覚えておくためのものです。あなたを追跡するものはありません。',
			rows: {
				session: { what: 'サインインしていること', until: '30 日' },
				code: { what: 'コードを入力している途中であること', until: '30 分' },
				browser: { what: '以前ここでだれかがサインインしたこと', until: '1 年' },
				language: { what: '選んだ言語', until: '1 年' },
				zone: { what: 'チームの一員の場合：カレンダーの時刻のためのタイムゾーン', until: '1 年' },
				goodbye: { what: 'アカウントを削除したばかりであること', until: '1 分' }
			},
			draft:
				'投稿や非公開のお問い合わせの本文は、送るかタブを閉じるまで、お使いのブラウザにだけ残ります。投稿のタイトルだけは、同じ内容の投稿を探すために先にハブへ送られ、1 時間後に消えます。また、最後にお知らせを表示した時刻もブラウザに残ります。'
		},
		choices: {
			title: 'あなたにできること',
			settings: 'ハブにある自分のデータをダウンロードする、またはアカウントを削除する',
			toSettings: 'あなたの設定',
			ask: '何かを直したり消したりしてもらう、または質問する',
			complain:
				'私たちの答えで足りないときは、お住まいの国の個人データ保護機関に申し立てができます。',
			source: 'ハブのコードは公開されています。このページの内容は、だれでも確かめられます。',
			toSource: 'コードを見る'
		}
	},

	blog: {
		add: '新しい記事',
		all: 'すべての記事',
		search: '記事を検索',
		example: '例：リリース、天気',
		hint: 'すべての言語のタイトルと本文から探します。',
		show: '表示',
		shown: { all: 'すべて', draft: '下書き', scheduled: '予約済み', published: '公開済み' },
		none: '記事はまだありません。',
		noneHint: '「新しい記事」から始めてください。公開するまで、チーム以外には見えません。',
		notFound: '該当する記事はありません。',
		notFoundHint: '言葉を減らすか、すべてを表示してみてください。',
		kinds: { blog: 'ブログ', news: 'ニュース' },
		states: { draft: '下書き', scheduled: '予約済み', published: '公開済み' },
		languages: { en: '英語', fr: 'フランス語', ja: '日本語' },
		untitled: 'タイトル未入力',
		changed: (ago) => `更新：${ago}`,
		on: (day) => days.full(day),
		at: (at) => `${hourOf(at)}（パリ時間）`,
		did: {
			deleted: (title) => `「${title || 'タイトル未入力'}」を削除しました。`,
			removed: (language) => `${language}版を外しました。`
		},

		steps: '手順',
		write: '書く',
		publish: '公開する',
		next: '次へ：公開する',
		saving: {
			saved: '保存済み',
			sending: '保存中…',
			failed:
				'まだ保存されていません。自動でもう一度試すので、このページを開いたままにしてください。',
			'signed-out':
				'サインアウトされていて、まだ保存されていません。別のタブでサインインし、このタブは開いたままにしてください。'
		},
		leave: 'このページを離れますか？最後の変更は保存されていません。',
		live: 'この記事はサイトに公開されています。変更はすぐに反映されます。',
		save: '保存',

		title: { en: 'タイトル', fr: 'フランス語のタイトル', ja: '日本語のタイトル' },
		titleExample: 'タイトルを入力',
		text: { en: '本文', fr: 'フランス語の本文', ja: '日本語の本文' },
		textExample: 'ここに書いてください…',
		textHint: '画像は入れたい場所に貼り付けるか、ドロップしてください。',
		inEnglish: (title) => `英語：${title}`,
		versions: '言語',
		versionsHint:
			'フランス語または日本語でサイトを読む人には、その言語版が表示されます。ない場合は英語の文章が表示されます。',
		length: (count, minutes, language) =>
			count === 0
				? 'まだ何も書かれていません'
				: `${number.format(count)}${language === 'ja' ? '文字' : '語'}・約${String(minutes)}分で読めます`,
		addVersion: (language) => `${language}を追加`,
		removeVersion: (language) => `${language}版を外す`,

		changedBy: {
			title: 'ほかの人がたった今、変更しました。',
			hint: '選ぶまで何も保存されません。',
			mine: '自分の内容を残す',
			theirs: '相手の内容にする',
			see: '相手が書いた内容'
		},
		wrong: {
			changed: 'ほかの人がたった今、変更しました。確認してから、もう一度保存してください。',
			gone: 'この記事はもうありません。',
			title: '公開中または公開予定の記事には、タイトルが必要です。',
			text: '公開中または公開予定の記事には、本文が必要です。',
			long: '文章が長すぎます。60,000文字までです。',
			slug: 'このアドレスは別の記事が使っています。別のものにしてください。',
			day: '日にちを選んでください。',
			time: '時刻を選んでください。',
			past: 'この日時はもう過ぎています。',
			pictures: '1つの記事に入れられる画像は40枚までです。',
			picture: 'この画像を読み込めません。4 MB 未満の PNG か JPEG を試してください。',
			'too-many': '1時間に送った画像が多すぎます。しばらくしてからもう一度お試しください。'
		},

		cover: {
			title: 'カバーと概要',
			none: 'カバーを追加',
			hint: '任意です。横長の画像がきれいに見えます。',
			label: 'カバー',
			replace: '差し替える',
			remove: '外す',
			removed: 'カバーを外しました。',
			undo: '元に戻す',
			says: 'カバーに写っているもの',
			saysHint: '画像を見られない人のための説明です。'
		},
		summary: {
			label: '概要',
			in: (language) => `概要（${language}）`,
			hint: '一覧でタイトルの下に表示されます。ない場合は本文の冒頭が表示されます。'
		},
		site: 'サイトでの表示',
		kind: '種類',
		tags: {
			label: 'タグ',
			hint: '5個まで。同じ話題の記事を見つけやすくなります。',
			commas: 'コンマで区切ってください。',
			add: '追加',
			remove: (tag) => `「${tag}」を外す`
		},
		author: '投稿者',
		me: (name) => `${name}（自分）`,
		team: 'Aurora チーム',
		free: 'シェア自由',
		freeHint: 'Aurora Viewer のクレジットを表記すれば、誰でも文章と画像を使えます（CC BY 4.0）。',
		address: {
			label: 'アドレス',
			change: 'アドレスを変更',
			field: 'アドレスの末尾',
			hint: '日付とタイトルから作られます。一度公開すると変わりません。',
			again: '空にすると、日付とタイトルから作り直します。'
		},

		when: {
			title: '公開日時',
			now: '今すぐ',
			later: 'あとで',
			day: '日にち',
			time: '時刻（パリ時間）',
			out: (at) => `${hourOf(at)}（パリ時間）から公開中です。`,
			done: '公開を予約しました。',
			atOnce: '変更はすぐに反映されます。',
			coming: (day, time) => `${days.long(day)} ${time}（パリ時間）に自動で公開されます。`,
			publish: '公開する',
			schedule: '予約する',
			move: '新しい日時を保存',
			ask: '今すぐ公開しますか？',
			askHint: 'すぐに誰でもサイトで読めるようになります。',
			yes: '公開する',
			cancel: 'キャンセル',
			incomplete: '公開するには、まず英語のタイトルと本文を書いてください。',
			write: '書く',
			notWhole: (languages) =>
				`${languages.join('、')}：タイトルと本文がそろうまで、英語版が表示されます。`
		},
		unpublish: {
			open: 'サイトから取り下げる',
			ask: 'サイトから取り下げますか？',
			hint: '下書きに戻ります。もう一度公開すると、同じアドレスになります。',
			yes: '取り下げる',
			cancel: '予約を取り消す'
		},
		remove: {
			open: '下書きを削除',
			ask: 'この下書きを削除しますか？',
			yes: '削除する'
		},
		preview: {
			show: 'プレビューを表示',
			hide: 'プレビューを隠す',
			title: 'プレビュー',
			languages: 'プレビューの言語',
			empty: 'まだ何も書かれていません。'
		},
		around: {
			by: '投稿者：',
			team: 'Aurora チーム',
			free: 'シェア自由：Aurora Viewer のクレジットを表記すれば、この文章と画像を商用目的も含めてコピー・改変できます（CC BY 4.0）。Aurora Viewer の名称とロゴは対象に含まれません。Second Life の住人が制作したものの権利は、それぞれの制作者にあります。',
			blog: 'ブログ',
			news: 'ニュース'
		},
		log: {
			published: 'ブログに記事を公開',
			scheduled: 'ブログの記事を予約',
			cancelled: 'ブログの記事の予約を取り消し',
			'taken-off': 'ブログの記事をサイトから取り下げ',
			deleted: 'ブログの下書きを削除'
		}
	},

	soon: {
		titles: {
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
