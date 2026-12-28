import { describe, expect, it } from 'vitest';
import { AUCUNE_PAGE, railRendu, sectionsDuRail, type NoeudRendu } from './arborescence';
import { deplacerDansLeRail, estDans, type Rangement } from './deplacement';

const UNIVERS = [{ nom: 'Prod', couleur: '#080', glyphe: 'x', ordre: 0 }];
const DOMAINES = [
	{ nom: 'Réseau', univers: 'Prod', couleur: '#080' },
	{ nom: 'Serveurs', univers: 'Prod', couleur: '#080' }
];
type Rangee = readonly [id: string, domaine: string, dossier: string];

/** Le rail servi pour ces notes et ces dossiers — ce que rendrait un rechargement. */
function rail(notes: readonly Rangee[], dossiers: readonly (readonly [string, string])[]) {
	return railRendu(
		sectionsDuRail(
			UNIVERS as never,
			DOMAINES as never,
			notes.map(([id, domaine, dossier]) => ({ id, titre: id, univers: 'Prod', domaine, dossier })),
			dossiers.map(([domaine, chemin]) => ({ univers: 'Prod', domaine, chemin }))
		),
		AUCUNE_PAGE,
		null
	);
}

const DOSSIERS = [
	['Réseau', 'Pare-feu'],
	['Réseau', 'Pare-feu › Règles'],
	['Réseau', 'Pare-feu › Règles › Été'],
	['Réseau', 'VPN'],
	['Serveurs', 'Linux']
] as const;
const NOTES: readonly Rangee[] = [
	['n1', 'Réseau', 'Pare-feu › Règles'],
	['n2', 'Réseau', 'VPN'],
	['n3', 'Réseau', '']
];

function rangement(sections: ReturnType<typeof rail>, cle: string): Rangement {
	const chercher = (noeuds: readonly NoeudRendu[]): NoeudRendu | undefined => {
		for (const n of noeuds) {
			const trouve = n.cle === cle ? n : chercher(n.enfants);
			if (trouve) return trouve;
		}
		return undefined;
	};
	const cible = chercher(sections.flatMap((s) => s.domaines))?.cible;
	if (!cible) throw new Error(`nœud absent : ${cle}`);
	return cible;
}
const dossier = (...chemin: string[]): string => `f:${JSON.stringify(['Prod', ...chemin])}`;
const domaine = (nom: string): string => `d:${JSON.stringify(['Prod', nom])}`;

describe('le déplacement montré avant la réponse du serveur', () => {
	const avant = rail(NOTES, DOSSIERS);

	it('rend le même arbre que le rechargement qui suivra', () => {
		const apres = deplacerDansLeRail(avant, {
			notes: ['n2', 'n3'],
			dossiers: [rangement(avant, dossier('Réseau', 'Pare-feu', 'Règles'))],
			destination: rangement(avant, dossier('Serveurs', 'Linux'))
		});
		expect(apres).toEqual(
			rail(
				[
					['n1', 'Serveurs', 'Linux › Règles'],
					['n2', 'Serveurs', 'Linux'],
					['n3', 'Serveurs', 'Linux']
				],
				[
					['Réseau', 'Pare-feu'],
					['Réseau', 'VPN'],
					['Serveurs', 'Linux'],
					['Serveurs', 'Linux › Règles'],
					['Serveurs', 'Linux › Règles › Été']
				]
			)
		);
	});

	it('pose un dossier au premier niveau d’un domaine', () => {
		const apres = deplacerDansLeRail(avant, {
			notes: [],
			dossiers: [rangement(avant, dossier('Réseau', 'Pare-feu', 'Règles'))],
			destination: rangement(avant, domaine('Réseau'))
		});
		expect(rangement(apres, dossier('Réseau', 'Règles', 'Été')).chemin).toEqual(['regles', 'ete']);
	});

	it('ne change rien quand l’arbre servi porte déjà le déplacement', () => {
		const lot = {
			notes: ['n3'],
			dossiers: [rangement(avant, dossier('Réseau', 'VPN'))],
			destination: rangement(avant, dossier('Serveurs', 'Linux'))
		};
		const apres = deplacerDansLeRail(avant, lot);
		expect(deplacerDansLeRail(apres, lot)).toEqual(apres);
	});

	it('laisse le refus au serveur quand le nom est déjà pris', () => {
		const homonymes = rail(NOTES, [...DOSSIERS, ['Serveurs', 'vpn']]);
		const lot = {
			notes: [],
			dossiers: [rangement(homonymes, dossier('Réseau', 'VPN'))],
			destination: rangement(homonymes, domaine('Serveurs'))
		};
		expect(deplacerDansLeRail(homonymes, lot)).toBe(homonymes);
	});

	it('ne perd pas un dossier posé dans son propre contenu', () => {
		const lot = {
			notes: [],
			dossiers: [rangement(avant, dossier('Réseau', 'Pare-feu'))],
			destination: rangement(avant, dossier('Réseau', 'Pare-feu', 'Règles'))
		};
		expect(deplacerDansLeRail(avant, lot)).toBe(avant);
	});

	it('ne confond pas deux dossiers dont l’un commence comme l’autre', () => {
		const a = rangement(avant, dossier('Réseau', 'Pare-feu'));
		expect(estDans({ ...a, chemin: ['pare-feu-2'] }, a)).toBe(false);
		expect(estDans({ ...a, chemin: ['pare-feu', 'regles'] }, a)).toBe(true);
	});
});
