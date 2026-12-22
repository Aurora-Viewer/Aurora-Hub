import type { Messages } from './en.ts';

// The hub's texts in French. Before « ? », « ! », « : » and inside the quotes, the space is one
// that never breaks (U+00A0, or U+202F before « ? » and « ! »).

const number = new Intl.NumberFormat('fr');
// French counts zero as one: « 0 commentaire ».
const plural = (count: number, one: string, other: string) =>
	`${number.format(count)} ${count < 2 ? one : other}`;

const noun = {
	problem: (count: number) => plural(count, 'problème', 'problèmes'),
	idea: (count: number) => plural(count, 'idée', 'idées')
};

export const fr: Messages = {
	siteName: 'Aurora Hub',
	testSite: (version) =>
		`Site de test\u202f: tout peut être effacé à tout moment. Version ${version}`,

	header: {
		sections: 'Sections du hub',
		skip: 'Aller au contenu',
		problems: 'Problèmes',
		ideas: 'Idées',
		language: 'Langue',
		signIn: 'Se connecter',
		menu: 'Menu'
	},

	footer: {
		label: 'Pied de page',
		disclaimer:
			'Aurora Viewer est un viewer tiers pour Second Life®. Il n’est pas affilié à Linden Lab.',
		help: 'Aide',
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
		emptySearch: 'Rien de tel pour l’instant.',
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
		back: { problem: 'Tous les problèmes', idea: 'Toutes les idées' },
		voteToSignIn: {
			problem: (count) =>
				`Se connecter pour dire Moi aussi, ${plural(count, 'résident', 'résidents')}`,
			idea: (count) =>
				`Se connecter pour dire Je le veux, ${plural(count, 'résident', 'résidents')}`
		}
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

	soon: {
		titles: {
			'sign-in': 'Se connecter',
			help: 'Aide',
			privacy: 'Confidentialité',
			legal: 'Mentions légales'
		},
		text: 'Cette page n’est pas encore prête.',
		back: 'Retour au hub'
	},

	error: {
		notFoundTitle: 'Cette page n’existe pas.',
		notFoundText: 'L’adresse contient peut-être une erreur, ou la page a été déplacée.',
		title: 'Quelque chose s’est mal passé de notre côté.',
		text: 'Réessayez dans une minute.',
		back: 'Retour au hub'
	}
};
