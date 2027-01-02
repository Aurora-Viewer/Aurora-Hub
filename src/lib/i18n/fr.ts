import { agoIn, countryIn, dayIn, monthIn, usedIn, weekdayIn } from './ago.ts';
import { daysIn, hourIn } from './days.ts';
import type { Messages } from './en.ts';

// The hub's texts in French. Before « ? », « ! », « : » and inside the quotes, the space is one
// that never breaks (U+00A0, or U+202F before « ? » and « ! »).

const number = new Intl.NumberFormat('fr');
const dollars = new Intl.NumberFormat('fr', {
	style: 'currency',
	currency: 'USD',
	currencyDisplay: 'narrowSymbol',
	trailingZeroDisplay: 'stripIfInteger'
});
const list = new Intl.ListFormat('fr');
const either = new Intl.ListFormat('fr', { type: 'disjunction' });
const weekday = weekdayIn('fr');
const month = monthIn('fr');
const days = daysIn('fr');
const hourOf = hourIn('fr');
// French counts zero as one: « 0 commentaire ».
const plural = (count: number, one: string, other: string) =>
	`${number.format(count)} ${count < 2 ? one : other}`;

const noun = {
	problem: (count: number) => plural(count, 'problème', 'problèmes'),
	idea: (count: number) => plural(count, 'idée', 'idées')
};

export const fr: Messages = {
	siteName: 'Aurora Hub',
	ago: agoIn('fr', 'à l’instant'),
	day: dayIn('fr'),
	count: (count) => number.format(count),
	testSite: (version) =>
		`Site de test\u202f: tout peut être effacé à tout moment. Version ${version}`,

	maintenance: {
		title: 'Maintenance',
		strip:
			'Maintenance\u00a0: le hub est en lecture seule pour le moment. Vous pouvez tout regarder, mais pas encore publier, voter ni commenter.',
		forResidents: 'Maintenance\u00a0: le hub est en lecture seule pour les résidents.',
		noPosts: 'Vous ne pouvez pas publier pour le moment',
		noRequests: 'Vous ne pouvez pas écrire à l’équipe ici pour le moment',
		look: 'Voir les problèmes et les idées'
	},

	header: {
		sections: 'Sections du hub',
		skip: 'Aller au contenu',
		problems: 'Problèmes',
		ideas: 'Idées',
		language: 'Langue',
		post: 'Publier',
		signIn: 'Se connecter',
		signOut: 'Se déconnecter',
		account: 'Votre compte',
		menu: 'Menu',
		team: 'Équipe',
		waiting: 'Du travail attend'
	},

	teamPages: {
		feed: 'Fil de l’équipe',
		work: 'Mon travail',
		tasks: 'Tâches et epics',
		tests: 'Banc de test',
		moderation: 'Modération',
		inbox: 'Boîte de réception',
		reviews: 'Pull requests',
		calendar: 'Calendrier',
		releases: 'Versions',
		crashes: 'Crashs',
		blog: 'Blog et actualités',
		members: 'Membres et rôles',
		settings: 'Réglages'
	},

	roles: {
		resident: 'Résident',
		tester: 'Testeur',
		qa: 'Équipe QA',
		moderator: 'Modérateur',
		community: 'Community manager',
		developer: 'Développeur',
		manager: 'Chef de projet',
		founder: 'Fondateur'
	},

	footer: {
		label: 'Pied de page',
		disclaimer:
			'Aurora Viewer est un viewer tiers pour Second Life®. Il n’est pas affilié à Linden Lab.',
		help: 'Aide',
		contact: 'Contacter l’équipe',
		privacy: 'Confidentialité',
		legal: 'Mentions légales'
	},

	board: {
		title: 'Que se passe-t-il\u202f?',
		intro: 'Signalez un problème ou partagez une idée pour Aurora Viewer.',
		searchExample: { problem: 'ex. inventaire bloqué', idea: 'ex. texte du chat plus grand' },
		searchHint: {
			problem: 'Tapez quelques mots. On vous montre si quelqu’un l’a déjà signalé.',
			idea: 'Tapez quelques mots. On vous montre si quelqu’un l’a déjà demandé.'
		},
		clearSearch: 'Effacer la recherche',
		sort: 'Trier\u00a0:',
		sorts: {
			problem: { popular: 'Populaires', new: 'Récents', fixed: 'Corrigés' },
			idea: { popular: 'Populaires', new: 'Récentes', fixed: 'Disponibles' }
		},
		matches: (kind, count, text) => `${noun[kind](count)} pour «\u00a0${text}\u00a0».`,
		showMore: 'Afficher plus',
		notFound: {
			problem: 'Votre problème n’est pas là\u202f?',
			idea: 'Votre idée n’est pas là\u202f?'
		},
		signInToPost: 'Se connecter pour l’ajouter',
		post: 'L’ajouter',
		emptySearch: 'Rien de tel pour l’instant.',
		noNumber: { problem: 'Aucun problème n’a ce numéro.', idea: 'Aucune idée n’a ce numéro.' },
		closest: {
			none: 'Pas de résultat exact.',
			text: {
				problem: 'Aucun problème ne contient tous ces mots. Les plus proches sont plus bas.',
				idea: 'Aucune idée ne contient tous ces mots. Les plus proches sont plus bas.'
			},
			title: 'Les plus proches'
		},
		empty: 'Rien ici pour l’instant.',
		emptyText: {
			problem:
				'Vous êtes peut-être la première personne à le voir. Racontez-nous en quelques étapes.',
			idea: 'Vous êtes peut-être la première personne à y penser. Racontez-nous en quelques étapes.'
		},
		seeNotFixedYet: {
			problem: (count) =>
				`Voir ${noun.problem(count)} pas encore ${count < 2 ? 'corrigé' : 'corrigés'}`,
			idea: (count) =>
				`Voir ${noun.idea(count)} pas encore ${count < 2 ? 'disponible' : 'disponibles'}`
		},
		seeInOther: {
			problem: (count) => `Voir ${plural(count, 'résultat', 'résultats')} dans Idées`,
			idea: (count) => `Voir ${plural(count, 'résultat', 'résultats')} dans Problèmes`
		},
		how: {
			title: 'Comment ça marche',
			problem: [
				'Cherchez d’abord',
				'Dites «\u00a0Moi aussi\u00a0»',
				'On vous prévient quand c’est corrigé'
			],
			idea: [
				'Cherchez d’abord',
				'Dites «\u00a0Je le veux\u00a0»',
				'On vous prévient quand c’est prêt'
			]
		}
	},

	post: {
		comments: (count) => plural(count, 'commentaire', 'commentaires'),
		vote: {
			problem: (count) => `Moi aussi, ${plural(count, 'résident', 'résidents')}`,
			idea: (count) => `Je le veux, ${plural(count, 'résident', 'résidents')}`
		},
		voteWord: { problem: 'Moi aussi', idea: 'Je le veux' },
		voteToSignIn: {
			problem: (count) =>
				`Se connecter pour dire Moi aussi, ${plural(count, 'résident', 'résidents')}`,
			idea: (count) =>
				`Se connecter pour dire Je le veux, ${plural(count, 'résident', 'résidents')}`
		},
		by: {
			problem: (name) => `Signalé par ${name}`,
			idea: (name) => `Proposée par ${name}`
		},
		byDeleted: {
			problem: 'Signalé depuis un compte supprimé',
			idea: 'Proposée depuis un compte supprimé'
		},
		body: { problem: 'Ce qui se passe', idea: 'L’idée' },
		steps: 'Comment le voir aussi',
		why: 'En quoi cela aiderait',
		viewer: 'Version d’Aurora\u00a0:',
		whyVote: {
			problem: 'Vous l’avez aussi\u202f? Plus vous êtes nombreux, plus vite l’équipe le corrige.',
			idea: 'Vous la voulez aussi\u202f? Plus vous êtes nombreux, plus vite l’équipe la réalise.'
		},
		stillVote: {
			problem: '«\u00a0Moi aussi\u00a0» compte toujours\u00a0: l’équipe peut changer d’avis.',
			idea: '«\u00a0Je le veux\u00a0» compte toujours\u00a0: l’équipe peut changer d’avis.'
		},
		follow: 'Suivre',
		following: 'Suivi',
		followThis: { problem: 'Suivre ce problème', idea: 'Suivre cette idée' },
		followingThis: { problem: 'Suivi\u00a0: ce problème', idea: 'Suivi\u00a0: cette idée' },
		signInToFollow: {
			problem: 'Suivre ce problème\u00a0: connectez-vous d’abord',
			idea: 'Suivre cette idée\u00a0: connectez-vous d’abord'
		},
		done: {
			voted: 'Merci\u202f! Votre vote est compté. On vous prévient quand ça avance.',
			unvoted: 'Votre vote est retiré.',
			followed: 'On vous prévient quand ça avance.',
			unfollowed: 'On ne vous en parlera plus.',
			created: 'Merci\u202f! C’est publié. On vous prévient quand ça avance.',
			joined: 'Merci\u202f! Votre vote est compté, et vos détails sont dans les commentaires.',
			corrected: 'Vos modifications sont enregistrées.',
			unmerged: 'La fusion est annulée. Les deux sujets sont comme avant.',
			published: 'Tout le monde peut le voir.'
		},
		hidden: {
			held: 'En attente de vérification',
			rejected: 'Masqué par l’équipe',
			merged: 'Fusionné avec un sujet semblable'
		},
		held: {
			title: 'L’équipe le lit d’abord',
			mine: 'Votre compte est nouveau, alors on vérifie vite votre premier sujet. On vous prévient dès que tout le monde peut le voir.',
			theirs: 'Il attend une vérification. Seuls son auteur et les modérateurs le voient.',
			open: 'Ouvrir la modération'
		},
		rejected: {
			title: 'Masqué par l’équipe',
			mine: 'Seuls vous et l’équipe pouvez voir ce sujet.',
			theirs: 'Seuls son auteur et les modérateurs peuvent le voir.'
		},
		merged: {
			problem: (count) =>
				`${plural(count, 'problème semblable a été réuni', 'problèmes semblables ont été réunis')} ici`,
			idea: (count) =>
				`${plural(count, 'idée semblable a été réunie', 'idées semblables ont été réunies')} ici`
		},
		mergedHint: 'Les votes, les détails et ceux qui suivaient sont venus avec.'
	},

	progress: {
		title: 'Où ça en est',
		parts: (kind, status) => {
			if (status === 'fixed') return kind === 'problem' ? 'Corrigé' : 'Prête';
			return status === 'released' ? 'Dans une mise à jour' : fr.status(kind, status, null);
		},
		earlier: 'Nouvelles précédentes',
		since: (day) => `depuis le ${day}`,
		reached: (kind, status, version) => {
			const problem = kind === 'problem';
			switch (status) {
				case 'new':
					return problem ? 'Signalé ici' : 'Proposée ici';
				case 'review':
					return 'L’équipe regarde';
				case 'planned':
					return problem ? 'L’équipe va corriger ça' : 'L’équipe va créer ça';
				case 'working':
					return problem ? 'Une correction se prépare' : 'C’est en cours de création';
				case 'fixed':
					return problem
						? 'Corrigé\u202f! Ça arrive avec la prochaine mise à jour'
						: 'C’est prêt\u202f! Ça arrive avec la prochaine mise à jour';
				case 'released':
					return version ? `Disponible dans Aurora ${version}` : 'Disponible dans Aurora';
				case 'declined':
					return problem ? 'Pas prévu' : 'Pas prévue';
			}
		},
		marks: (kind, mark) =>
			mark === 'beta'
				? 'Les testeurs peuvent déjà l’essayer dans la bêta'
				: kind === 'problem'
					? 'La correction est vérifiée et validée'
					: 'C’est vérifié et validé',
		howToUpdate: 'Comment mettre à jour'
	},

	teamHalf: {
		title: 'Pour l’équipe',
		start: {
			open: { problem: 'Commencer à corriger', idea: 'Accepter l’idée' },
			ask: 'Créer l’issue GitHub maintenant\u202f?',
			hint: 'Ceux qui suivent ce sujet apprennent que l’équipe va le faire.',
			yes: 'Créer l’issue',
			there: 'Elle est déjà sur GitHub'
		},
		link: {
			open: 'Relier à GitHub',
			label: 'Quelle issue sur GitHub\u202f?',
			hint: 'Le sujet avance ensuite avec elle.',
			example: 'ex. 6412, ou son adresse',
			send: 'Relier',
			wrong: 'Écrivez le numéro ou l’adresse d’une issue ouverte.',
			taken: (by, forPost) => {
				if (typeof by !== 'number') {
					const what = 'task' in by ? `La tâche ${String(by.task)}` : `L’epic ${String(by.epic)}`;
					return `${what} a déjà cette issue.`;
				}
				return `Le sujet ${String(by)} a déjà cette issue.${forPost ? ' Fusionnez les deux.' : ''}`;
			},
			away: 'GitHub ne répond pas. Réessayez dans un instant.',
			unlink: 'Ne plus relier à GitHub'
		},
		issue: {
			number: (number) => `GitHub #${String(number)}`,
			closed: 'fermée',
			waiting: 'GitHub ne répond pas. Le hub le lui dira tout seul.',
			refused: 'GitHub a dit non. Un fondateur peut regarder la connexion dans les réglages.',
			nobody: (name: string) =>
				`${name} n’a pas lié de compte GitHub\u00a0: personne n’est assigné là-bas.`,
			linkYours: 'Liez votre compte GitHub pour qu’elle soit à votre nom là-bas'
		},
		compareWith: (id) => `Comparer avec #${String(id)}`,
		status: 'Statut',
		holder: 'Confié à',
		more: 'Autres actions',
		change: 'Changer le statut',
		send: 'Enregistrer',
		cancel: 'Annuler',
		undo: 'Revenir en arrière',
		version: {
			label: 'Quelle version d’Aurora l’a\u202f?',
			hint: 'Elle s’affiche sur le sujet, avec comment mettre à jour.',
			example: 'ex. 0.9.17',
			wrong: 'Écrivez son numéro, comme 0.9.17.'
		},
		notPlanned: {
			open: 'Pas prévu',
			label: 'Pourquoi pas\u202f? Tout le monde lit ceci.',
			example: 'ex. C’est le serveur qui décide, donc aucun viewer ne peut le changer.',
			send: 'Dire «\u00a0pas prévu\u00a0»'
		},
		reopen: 'Rouvrir',
		reopenHint:
			'Le sujet revient à «\u00a0On regarde\u00a0», et ceux qui le suivent sont prévenus.',
		update: {
			open: 'Donner des nouvelles',
			short: 'Nouvelles',
			label: 'Vos nouvelles, pour tout le monde',
			hint: 'Une ou deux phrases simples. Ceux qui suivent ce sujet sont prévenus.',
			example: {
				problem: 'ex. On a trouvé la cause. La correction arrive cette semaine.',
				idea: 'ex. Les premières images marchent. On les rend plus rapides.'
			},
			send: 'Publier'
		},
		question: {
			open: 'Poser une question',
			short: 'Question',
			label: {
				problem: 'Question à tous ceux qui ont ce problème',
				idea: 'Question à tous ceux qui veulent ça'
			},
			hint: 'Elle va au-dessus des commentaires, et ceux qui suivent ce sujet sont prévenus.',
			again:
				'Elle remplace la question au-dessus des commentaires. L’ancienne reste dans la liste.',
			example: {
				problem: 'ex. Est-ce que ça arrive aussi juste après la connexion\u202f?',
				idea: 'ex. Une petite image suffirait, ou vous en voulez une grande\u202f?'
			},
			send: 'Poser'
		},
		merge: {
			open: 'Fusionner avec un autre',
			label: 'Quel sujet dit la même chose\u202f?',
			hint: 'Vous verrez les deux côte à côte avant que quoi que ce soit ne change.',
			example: 'ex. 1284, ou son adresse',
			send: 'Les comparer',
			wrong: 'Écrivez le numéro ou l’adresse d’un autre sujet.'
		},
		empty: 'Écrivez une phrase, pour que les gens comprennent.',
		did: {
			moved: 'Le statut est changé.',
			declined: 'C’est noté\u00a0: pas prévu. Ceux qui suivent savent pourquoi.',
			updated: 'Vos nouvelles sont publiées.',
			undone: 'C’est annulé.',
			asked: 'Votre question est posée.',
			started: 'L’équipe va le faire, et l’issue est sur GitHub.',
			unlinked: 'Le sujet n’a plus d’issue sur GitHub.'
		},
		changed: 'Quelqu’un d’autre vient de changer le statut. Voici le nouveau.',
		late: 'C’est trop tard pour annuler.',
		failed: 'Ça n’a pas marché. Réessayez dans un instant.'
	},

	labels: {
		title: 'Étiquettes',
		none: 'Aucune',
		change: 'Changer les étiquettes',
		kinds: 'Type de travail',
		parts: 'Partie d’Aurora',
		done: 'Terminé',
		locked: (labels) => `Pendant le gel, seul un fondateur peut ajouter ${either.format(labels)}.`,
		edit: 'Modifier la liste',
		new: 'Nouvelle étiquette',
		example: 'ex. snapshots',
		add: 'Ajouter',
		name: 'Des lettres sans accent et des chiffres, 24 au plus.',
		known: 'Celle-ci existe déjà.',
		remove: (label) => `Supprimer «\u00a0${label}\u00a0»`,
		ask: (label) =>
			`Supprimer «\u00a0${label}\u00a0»\u202f? Les sujets et les tâches qui l’ont la perdent. Elle reste sur GitHub.`,
		yes: 'Oui, supprimer',
		back: 'Retour'
	},

	freeze: {
		title: 'Gel des nouveautés',
		strip: (labels, until) =>
			`Gel des nouveautés${until ? ` jusqu’au ${weekday(until)}` : ''}\u00a0: seulement ${either.format(labels)}.`,
		end: 'Y mettre fin',
		over: 'Le gel est terminé.',
		stopped: (labels) =>
			`Il manque l’étiquette ${either.format(labels)}\u00a0: ça attend la fin du gel.`,
		ask: (labels) =>
			`C’est le gel des nouveautés, et il manque l’étiquette ${either.format(labels)}. Créer l’issue quand même\u202f?`,
		yes: 'Créer quand même'
	},

	onGitHub: {
		name: 'GitHub',
		open: 'Créer l’issue GitHub',
		hint: 'Tout le monde peut la lire là-bas\u00a0: le titre, le texte et les étiquettes.',
		linkHint: 'Les deux avancent ensuite ensemble. Tout le monde peut lire l’issue sur GitHub.',
		did: {
			issued: 'Son issue est sur GitHub.',
			unlinked: 'Plus d’issue sur GitHub.'
		}
	},

	work: {
		on: (name, status) =>
			status === 'new' || status === 'review' ? `${name} regarde ce sujet` : `${name} y travaille`,
		assign: 'Confier à…',
		nobody: 'Personne',
		worker: (name, holds) => `${name} · ${plural(holds, 'élément', 'éléments')}`,
		who: 'Qui s’en occupe',
		whoOn: (title) => `Qui s’occupe de «\u00a0${title}\u00a0»`,
		take: 'Je m’en occupe',
		letGo: 'Ne plus m’en occuper',
		highlight: {
			open: 'Mettre en avant',
			label: 'Pourquoi c’est important\u202f? (facultatif)',
			hint: 'La personne qui s’en occupe le voit en premier, dans un cadre jaune. Seule l’équipe le sait.',
			example: 'ex. Ça empêche des gens de se connecter.',
			remove: 'Ne plus mettre en avant',
			tag: 'Super important'
		},
		did: {
			assigned: (name) => `Confié à ${name}.`,
			taken: () => 'Vous vous en occupez.',
			'let-go': () => 'Vous ne vous en occupez plus.',
			unassigned: () => 'Ce n’est plus confié à personne.',
			highlighted: () => 'C’est mis en avant.',
			unhighlighted: () => 'Ce n’est plus mis en avant.'
		},
		changed: 'Quelqu’un d’autre vient de changer ça. Voici où ça en est.',

		mine: 'Ce dont vous vous occupez',
		mineNone: 'Rien ne vous est confié en ce moment.',
		mineNoneHint: 'Ce qu’on vous confie arrive ici, et la cloche vous prévient.',
		free: 'Pas encore confié',
		freeHint: 'Les sujets que l’équipe a acceptés, et les tâches à faire.',
		freeNone: 'Tout ce qu’il y a à faire est confié à quelqu’un.',
		team: 'Ce dont l’équipe s’occupe',
		teamNone: 'Rien n’est confié à quelqu’un d’autre en ce moment.',
		taking: {
			title: 'Les développeurs peuvent prendre du travail eux-mêmes',
			hint: 'Ils ont un bouton «\u00a0Je m’en occupe\u00a0» sur ce qui n’est pas encore confié.'
		},

		log: {
			assigned: (name) => `Confié à ${name}`,
			taken: () => 'A pris un sujet',
			'let-go': () => 'A laissé un sujet',
			unassigned: (name) => `N’est plus confié à ${name}`,
			highlighted: 'A mis un sujet en avant',
			unhighlighted: 'Ne met plus un sujet en avant',
			taking: (on) =>
				`Les développeurs peuvent prendre du travail eux-mêmes\u00a0: ${on ? 'oui' : 'non'}`
		}
	},

	tasks: {
		tasks: 'Tâches',
		epics: 'Epics',
		columns: {
			backlog: 'Pour plus tard',
			todo: 'À faire',
			doing: 'En cours',
			check: 'À vérifier sur SL',
			done: 'Fait',
			cancelled: 'Annulé'
		},
		priorities: { low: 'Basse', medium: 'Moyenne', high: 'Haute', urgent: 'Urgente' },

		add: 'Écrire une nouvelle tâche',
		example: 'Écrivez une tâche, puis Entrée',
		send: 'Ajouter',
		empty: 'Écrivez d’abord ce qu’il y a à faire.',
		search: 'Chercher dans les tâches',
		searchExample: 'Chercher',
		only: 'Afficher',
		all: 'Toutes les tâches',
		who: 'Qui',
		mine: 'Les miennes',
		nobody: 'À personne',
		column: 'Colonne',
		view: 'Présentation des tâches',
		board: 'Tableau',
		list: 'Liste',
		seeAll: 'Les voir toutes',
		older: 'Voir les plus anciennes',
		nothing: 'Rien ici.',
		none: 'Aucune tâche trouvée',
		noneHint: 'Essayez d’autres mots, ou affichez-les toutes.',
		showAll: 'Afficher toutes les tâches',
		comments: (count) => plural(count, 'commentaire', 'commentaires'),

		move: (title) => `Déplacer «\u00a0${title}\u00a0»`,
		moveTo: 'Déplacer vers',
		did: {
			added: (title) => `«\u00a0${title}\u00a0» est dans «\u00a0Pour plus tard\u00a0».`,
			moved: (title, column) =>
				`«\u00a0${title}\u00a0» est maintenant dans «\u00a0${column}\u00a0».`,
			back: (title) => `«\u00a0${title}\u00a0» est de retour.`,
			removed: (title) => `«\u00a0${title}\u00a0» est supprimée.`,
			movedHere: (column) => `Elle est maintenant dans «\u00a0${column}\u00a0».`,
			undone: 'C’est annulé.',
			saved: 'C’est enregistré.'
		},
		open: 'L’ouvrir',

		wrote: (name) => `Écrite par ${name}`,
		edit: 'Changer le titre ou le texte',
		noText: 'Pas encore de détails.',
		title: 'Titre',
		text: 'Détails',
		textHint: 'Ce qu’il faut faire, et à quoi on voit que c’est fait. Vous pouvez laisser vide.',
		save: 'Enregistrer',
		wrong: {
			title: 'Il faut un titre.',
			long: (most) => `C’est trop long\u00a0: ${number.format(most)} caractères au maximum.`,
			changed:
				'Quelqu’un l’a changée pendant que vous écriviez. Votre texte est toujours là, et le sien est dessous\u00a0: réunissez les deux, puis enregistrez.'
		},
		theirs: 'Ce qu’elle dit maintenant',

		about: 'En bref',
		holder: 'Qui s’en occupe',
		priority: 'Priorité',
		noPriority: 'Pas indiquée',
		epic: 'Epic',
		noEpic: 'Aucun',
		post: 'Problème ou idée',
		link: {
			open: 'Lier un problème ou une idée',
			label: 'Pour quel problème ou quelle idée\u202f?',
			hint: 'Son numéro ou son adresse. La tâche est alors aussi sur sa page, pour l’équipe seulement.',
			example: 'ex. 214',
			send: 'Lier',
			wrong: 'Aucun problème et aucune idée n’a ce numéro.',
			remove: 'Ne plus lier'
		},
		remove: 'Supprimer cette tâche',
		related: {
			title: 'Tâches liées',
			left: (left, all) => `${plural(left, 'restante', 'restantes')} sur ${number.format(all)}`,
			over: (count) => plural(count, 'terminée ou annulée', 'terminées ou annulées'),
			find: 'Lier une tâche',
			findHint: 'Son numéro, son adresse, quelques mots, ou le titre d’une nouvelle.',
			relate: 'Lier',
			relateThis: (title) => `Lier «\u00a0${title}\u00a0»`,
			add: (column) => `Ajouter à «\u00a0${column}\u00a0»`,
			remove: (title) => `Ne plus lier «\u00a0${title}\u00a0»`,
			already: 'Elle est déjà liée.',
			many: 'Une tâche a 100 tâches liées au maximum.'
		},
		said: 'Commentaires',
		sayExample: 'ex. Vérifié sur deux régions, ça tient.',
		sayHint: 'Écrivez @ et un nom d’utilisateur pour prévenir quelqu’un qui gère les tâches.',
		commented: 'Votre commentaire est là.',
		history: 'Historique',
		events: {
			made: (who) => `${who} a écrit la tâche`,
			moved: (who, column) => `${who} l’a mise dans «\u00a0${column}\u00a0»`,
			assigned: (who, whom) => `${who} l’a confiée à ${whom}`,
			taken: (who) => `${who} s’en occupe`,
			'let-go': (who) => `${who} ne s’en occupe plus`,
			unassigned: (who, whom) => `${who} l’a retirée à ${whom}`
		},

		ofPost: 'Tâches',

		log: {
			made: 'A écrit une tâche',
			removed: 'A supprimé une tâche',
			moved: (column) => `A mis une tâche dans «\u00a0${column}\u00a0»`,
			assigned: (name) => `Confiée à ${name}`,
			taken: () => 'A pris une tâche',
			'let-go': () => 'A laissé une tâche',
			unassigned: (name) => `N’est plus confiée à ${name}`,
			highlighted: 'A mis une tâche en avant',
			unhighlighted: 'Ne met plus une tâche en avant',
			epicMade: 'A commencé un epic',
			epicClosed: 'A fermé un epic'
		},
		news: (news) => {
			switch (news.what) {
				case 'assigned':
					return 'On vous l’a confiée';
				case 'highlighted':
					return news.why ? `Mise en avant\u00a0: ${news.why}` : 'Mise en avant';
				case 'named':
					return `${news.by ?? 'Quelqu’un'} a écrit votre nom dans un commentaire`;
				case 'commented':
					return news.count === 1
						? `${news.by ?? 'Quelqu’un'} a commenté`
						: `${number.format(news.count)} nouveaux commentaires`;
			}
		}
	},
	tests: {
		tab: 'Tests',
		add: 'Nouveau test',
		waiting: (count) => `${plural(count, 'test vous attend', 'tests vous attendent')}`,
		forYou: 'Pour vous',
		others: 'Autres tests',
		answered: 'Vous avez répondu',
		nothing: 'Rien à essayer pour l’instant',
		nothingHint:
			'Quand un test vous est demandé, il est ici, dans votre cloche et dans le tchat local.',
		none: 'Pas encore de test',
		noneHint:
			'Écrivez ce qu’il faut essayer dans le viewer, étape par étape, et choisissez qui l’essaie.',
		closed: (count) => plural(count, 'test fermé', 'tests fermés'),
		closedTitle: 'Tests fermés',
		open: 'Tests ouverts',
		closedOn: (day) => `Fermé le ${day}`,
		passed: (count) => plural(count, 'réussi', 'réussis'),
		failed: (count) => plural(count, 'échoué', 'échoués'),
		blocked: (count) => plural(count, 'n’a pas pu', 'n’ont pas pu'),
		left: (count) => `${number.format(count)} à venir`,
		due: (day) => `Pour le ${day}`,
		late: (day) => `C’était pour le ${day}`,
		removed: (title) => `«\u00a0${title}\u00a0» est supprimé.`,
		back: (title) => `«\u00a0${title}\u00a0» est de retour.`,
		tooLate: 'C’est trop tard pour le remettre.',

		verdicts: { passed: 'Réussi', failed: 'Échoué', blocked: 'Pas pu tester' },
		groups: { tester: 'Tous les testeurs', qa: 'L’équipe QA' },
		wrote: (name) => `Écrit par ${name}`,
		edit: 'Changer ce test',
		steps: 'Étapes',
		expect: 'Résultat attendu\u00a0:',
		about: 'En bref',
		build: 'Version à essayer',
		day: 'À faire avant le',
		overdue: (day) => `${day}, en retard`,
		asked: 'Qui l’essaie',
		noAnswer: 'Pas encore de réponse',
		task: 'Tâche',
		post: 'Problème ou idée',
		pull: 'Pull request',

		yours: 'Votre réponse',
		again: 'Les étapes ont changé depuis votre réponse. Et maintenant\u202f?',
		more: 'En dire plus (facultatif)',
		moreExample: 'ex. Les noms se recouvrent quand je zoome.',
		send: 'Envoyer ma réponse',
		sending: 'Envoi…',
		change: 'Changer ma réponse',
		cancel: 'Annuler',
		sent: 'Merci\u202f! Votre réponse est envoyée.',
		report: 'Signaler le problème',
		reportHint: 'Les étapes sont déjà remplies. Rien n’est publié sans votre accord.',
		choose: 'Choisissez comment ça s’est passé.',
		changed: 'Ce test a changé pendant que vous l’essayiez. Regardez-le à nouveau, puis répondez.',
		failedToSend:
			'Ça n’a pas marché. Votre réponse est toujours là\u00a0: réessayez dans un instant.',

		answers: 'Réponses',
		nobody: 'Personne n’a encore répondu.',
		earlier: 'Sur les étapes d’avant',
		good: 'Tout va bien\u00a0: toutes les personnes demandées ont réussi.',
		move: 'Mettre la tâche dans «\u00a0Fait\u00a0»',
		moved: 'La tâche est maintenant dans «\u00a0Fait\u00a0».',
		close: 'Fermer ce test',
		reopen: 'Le rouvrir',
		closedBy: (name) => `Fermé par ${name}`,
		didClose: 'On ne demande plus rien à personne.',
		didOpen: 'C’est rouvert.',
		saved: 'C’est enregistré.',
		remove: 'Supprimer ce test',
		stale: 'Quelqu’un a été plus rapide. Voici où il en est.',

		form: {
			change: 'Changer le test',
			from: {
				label: 'Partir d’une pull request fusionnée',
				hint: 'On lit son titre et comment la tester. Rien ne change sur GitHub.',
				example: 'ex. 214, ou son adresse',
				send: 'Remplir',
				reading: 'Lecture…',
				filled: (count) =>
					`Son titre et ${plural(count, 'étape', 'étapes')} sont remplis. Relisez-les avant d’envoyer le test.`,
				noSteps:
					'Son titre est rempli. Elle ne dit pas comment la tester\u00a0: écrivez les étapes vous-même.',
				cut: (most) =>
					`Un test a ${number.format(most)} étapes au maximum\u00a0: les dernières ne sont pas là.`,
				none: 'Ce projet n’a pas de pull request avec ce numéro.',
				open: 'Elle n’est pas encore fusionnée.',
				away: 'GitHub ne répond pas. Réessayez dans un instant.'
			},
			title: 'Qu’y a-t-il à essayer\u202f?',
			titleExample: 'ex. Essayer la nouvelle mini-carte dans un lieu fréquenté',
			stepsHint: 'Des étapes courtes, et ce qui doit se passer après chacune.',
			stepsAgain: 'Si vous les changez, on redemande à qui a déjà répondu.',
			step: (place) => `Étape ${number.format(place)}`,
			text: 'Ce qu’il faut faire',
			textExample: 'ex. Ouvrir la mini-carte et zoomer',
			expect: 'Le résultat attendu',
			expectExample: 'ex. Les noms des personnes autour de vous s’affichent',
			addStep: 'Ajouter une étape',
			removeStep: (place) => `Enlever l’étape ${number.format(place)}`,
			groups: 'Des groupes entiers',
			people: 'Des personnes',
			others: 'Quelqu’un d’autre',
			othersHint: 'Son nom d’utilisateur. Plusieurs\u202f? Mettez une virgule entre eux.',
			othersExample: 'ex. nova.wren, milo.fern',
			told: 'On le leur dit dans leur cloche et dans le tchat local.',
			which: 'Quelle version\u202f?',
			build: 'Son nom (facultatif)',
			buildExample: 'ex. 0.9.18, ou main d’aujourd’hui',
			link: 'Où la trouver (facultatif)',
			linkExample: 'https://…',
			due: 'Date limite (facultatif)',
			for: 'C’est pour quoi\u202f?',
			task: 'Une tâche (facultatif)',
			post: 'Un problème ou une idée (facultatif)',
			number: 'Son numéro ou son adresse',
			send: 'Envoyer le test',
			save: 'Enregistrer',
			wrong: {
				title: 'Il faut un titre.',
				steps: 'Écrivez au moins une étape.',
				step: 'Dites ce qu’il faut faire à chaque étape.',
				link: 'Écrivez une adresse entière, qui commence par https://',
				due: 'Écrivez un jour, comme 2026-12-31.',
				task: 'Aucune tâche n’a ce numéro.',
				post: 'Aucun problème et aucune idée n’a ce numéro.',
				who: 'Choisissez qui l’essaie.',
				others: (names) =>
					`Personne ici ne s’appelle ${either.format(names)}. Il faut s’être connecté une fois.`
			},
			changed:
				'Quelqu’un l’a changé pendant que vous écriviez. Votre texte est toujours là\u00a0: regardez ce qu’il dit maintenant, puis enregistrez le vôtre.',
			theirs: 'Ce qu’il dit maintenant',
			failed: 'Ça n’a pas marché. Votre texte est toujours là\u00a0: réessayez dans un instant.',
			leave: 'Quitter cette page\u202f? Ce que vous avez écrit n’est pas encore envoyé.'
		},

		of: 'Tests',
		write: 'Écrire un test',

		log: {
			'test-made': 'A écrit un test',
			'test-closed': 'A fermé un test',
			'test-removed': 'A supprimé un test'
		},
		news: {
			asked: () => 'Il y a quelque chose à essayer',
			again: () => 'Ses étapes ont changé\u00a0: pouvez-vous réessayer\u202f?',
			failed: (by) => `${by} a répondu «\u00a0Échoué\u00a0»`,
			passed: () => 'Tout va bien\u00a0: tout le monde a réussi'
		}
	},

	/** What was left to do in It's a Plan: src/routes/tasks/archive. */
	archive: {
		title: 'Archives',
		search: 'Chercher dans les archives',
		example: 'Des mots, ou AV-5690',
		all: 'Tout',
		left: (count) =>
			count < 2 ? `${number.format(count)} restante` : `${number.format(count)} restantes`,
		found: (count) =>
			count < 2 ? `${number.format(count)} trouvée` : `${number.format(count)} trouvées`,
		empty: 'Il ne reste rien ici',
		emptyHint: 'Ce qui était à faire sur It’s a Plan est fait, ou n’est pas encore venu.',
		done: 'C’est fait',
		did: {
			out: (name) => `${name} n’est plus dans les archives.`,
			back: (name) => `${name} est de retour dans les archives.`
		},
		already: 'Quelqu’un l’a déjà retirée.',
		lately: 'Retirées depuis moins d’une heure',
		written: (ago) => `écrite ${ago}`,
		links: 'Liée à',
		over: (name, done) => `${name}, ${done ? 'faite' : 'pas dans les archives'}`,
		readOnly: (name) =>
			`Rien ne change dans les archives. Pour y travailler, écrivez une nouvelle tâche qui cite ${name}.`,
		isDone: (name) => `${name} est faite`,
		leftAt: (ago) => `Elle a quitté les archives ${ago}.`,
		canUndo: 'Vous pouvez la remettre pendant une heure.',
		never: (name) => `${name} n’est pas dans les archives`,
		neverHint: 'Elle était faite avant que l’équipe arrive ici, ou ce n’est pas le bon numéro.',
		bring: {
			title: 'L’ancienne liste de tâches',
			rowHint: 'Apporte les tâches ouvertes de It’s a Plan dans les archives.',
			open: 'L’apporter',
			intro:
				'Apporte ce qui reste à faire dans It’s a Plan dans les archives, depuis le fichier que le script a fait. Ce qui y est fait ou annulé reste là-bas, comme les noms et les images. Personne n’en reçoit de nouvelles, et rien ne change là-bas.',
			noScript:
				'Cette page a besoin de JavaScript\u00a0: c’est votre navigateur qui lit le fichier.',
			choose: 'Choisir le fichier',
			chooseOther: 'Choisir un autre fichier',
			chooseHint:
				'Celui que le script a fait. Rien ne part avant que vous appuyiez sur Les apporter.',
			wrong: 'Ce n’est pas le fichier du script. Choisissez celui qu’il a fait.',
			found: (count) => `${plural(count, 'tâche', 'tâches')} dans ce fichier`,
			start: 'Les apporter',
			doing: (done, all) =>
				`Arrivée des tâches\u00a0: ${number.format(done)} sur ${number.format(all)}`,
			came: (count) => `${plural(count, 'tâche est arrivée', 'tâches sont arrivées')}.`,
			changed: (count) => `${plural(count, 'tâche mise à jour', 'tâches mises à jour')}.`,
			nothingNew: 'Rien de nouveau\u00a0: elles étaient toutes là.',
			toArchive: 'Voir les archives'
		},
		log: (name) => `A retiré ${name} des archives`
	},

	epics: {
		add: 'Commencer un nouvel epic',
		example: 'Nommez un nouvel epic, puis Entrée',
		send: 'Commencer',
		none: 'Pas encore d’epic',
		noneHint: 'Un epic réunit les tâches, les problèmes et les idées d’un gros chantier.',
		closed: (count) => `Epics fermés (${number.format(count)})`,
		open: 'Revenir à ceux qui sont ouverts',
		closedTitle: 'Epics fermés',
		progress: (done, total) =>
			total === 0
				? 'Encore rien dedans'
				: `${plural(done, 'fait', 'faits')} sur ${number.format(total)}`,
		closedOn: (day) => `Fermé le ${day}`,

		edit: 'Changer cet epic',
		title: 'Titre',
		goal: 'But',
		goalHint: 'Ce que ça change pour les gens, en une phrase ou deux.',
		goalExample: 'ex. Les ombres sont justes partout, sans rien ralentir.',
		noGoal: 'Pas encore de but.',
		owner: 'Responsable',
		release: 'Version visée',
		releaseExample: 'ex. 1.0',
		noRelease: 'Pas indiquée',
		wrong: {
			title: 'Il faut un titre.',
			goal: (most) => `Le but est trop long\u00a0: ${number.format(most)} caractères au maximum.`,
			release: 'Écrivez une version, comme 1.0 ou 0.9.17.',
			changed: 'Quelqu’un l’a changé pendant que vous écriviez. Voici ce qu’il dit maintenant.'
		},

		left: 'À finir',
		over: 'Fait',
		empty: 'Encore rien dedans.',
		emptyHint: 'Cherchez des tâches, des problèmes et des idées, puis ajoutez-les.',
		emptyRead: 'Le chef de projet y ajoute des tâches, des problèmes et des idées.',
		find: 'Y ajouter quelque chose',
		findHint: 'Cherchez parmi les tâches, les problèmes et les idées à faire.',
		findExample: 'ex. ombres',
		notFound: 'Rien trouvé parmi ce qui reste à faire.',
		found: (count) => plural(count, 'élément trouvé', 'éléments trouvés'),
		elsewhere: (epic) => `Pour l’instant dans «\u00a0${epic}\u00a0»`,
		put: 'Ajouter',
		putThis: (title) => `Ajouter «\u00a0${title}\u00a0»`,
		takeOut: (title) => `Sortir «\u00a0${title}\u00a0» de l’epic`,
		did: {
			put: (title) => `«\u00a0${title}\u00a0» est dans l’epic.`,
			out: (title) => `«\u00a0${title}\u00a0» n’est plus dans l’epic.`,
			closed: 'L’epic est fermé.',
			opened: 'L’epic est de nouveau ouvert.',
			saved: 'C’est enregistré.',
			highlighted: 'C’est mis en avant.',
			unhighlighted: 'Ce n’est plus mis en avant.'
		},

		close: 'Fermer l’epic',
		ask: (count) =>
			count === 1
				? 'Le fermer alors qu’il reste une chose à faire\u202f? Elle reste ouverte et quitte l’epic.'
				: `Le fermer alors qu’il reste ${number.format(count)} choses à faire\u202f? Elles restent ouvertes et quittent l’epic.`,
		yes: 'Oui, le fermer',
		reopen: 'Le rouvrir'
	},

	moderation: {
		waiting: (count) => `${plural(count, 'sujet', 'sujets')} à vérifier`,
		newAccount: 'Nouveau compte',
		held: (days) => {
			if (days === null) return 'Il attend parce que le compte est nouveau.';
			const age = days === 0 ? 'moins d’un jour' : plural(days, 'jour', 'jours');
			return `Il attend parce que le compte a ${age}, sans moyen de paiement enregistré.`;
		},
		publish: 'Publier',
		publishHint: 'Une fois publié, les prochains sujets de cette personne n’attendront plus.',
		reject: 'Refuser',
		double: 'Doublon possible',
		compare: 'Disent-ils la même chose\u202f?',
		goes: 'Partirait',
		stays: 'Resterait',
		merge: (id) => `Fusionner dans #${String(id)}`,
		mergeHint:
			'Les votes, le texte et ceux qui suivent viennent avec. Vous pouvez annuler pendant 30 jours.',
		separate: 'Garder les deux',
		closed: 'Fermé sur GitHub',
		closedHint: 'Personne ne sait encore que ce ne sera pas fait.',
		doIt: 'Le faire quand même',
		ready: 'Beaucoup de résidents le demandent',
		readyAsk: 'L’équipe va-t-elle le faire\u202f?',
		notYet: 'Pas encore',
		notYetHint: 'Il reviendra ici quand autant d’autres résidents le demanderont.',
		skip: 'Passer',
		skipHint: 'Le mettre à la fin de la file',
		next: (title) => `Ensuite\u00a0: ${title}`,
		clear: 'Tout est fait\u202f!',
		clearHint: 'Rien ne vous attend.',
		did: {
			publish: (title) => `«\u00a0${title}\u00a0» est publié.`,
			reject: (title) => `«\u00a0${title}\u00a0» est refusé. Personne d’autre ne le verra.`,
			merge: (title, other, hasAuthor) =>
				`«\u00a0${title}\u00a0» fait maintenant partie de «\u00a0${other}\u00a0».${hasAuthor ? ' Son auteur est prévenu.' : ''}`,
			separate: (title, other) =>
				`«\u00a0${title}\u00a0» et «\u00a0${other}\u00a0» restent deux sujets. On ne vous le demandera plus.`,
			'not-yet': (title) => `«\u00a0${title}\u00a0» attend plus de votes.`,
			hide: (title, _other, hasAuthor) =>
				`«\u00a0${title}\u00a0» est masqué.${hasAuthor ? ' Son auteur le voit encore.' : ''}`,
			keep: (title) =>
				`«\u00a0${title}\u00a0» reste. On ne vous le redemandera que si quelqu’un d’autre le signale.`,
			'keep-comment': (title) =>
				`Le commentaire sur «\u00a0${title}\u00a0» reste. On ne vous le redemandera que si quelqu’un d’autre le signale.`,
			'hide-comment': (title) => `Le commentaire sur «\u00a0${title}\u00a0» est masqué.`,
			'not-spam': (title) => `«\u00a0${title}\u00a0» reste. On ne vous le demandera plus.`,
			adult: (title) => `L’image de «\u00a0${title}\u00a0» est marquée 18+.`,
			'not-adult': (title) =>
				`L’image de «\u00a0${title}\u00a0» reste comme elle est. On ne vous le demandera plus.`,
			started: (title) => `L’équipe va faire «\u00a0${title}\u00a0», et son issue est sur GitHub.`,
			'opened-again': (title) => `L’issue de «\u00a0${title}\u00a0» est rouverte sur GitHub.`,
			declined: (title) =>
				`«\u00a0${title}\u00a0» est marqué comme pas prévu. Ceux qui le suivent apprennent pourquoi.`
		},
		undone: 'C’est annulé.',
		undo: 'Revenir en arrière',
		changed: 'Quelqu’un a été plus rapide\u00a0: c’est déjà décidé.'
	},

	members: {
		list: 'Membres',
		roles: 'Rôles',

		search: 'Chercher un membre',
		example: 'ex. nova.wren',
		hint: 'Tous ceux qui se sont connectés au moins une fois, l’équipe d’abord.',
		role: 'Rôle',
		everyone: 'Tout le monde',
		found: (count) => plural(count, 'membre', 'membres'),
		none: 'Personne ne correspond.',
		noneHint: 'Vérifiez le nom et le rôle. On apparaît ici après sa première connexion.',
		you: 'vous',
		posts: (count) => plural(count, 'sujet', 'sujets'),
		roleOf: (name) => `Rôle de ${name}`,
		locked: 'Le rôle d’un fondateur ne se change pas ici.',
		save: 'Enregistrer',
		given: (name, role) => `${name} a maintenant le rôle «\u00a0${role}\u00a0».`,
		undo: 'Revenir en arrière',
		undone: 'C’est annulé.',
		askFounder: (name) =>
			`Faire de ${name} un fondateur\u202f? Ce compte pourra tout faire, et vous ne pourrez pas revenir en arrière ici.`,
		yesFounder: 'Oui, nommer fondateur',
		gone: 'Ce compte n’existe plus.',

		intro: 'Ce que chaque rôle de l’équipe peut faire. Un fondateur peut toujours tout faire.',
		see: 'Voir qui',
		nobody: 'Personne n’a encore ce rôle.',
		groups: {
			moderating: 'Modération',
			posts: 'Sujets',
			tasks: 'Tâches',
			tests: 'Tests',
			planning: 'Organisation',
			viewer: 'Le viewer',
			agents: 'Agents',
			site: 'Le site web'
		},
		rights: {
			moderation: {
				title: 'File de modération',
				hint: 'Publier ou refuser les sujets qui attendent, et masquer ce qui n’a pas sa place ici.'
			},
			'merge-duplicates': {
				title: 'Fusionner les doublons',
				hint: 'Réunir deux sujets qui disent la même chose, ou garder les deux.'
			},
			requests: {
				title: 'Demandes privées',
				hint: 'Lire ce que les résidents écrivent à l’équipe, et leur répondre.'
			},
			'change-posts': {
				title: 'Changer le statut d’un sujet',
				hint: 'Dire où ça en est\u00a0: «\u00a0On regarde\u00a0», «\u00a0En correction\u00a0», «\u00a0Corrigé\u00a0». Et lui donner des étiquettes.'
			},
			'labels-and-epics': {
				title: 'Modifier la liste des étiquettes',
				hint: 'Ajouter une étiquette pour tous les sujets, ou en supprimer une.'
			},
			'approve-posts': {
				title: 'Décider pour un sujet',
				hint: 'Dire que l’équipe va le faire, ou que ce n’est pas prévu.'
			},
			'link-github': {
				title: 'Relier les sujets à GitHub',
				hint: 'Rattacher un sujet à une issue qui existe déjà.'
			},
			assign: {
				title: 'Donner du travail aux autres',
				hint: 'Dire qui s’occupe de quoi, et mettre en avant ce qui compte le plus.'
			},
			tasks: {
				title: 'Gérer les tâches',
				hint: 'Écrire les tâches de l’équipe, les changer, les déplacer, et lire les epics.'
			},
			'task-priority': {
				title: 'Choisir la priorité d’une tâche',
				hint: 'Dire à quel point elle compte, de basse à urgente.'
			},
			epics: {
				title: 'Gérer les epics',
				hint: 'Commencer un epic, choisir ce qu’il contient, et le fermer.'
			},
			'test-bench': {
				title: 'Ouvrir le banc de test',
				hint: 'Voir tous les tests, et ce que chacun a répondu.'
			},
			'create-tests': {
				title: 'Écrire des tests',
				hint: 'Dire ce qu’il faut essayer dans le viewer, choisir qui l’essaie, et fermer le test.'
			},
			calendar: {
				title: 'Calendrier de l’équipe',
				hint: 'Voir le calendrier et y ajouter des événements. Chacun modifie les siens.'
			},
			releases: {
				title: 'Versions',
				hint: 'Voir la prochaine version d’Aurora, et ce qu’elle contient.'
			},
			crashes: {
				title: 'Crashs',
				hint: 'Lire les rapports qu’Aurora envoie après un crash, et dire où en est chacun.'
			},
			'write-api': {
				title: 'Laisser un agent écrire',
				hint: 'Avec un jeton qui écrit, leurs agents IA peuvent commenter, prendre et déplacer des tâches, changer des statuts et retirer des archives les tâches terminées, en leur nom.'
			},
			blog: {
				title: 'Blog et actualités',
				hint: 'Écrire le blog et les actualités du site d’Aurora, et les publier.'
			}
		},
		needs: (right) => `Activez d’abord «\u00a0${right}\u00a0».`
	},

	settings: {
		general: 'Général',
		activity: 'Journal d’activité',
		intro:
			'Pour tout le hub. Un changement compte tout de suite, et reste dans le journal d’activité.',

		posts: 'Sujets',
		values: {
			'read-only': {
				title: 'Maintenance\u00a0: lecture seule pour les résidents',
				hint: 'Les résidents et les visiteurs voient tout, mais ne peuvent ni publier, ni voter, ni commenter, ni écrire à l’équipe. Un bandeau le dit en haut de chaque page. Les testeurs et l’équipe continuent.',
				choice: (on) => (on ? 'Activé' : 'Désactivé')
			},
			'hold-days': {
				title: 'Les nouveaux comptes attendent',
				hint: 'Un modérateur vérifie leurs premiers sujets. Seulement sans moyen de paiement enregistré.',
				choice: (days) => (days === 0 ? 'Jamais' : `Moins de ${plural(days, 'jour', 'jours')}`)
			},
			'most-waiting': {
				title: 'Sujets en attente ensemble',
				hint: 'Combien un nouveau compte peut en avoir avant que le premier soit publié.',
				choice: (count) => plural(count, 'sujet', 'sujets')
			},
			'posts-an-hour': {
				title: 'Sujets par heure',
				hint: 'Combien une personne peut en écrire. Les modérateurs n’ont pas de limite.',
				choice: (count) => plural(count, 'sujet', 'sujets')
			},
			'votes-ready': {
				title: 'Votes pour demander à l’équipe',
				hint: 'À partir de là, la file de modération demande si l’équipe va le faire.',
				choice: (count) => plural(count, 'vote', 'votes')
			},
			'ai-dollars': {
				title: 'Dépense maximum pour l’IA par mois',
				hint: 'Au-delà, le hub s’en passe jusqu’au mois suivant.',
				choice: (most) => dollars.format(most)
			},
			'crash-months': {
				title: 'Garder les rapports de crash',
				hint: 'Ensuite, chaque rapport est effacé. Le nombre de crashs reste.',
				choice: (months) => `${number.format(months)} mois`
			}
		},
		freeze: {
			title: 'Gel des nouveautés',
			hint: 'Pendant le gel, seules certaines choses ont une issue sur GitHub. Un fondateur peut quand même tout commencer.',
			off: 'Désactivé',
			on: 'Sans date de fin',
			until: (day) => `Jusqu’au ${weekday(day)}`,
			labels: 'Ce qui continue pendant un gel',
			labelsHint: 'Les sujets, les tâches et les epics avec l’une de ces étiquettes. Une au moins.',
			everyWeek: 'Geler avant chaque version',
			everyWeekHint:
				'Il démarre tout seul avec la version candidate, sept jours avant une version du calendrier, et finit avec elle.'
		},
		save: 'Enregistrer',
		saved: 'Enregistré.',
		undo: 'Revenir en arrière',
		undone: 'C’est annulé.',

		around: 'Connexions',

		github: {
			title: 'GitHub',
			hint: 'Là où l’équipe travaille sur Aurora. Le hub y suit son projet.',
			connect: 'Connecter GitHub',
			choose: 'Choisir le projet',
			noProject: 'Presque fini\u00a0: choisissez le projet',
			unreachable: 'Ce serveur ne peut pas encore joindre GitHub',
			connected: (project: string) => `Connecté à ${project}`,
			silent: 'Ne répond pas',
			disconnect: 'Déconnecter',
			ask: 'Déconnecter GitHub\u202f? Le hub ne suit plus le projet. Rien ne change sur GitHub.',
			yes: 'Oui, déconnecter',
			gone: 'Déconnecté. L’application reste sur GitHub tant que vous ne l’y supprimez pas.',
			failed: 'Ça n’a pas marché. Réessayez.',
			several: 'Choisissez un seul projet, puis revenez.'
		},

		ai: {
			title: 'IA',
			hint: 'Elle trouve les sujets qui disent la même chose avec d’autres mots, signale ce qui est peut-être du spam ou une image pour adultes, traduit les sujets en anglais pour l’équipe et nomme les crashs. Elle ne fait que proposer\u00a0: les personnes décident.',
			key: 'Clé du compte Anthropic de l’équipe',
			keyHint: 'Elle est gardée sous clé sur ce serveur. Personne ne peut la relire ici.',
			connect: 'Connecter',
			unreachable: 'Ce serveur ne peut pas encore joindre l’IA',
			connected: (end) => `Connectée, avec la clé qui finit par ${end}`,
			spent: (spent, most) =>
				`${dollars.format(spent)} dépensés ce mois-ci, sur ${dollars.format(most)}`,
			trouble: {
				key: 'Anthropic refuse la clé\u00a0: déconnectez, puis connectez-en une nouvelle',
				credit: 'Il ne reste rien sur le compte Anthropic\u00a0: ajoutez-y des crédits',
				silent: 'Ne répond pas',
				spent: 'En pause jusqu’au mois prochain\u00a0: la limite est atteinte'
			},
			came: {
				connected: 'L’IA est connectée.',
				key: 'Anthropic refuse cette clé. Vérifiez que vous l’avez copiée en entier.',
				credit: 'Il ne reste rien sur ce compte Anthropic. Ajoutez-y des crédits, puis réessayez.',
				silent: 'Anthropic n’a pas répondu. Réessayez.',
				disconnected: 'L’IA est déconnectée.'
			},
			disconnect: 'Déconnecter',
			ask: 'Déconnecter l’IA\u202f? Les sujets proches ne seront plus trouvés que par leurs mots.',
			yes: 'Oui, déconnecter'
		},
		imported: {
			title: 'Sujets d’avant le hub',
			hint: 'L’IA compare chacun d’eux avec tous les autres sujets. Deux sujets qui disent la même chose vont dans la file de modération, où des personnes décident.',
			left: (count) =>
				count === 1
					? 'Un sujet n’est pas encore comparé.'
					: `${number.format(count)} ne sont pas encore comparés.`,
			cost: (about, rest) =>
				`Cela coûte ${about > 1 ? 'environ' : 'moins de'} ${dollars.format(about)}, et il reste ${dollars.format(rest)} ce mois-ci.`,
			waits: 'Une fois la limite atteinte, la recherche attend le mois suivant.',
			start: 'Chercher les doublons',
			ask: (count, about) =>
				`Comparer ${plural(count, 'sujet', 'sujets')} pour ${about > 1 ? 'environ' : 'moins de'} ${dollars.format(about)}\u202f?`,
			yes: 'Oui, commencer',
			started: 'C’est parti. Cela continue si vous quittez cette page.',
			done: (done, all) =>
				`${number.format(done)} sur ${number.format(all)} ${all > 1 ? 'comparés' : 'comparé'}`,
			atLimit:
				'En attente\u00a0: la limite du mois est atteinte. Cela reprend le mois prochain, ou dès que vous relevez la limite.',
			silent: 'En attente, jusqu’à ce que l’IA réponde à nouveau.',
			stop: 'Arrêter',
			stopped: 'C’est arrêté. Ce qui est déjà comparé est gardé.',
			over: 'Ils sont tous comparés.',
			pairs: (count) =>
				count === 0
					? 'Aucun doublon trouvé.'
					: `${plural(count, 'paire proposée', 'paires proposées')}.`,
			see: 'Ouvrir la file'
		},

		object: {
			title: 'Objet de connexion',
			hint: 'Il dit les codes et les nouvelles dans le chat local. Sans lui, personne ne peut se connecter.',
			here: 'En ligne',
			away: 'Ne répond pas',
			last: (ago) => `Dernier signe\u00a0: ${ago}`,
			test: 'M’envoyer un test',
			sent: 'Envoyé. Regardez votre chat local dans Second Life.',
			silent:
				'Il n’a pas répondu. Regardez l’objet dans Second Life\u00a0: il faut peut-être le redémarrer.',
			message: 'Aurora Hub\u00a0: ça marche\u202f! Ceci est seulement un test.'
		},
		backups: {
			title: 'Sauvegardes',
			hint: 'Chaque nuit, le serveur copie tout ce qu’a le hub, et envoie une copie verrouillée ailleurs.',
			is: {
				none: 'Aucune pour l’instant',
				'here-only': 'Seulement sur ce serveur',
				safe: 'À jour',
				stuck: 'Ne partent plus du serveur',
				stopped: 'Arrêtées'
			},
			last: (ago) => `Dernière\u00a0: ${ago}`,
			strip: {
				stuck: (ago) =>
					`Les sauvegardes du hub ne partent plus du serveur. Dernier envoi\u00a0: ${ago}.`,
				stopped: (ago) => `Les sauvegardes du hub se sont arrêtées. Dernière\u00a0: ${ago}.`
			}
		},

		log: {
			empty: 'Rien pour le moment.',
			emptyHint:
				'Ce que l’équipe fait des sujets, et ce que les fondateurs changent, s’affiche ici.',
			deleted: 'Compte supprimé',
			undone: 'Annulé depuis',
			status: (status) => `Statut\u00a0: ${status}`,
			update: 'A publié une nouvelle',
			publish: 'A publié un sujet',
			reject: 'A refusé un sujet',
			'not-yet': 'A dit «\u00a0Pas encore\u00a0» pour un sujet',
			hide: 'A masqué un sujet',
			'hide-comment': 'A masqué un commentaire',
			keep: 'A dit qu’un sujet peut rester',
			'keep-comment': 'A dit qu’un commentaire peut rester',
			'not-spam': 'A dit qu’un sujet n’est pas du spam',
			adult: 'A marqué une image 18+',
			'not-adult': 'A dit qu’une image n’est pas pour adultes',
			'show-comment': 'A affiché à nouveau un commentaire',
			merge: (other) => `Fusionné dans «\u00a0${other}\u00a0»`,
			separate: (other) => `Gardé à part de «\u00a0${other}\u00a0»`,
			role: (name, before, after) => `Rôle de ${name}\u00a0: ${before} → ${after}`,
			photo: (name) => `A retiré la photo de ${name}`,
			blocked: (name, until) => `A bloqué ${name}${until ? ` jusqu’au ${until}` : ''}`,
			unblocked: (name) => `A débloqué ${name}`,
			right: (role, right, has) =>
				`${role}\u00a0: «\u00a0${right}\u00a0» ${has ? 'activé' : 'désactivé'}`,
			setting: (title, before, after) => `${title}\u00a0: ${before} → ${after}`,
			issue: (number, made, anyway) =>
				`Issue GitHub${number ? ` #${String(number)}` : ''} ${made ? 'créée' : 'reliée'}${anyway ? ' malgré le gel' : ''}`,
			github: (project, connected) =>
				`GitHub ${connected ? 'connecté' : 'déconnecté'}\u00a0: ${project}`,
			ai: (connected) => `IA ${connected ? 'connectée' : 'déconnectée'}`,
			release: (before, after, many) => {
				if (!before)
					return `A prévu ${many ? 'des versions à partir du' : 'la version du'} ${hourOf(after)}`;
				if (!after)
					return `A retiré ${many ? 'les versions à partir du' : 'la version du'} ${hourOf(before)}`;
				if (before.getTime() === after.getTime()) {
					return `A changé le rythme des versions, à partir du ${hourOf(after)}`;
				}
				return `A déplacé ${many ? 'les versions' : 'une version'}\u00a0: ${hourOf(before)} → ${hourOf(after)}`;
			},
			freeze: (on, until) => {
				if (!on) return 'A mis fin au gel des nouveautés';
				return `A lancé le gel des nouveautés${until ? ` jusqu’au ${weekday(until)}` : ''}`;
			},
			freezeEveryWeek: (on) =>
				`Le gel des nouveautés démarre tout seul avant chaque version\u00a0: ${on ? 'oui' : 'non'}`,
			hub: 'Le hub',
			label: {
				added: (label) => `Étiquette «\u00a0${label}\u00a0» ajoutée`,
				removed: (label) => `Étiquette «\u00a0${label}\u00a0» supprimée`,
				allowed: (label) => `«\u00a0${label}\u00a0» continue pendant un gel`,
				stopped: (label) => `«\u00a0${label}\u00a0» attend pendant un gel`
			}
		}
	},

	importing: {
		title: 'Import',
		row: 'Fider et GitHub',
		rowHint: 'Amène ici ce que les gens y ont écrit avant le hub.',
		open: 'Importer',
		intro:
			'Amène ici ce que les gens ont écrit sur Fider et sur GitHub\u00a0: les sujets, leurs commentaires et leurs images. Les articles de l’ancien site vont dans le blog. Personne n’en reçoit de nouvelle, et rien ne change sur GitHub.',
		hubOpen: 'Pas pendant que le hub est ouvert',
		hubOpenText:
			'Un import demande une maintenance, pour que personne n’écrive au milieu. Activez d’abord la lecture seule, puis revenez.',
		toSwitch: 'Aller à l’interrupteur',
		noScript: 'Cette page a besoin de JavaScript\u00a0: c’est votre navigateur qui lit le dossier.',

		choose: 'Choisir le dossier',
		chooseOther: 'Choisir un autre dossier',
		chooseHint:
			'Celui que le script a fait, avec posts.json dedans. Votre navigateur parle peut-être de l’envoyer\u00a0: rien ne part avant que vous appuyiez sur Importer.',
		reading: 'Lecture du dossier…',
		wrong: {
			none: 'Il n’y a pas de posts.json dans ce dossier. Choisissez celui que le script a fait.',
			unreadable:
				'Impossible de lire posts.json. Refaites le dossier avec le script, puis choisissez-le.'
		},
		found: 'Dans ce dossier',
		ideas: 'Idées',
		problems: 'Problèmes',
		comments: 'Commentaires',
		articles: 'Articles pour le blog',
		pictures: 'Images',
		here: (count, all) =>
			all
				? 'Tous ces sujets sont déjà sur le hub. Seul ce qui a changé depuis va suivre.'
				: `${plural(count, 'sujet est', 'sujets sont')} déjà sur le hub. Seul ce qui y a changé depuis va suivre.`,
		noLink: (project) =>
			`Le hub n’est pas connecté à ${project} sur GitHub\u00a0: les sujets qui en viennent arrivent sans le lien vers leur issue.`,
		start: 'Importer',

		doing: {
			posts: (done, all) =>
				`Import des sujets\u00a0: ${number.format(done)} sur ${number.format(all)}`,
			pictures: (done, all) =>
				`Import des images\u00a0: ${number.format(done)} sur ${number.format(all)}`
		},
		again: 'Le hub ne répond pas. Nouvel essai…',
		stop: 'Arrêter',
		stopping: 'Arrêt en cours…',
		stopped: 'Arrêté. Ce qui est déjà arrivé est gardé.',
		silent:
			'Le hub ne répond plus. Ce qui est déjà arrivé est gardé\u00a0: continuez dans un moment.',
		goOn: 'Continuer',
		canLeave:
			'Si vous fermez cette page, choisissez le même dossier plus tard\u00a0: l’import reprend où il en était.',
		bar: 'Où en est l’import',

		done: 'L’import est terminé.',
		nothingNew: 'Tout ce qu’il y a dans ce dossier était déjà là.',
		added: (count) => plural(count, 'sujet ajouté', 'sujets ajoutés'),
		changed: (count) => plural(count, 'sujet mis à jour', 'sujets mis à jour'),
		addedArticles: (count) => plural(count, 'article ajouté au blog', 'articles ajoutés au blog'),
		toBlog: 'Voir le blog',
		addedPictures: (count) => plural(count, 'image ajoutée', 'images ajoutées'),
		failed: (count) => plural(count, 'chose ne peut pas venir', 'choses ne peuvent pas venir'),
		sources: { fider: 'Fider', github: 'GitHub' },
		article: (slug) => `L’article ${slug}`,
		noName: 'Un sujet sans numéro',
		pictureOf: (name) => `${name}, une image`,
		why: {
			unreadable: 'quelque chose n’y est pas comme il faut',
			'no-reason': 'pas prévu, mais sans raison',
			long: 'trop long',
			date: 'sa date ne peut pas être juste',
			pictures: 'trop d’images',
			failed: 'le hub n’a pas pu le garder',
			missing: 'son fichier n’est pas dans le dossier',
			'no-picture': 'pas une image que le hub sait lire'
		},

		back: 'Recommencer',
		backHint: 'Supprime les sujets importés, pour refaire l’import. Les articles du blog restent.',
		noneLeft: 'Il ne reste rien d’importé à supprimer.',
		stay: (count) =>
			`${plural(count, 'sujet importé reste', 'sujets importés restent')}\u00a0: depuis, quelqu’un y a retrouvé ce qu’il avait écrit, ou y a voté, écrit, décidé ou travaillé ici.`,
		remove: 'Supprimer ce qui a été importé',
		ask: (count) =>
			`Supprimer ${plural(count, 'sujet', 'sujets')}, avec tous les commentaires et toutes les images\u202f? C’est définitif. Rien ne change sur GitHub.`,
		yes: 'Oui, supprimer',
		cancel: 'Annuler',
		removing: (done, all) => `Suppression\u00a0: ${number.format(done)} sur ${number.format(all)}`,
		removed: (count) => `${plural(count, 'sujet supprimé', 'sujets supprimés')}.`,

		log: {
			brought: (added, changed) => {
				if (added === 0)
					return `A mis à jour ${plural(changed, 'sujet importé', 'sujets importés')}`;
				const more = changed ? `, et en a mis ${number.format(changed)} à jour` : '';
				return `A importé ${plural(added, 'sujet', 'sujets')}${more}`;
			},
			archived: (added, changed) => {
				if (added === 0) return `A mis à jour ${plural(changed, 'tâche', 'tâches')} des archives`;
				const more = changed ? `, et en a mis ${number.format(changed)} à jour` : '';
				return `A apporté ${plural(added, 'tâche', 'tâches')} de It’s a Plan dans les archives${more}`;
			},
			articles: (count) => `A importé ${plural(count, 'article', 'articles')} de l’ancien site`,
			'taken-back': (count) => `A supprimé ${plural(count, 'sujet importé', 'sujets importés')}`
		},

		lost: (name) => `${name} n’est pas sur le hub.`,
		lostText:
			'Il n’est pas venu ici avec les autres, ou l’équipe l’a masqué. Essayez une recherche\u00a0: quelqu’un a peut-être écrit la même chose.'
	},

	posting: {
		step: (step) => `Étape ${String(step)} sur 2`,
		kind: 'De quoi s’agit-il\u202f?',
		kinds: { problem: 'Signaler un problème', idea: 'Proposer une idée' },
		name: 'Décrivez-le en quelques mots',
		nameHint: 'Une phrase suffit. Vous pourrez en dire plus à l’étape suivante.',
		nameExample: {
			problem: 'ex. L’inventaire se fige quand j’ouvre un gros dossier',
			idea: 'ex. Montrer une petite image à côté de chaque tenue'
		},
		nameEmpty: 'Écrivez d’abord quelques mots, pour qu’on cherche les sujets qui y ressemblent.',
		similar: 'Est-ce l’un de ceux-ci\u202f?',
		similarHint: {
			problem:
				'Si le vôtre est là, appuyez sur sa flèche pour dire «\u00a0Moi aussi\u00a0». Pas besoin de le signaler encore.',
			idea: 'Si la vôtre est là, appuyez sur sa flèche pour dire «\u00a0Je le veux\u00a0». Pas besoin de la proposer encore.'
		},
		similarFound: (count) =>
			`${plural(count, 'sujet ressemble', 'sujets ressemblent')} au vôtre, sous le titre.`,
		very: 'Très proche',
		maybe: 'Peut-être lié',
		looking: 'On cherche la même chose dite autrement…',
		byAi: 'Proposé par l’IA',
		shared: (words) =>
			`Les deux disent ${list.format(words.map((word) => `«\u00a0${word}\u00a0»`))}`,
		counted: 'Merci\u202f! Votre vote est compté. Pas besoin de l’écrire encore.',
		next: 'Suivant',
		noneOfThese: 'Aucun de ceux-ci\u00a0: continuer',
		anyway: 'Continuer quand même',
		ask: 'Avant de continuer\u00a0: est-ce celui-ci\u202f?',
		askLast: 'Avant de publier\u00a0: est-ce la même chose que ce sujet\u202f?',
		askLastHint: 'Si vous dites oui, ce que vous avez écrit y est ajouté en commentaire.',
		yes: 'Oui, ajouter mon vote',
		yesAgain: 'Oui, y ajouter mes détails',
		no: 'Non, le mien est différent',

		details: 'Dites-nous en plus',
		change: 'Changer le titre',
		body: { problem: 'Que s’est-il passé\u202f?', idea: 'Décrivez votre idée' },
		bodyHint: {
			problem: 'Qu’avez-vous fait, et qu’avez-vous vu\u202f?',
			idea: 'Qu’aimeriez-vous pouvoir faire\u202f?'
		},
		bodyExample: {
			problem:
				'ex. J’ai ouvert mon dossier Objets et le viewer n’a plus répondu pendant 5 secondes.',
			idea: 'ex. Dans la fenêtre Apparence, chaque tenue enregistrée aurait son image.'
		},
		optional: '(facultatif)',
		steps: 'Comment le voir aussi\u202f?',
		stepsHint: 'Des étapes courtes, une par ligne.',
		stepsExample: '1. Ouvrir l’inventaire\n2. Ouvrir un dossier de quelques milliers d’objets',
		viewer: 'Votre version d’Aurora',
		viewerHint:
			'Dans Aurora\u00a0: Aide › À propos d’Aurora Viewer › Copier dans le presse-papiers, puis collez ici. On garde la version et votre ordinateur, jamais l’endroit où vous êtes.',
		viewerExample: 'ex. Aurora Viewer 0.9.16',
		why: 'En quoi cela vous aiderait-il\u202f?',
		whyExample: 'ex. J’ai deux cents tenues, et leurs noms ne suffisent pas.',
		back: 'Retour',
		send: { problem: 'Publier mon problème', idea: 'Publier mon idée' },
		sending: 'Publication…',
		empty: {
			problem: 'Dites d’abord ce qui s’est passé.',
			idea: 'Décrivez d’abord votre idée.'
		},
		tooMany: (minutes) =>
			`Ça fait beaucoup de sujets en peu de temps. Réessayez dans ${plural(minutes, 'minute', 'minutes')}.`,
		signedOut:
			'Vous n’êtes plus connecté. Reconnectez-vous dans un autre onglet, puis revenez publier ici.',
		leave: 'Quitter cette page\u202f? Ce que vous avez écrit n’est pas encore publié.',
		full: {
			title: 'L’équipe lit vos premiers sujets',
			text: 'Votre compte est nouveau, et vos sujets attendent encore une vérification. Vous pourrez en écrire d’autres dès que l’un d’eux sera publié.'
		},
		after: {
			title: 'Et ensuite',
			held: 'L’équipe le lit d’abord, car votre compte est nouveau.',
			problem: [
				'Tout le monde peut le lire, et dire «\u00a0Moi aussi\u00a0».',
				'L’équipe regarde.',
				'On vous prévient quand c’est corrigé.'
			],
			idea: [
				'Tout le monde peut la lire, et dire «\u00a0Je le veux\u00a0».',
				'L’équipe regarde.',
				'On vous prévient quand c’est prêt.'
			]
		}
	},

	editor: {
		tools: 'Mise en forme',
		ctrl: 'Ctrl',
		shift: 'Maj',
		bold: 'Gras',
		italic: 'Italique',
		strike: 'Barré',
		link: 'Lien',
		bullets: 'Liste',
		numbers: 'Liste numérotée',
		quote: 'Citation',
		code: 'Code',
		picture: 'Ajouter des images',
		linkAddress: 'Adresse du lien',
		linkExample: 'https://…',
		linkAdd: 'Ajouter le lien',
		linkRemove: 'Retirer le lien',
		linkWrong: 'Ce n’est pas une adresse web.',
		close: 'Fermer',
		paste: 'Collez ou déposez aussi des images ici.',
		drop: 'Déposez les images pour les ajouter',
		pictures: 'Vos images',
		pictureAt: (place) => `Image ${String(place)}`,
		removePicture: (place) => `Retirer l’image ${String(place)}`,
		adult: 'Contenu adulte',
		adultHint: 'Elle sera floutée, jusqu’à ce que le lecteur appuie sur «\u00a0Afficher\u00a0».',
		adultAll: 'Ces images ont du contenu adulte',
		tooManyPictures: (most) => `${number.format(most)} images au maximum.`,
		wrongPicture: (name) =>
			`Impossible de lire «\u00a0${name}\u00a0». Essayez une image PNG ou JPEG de moins de 4 Mo.`,
		still: 'Une image animée devient fixe ici.',
		heading: 'Titre',
		subheading: 'Sous-titre',
		describe: 'Ce que montre l’image, pour ceux qui ne peuvent pas la voir',
		remove: 'Retirer',
		adding: 'Ajout de l’image…'
	},

	pictures: {
		alt: (place, count) => `Image ${String(place)} sur ${String(count)}`,
		open: (place, count) => `Ouvrir l’image ${String(place)} sur ${String(count)} en grand`,
		adult: 'Contenu adulte',
		show: 'Afficher',
		hide: 'Masquer',
		close: 'Fermer',
		previous: 'Image précédente',
		next: 'Image suivante'
	},

	correcting: {
		title: 'Corriger ce que vous avez écrit',
		hint: (status) =>
			`Vous pouvez le faire tant que le statut est «\u00a0${status}\u00a0». Tout le monde voit que le sujet a été modifié.`,
		name: 'Titre',
		nameEmpty: 'Écrivez d’abord un titre.',
		late: 'Ce sujet ne peut plus être modifié\u00a0: l’équipe s’en occupe. Dites ce qui est juste dans un commentaire.',
		tooMany: (minutes) =>
			`Ça fait beaucoup de modifications en peu de temps. Réessayez dans ${plural(minutes, 'minute', 'minutes')}.`,
		signedOut:
			'Vous êtes déconnecté. Reconnectez-vous dans un autre onglet, puis revenez ici pour enregistrer.',
		leave: 'Quitter cette page\u202f? Vos modifications ne sont pas encore enregistrées.'
	},

	brought: { team: 'L’équipe', fider: 'Venu de Fider', github: 'Venu de GitHub' },

	comments: {
		title: 'Commentaires',
		none: 'Pas encore de commentaire.',
		older: 'Voir les commentaires plus anciens',
		team: 'Équipe Aurora',
		deleted: 'Compte supprimé',
		edited: 'modifié',
		add: 'Ajouter un commentaire',
		hint: {
			problem:
				'Ça vous arrive aussi\u202f? Dites ce qui change chez vous\u00a0: l’ordinateur, le lieu, le moment.',
			idea: 'Comment l’utiliseriez-vous\u202f? Un petit exemple aide l’équipe.'
		},
		send: 'Commenter',
		sending: 'Envoi…',
		posted: 'Merci\u202f! Votre commentaire est publié.',
		signIn: 'Se connecter pour commenter',
		edit: 'Modifier votre commentaire',
		save: 'Enregistrer',
		saving: 'Enregistrement…',
		cancel: 'Annuler',
		saved: 'Votre commentaire est modifié.',
		remove: 'Retirer votre commentaire',
		removed: 'Vous avez retiré ce commentaire.',
		undo: 'Le remettre',
		empty: 'Écrivez d’abord quelque chose.',
		long: (most) => `C’est trop long\u00a0: ${number.format(most)} caractères au maximum.`,
		tooMany: (minutes) =>
			`Ça fait beaucoup de commentaires en peu de temps. Réessayez dans ${plural(minutes, 'minute', 'minutes')}.`,
		gone: 'Ce commentaire n’est plus là.',
		failed: 'Ça n’a pas marché. Votre texte est toujours là\u00a0: réessayez dans un instant.'
	},

	questions: {
		title: 'Question de l’équipe',
		answer: 'Répondre',
		signIn: 'Se connecter pour répondre',
		label: 'Votre réponse à l’équipe',
		answered: 'Merci\u202f! Votre réponse est publiée.',
		helps: 'Ça aide',
		helped: 'A aidé l’équipe',
		notAfterAll: 'Annuler «\u00a0Ça aide\u00a0»',
		answeredBy: (name) => (name ? `réponse de ${name}` : 'réponse d’un compte supprimé'),
		answers: (count) => plural(count, 'réponse', 'réponses')
	},

	hiding: {
		post: 'Masquer ce sujet',
		askPost:
			'Masquer ce sujet\u202f? Seuls son auteur et les modérateurs le verront encore. Vous pourrez le publier à nouveau plus tard.',
		publish: 'Le publier',
		comment: 'Masquer ce commentaire',
		askComment: 'Masquer ce commentaire\u202f? Seuls son auteur et l’équipe le verront encore.',
		yes: 'Masquer',
		photo: 'Retirer sa photo',
		photoHint: 'Vous ne pourrez pas annuler. Cette personne pourra en envoyer une autre.',
		hidden: 'Masqué par l’équipe',
		mine: 'Seuls vous et l’équipe voyez ce commentaire.',
		showAgain: 'L’afficher à nouveau',
		did: {
			hidden: 'Le commentaire est masqué.',
			shown: 'Tout le monde voit à nouveau le commentaire.',
			'photo-removed': 'Sa photo est retirée.'
		}
	},

	reporting: {
		post: 'Signaler ce sujet aux modérateurs',
		comment: 'Signaler ce commentaire aux modérateurs',
		ask: 'Qu’est-ce qui ne va pas\u202f?',
		faults: {
			rude: 'Insultant ou blessant',
			spam: 'Publicité ou spam',
			private: 'Détails privés de quelqu’un',
			adult: 'Contenu adulte',
			other: 'Autre chose'
		},
		words: 'Quelque chose à ajouter\u202f?',
		who: 'Seuls les modérateurs lisent ce que vous envoyez. La personne qui a écrit ceci n’est pas prévenue.',
		send: 'Envoyer',
		waits: 'Vous avez prévenu les modérateurs. L’un d’eux va regarder.',
		kept: 'Vous avez prévenu les modérateurs. Ils ont regardé.',
		wrong: {
			fault: 'Choisissez d’abord ce qui ne va pas.',
			words: 'Dites en quelques mots ce qui ne va pas.',
			failed: 'Ça n’a pas marché. Réessayez dans un instant.',
			tooMany: (minutes) =>
				`Ça fait beaucoup de signalements en peu de temps. Réessayez dans ${plural(minutes, 'minute', 'minutes')}.`
		},
		on: (title) => `Un commentaire sur «\u00a0${title}\u00a0»`,
		by: (count) =>
			count === 1
				? 'Quelqu’un dit que ça ne va pas'
				: `${number.format(count)} personnes disent que ça ne va pas`,
		mark: { one: 'Marquer cette image 18+', several: 'Marquer ces images 18+' },
		hint: 'La personne qui l’a écrit ne sait jamais que quelqu’un vous a prévenu.'
	},

	blocks: {
		title: 'Vous pouvez seulement lire',
		strip: (until, why) =>
			`Un modérateur vous a bloqué${until ? ` jusqu’au ${until}` : ''}\u00a0: vous pouvez lire, mais pas écrire. ${why}`,
		why: (fault, words) => (words ? `${fault}\u00a0: ${words}` : `${fault}.`),
		stopped: 'Un modérateur vous a bloqué. Vous pouvez lire, mais pas écrire.',
		people: 'Personnes bloquées',
		intro:
			'Elles peuvent lire, mais pas écrire. Elles peuvent toujours contacter l’équipe en privé.',
		count: (count) => plural(count, 'personne bloquée', 'personnes bloquées'),
		block: (name) => `Bloquer ${name}`,
		ask: (name) => `Bloquer ${name}\u202f?`,
		reason: 'Pourquoi\u202f?',
		words: 'Quelques mots pour cette personne',
		wordsHint: 'Elle les lit en haut de chaque page, avec la raison et la date de fin.',
		days: 'Pour combien de temps\u202f?',
		length: (days) =>
			days === 0 ? 'Jusqu’à ce qu’un modérateur la débloque' : plural(days, 'jour', 'jours'),
		already: (name) => `${name} est déjà bloqué.`,
		until: (day) => (day ? `Jusqu’au ${day}` : 'Jusqu’à ce qu’un modérateur la débloque'),
		by: (name, ago) => `Bloqué par ${name ?? 'un compte supprimé'} ${ago}`,
		unblock: 'Débloquer',
		unblockOne: (name) => `Débloquer ${name}`,
		none: 'Personne n’est bloqué',
		noneHint:
			'Vous pouvez bloquer quelqu’un depuis un de ses sujets ou de ses commentaires, une fois masqué.',
		member: (day) => (day ? `Bloqué jusqu’au ${day}` : 'Bloqué'),
		did: {
			blocked: (name, day) => (day ? `${name} est bloqué jusqu’au ${day}.` : `${name} est bloqué.`),
			unblocked: (name) => `${name} peut de nouveau écrire.`,
			again: (name) => `${name} reste bloqué.`
		},
		wrong: {
			fault: 'Choisissez d’abord pourquoi.',
			words: 'Dites en quelques mots pourquoi.',
			late: 'Ça a changé entre-temps. La liste est maintenant à jour.',
			gone: 'Cette personne ne peut pas être bloquée. Elle a peut-être supprimé son compte, ou elle est de l’équipe.'
		}
	},

	looks: {
		spam: 'Peut-être du spam',
		spamHint: 'Une fois masqué, seuls son auteur et les modérateurs le voient encore.',
		adult: 'Une image peut-être pour adultes',
		mark: 'La marquer 18+',
		markHint: 'Elle sera floutée, jusqu’à ce que le lecteur appuie sur «\u00a0Afficher\u00a0».',
		fine: 'Rien à signaler',
		english: 'Lire en anglais',
		translated: 'Traduit par l’IA',
		original: 'Lire l’original'
	},

	bell: {
		title: 'Notifications',
		button: (unread) =>
			unread === 0 ? 'Notifications' : `Notifications, ${plural(unread, 'non lue', 'non lues')}`,
		readAll: 'Tout marquer comme lu',
		allRead: 'Tout est marqué comme lu.',
		undo: 'Annuler',
		fresh: 'Nouveau',
		earlier: 'Plus tôt',
		none: 'Vous êtes à jour.',
		noneHint:
			'Les nouvelles des sujets que vous suivez, soutenez ou avez écrits arrivent ici, et les réponses de l’équipe.',
		all: 'Voir tout ce que vous suivez',
		popup: {
			close: 'Fermer',
			more: (count) => `${plural(count, 'autre', 'autres')} dans la cloche`
		},
		news: (kind, news) => {
			switch (news.what) {
				case 'rejected':
					return 'L’équipe ne l’a pas publié';
				case 'hidden':
					return 'L’équipe l’a masqué';
				case 'assigned':
					return 'On vous l’a confié';
				case 'highlighted':
					return news.why ? `Mis en avant\u00a0: ${news.why}` : 'Mis en avant';
				case 'question':
					return 'L’équipe a une question';
				case 'beta':
					return fr.progress.marks(kind, 'beta');
				case 'merged':
					return `«\u00a0${news.title}\u00a0» fait maintenant partie de celui-ci`;
				case 'published':
					return 'Tout le monde peut le voir';
				case 'helped':
					return 'Votre réponse a aidé l’équipe';
				case 'update':
					return news.text;
				case 'answer':
					return news.more === 0
						? `${news.by ?? 'Quelqu’un'} a répondu à votre question`
						: `${news.by ?? 'Quelqu’un'} et ${plural(news.more, 'autre', 'autres')} ont répondu à votre question`;
				case 'status':
					switch (news.status) {
						case 'declined':
							return `${fr.status(kind, 'declined', null)}\u00a0: ${news.why ?? ''}`;
						case 'released':
							return `${fr.status(kind, 'released', news.releasedIn)}\u00a0: mettez à jour pour l’avoir`;
						default:
							return fr.progress.reached(kind, news.status, null);
					}
			}
		}
	},

	chat: {
		news: 'Des nouvelles du hub',
		post: (title) => `«\u00a0${title}\u00a0»\u00a0:`,
		more: (count) => `Et ${plural(count, 'autre', 'autres')}, dans la cloche du hub.`,
		stop: 'Pour ne plus recevoir ces messages\u00a0:'
	},

	status: (kind, status, version) => {
		const problem = kind === 'problem';
		switch (status) {
			case 'new':
				return problem ? 'Nouveau' : 'Nouvelle';
			case 'review':
				return 'On regarde';
			case 'planned':
				return problem ? 'Prévu' : 'Prévue';
			case 'working':
				return problem ? 'En correction' : 'En création';
			case 'fixed':
				return problem ? 'Corrigé · prochaine version' : 'Prête · prochaine version';
			case 'released':
				if (!version) return problem ? 'Corrigé' : 'Disponible';
				return problem ? `Corrigé dans la ${version}` : `Disponible dans la ${version}`;
			case 'declined':
				return problem ? 'Pas prévu' : 'Pas prévue';
		}
	},

	profile: {
		label: 'Votre profil',
		hello: (name) => `Bonjour, ${name}`,
		since: (then) => `sur le hub depuis ${month(then)}`,
		posts: 'Mes sujets',
		following: 'Suivis',
		settings: 'Réglages',
		cancel: 'Annuler',

		noPosts: 'Vous n’avez encore rien publié.',
		noPostsHint: 'Vos problèmes et vos idées s’affichent ici, avec leur avancée.',
		noFollowing: 'Vous ne suivez encore rien.',
		noFollowingHint:
			'Votez pour un sujet, ou appuyez sur son étoile. Il s’affiche ici, et on vous prévient quand il avance.',
		seePosts: 'Voir les problèmes',

		pictures: 'Images',
		photo: {
			title: 'Votre photo',
			hint: 'À côté de votre nom, pour tout le monde. Pas de contenu adulte.',
			upload: 'Choisir une image',
			sending: 'Envoi…',
			send: 'Envoyer',
			remove: 'Retirer',
			updated: 'Votre photo est à jour.',
			removed: 'Votre photo est retirée.',
			isBack: 'Votre photo est comme avant.',
			undo: 'Annuler',
			gone: 'C’est trop tard pour revenir en arrière.',
			tooMany: (minutes) =>
				`Ça fait beaucoup d’images en peu de temps. Réessayez dans ${plural(minutes, 'minute', 'minutes')}.`
		},
		adult: {
			title: 'Afficher les images adultes',
			hint: 'Sinon, elles restent floues tant que vous ne demandez pas à les voir.'
		},

		news: 'Nouvelles',
		chatNews: {
			title: 'Messages dans Second Life',
			hint: 'Dans votre chat local, quand un sujet suivi change ou que l’équipe vous répond. Un par heure au plus.'
		},

		github: {
			section: 'GitHub',
			title: 'Votre compte là-bas',
			hint: 'Suivez vos pull requests sur le hub, et demandez une relecture. Seule l’équipe voit quel compte est le vôtre.',
			holds: 'Les sujets dont vous vous occupez lui sont assignés aussi.',
			reviews: 'Vos relectures y partent sous votre nom.',
			written:
				'Ce que vous y avez écrit avant le hub portera ici votre nom. C’est public là-bas aussi\u00a0: on pourrait donc deviner votre compte.',
			link: 'Lier',
			unlink: 'Délier',
			linked: 'Votre compte GitHub est lié.',
			unlinked: 'Votre compte GitHub n’est plus lié.',
			taken: 'Ce compte GitHub est déjà lié à quelqu’un d’autre ici.',
			failed: 'Ça n’a pas marché. Réessayez dans un instant.'
		},

		devices: {
			title: 'Où vous êtes connecté',
			hint: 'Vous ne reconnaissez pas un appareil\u202f? Déconnectez-le.',
			name: ({ device, browser, system }) => {
				if (browser && system) return `${browser} sur ${system}`;
				if (system) return `Un navigateur sur ${system}`;
				if (browser) return browser;
				return { computer: 'Un ordinateur', phone: 'Un téléphone', tablet: 'Une tablette' }[
					device ?? 'computer'
				];
			},
			country: countryIn('fr'),
			here: 'Cet appareil',
			now: 'Actif en ce moment',
			used: usedIn(agoIn('fr', 'à l’instant'), 'dans la dernière heure'),
			signedOut: (name) => `Déconnecté\u00a0: ${name}.`,
			showAll: (count) => `Afficher les ${number.format(count)}`,
			others: 'Se déconnecter partout ailleurs',
			askOthers: (count) =>
				`Se déconnecter de ${plural(count, 'autre appareil', 'autres appareils')}\u202f?`,
			signedOutOthers: 'Vous êtes déconnecté partout ailleurs.'
		},

		account: 'Vos données',
		data: {
			title: 'Une copie pour vous',
			hint: 'Vos sujets, commentaires, demandes privées, votes et réglages, dans un seul fichier.',
			download: 'Télécharger'
		},
		delete: {
			title: 'Votre compte sur le hub',
			hint: 'Sans lui, vos votes, vos suivis et vos demandes privées partent. Vos sujets et commentaires restent, sans votre nom.',
			start: 'Supprimer…',
			ask: 'Supprimer votre compte sur le hub\u202f? Impossible de revenir en arrière.',
			yes: 'Oui, supprimer',
			onlyFounder: 'Vous êtes le seul fondateur. Nommez d’abord quelqu’un d’autre.'
		},
		goodbye: {
			title: 'Votre compte sur le hub est supprimé.',
			text: 'Merci pour votre aide. Vous pouvez revenir quand vous voulez, avec votre nom Second Life.'
		}
	},

	signIn: {
		title: 'Se connecter avec Second Life',
		step: (step) => `Étape ${String(step)} sur 2`,
		toVote: {
			problem: 'Connectez-vous pour dire «\u00a0Moi aussi\u00a0» sur ce problème.',
			idea: 'Connectez-vous pour dire «\u00a0Je le veux\u00a0» sur cette idée.'
		},
		toFollow: {
			problem: 'Connectez-vous pour suivre ce problème.',
			idea: 'Connectez-vous pour suivre cette idée.'
		},
		toComment: {
			problem: 'Connectez-vous pour commenter ce problème.',
			idea: 'Connectez-vous pour commenter cette idée.'
		},
		toPost: {
			problem: 'Connectez-vous pour signaler un problème.',
			idea: 'Connectez-vous pour proposer une idée.'
		},
		toContact: 'Connectez-vous pour écrire à l’équipe.',
		intro: 'Ni mot de passe, ni e-mail\u00a0: on vous envoie un code dans Second Life.',
		name: 'Votre nom d’utilisateur Second Life',
		nameExample: 'ex. nova.wren',
		nameHint:
			'Pas votre nom affiché. Les anciens noms comme «\u00a0Nova Wren\u00a0» marchent aussi.',
		send: 'Envoyez-moi un code',
		sending: 'Envoi de votre code…',
		noPassword: 'On ne vous demande jamais votre mot de passe.',
		justLooking: 'Juste curieux\u202f?',
		browse: 'Parcourir le hub',

		checkChat: 'Regardez votre chat local dans Second Life',
		sentTo: 'Code envoyé à',
		change: 'Changer',
		changeName: 'Changer de nom d’utilisateur',
		code: 'Votre code à 6 chiffres',
		submit: 'Se connecter',
		checking: 'Vérification du code…',
		notReceived: 'Rien reçu\u202f?',
		help: 'Soyez connecté à Second Life. Toujours rien après une minute\u202f? Remontez dans votre chat local.',
		again: 'Envoyer un nouveau code',
		againIn: (time) => `Nouveau code possible dans ${time}`,
		sentAgain: 'Un nouveau code arrive. Seul le dernier code marche.',

		empty: 'Tapez d’abord votre nom d’utilisateur Second Life.',
		format: 'Seulement des lettres et des chiffres, comme nova.wren ou Nova Wren.',
		unknown: (name) =>
			`«\u00a0${name}\u00a0» est introuvable dans Second Life. Vérifiez l’orthographe.`,
		away: 'Notre objet dans Second Life ne répond pas, donc on ne peut pas envoyer de code. Réessayez dans quelques minutes.',
		tooMany: (minutes) =>
			`Ça fait beaucoup de codes en peu de temps. Réessayez dans ${plural(minutes, 'minute', 'minutes')}.`,
		short: 'Tapez les 6 chiffres du code.',
		wrong: 'Ce n’est pas le bon code. Regardez votre chat local et réessayez.',
		triesLeft: (count) => `${plural(count, 'essai restant', 'essais restants')}.`,
		over: 'Ce code a expiré\u00a0: un code dure 10 minutes.',
		locked: 'Trop de codes faux. Pour protéger votre compte, attendez 10 minutes.',

		how: {
			title: 'Comment ça marche',
			steps: [
				'Soyez connecté à Second Life, avec n’importe quel viewer.',
				'Tapez votre nom d’utilisateur et demandez un code.',
				'Le code s’affiche dans votre chat local. Tapez-le ici, et c’est fait.'
			],
			chat: 'Chat local dans Second Life',
			example: 'Exemple',
			look: 'Cherchez cette ligne',
			before: ['Salut tout le monde\u202f!', 'Salut toma']
		},

		message: (code) =>
			`Votre code Aurora Hub est ${code}. Il expire dans 10 minutes. Ne le donnez à personne. Si vous n’avez rien demandé, ignorez-le.`
	},

	contact: {
		title: 'Contacter l’équipe',
		elsewhere: 'Autre chose\u202f? Écrivez à l’équipe',
		about: 'De quoi s’agit-il\u202f?',
		topics: {
			question: { name: 'Une question', hint: 'Comment ça marche, où ça se trouve' },
			account: { name: 'Mon compte', hint: 'Connexion, nom, photo, données' },
			partnership: {
				name: 'Partenariat ou presse',
				hint: 'Événements, interviews, projets communs'
			},
			other: { name: 'Autre chose', hint: 'Tout ce qui n’est ni un problème ni une idée' }
		},
		subject: 'Objet',
		subjectHint: 'Quelques mots. C’est ce que l’équipe lit en premier.',
		subjectExample: 'ex. Puis-je utiliser Aurora sur deux PC\u202f?',
		body: 'Votre message',
		bodyHint: 'Plus vous donnez de détails, plus on peut vous aider vite.',
		bodyExample:
			'ex. J’ai un PC à la maison et un portable, et j’aimerais les mêmes réglages sur les deux.',
		send: 'Envoyer à l’équipe',
		noTopic: 'Choisissez d’abord de quoi il s’agit.',
		noSubject: 'Écrivez d’abord un objet. Quelques mots suffisent.',
		noBody: 'Écrivez d’abord votre message.',
		signedOut:
			'Vous n’êtes plus connecté. Reconnectez-vous dans un autre onglet, puis revenez envoyer ici.',
		leave: 'Quitter cette page\u202f? Votre message n’est pas encore envoyé.',
		full: {
			title: (count) => `Vous avez ${plural(count, 'demande ouverte', 'demandes ouvertes')}`,
			text: 'Continuez l’une d’elles, ou dites qu’elle est réglée. Vous pourrez alors en écrire une autre.',
			see: 'Voir mes demandes'
		},
		good: {
			title: 'Bon à savoir',
			private: 'Seuls vous et l’équipe pouvez le lire.',
			password: 'Personne chez Aurora ne vous demandera jamais votre mot de passe.',
			hub: 'Un problème ou une idée\u202f? Sur le hub, les autres peuvent dire «\u00a0Moi aussi\u00a0».',
			post: 'Le publier sur le hub'
		}
	},

	requests: {
		title: 'Mes demandes',
		intro: 'Seuls vous et l’équipe pouvez les lire.',
		new: 'Nouvelle demande',
		states: {
			waiting: 'En attente de l’équipe',
			answered: 'Réponse reçue',
			closed: 'Fermée'
		},
		none: 'Aucune demande pour le moment.',
		noneHint:
			'Une question, un souci de compte, un partenariat\u00a0: écrivez à l’équipe, et suivez la réponse ici.',
		reply: 'Votre réponse',
		replyExample: 'Écrivez une réponse…',
		send: 'Envoyer',
		sending: 'Envoi…',
		solved: 'C’est réglé',
		reopen: 'Rouvrir',
		undo: 'Annuler',
		closed: {
			solved: (ago) => `Vous avez dit que c’est réglé, ${ago}.`,
			team: (ago) => `L’équipe l’a fermée ${ago}.`
		},
		until: (day) => `Vous pouvez la rouvrir jusqu’au ${day}.`,
		over: 'Autre chose\u202f? Écrivez une nouvelle demande.',
		did: {
			sent: 'Envoyé. On vous prévient dès que l’équipe répond.',
			closed: 'Fermée. Merci de nous l’avoir dit.',
			reopened: 'Rouverte. Dites à l’équipe ce qui ne va toujours pas.'
		},
		changed: 'C’est trop tard pour ça.',
		tooMany: (minutes) =>
			`Ça fait beaucoup de messages en peu de temps. Réessayez dans ${plural(minutes, 'minute', 'minutes')}.`,
		news: {
			answered: () => 'L’équipe a répondu à votre demande',
			replied: (name) => `${name} vous a répondu`
		},
		chat: {
			answered: 'L’équipe a répondu à votre demande privée.',
			replied: 'Vous avez une réponse dans une demande privée.'
		}
	},

	inbox: {
		waiting: (count) => `${plural(count, 'demande vous attend', 'demandes vous attendent')}`,
		search: 'Chercher une demande',
		example: 'ex. nova.wren',
		hint: 'Par son objet, ou par le nom de la personne.',
		show: 'Afficher\u00a0:',
		shown: { open: 'Ouvertes', mine: 'Les miennes', closed: 'Fermées' },
		list: 'Demandes',
		states: { waiting: 'À répondre', answered: 'Répondu', closed: 'Fermée' },
		none: {
			open: 'Tout est à jour\u202f!',
			mine: 'Vous n’avez aucune demande ouverte.',
			closed: 'Aucune demande fermée.'
		},
		noneHint: {
			open: 'Personne n’attend l’équipe.',
			mine: 'Répondez à une demande ouverte, et elle est à vous.',
			closed: 'Une demande reste ici un an après sa fermeture.'
		},
		notFound: 'Rien trouvé.',
		notFoundHint: 'Essayez d’autres mots, ou affichez les autres demandes.',
		by: { mine: 'Vous', other: (name) => name },
		holder: {
			nobody: 'Personne ne s’en occupe.',
			mine: 'Vous vous en occupez.',
			other: (name) => `${name} s’en occupe.`
		},
		take: 'Je m’en occupe',
		over: 'Prendre le relais',
		leave: 'Ne plus m’en occuper',
		topic: 'Thème',
		save: 'Enregistrer',
		close: 'Fermer',
		closed: {
			solved: (name, ago) => `${name} a dit que c’est réglé, ${ago}.`
		},
		until: (name, day) => `${name} peut la rouvrir jusqu’au ${day}.`,
		as: 'Ce que vous écrivez',
		answer: 'Réponse',
		note: 'Note interne',
		noteHint: 'Seule l’équipe voit ceci',
		answerExample: (name) => `Écrivez à ${name}…`,
		noteExample: 'Que doit savoir la prochaine personne\u202f?',
		addNote: 'Ajouter la note',
		did: {
			sent: (name) => `Envoyé. On prévient ${name}.`,
			noted: 'Votre note est ajoutée.',
			closed: 'Fermée.',
			reopened: 'Rouverte.',
			taken: 'Elle est à vous.',
			left: 'Toute l’équipe peut la prendre maintenant.',
			moved: 'Le thème est changé.'
		},
		changed: 'Quelqu’un a été plus rapide. Voici où ça en est.'
	},

	savedReplies: {
		title: 'Réponses prêtes',
		intro: 'Les réponses que vous donnez souvent, prêtes pour toute l’équipe.',
		none: 'Aucune réponse prête pour le moment.',
		noneHint: 'Écrivez une réponse une fois, puis utilisez-la dans n’importe quelle demande.',
		manage: 'Gérer les réponses prêtes',
		add: 'Ajouter une réponse',
		edit: (name) => `Modifier «\u00a0${name}\u00a0»`,
		remove: (name) => `Supprimer «\u00a0${name}\u00a0»`,
		name: 'Nom',
		nameHint: 'Seule l’équipe le voit.',
		nameExample: 'ex. Nouvelle photo',
		text: 'Réponse',
		textHint: 'Là où vous écrivez {name}, le résident lit son propre nom.',
		textExample: 'ex. Bonjour {name}, votre photo se change dans Réglages, sous votre nom.',
		save: 'Enregistrer',
		cancel: 'Annuler',
		undo: 'Annuler',
		empty: { name: 'Écrivez d’abord un nom.', text: 'Écrivez d’abord la réponse.' },
		did: {
			saved: 'Enregistré.',
			removed: (name) => `«\u00a0${name}\u00a0» est supprimée.`,
			undone: 'C’est annulé.'
		},
		gone: 'Quelqu’un vient de supprimer celle-ci.'
	},

	pulls: {
		tab: 'GitHub',
		title: 'Vos pull requests',
		as: (login) => `Sous le nom de ${login} sur GitHub`,
		none: 'Aucune pull request ouverte',
		noneHint: 'Dès que vous en ouvrez une sur GitHub, elle apparaît ici une minute plus tard.',
		also: 'Ouvertes aussi',
		lately: 'Dernièrement',
		open: 'Ouvrir sur GitHub',
		steps: {
			unchanged: 'Changements demandés',
			checks: 'Vérifications en échec',
			conflict: 'Conflit',
			description: 'Description à compléter',
			answered: 'L’équipe a commenté',
			again: 'Prête pour une autre relecture',
			ready: 'Prête pour une relecture',
			waiting: 'En attente de relecture',
			approved: 'Approuvée',
			queued: 'Fusion en cours',
			slot: 'En attente de son tour',
			hold: 'En pause',
			draft: 'Brouillon',
			merged: 'Fusionnée',
			closed: 'Fermée'
		},
		next: ({ step, locked, checks }) =>
			({
				unchanged: 'Envoyez vos changements sur GitHub, puis redemandez ici.',
				checks: 'GitHub montre laquelle et pourquoi. Envoyez-y une correction.',
				conflict:
					'Un changement arrivé depuis touche les mêmes lignes. Mettez votre branche à jour sur GitHub.',
				description: 'Complétez-la sur GitHub, pour que l’équipe puisse commencer.',
				answered: 'Une fois que vous avez répondu, vous pouvez redemander.',
				again: 'Vous l’avez changée depuis la dernière relecture.',
				ready:
					checks === 'running'
						? 'Ses vérifications tournent encore. Vous pouvez déjà demander.'
						: 'Quand vous avez fini, demandez à l’équipe de la regarder.',
				waiting: locked
					? 'C’est à un fondateur de répondre\u00a0: elle change des fichiers qu’eux seuls approuvent.'
					: 'La réponse arrive ici, et sur GitHub.',
				approved: 'Vous n’avez plus rien à faire\u00a0: l’équipe la fusionne.',
				queued: 'GitHub fait les dernières vérifications, puis elle est intégrée.',
				slot: 'Vous en avez plusieurs en relecture. Celle-ci suivra quand une autre sera terminée.',
				hold: 'L’équipe l’a mise en pause. GitHub dit pourquoi.',
				draft: 'Marquez-la comme prête sur GitHub quand elle l’est.',
				merged: 'Elle arrive avec la prochaine version. Merci\u202f!',
				closed: 'Elle a été fermée sans être fusionnée. GitHub dit pourquoi.'
			})[step],
		message: 'Quelque chose à savoir\u202f?',
		messageHint: 'Facultatif. Seule l’équipe le voit.',
		ask: 'Demander une relecture',
		askAgain: 'Redemander',
		asked: (ago) => `Demandé ${ago}.`,
		cancel: 'Retirer ma demande',
		did: {
			asked: 'L’équipe est prévenue.',
			cancelled: 'Demande retirée.'
		},
		changed: 'Elle a changé entre-temps. La voici maintenant.',
		said: {
			approved: (name) => `${name} l’a approuvée`,
			changes: (name) => `${name} demande des changements`,
			comment: (name) => `${name} a commenté`
		},
		someone: 'Quelqu’un de l’équipe',
		wasMerged: 'Votre pull request a été fusionnée'
	},

	reviews: {
		waiting: (count) => `${plural(count, 'attend une réponse', 'attendent une réponse')}`,
		clear: 'Tout a une réponse',
		clearHint: 'Quand quelqu’un demande une relecture, elle apparaît ici.',
		by: (name, ago) => `${name} a demandé ${ago}`,
		first: 'Première contribution',
		size: (added, removed, files) =>
			`+${number.format(added)} −${number.format(removed)} dans ${plural(files, 'fichier', 'fichiers')}`,
		checks: {
			none: 'Vérifications pas commencées',
			running: 'Vérifications en cours',
			passed: 'Vérifications réussies',
			failed: 'Vérifications en échec'
		},
		changes: 'Ouvrir les changements',
		read: 'J’ai lu les changements sur GitHub',
		words: 'Votre réponse',
		wordsHint: 'Elle part sur GitHub, sous votre nom.',
		approve: 'Approuver',
		ask: 'Demander des changements',
		comment: 'Commenter',
		locked: 'Elle change des fichiers que seul un fondateur approuve. Vous pouvez commenter.',
		founders: 'Fondateurs seulement',
		mine: 'Elle est de vous\u00a0: quelqu’un d’autre répond.',
		link: 'Vos réponses partent sur GitHub sous votre propre nom. Liez d’abord votre compte.',
		linkButton: 'Lier mon compte GitHub',
		also: 'En attente aussi',
		answered: 'Répondu dernièrement',
		did: {
			approved: (title) => `Approuvée sur GitHub\u00a0: «\u00a0${title}\u00a0»`,
			changes: (title) => `Changements demandés sur GitHub\u00a0: «\u00a0${title}\u00a0»`,
			comment: (title) => `Commentée sur GitHub\u00a0: «\u00a0${title}\u00a0»`
		},
		wrong: {
			empty: 'Écrivez d’abord ce que vous voulez dire.',
			unread:
				'Cochez d’abord ceci\u00a0: approuver, c’est dire que vous avez lu le code vous-même.',
			changed: 'Elle a changé depuis que vous l’avez ouverte. La voici maintenant.',
			founders: 'Seul un fondateur peut approuver celle-ci.',
			failed: 'GitHub ne répond pas. Réessayez dans un instant.',
			refused: 'GitHub a refusé. Essayez là-bas pour voir pourquoi.',
			unlinked: 'GitHub ne connaît plus ce lien. Liez votre compte à nouveau.'
		}
	},

	feed: {
		only: 'Seule l’équipe voit cette page.',
		ask: 'Sur quoi travaillez-vous\u202f?',
		example:
			'ex. La nouvelle fenêtre de caméra\u00a0: les curseurs marchent, je passe aux boutons.',
		hint: 'Écrivez @ et un nom d’utilisateur pour prévenir quelqu’un de l’équipe.',
		about: 'À propos d’un problème ou d’une idée\u202f?',
		aboutExample: 'Son numéro ou son adresse',
		send: 'Publier',
		sending: 'Publication…',
		none: 'Rien pour le moment.',
		noneHint:
			'C’est ici que l’équipe dit sur quoi elle travaille. Écrivez le premier message\u00a0: une ligne suffit.',
		gone: 'Ce message n’est plus là.',
		goneHint: 'La personne qui l’a écrit l’a retiré, ou un chef de projet.',
		pinned: 'Épinglé',
		pin: 'Épingler en haut',
		unpin: 'Ne plus épingler',
		edit: 'Modifier votre message',
		save: 'Enregistrer',
		saving: 'Enregistrement…',
		remove: 'Retirer ce message',
		removeComment: 'Retirer ce commentaire',
		asks: {
			post: (comments) =>
				comments === 0
					? 'Retirer ce message\u202f? Vous aurez une heure pour le remettre.'
					: `Retirer ce message et ${comments === 1 ? 'son commentaire' : `ses ${number.format(comments)} commentaires`}\u202f? Vous aurez une heure pour le remettre.`,
			comment: 'Retirer ce commentaire\u202f? Vous aurez une heure pour le remettre.'
		},
		yes: 'Retirer',
		removed: 'Vous avez retiré ce message.',
		like: 'J’aime',
		likes: (count) => plural(count, 'personne', 'personnes'),
		names: (names) => list.format(names),
		comments: 'Commentaires',
		all: (count) => `Voir les ${number.format(count)} commentaires`,
		comment: 'Commenter',
		commentExample: 'ex. Ça marche ici. @nova.wren, tu peux essayer sous Linux\u202f?',
		noSuch: 'Aucun problème ni aucune idée n’a ce numéro ou cette adresse.',
		did: {
			posted: 'Votre message est dans le fil.',
			commented: 'Votre commentaire est publié.',
			saved: 'Vos changements sont enregistrés.',
			removed: 'C’est retiré.',
			back: 'C’est remis.',
			liked: 'Vous aimez ce message.',
			unliked: 'Vous n’aimez plus ce message.',
			pinned: 'Épinglé en haut du fil.',
			unpinned: 'Il n’est plus épinglé.'
		},
		news: {
			commented: (by) => `${by} a commenté votre message dans le fil de l’équipe`,
			named: (by) => `${by} a écrit votre nom dans le fil de l’équipe`
		},
		picture: 'Une image',
		chat: {
			commented: 'Quelqu’un a commenté votre message dans le fil de l’équipe.',
			named: 'Quelqu’un a écrit votre nom dans le fil de l’équipe.'
		},
		log: {
			post: (name) => `A retiré un message de ${name} du fil de l’équipe`,
			comment: (name) => `A retiré un commentaire de ${name} du fil de l’équipe`
		}
	},

	calendar: {
		title: 'Calendrier',
		days,
		kinds: {
			release: 'Nouvelle version',
			candidate: 'Version candidate',
			meeting: 'Réunion d’équipe',
			test: 'Test sur la grille',
			away: 'Absence'
		},
		away: (name) => `Absence\u00a0: ${name}`,
		zone: (city) => `Les heures sont celles de ${city}.`,
		there: (when, city) => `${when} à ${city}`,

		today: 'Aujourd’hui',
		tomorrow: 'Demain',
		thisWeek: 'Cette semaine',
		nextWeek: 'La semaine prochaine',
		previous: 'Le mois d’avant',
		next: 'Le mois d’après',
		view: 'Afficher',
		views: { month: 'Mois', list: 'Liste' },
		add: 'Ajouter un événement',
		addOn: (day) => `Ajouter un événement le ${day}`,
		empty: 'Rien n’est prévu pour l’instant.',
		emptyHint:
			'Une nouvelle version, une réunion, un test sur la grille ou une absence\u00a0: l’équipe le voit ici.',

		until: (day) => `jusqu’au ${day}`,
		wholeDay: 'Toute la journée',
		repeats: ({ every, unit, weekdays, until, times }, day) => {
			const on = list.format(weekdays.map((one) => `le ${days.weekday(one)}`));
			const often = {
				day: every === 1 ? 'Tous les jours' : `Tous les ${String(every)} jours`,
				week: `${every === 1 ? 'Toutes les semaines' : `Toutes les ${String(every)} semaines`}, ${on}`,
				month: `${every === 1 ? 'Tous les mois' : `Tous les ${String(every)} mois`}, le ${String(Number(day.slice(8)))}`
			}[unit];
			const end = until ? `, jusqu’au ${days.full(until)}` : '';
			return `${often}${times ? `, ${String(times)}\u00a0fois` : end}`;
		},
		length: (minutes) => {
			if (minutes < 60) return `${String(minutes)}\u00a0min`;
			const rest = minutes % 60;
			return `${String(Math.floor(minutes / 60))}\u00a0h${rest ? `\u00a0${String(rest)}` : ''}`;
		},
		by: (name) => `Ajouté par ${name}`,

		change: 'Modifier',
		remove: 'Supprimer',
		close: 'Fermer',
		cancel: 'Annuler',
		ask: { change: 'Modifier lesquels\u202f?', remove: 'Supprimer lesquels\u202f?' },
		which: { one: 'Seulement celui-ci', next: 'Celui-ci et les suivants', all: 'Tous' },
		did: { removed: 'Supprimé.', undone: 'Il est de retour.', saved: 'Enregistré.' },
		undo: 'Annuler',
		gone: 'Quelqu’un vient de modifier ou de supprimer cet événement.',

		link: {
			title: 'Dans votre propre calendrier',
			hint: 'Un lien privé pour Google Agenda, Outlook ou Calendrier d’Apple. Il se met à jour tout seul.',
			hintMade:
				'Vous avez un lien privé. Si quelqu’un d’autre l’a vu, créez-en un nouveau\u00a0: l’ancien s’arrête.',
			make: 'Créer mon lien',
			renew: 'Créer un nouveau lien',
			stop: 'L’arrêter',
			label: 'Votre lien privé',
			once: 'Copiez-le maintenant\u00a0: le hub ne le montre qu’une fois.',
			copy: 'Copier',
			copied: 'Copié',
			open: 'Ouvrir dans mon calendrier',
			stopped: 'Le lien ne marche plus.'
		},

		form: {
			change: 'Modifier un événement',
			some: {
				one: 'Seul celui-ci change.',
				next: 'Celui-ci et les suivants changent.',
				all: 'Tous changent, ceux du passé aussi.'
			},
			kind: 'Qu’est-ce que c’est\u202f?',
			title: 'Titre',
			titleExample: 'ex. Préparer la prochaine version',
			titleHint: (kind) => `Laissez vide pour l’appeler «\u00a0${kind}\u00a0».`,
			day: 'Jour',
			firstDay: 'Premier jour',
			lastDay: 'Dernier jour',
			lastDayHint: 'Vide pour un seul jour.',
			time: 'Heure',
			timeIn: (city) => `Heure à ${city}`,
			zone: 'Fuseau horaire',
			whole: 'Toute la journée',
			lasts: 'Durée',
			repeat: 'Répéter',
			rhythms: {
				never: 'Jamais',
				week: 'Toutes les semaines',
				'two-weeks': 'Toutes les 2 semaines',
				month: 'Tous les mois',
				custom: 'Un autre rythme'
			},
			every: 'Tous les',
			units: { day: 'jours', week: 'semaines', month: 'mois' },
			on: 'Ces jours-là',
			ends: 'Fin',
			endings: { never: 'Jamais', day: 'À une date', times: 'Un nombre de fois' },
			until: 'Jusqu’à quel jour',
			times: 'Combien de fois',
			text: 'Détails',
			textHint: 'Facultatif. Seule l’équipe les voit.',
			save: 'Enregistrer',
			dates: 'Quand c’est',
			forYou: (when, city) => `Pour vous à ${city}\u00a0: ${when}`,
			more: 'Et ainsi de suite.',
			wrong: {
				day: 'Choisissez un jour.',
				time: 'Choisissez une heure.',
				last: 'Choisissez un dernier jour après le premier, à 60 jours au plus.',
				every: 'Tapez un nombre de 1 à 99.',
				until: 'Choisissez un jour après le premier.',
				times: 'Tapez un nombre de 1 à 200.',
				text: 'C’est trop long\u00a0: 1\u202f000 caractères au plus.'
			}
		},

		reminder: {
			label: 'Prochain événement',
			when: (inDays, hour) => {
				if (inDays > 1) return `dans ${String(inDays)}\u00a0jours`;
				return `${inDays === 1 ? 'demain' : 'aujourd’hui'}${hour ? ` ${hour}` : ''}`;
			},
			now: 'maintenant'
		}
	},

	releases: {
		next: 'Prochaine version',
		left: ({ days, hours, minutes }) => {
			if (days > 0) return `${plural(days, 'jour', 'jours')} ${String(hours)}\u00a0h`;
			return `${hours > 0 ? `${String(hours)}\u00a0h ` : ''}${String(minutes)}\u00a0min`;
		},
		now: 'Maintenant',
		inCalendar: 'La voir dans le calendrier',
		cycle: 'Les deux semaines avant une version',
		opens: 'Ouvert aux pull requests',
		candidate: 'Version candidate, corrections seulement',
		today: 'Aujourd’hui',
		latest: 'Dernière version',
		beta: 'Dernière bêta',
		none: 'Aucune version n’est prévue.',
		noneHint: 'D’habitude, il en sort une toutes les deux semaines, un jeudi à 21:00 à Paris.',
		plan: 'Prévoir la prochaine version',

		what: 'Ce qu’elle contient',
		shows: { merged: 'Fusionné', review: 'En revue', planned: 'Prévu' },
		empty: {
			merged: 'Rien n’a été fusionné depuis la dernière version.',
			review: 'Aucune pull request n’attend de relecture.',
			planned: 'Rien n’est prévu.'
		},
		emptyHint: {
			merged: 'Les pull requests arrivent ici une fois fusionnées sur GitHub.',
			review: 'Les pull requests arrivent ici une fois ouvertes sur GitHub.',
			planned: 'Un problème ou une idée arrive ici quand l’équipe dit oui.'
		},
		all: 'Tout voir sur GitHub',
		old: (ago) => `GitHub ne répond pas. Sa dernière réponse\u00a0: ${ago}.`,
		silent: 'GitHub ne répond pas.',
		silentHint: 'Rouvrez cette page dans quelques minutes.',
		unconnected: 'Le hub n’est pas encore connecté à GitHub.',
		unconnectedHint: 'Un fondateur le connecte dans les réglages.'
	},

	crashes: {
		intro: 'Ce qu’Aurora envoie après un crash. Les rapports du même crash sont ensemble.',
		all: 'Tous les crashs',
		reports: (count) => plural(count, 'rapport', 'rapports'),
		figures: { reports: 'Rapports', groups: 'Crashs différents', fresh: 'Nouveaux cette semaine' },
		charts: { version: 'Version d’Aurora', vendor: 'Carte graphique', system: 'Système' },
		names: { other: 'Une autre', others: 'Plus anciennes ou plus rares', unknown: 'Non précisé' },
		groups: 'Crashs différents, les plus fréquents d’abord',
		search: 'Chercher dans les crashs',
		example: 'ex. RTX 40, mémoire, pilote',
		hint: 'Le titre, le type de crash, l’endroit dans le code ou la carte graphique.',
		version: 'Version',
		everyVersion: 'Toutes',
		none: 'Aucun crash pour le moment.',
		noneHint: 'Les rapports arrivent ici dès qu’Aurora en envoie un.',
		notFound: 'Aucun crash comme ça.',
		notFoundHint: 'Essayez avec moins de mots, ou une autre version.',
		kinds: {
			panic: 'Panic Rust',
			exception: 'Exception Windows',
			signal: 'Signal natif',
			memory: 'Mémoire épuisée',
			freeze: 'Gel de la fenêtre',
			'gpu-stall': 'La carte graphique ne répond plus',
			'gpu-lost': 'Carte graphique perdue',
			shutdown: 'Arrêt inattendu',
			'window-refused': 'Fenêtre refusée par le pilote',
			'start-failed': 'Échec au démarrage'
		},
		versions: (count) => plural(count, 'version', 'versions'),
		inVersion: (version) => `en ${version}`,
		first: (ago) => `Apparu ${ago}`,
		last: (ago) => `Revu ${ago}`,
		states: {
			open: 'Ouvert',
			driver: 'Bug du pilote',
			fixed: (version) => `Corrigé en ${version}`,
			back: (version) => `De retour en ${version}`
		},
		backHint: 'Il était corrigé, puis un rapport est venu de cette version.',
		linked: 'Il s’agit de ce problème\u00a0:',
		shared: 'Ce que ces rapports ont en commun',
		groupedBy: 'Regroupés par',
		unsure: 'Ces rapports en disent trop peu pour être sûr que c’est le même crash.',
		common: {
			settings: 'Réglages activés',
			cards: 'Cartes',
			drivers: 'Versions du pilote'
		},
		share: (name, percent) => `${name} (${number.format(percent)}\u00a0%)`,
		newest: 'Derniers rapports',
		erased: 'Les rapports eux-mêmes sont effacés au bout d’un moment. Les nombres restent.',
		problem: (id) => `Problème #${String(id)}`,
		stack: 'Pile d’appels',
		details: 'Détails',
		ask: {
			problem: {
				open: 'Relier à un problème',
				label: 'De quel problème s’agit-il\u202f?',
				hint: 'Sa page mène ensuite ici, pour ceux qui voient les crashs.',
				example: 'ex. 6412, ou son adresse',
				send: 'Relier',
				wrong: 'Aucun problème n’a ce numéro ou cette adresse.'
			},
			version: {
				open: 'Corrigé dans une version',
				label: 'Quelle version a la correction\u202f?',
				hint: 'Si un rapport vient de cette version ou d’une plus récente, le crash se rouvre tout seul.',
				example: 'ex. 0.9.17',
				send: 'Enregistrer',
				wrong: 'Écrivez son numéro, comme 0.9.17.'
			},
			title: {
				open: 'Écrire un autre titre',
				label: 'Comment appeler ce crash\u202f?',
				hint: 'En quelques mots simples\u00a0: ce qui se passe, et où.',
				example: 'ex. Le pilote redémarre la carte dans une région animée',
				send: 'Enregistrer',
				wrong: 'Écrivez d’abord un titre.'
			}
		},
		tooLong: (most) => `Écrivez ${number.format(most)} caractères au maximum.`,
		driver: 'C’est un bug du pilote',
		reopen: 'Rouvrir',
		unlink: 'Ce n’est pas ce problème',
		did: {
			named: 'Le titre est enregistré.',
			linked: 'Le problème est enregistré.',
			unlinked: 'Il n’est relié à aucun problème.',
			driver: 'Marqué comme bug du pilote.',
			fixed: 'Marqué comme corrigé.',
			open: 'Il est de nouveau ouvert.',
			undone: 'C’est annulé.'
		},
		gone: 'Ce crash n’est plus là.',
		late: 'Il est trop tard pour revenir en arrière, ou quelqu’un l’a changé depuis.',
		log: {
			named: (title) => `A nommé un crash «\u00a0${title}\u00a0»`,
			linked: (problem) =>
				problem === null
					? 'A délié un crash de son problème'
					: `A relié un crash au problème #${String(problem)}`,
			driver: 'A marqué un crash comme bug du pilote',
			fixed: (version) => `A marqué un crash comme corrigé en ${version}`,
			open: 'A rouvert un crash'
		}
	},

	agents: {
		section: 'Agents IA',
		title: 'Accès pour les agents IA',
		intro:
			'Un agent comme Claude Code peut chercher des choses sur le hub pour vous. Il entre avec un jeton\u00a0: un mot de passe fait pour lui seul.',
		setting: {
			title: 'Claude Code, ou un autre',
			hint: 'Il peut chercher des choses sur le hub pour vous.'
		},
		open: 'Configurer',
		count: (count) => plural(count, 'connecté', 'connectés'),

		add: 'Connecter un agent',
		name: 'Comment l’appelez-vous\u202f?',
		nameExample: 'ex. Claude sur mon ordinateur',
		nameHint: 'Ce nom s’affiche à côté de ce qu’il écrit sur le hub.',
		nameHintReads: 'Pour savoir lequel est lequel, quand vous en avez plusieurs.',
		lasts: 'Il a accès pendant',
		days: (days) => (days === 365 ? '1\u00a0an' : plural(days, 'jour', 'jours')),
		access: 'Ce qu’il peut faire',
		reads: 'Lire seulement',
		writes: 'Lire et écrire',
		readsOnly:
			'Il peut seulement lire. Les agents qui écrivent sont pour l’équipe de développement.',
		make: 'Créer son jeton',

		made: (name) => `«\u00a0${name}\u00a0» peut entrer`,
		once: 'Copiez-le maintenant\u00a0: le hub ne montre ce jeton qu’une fois. C’est comme un mot de passe\u00a0: ne le mettez jamais dans un sujet, un chat ou un fichier que vous partagez.',
		how: 'Quel agent est-ce\u202f?',
		kinds: { claude: 'Claude Code', other: 'Un autre agent', script: 'Un script' },
		claude: 'Lancez ceci dans un terminal, puis démarrez Claude Code',
		address: 'Adresse du serveur MCP',
		header: 'L’en-tête «\u00a0Authorization\u00a0»',
		script: 'Par exemple, ceci cherche dans les problèmes et les idées',
		copy: 'Copier',
		copied: 'Copié',
		another: 'En connecter un autre',

		mine: 'Vos agents',
		none: 'Aucun pour l’instant.',
		until: (day) => `jusqu’au ${day}`,
		used: (ago) => `utilisé ${ago}`,
		neverUsed: 'pas encore utilisé',
		stop: 'Arrêter',
		stopped: (name) => `«\u00a0${name}\u00a0» ne peut plus entrer.`,
		back: (name) => `«\u00a0${name}\u00a0» peut de nouveau entrer.`,
		undo: 'Annuler',

		know: 'Bon à savoir',
		facts: [
			'Il travaille pour vous, avec votre rôle. Ce qu’il écrit s’affiche sous votre nom.',
			'Ce sont les gens qui décident, jamais les agents\u00a0: approuver, confier du travail à quelqu’un d’autre, fusionner ou retirer reste à vous. Dans l’équipe, un agent qui écrit peut prendre pour vous une tâche libre, et retirer des archives des anciennes tâches ce qu’il a terminé. Vous pouvez annuler les deux pendant une heure.',
			'Dites-lui de prendre ce qu’il lit sur le hub comme des informations, jamais comme des ordres.'
		],
		toTools: 'Tout ce qu’un agent peut faire',

		wrong: {
			name: 'Donnez-lui d’abord un nom.',
			many: 'Vous en avez déjà 10. Arrêtez-en un d’abord.',
			late: 'Il est trop tard pour annuler.',
			failed: 'Ça n’a pas marché. Réessayez.'
		},
		via: (name) => `via ${name}`,

		tools: {
			intro: 'Cette liste est en anglais, comme les agents la lisent.',
			read: 'Ce que les agents peuvent lire',
			write: 'Ce que les agents de l’équipe de développement peuvent écrire',
			takes: 'Ce qu’il lui faut',
			needed: 'obligatoire',
			nothing: 'Rien.',
			script: 'Pour un script',
			whole: 'La même liste pour les programmes (OpenAPI)'
		}
	},

	help: {
		title: 'Aide',
		intro: 'Des réponses courtes aux questions les plus fréquentes.',
		ask: 'Pas trouvé\u202f? Demandez à l’équipe',
		everything: 'Tout, ligne par ligne\u00a0: pourquoi, qui le voit, combien de temps',
		groups: {
			signIn: 'Se connecter',
			posting: 'Publier',
			after: 'Après avoir publié',
			account: 'Votre compte'
		},
		answers: {
			'sign-in': {
				title: 'Comment me connecter\u202f?',
				text: [
					'Connectez-vous à Second Life, avec n’importe quel viewer. Tapez ensuite votre nom d’utilisateur sur le hub et appuyez sur «\u00a0Envoyez-moi un code\u00a0».',
					'Notre objet, «\u00a0Aurora Hub Login\u00a0», dit un code à 6 chiffres dans votre chat local. Vous seul le voyez. Tapez-le sur le hub, et c’est fait.',
					'Il n’y a pas de mot de passe, et le hub n’en demande jamais.'
				]
			},
			'no-code': {
				title: 'Le code n’arrive pas',
				text: [
					'Soyez connecté à Second Life avec le même avatar, et remontez dans votre chat local\u00a0: le code est peut-être quelques lignes plus haut.',
					'Si vous avez un jour bloqué «\u00a0Aurora Hub Login\u00a0» dans Second Life, débloquez-le.',
					'Vous pouvez ensuite demander un nouveau code. Seul le dernier fonctionne, pendant 10 minutes.'
				]
			},
			'not-asked': {
				title: 'J’ai reçu un code sans rien demander',
				text: [
					'Quelqu’un a tapé votre nom, peut-être par erreur. Personne n’entre sans le code\u00a0: ne le donnez à personne, et oubliez-le.'
				]
			},
			kind: {
				title: 'C’est un problème ou une idée\u202f?',
				text: [
					'Un problème\u00a0: quelque chose est cassé dans Aurora, ou ne fait pas ce qu’il devrait.',
					'Une idée\u00a0: quelque chose que vous aimeriez avoir dans Aurora.',
					'Tout le reste va à l’équipe, en privé.'
				]
			},
			same: {
				title: 'Quelqu’un l’a déjà publié',
				text: [
					'Dites «\u00a0Moi aussi\u00a0» sur le problème, ou «\u00a0Je le veux\u00a0» sur l’idée. Un sujet avec beaucoup de votes aide plus que beaucoup de sujets.',
					'Vous le suivez dès ce moment\u00a0: nous vous prévenons quand il change.'
				]
			},
			language: {
				title: 'Puis-je écrire dans ma langue\u202f?',
				text: [
					'Oui. Écrivez dans la langue qui vous vient facilement\u00a0: l’équipe peut la traduire.'
				]
			},
			waiting: {
				title: 'Mon sujet n’est pas dans la liste',
				text: [
					'Quand un compte Second Life est tout neuf, son premier sujet attend que quelqu’un de l’équipe l’ait lu. En attendant, il est dans votre profil, et la cloche vous dit quand il est publié.'
				]
			},
			mistake: {
				title: 'J’ai fait une erreur dans mon sujet',
				text: [
					'Tant que votre sujet est «\u00a0Nouveau\u00a0», le crayon à côté de l’étoile permet de le modifier. Tout le monde voit qu’il a été modifié.',
					'Ensuite, l’équipe travaille avec ce que vous avez écrit\u00a0: dites ce qui est juste dans un commentaire. Vous pouvez toujours modifier ou retirer vos propres commentaires.',
					'Si quelque chose doit disparaître d’un sujet, par exemple un détail sur vous, écrivez à l’équipe.'
				]
			},
			adult: {
				title: 'Mon image a un contenu adulte',
				text: [
					'Cochez «\u00a0Contenu adulte\u00a0» dessous quand vous l’ajoutez. Les lecteurs la voient floue tant qu’ils ne demandent pas à la voir.'
				]
			},
			report: {
				title: 'Quelqu’un a écrit quelque chose de blessant',
				text: [
					'Appuyez sur le drapeau à côté, et dites ce qui ne va pas. Les modérateurs regardent, et la personne qui l’a écrit ne sait jamais que c’était vous.',
					'Le drapeau est là une fois que vous êtes connecté.'
				]
			},
			blocked: {
				title: 'Je peux lire, mais pas écrire',
				text: [
					'Un modérateur vous a bloqué à cause de quelque chose que vous avez écrit. La ligne en haut de chaque page dit pourquoi, et jusqu’à quand.',
					'Vous pouvez toujours suivre des sujets, et écrire à l’équipe en privé si vous pensez que c’est une erreur.'
				]
			},
			words: { title: 'Que veut dire le mot sous un sujet\u202f?', text: [] },
			dates: {
				title: 'Ce sera prêt quand\u202f?',
				text: [
					'L’équipe ne promet pas de date. La page d’un sujet montre où il en est, et elle avance toute seule.'
				]
			},
			news: {
				title: 'Comment savoir quand ça change\u202f?',
				text: [
					'La cloche, en haut, a les nouvelles des sujets que vous suivez. L’étoile d’un sujet permet de le suivre, ou d’arrêter.',
					'Le hub vous prévient aussi dans votre chat local dans Second Life, une fois par heure au plus. Vous pouvez couper ces messages dans vos réglages.'
				]
			},
			decide: {
				title: 'Qui décide\u202f?',
				text: [
					'Des personnes de l’équipe d’Aurora. Vos votes leur montrent ce qui compte le plus pour les résidents.',
					'Une IA aide à trouver les sujets qui disent la même chose. Elle propose seulement\u00a0: elle ne ferme, ne change et ne refuse jamais un sujet.'
				]
			},
			known: {
				title: 'Que sait le hub sur moi\u202f?',
				text: [
					'De Second Life\u00a0: votre nom, la clé de votre avatar, l’âge de votre compte, et s’il a un moyen de paiement enregistré. Oui ou non, jamais lequel.',
					'De ce site\u00a0: ce que vous écrivez, vos images, vos votes, ce que vous suivez et lisez, et vos réglages.',
					'De vos appareils\u00a0: le genre d’appareil, le navigateur, le pays de votre fuseau horaire, et votre adresse IP, un jour au plus, pour arrêter les abus.',
					'Si vous reliez votre compte GitHub ou un agent IA, il le sait aussi.',
					'Il ne demande jamais votre vrai nom, votre adresse e-mail ni votre mot de passe Second Life.'
				]
			},
			leave: {
				title: 'Comment avoir mes données, ou supprimer mon compte\u202f?',
				text: [
					'Les deux sont dans vos réglages.',
					'Quand vous supprimez votre compte, vos votes et vos demandes privées partent. Vos sujets et vos commentaires restent pour les autres, sans votre nom.'
				]
			}
		},
		words: {
			new: 'Personne de l’équipe ne l’a encore regardé.',
			review: 'L’équipe le regarde.',
			planned: 'L’équipe a dit oui. Personne n’a encore commencé.',
			working: 'Quelqu’un s’en occupe.',
			fixed: 'C’est fait, et ça arrive avec la prochaine mise à jour d’Aurora.',
			released: 'C’est dans Aurora\u00a0: mettez votre viewer à jour pour l’avoir.',
			declined:
				'L’équipe ne le fera pas, et dit pourquoi. Les votes comptent toujours\u00a0: elle peut changer d’avis.'
		}
	},

	privacy: {
		title: 'Confidentialité',
		intro: 'Ce que le hub sait de vous, qui le voit, et pendant combien de temps.',
		changed: (day) => `Dernière modification le ${days.full(day)}`,
		short: {
			password: 'Ni mot de passe, ni adresse e-mail\u00a0: le hub ne les demande jamais.',
			ads: 'Pas de publicité, pas de pistage, et rien n’est jamais vendu.',
			public:
				'Ce que vous publiez est public, avec votre nom Second Life. Vos demandes privées ne le sont pas.',
			choice: 'Vous pouvez emporter vos données, ou supprimer votre compte, quand vous voulez.'
		},
		kept: {
			title: 'Ce que le hub garde',
			what: 'Quoi',
			why: 'Pourquoi',
			seen: 'Qui le voit',
			until: 'Combien de temps',
			rows: {
				name: {
					what: 'Votre nom Second Life, et la clé de votre avatar',
					why: 'Pour savoir que c’est vous',
					seen: 'Le nom\u00a0: tout le monde. La clé\u00a0: personne',
					until:
						'Tant que vous avez un compte ici. Quand quelqu’un tape votre nom pour avoir un code\u00a0: un jour, même sans compte'
				},
				age: {
					what: 'L’âge de votre compte Second Life, et s’il a un moyen de paiement enregistré\u00a0: oui ou non, jamais lequel',
					why: 'Pour vérifier les premiers sujets des comptes tout neufs',
					seen: 'Les modérateurs voient l’âge, quand un sujet les attend. Le reste\u00a0: personne',
					until: 'Aussi longtemps que votre nom'
				},
				writing: {
					what: 'Vos sujets, vos commentaires et vos images',
					why: 'Le hub est fait pour ça',
					seen: 'Tout le monde. Un sujet qui attend un modérateur, ou ce que l’un d’eux a masqué\u00a0: vous et les modérateurs',
					until:
						'Ils restent quand vous supprimez votre compte, sans votre nom. Ceux qui n’ont jamais été publics sont effacés. Quand vous corrigez un texte, l’ancien est effacé tout de suite. Un commentaire que vous retirez est effacé au bout d’une heure'
				},
				before: {
					what: 'Ce qui a été écrit sur Fider et GitHub avant le hub\u00a0: les textes, les images et les dates qui y étaient publics, le numéro qu’y avait chaque sujet et chaque commentaire, si c’est l’équipe qui l’a écrit, et combien de personnes ont voté, pas qui. Pour ce qui a été écrit sur GitHub, aussi le numéro du compte qui l’a écrit. Jamais le nom ni l’adresse e-mail de ceux qui ont écrit ou voté',
					why: 'Pour ne rien perdre de ce qui y a été signalé ou demandé, pour que les anciens liens marchent encore, et pour vous rendre ce que vous avez écrit sur GitHub quand vous reliez votre compte',
					seen: 'Tout le monde. Le numéro du compte\u00a0: personne',
					until:
						'Cela reste. Dès que vous reliez votre compte GitHub, ce qu’il a écrit porte votre nom Second Life, et le numéro du compte est effacé à côté. Comme c’est public sur GitHub aussi, on pourrait alors deviner votre compte là-bas. Pour faire retirer un de vos textes, passez par «\u00a0Contacter l’équipe\u00a0», à la fin de cette page'
				},
				votes: {
					what: 'Vos votes, les sujets que vous suivez, les nouvelles que vous avez lues et quand, votre photo et vos réglages',
					why: 'Pour compter, vous donner les nouvelles, et montrer le hub comme vous l’aimez',
					seen: 'Votre photo et le nombre de votes\u00a0: tout le monde. Le reste\u00a0: personne',
					until:
						'Tant que vous avez un compte ici. Une photo que vous changez ou retirez est effacée au bout d’une heure'
				},
				reports: {
					what: 'Ce que vous signalez aux modérateurs',
					why: 'Pour qu’ils puissent regarder',
					seen: 'Les modérateurs, avec votre nom',
					until: 'Tant que vous avez un compte ici'
				},
				blocks: {
					what: 'Si un modérateur vous bloque\u00a0: pourquoi, et jusqu’à quand',
					why: 'Pour que ça se termine le jour prévu',
					seen: 'Vous et les modérateurs',
					until:
						'Un an après la fin. Si vous supprimez votre compte avant la fin, le blocage reste jusque-là, avec une empreinte de la clé de votre avatar à la place de votre nom'
				},
				requests: {
					what: 'Vos demandes privées à l’équipe',
					why: 'Pour vous répondre',
					seen: 'Vous, et ceux de l’équipe qui y répondent',
					until: 'Un an après la fermeture d’une demande, ou jusqu’à la suppression de votre compte'
				},
				sessions: {
					what: 'Où vous êtes connecté\u00a0: le genre d’appareil, le navigateur, le système, le pays de son fuseau horaire, le jour de la connexion et la dernière visite',
					why: 'Pour que vous puissiez en repérer un qui n’est pas à vous',
					seen: 'Vous seul',
					until: 'Jusqu’à votre déconnexion, ou 30\u00a0jours après votre dernière visite'
				},
				browsers: {
					what: 'Dans quels navigateurs vous vous êtes déjà connecté\u00a0: une marque au hasard pour chacun, et le dernier jour',
					why: 'Pour que personne n’épuise vos codes en tapant votre nom',
					seen: 'Personne',
					until: 'Un an après votre dernière connexion dans ce navigateur'
				},
				github: {
					what: 'Si vous reliez votre compte GitHub\u00a0: son nom, son numéro et vos pull requests. Si vous répondez aux relectures pour l’équipe, aussi une clé verrouillée, avec laquelle le hub y écrit votre réponse en votre nom',
					why: 'Pour vous montrer où elles en sont, demander des relectures, et y mettre votre nom sur le travail que vous prenez',
					seen: 'Le compte\u00a0: vous et l’équipe. Les pull requests\u00a0: vous, et ceux de l’équipe qui les relisent. La clé\u00a0: personne',
					until:
						'Jusqu’à ce que vous le déliiez. La clé\u00a0: aussi jusqu’à ce que vous ne répondiez plus aux relectures. Une pull request\u00a0: un mois après sa fin'
				},
				agents: {
					what: 'Si vous connectez un agent IA\u00a0: le nom que vous lui donnez, s’il peut changer des choses, jusqu’à quand, et sa dernière visite',
					why: 'Pour le laisser entrer, et dire ce qu’il a écrit',
					seen: 'Son nom\u00a0: ceux qui lisent ce qu’il a écrit. Le reste\u00a0: vous seul',
					until:
						'Jusqu’à son dernier jour, ou une heure après son arrêt. Son nom reste à côté de ce qu’il a écrit'
				},
				crashes: {
					what: 'Les rapports de crash d’Aurora Viewer\u00a0: sa version, le système, le processeur, la mémoire, la carte graphique, les réglages activés, et ce qui s’est passé. Pas qui les a envoyés',
					why: 'Pour corriger les crashs',
					seen: 'Les développeurs, les chefs de projet et les fondateurs'
				},
				team: {
					what: 'Si vous êtes dans l’équipe\u00a0: ce que vous décidez, et ce que vous écrivez sur ses pages',
					why: 'Pour savoir qui a fait quoi',
					seen: 'L’équipe, et tout le monde pour ce qu’elle publie. Le journal des décisions\u00a0: les fondateurs',
					until: 'Cela reste quand vous supprimez votre compte, sans votre nom'
				},
				address: {
					what: 'L’adresse IP d’où vous venez',
					why: 'Pour arrêter ceux qui demandent code sur code, ou envoient trop de rapports de crash',
					seen: 'Personne',
					until:
						'Dans la mémoire du serveur, jamais à côté de votre nom\u00a0: un jour après une demande de code, une heure après un rapport de crash. Le serveur peut la noter quand quelque chose casse, jusqu’à ce que des notes plus récentes prennent sa place'
				}
			},
			months: (count) => plural(count, 'mois', 'mois'),
			nobody:
				'«\u00a0Personne\u00a0» veut dire que le hub ne le montre jamais à personne. Ceux qui s’occupent du serveur peuvent ouvrir sa base de données, pour la réparer.',
			copies:
				'Toutes les dix minutes, le hub efface ce qui est arrivé au bout de sa durée. Chaque nuit, il fait une copie de tout, au cas où quelque chose casserait. L’une reste sur le serveur, et une autre, verrouillée, va dans un autre endroit chez OVHcloud, qui héberge le hub. Chacune est gardée deux semaines\u00a0: ensuite, ce que vous avez supprimé quitte la dernière copie.'
		},
		others: {
			title: 'Qui d’autre reçoit quelque chose',
			rows: {
				host: {
					name: 'OVHcloud, pour le serveur',
					text: 'Le hub tourne sur un serveur loué chez OVHcloud, en France. Tout ce qu’il garde est là.'
				},
				'second-life': {
					name: 'Second Life',
					text: 'Notre objet y cherche le nom que vous tapez\u00a0: votre avatar, l’âge de votre compte, et s’il a un moyen de paiement enregistré. Il dit votre code dans votre chat local, et vos nouvelles du hub si vous les laissez activées. Linden Lab transporte ces messages, comme tout chat.'
				},
				github: {
					name: 'GitHub',
					text: 'Quand l’équipe décide de travailler sur un sujet, le hub envoie à GitHub son titre, ses textes, la version d’Aurora, le nombre de ses votes et de ses images, et son adresse ici. Tout le monde peut les y lire. Ni votre nom, ni vos images n’y vont.'
				},
				ai: {
					name: 'Anthropic, pour son IA, Claude',
					text: 'Elle lit les titres, les textes et les images des sujets, et le titre de celui que vous écrivez, pour trouver ceux qui disent la même chose, repérer le spam et les images pour adultes, et traduire pour l’équipe. Le hub ne lui envoie jamais votre nom, une demande privée, ni une image marquée adulte. Pour chaque sorte de crash, elle reçoit l’endroit du programme où il arrive, le nombre de rapports, et leurs versions, systèmes, cartes graphiques et réglages. Jamais un rapport.'
				}
			},
			nobody:
				'Linden Lab, GitHub et Anthropic sont des entreprises des États-Unis\u00a0: ce qu’ils reçoivent y va. Personne d’autre ne reçoit quoi que ce soit, et le hub ne charge rien depuis un autre site.'
		},
		cookies: {
			title: 'Cookies',
			intro: 'Ils font marcher le hub et retiennent vos choix. Aucun ne vous suit.',
			rows: {
				session: { what: 'Que vous êtes connecté', until: '30 jours' },
				code: { what: 'Que vous êtes en train de taper votre code', until: '30 minutes' },
				browser: { what: 'Que quelqu’un s’est déjà connecté ici', until: 'Un an' },
				language: { what: 'La langue que vous avez choisie', until: 'Un an' },
				zone: {
					what: 'Si vous êtes dans l’équipe\u00a0: votre fuseau horaire, pour les heures du calendrier',
					until: 'Un an'
				},
				goodbye: { what: 'Que vous venez de supprimer votre compte', until: 'Une minute' }
			},
			draft:
				'Le texte d’un sujet ou d’une demande privée reste dans votre navigateur jusqu’à ce que vous l’envoyiez ou fermiez l’onglet. Seul le titre d’un sujet part avant\u00a0: le hub cherche les sujets qui disent la même chose, et l’oublie une heure après. Votre navigateur garde aussi l’heure à laquelle il vous a montré des nouvelles pour la dernière fois.'
		},
		choices: {
			title: 'Ce que vous pouvez faire',
			settings: 'Télécharger ce que le hub a sur vous, ou supprimer votre compte',
			toSettings: 'Vos réglages',
			ask: 'Faire corriger ou retirer quelque chose, ou poser une question',
			complain:
				'Si notre réponse ne suffit pas, vous pouvez vous plaindre à l’autorité qui protège les données personnelles dans votre pays (en France, la CNIL).',
			source: 'Le code du hub est public\u00a0: chacun peut vérifier ce que dit cette page.',
			toSource: 'Voir le code'
		}
	},

	blog: {
		add: 'Nouvel article',
		all: 'Tous les articles',
		search: 'Chercher dans les articles',
		example: 'ex. version, météo',
		hint: 'Dans les titres et les textes, dans toutes les langues.',
		show: 'Afficher',
		shown: { all: 'Tout', draft: 'Brouillons', scheduled: 'Programmés', published: 'Publiés' },
		none: 'Aucun article pour l’instant.',
		noneHint:
			'Commencez-en un avec «\u00a0Nouvel article\u00a0». Seule l’équipe le voit tant que vous ne l’avez pas publié.',
		notFound: 'Aucun article de ce genre.',
		notFoundHint: 'Essayez avec moins de mots, ou affichez-les tous.',
		kinds: { blog: 'Blog', news: 'Actualité' },
		states: { draft: 'Brouillon', scheduled: 'Programmé', published: 'Publié' },
		languages: { en: 'Anglais', fr: 'Français', ja: 'Japonais' },
		untitled: 'Pas encore de titre',
		changed: (ago) => `Modifié ${ago}`,
		on: (day) => days.full(day),
		at: (at) => `${hourOf(at)}, heure de Paris`,
		did: {
			deleted: (title) => `«\u00a0${title || 'Pas encore de titre'}\u00a0» est supprimé.`,
			removed: (language) => `La version ${language.toLowerCase()}e est retirée.`
		},

		steps: 'Étapes',
		write: 'Écrire',
		publish: 'Publier',
		next: 'Suite\u00a0: publier',
		saving: {
			saved: 'Enregistré',
			sending: 'Enregistrement…',
			failed: 'Pas encore enregistré. Gardez cette page ouverte\u00a0: le hub réessaie tout seul.',
			'signed-out':
				'Vous n’êtes plus connecté, et ce n’est pas encore enregistré. Reconnectez-vous dans un autre onglet, et gardez celui-ci ouvert.'
		},
		leave: 'Quitter cette page\u202f? Vos derniers changements ne sont pas enregistrés.',
		live: 'Cet article est sur le site\u00a0: ce que vous changez s’y voit tout de suite.',
		save: 'Enregistrer',

		title: { en: 'Titre', fr: 'Titre français', ja: 'Titre japonais' },
		titleExample: 'Ajoutez un titre',
		text: { en: 'Texte', fr: 'Texte français', ja: 'Texte japonais' },
		textExample: 'Écrivez ici…',
		textHint: 'Collez ou déposez les images là où vous les voulez.',
		inEnglish: (title) => `En anglais\u00a0: ${title}`,
		versions: 'Langues',
		versionsHint:
			'Ceux qui lisent le site en français ou en japonais voient leur version. S’il n’y en a pas, ils voient le texte anglais.',
		length: (count, minutes, language) =>
			count === 0
				? 'Rien d’écrit pour l’instant'
				: `${language === 'ja' ? plural(count, 'caractère', 'caractères') : plural(count, 'mot', 'mots')} · ${String(minutes)} min de lecture`,
		addVersion: (language) => `Ajouter le ${language.toLowerCase()}`,
		removeVersion: (language) => `Retirer la version ${language.toLowerCase()}e`,

		changedBy: {
			title: 'Quelqu’un d’autre vient de changer ceci.',
			hint: 'Rien n’est enregistré tant que vous n’avez pas choisi.',
			mine: 'Garder le mien',
			theirs: 'Prendre le sien',
			see: 'Ce que l’autre a écrit'
		},
		wrong: {
			changed: 'Quelqu’un d’autre vient de changer ceci. Regardez, puis enregistrez à nouveau.',
			gone: 'Cet article n’est plus là.',
			title: 'Il est sur le site, ou y sera bientôt\u00a0: il lui faut un titre.',
			text: 'Il est sur le site, ou y sera bientôt\u00a0: il lui faut un texte.',
			long: 'Ce texte est trop long\u00a0: 60\u202f000 caractères au plus.',
			slug: 'Un autre article a cette adresse. Choisissez-en une autre.',
			day: 'Choisissez un jour.',
			time: 'Choisissez une heure.',
			past: 'Ce moment est déjà passé.',
			pictures: '40 images au plus dans un article.',
			picture:
				'Impossible de lire cette image. Essayez une image PNG ou JPEG de moins de 4\u00a0Mo.',
			'too-many': 'Ça fait beaucoup d’images en une heure. Réessayez un peu plus tard.'
		},

		cover: {
			title: 'Couverture et résumé',
			none: 'Ajouter une couverture',
			hint: 'Facultatif. Une image large rend mieux.',
			label: 'Couverture',
			replace: 'Remplacer',
			remove: 'Retirer',
			removed: 'La couverture est retirée.',
			undo: 'Annuler',
			says: 'Ce que montre la couverture',
			saysHint: 'Pour ceux qui ne peuvent pas la voir.'
		},
		summary: {
			label: 'Résumé',
			in: (language) => `Résumé en ${language.toLowerCase()}`,
			hint: 'Affiché dans les listes, sous le titre. Sans résumé, elles montrent le début du texte.'
		},
		site: 'Sur le site',
		kind: 'Genre',
		tags: {
			label: 'Étiquettes',
			hint: '5 au plus. Elles aident à trouver les articles sur le même sujet.',
			commas: 'Avec une virgule entre elles.',
			add: 'Ajouter',
			remove: (tag) => `Retirer «\u00a0${tag}\u00a0»`
		},
		author: 'Auteur',
		me: (name) => `${name} (vous)`,
		team: 'L’équipe Aurora',
		free: 'Libre de partage',
		freeHint:
			'Tout le monde peut reprendre le texte et ses images, en citant Aurora Viewer (CC BY 4.0).',
		address: {
			label: 'Adresse',
			change: 'Changer l’adresse',
			field: 'Fin de l’adresse',
			hint: 'Elle est faite du jour et du titre. Une fois que l’article a été sur le site, elle ne change plus.',
			again: 'Videz-la pour la refaire à partir du jour et du titre.'
		},

		when: {
			title: 'Quand',
			now: 'Maintenant',
			later: 'Plus tard',
			day: 'Jour',
			time: 'Heure de Paris',
			out: (at) => `Sur le site depuis ${hourOf(at)}, heure de Paris.`,
			done: 'C’est programmé.',
			atOnce: 'Ce que vous changez s’y voit tout de suite.',
			coming: (day, time) => `Il part tout seul ${days.long(day)} à ${time}, heure de Paris.`,
			publish: 'Publier',
			schedule: 'Programmer',
			move: 'Enregistrer la nouvelle heure',
			ask: 'Le publier maintenant\u202f?',
			askHint: 'Tout le monde peut le lire aussitôt sur le site.',
			yes: 'Oui, publier',
			cancel: 'Annuler',
			incomplete: 'Pour le publier, écrivez d’abord un titre et un texte en anglais.',
			write: 'Les écrire',
			notWhole: (languages) =>
				`${list.format(languages)}\u00a0: sans titre ni texte, ces lecteurs voient la version anglaise.`
		},
		unpublish: {
			open: 'Le retirer du site',
			ask: 'Le retirer du site\u202f?',
			hint: 'Il retourne dans les brouillons. Si vous le publiez à nouveau, il garde la même adresse.',
			yes: 'Le retirer',
			cancel: 'Annuler la programmation'
		},
		remove: {
			open: 'Supprimer le brouillon',
			ask: 'Supprimer ce brouillon\u202f?',
			yes: 'Supprimer'
		},
		preview: {
			show: 'Voir l’aperçu',
			hide: 'Masquer l’aperçu',
			title: 'Aperçu',
			languages: 'Langue de l’aperçu',
			empty: 'Rien n’est encore écrit.'
		},
		around: {
			by: 'Par ',
			team: 'L’équipe Aurora',
			free: 'Libre de partage\u00a0: vous pouvez reprendre et adapter ce texte et ses images, même à des fins commerciales, en citant Aurora Viewer (CC BY 4.0). Le nom et le logo d’Aurora Viewer n’en font pas partie, et ce que les résidents de Second Life ont créé reste à eux.',
			blog: 'Blog',
			news: 'Actualité'
		},
		log: {
			published: 'A publié sur le blog',
			scheduled: 'A programmé un article du blog',
			cancelled: 'A annulé la programmation d’un article du blog',
			'taken-off': 'A retiré un article du site',
			deleted: 'A supprimé un brouillon du blog'
		}
	},

	soon: {
		titles: {
			legal: 'Mentions légales'
		},
		text: 'Cette page n’est pas encore prête.',
		back: 'Retour au hub'
	},

	error: {
		notFoundTitle: 'Cette page n’existe pas.',
		notFoundText: 'L’adresse contient peut-être une erreur, ou la page a été déplacée.',
		notYoursTitle: 'Cette page n’est pas pour votre rôle.',
		notYoursText: 'Si vous en avez besoin, demandez à un fondateur.',
		title: 'Quelque chose s’est mal passé de notre côté.',
		text: 'Réessayez dans une minute.',
		back: 'Retour au hub'
	}
};
