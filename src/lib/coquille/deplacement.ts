/**
 * LE DÉPLACEMENT D'UN LOT DANS L'ARBRE RENDU — des fonctions pures, sans réseau ni DOM.
 *
 * Le rail applique le déplacement à l'écran dès le dépôt, avant la réponse du serveur. Les
 * nœuds déplacés prennent ICI la clé et l'adresse qu'ils auront après le rechargement :
 * l'arbre servi ensuite est le même, et rien ne clignote.
 */
import { identifiantLisible } from '../rangement/adresses';
import type { NoeudRendu, SectionRendue } from './arborescence';

export type Rangement = NonNullable<NoeudRendu['cible']>;

export interface LotADeplacer {
	/** Les identifiants des notes. */
	readonly notes: readonly string[];
	readonly dossiers: readonly Rangement[];
	readonly destination: Rangement;
}

/** La clé d'un rangement — son adresse, univers compris. */
export function cleDeRangement(r: Pick<Rangement, 'univers' | 'domaine' | 'chemin'>): string {
	return JSON.stringify([r.univers, r.domaine, ...r.chemin]);
}

/** `contenu` est-il `contenant`, ou rangé quelque part dedans ? */
export function estDans(contenu: Rangement, contenant: Rangement): boolean {
	return (
		contenu.univers === contenant.univers &&
		contenu.domaine === contenant.domaine &&
		contenant.chemin.every((segment, rang) => contenu.chemin[rang] === segment)
	);
}

/** Le rangement qui contient ce dossier — le domaine quand il est au premier niveau. */
export function parentDe(dossier: Rangement): Rangement {
	return {
		...dossier,
		chemin: dossier.chemin.slice(0, -1),
		dossierAffiche: dossier.dossierAffiche.slice(0, -1)
	};
}

/** Le rangement qu'aura ce dossier une fois posé dans la destination. */
export function rangementApres(dossier: Rangement, destination: Rangement): Rangement {
	return {
		...destination,
		chemin: [...destination.chemin, ...dossier.chemin.slice(-1)],
		dossierAffiche: [...destination.dossierAffiche, ...dossier.dossierAffiche.slice(-1)]
	};
}

function rangerSous(noeud: NoeudRendu, univers: string, parent: Rangement): NoeudRendu {
	if (noeud.type === 'note') return { ...noeud, cible: parent };
	const cible: Rangement = {
		...parent,
		chemin: [...parent.chemin, identifiantLisible(noeud.nom)],
		dossierAffiche: [...parent.dossierAffiche, noeud.nom]
	};
	return {
		...noeud,
		cle: `f:${JSON.stringify([univers, cible.domaineAffiche, ...cible.dossierAffiche])}`,
		cible,
		enfants: noeud.enfants.map((e) => rangerSous(e, univers, cible))
	};
}

/** L'ordre du rail : les dossiers, puis les notes, chacun par nom. */
function dansLOrdreDuRail(a: NoeudRendu, b: NoeudRendu): number {
	if ((a.type === 'note') !== (b.type === 'note')) return a.type === 'note' ? 1 : -1;
	return a.nom.localeCompare(b.nom, 'fr');
}

function nombreDeNotes(noeuds: readonly NoeudRendu[]): number {
	return noeuds.reduce((n, e) => n + (e.type === 'note' ? 1 : nombreDeNotes(e.enfants)), 0);
}

/**
 * L'arbre après le déplacement. Il est rendu INCHANGÉ quand rien ne bouge, quand la
 * destination n'y est plus, et quand un dossier du même nom occupe déjà la place : le
 * serveur refusera ce dernier cas, et deux frères de même clé feraient tomber le rendu.
 */
export function deplacerDansLeRail(
	sections: readonly SectionRendue[],
	lot: LotADeplacer
): readonly SectionRendue[] {
	const notes = new Set(lot.notes);
	const dossiers = new Set(lot.dossiers.map(cleDeRangement));
	const arrivee = cleDeRangement(lot.destination);
	const partants: NoeudRendu[] = [];
	let destinationVue = false;

	const retirer = (noeuds: readonly NoeudRendu[], parent: string): readonly NoeudRendu[] => {
		let change = false;
		const restants: NoeudRendu[] = [];
		for (const n of noeuds) {
			const cle = n.type === 'note' || n.cible === null ? '' : cleDeRangement(n.cible);
			if (cle === arrivee) destinationVue = true;
			const choisi =
				n.type === 'note'
					? n.identifiant !== null && notes.has(n.identifiant)
					: n.type === 'dossier' && dossiers.has(cle);
			if (choisi && parent !== arrivee) {
				partants.push(n);
				change = true;
				continue;
			}
			/* Le contenu d'un dossier choisi le suit, même quand il est déjà à sa place. */
			const enfants = choisi ? n.enfants : retirer(n.enfants, cle);
			if (choisi && n.cible !== null && estDans(lot.destination, n.cible)) destinationVue = false;
			restants.push(enfants === n.enfants ? n : { ...n, enfants });
			if (enfants !== n.enfants) change = true;
		}
		return change ? restants : noeuds;
	};
	const allegees = sections.map((s) => {
		const domaines = retirer(s.domaines, '');
		return domaines === s.domaines ? s : { ...s, domaines };
	});
	if (partants.length === 0 || !destinationVue) return sections;

	let collision = false;
	const poser = (noeuds: readonly NoeudRendu[], univers: string): readonly NoeudRendu[] => {
		let change = false;
		const suite = noeuds.map((n) => {
			if (n.type === 'note' || n.cible === null || !estDans(lot.destination, n.cible)) return n;
			change = true;
			if (cleDeRangement(n.cible) !== arrivee) return { ...n, enfants: poser(n.enfants, univers) };
			const rangement = n.cible;
			const enfants = [...n.enfants, ...partants.map((p) => rangerSous(p, univers, rangement))];
			const noms = enfants
				.filter((e) => e.type === 'dossier')
				.map((e) => identifiantLisible(e.nom));
			if (new Set(noms).size !== noms.length) collision = true;
			return { ...n, enfants: enfants.sort(dansLOrdreDuRail) };
		});
		return change ? suite : noeuds;
	};
	const posees = allegees.map((s) => {
		const domaines = poser(s.domaines, s.nom).map((d) =>
			d.compte === null ? d : { ...d, compte: nombreDeNotes(d.enfants) }
		);
		return { ...s, domaines, compte: nombreDeNotes(domaines) };
	});
	return collision ? sections : posees;
}
