/**
 * LES JOURS DES TÂCHES — « aujourd'hui », les décalages, les groupes et les pastilles.
 *
 * « Aujourd'hui » se calcule ICI, et dans le fuseau du produit : l'accueil, le rail, la
 * page et l'éditeur appellent la même fonction. Une échéance est une date sans heure,
 * `AAAA-MM-JJ` ; les décalages se font en UTC sur cette date, ce qui ne dépend ni du
 * fuseau du serveur ni des changements d'heure.
 */
import { FUSEAU_PAR_DEFAUT, formaterDateIso } from '../dates';

/** Une date sans heure, `AAAA-MM-JJ`. */
export type DateDeTache = string;

const FORME = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Le jour courant dans le fuseau du produit. */
export function aujourdhui(maintenant: Date = new Date(), fuseau = FUSEAU_PAR_DEFAUT): DateDeTache {
	return formaterDateIso(maintenant, fuseau);
}

/** Vrai pour une date de calendrier réelle sous la forme `AAAA-MM-JJ`. */
export function estUneDateDeTache(valeur: unknown): valeur is DateDeTache {
	if (typeof valeur !== 'string') return false;
	const m = FORME.exec(valeur);
	if (m === null) return false;
	const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
	return date.toISOString().slice(0, 10) === valeur;
}

function versUtc(jour: DateDeTache): Date {
	const m = FORME.exec(jour);
	if (m === null) throw new Error(`date de tâche invalide : ${jour}`);
	return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

/** Le jour décalé de `jours` jours, négatif pour revenir en arrière. */
export function decalerLeJour(jour: DateDeTache, jours: number): DateDeTache {
	const date = versUtc(jour);
	date.setUTCDate(date.getUTCDate() + jours);
	return date.toISOString().slice(0, 10);
}

/** Le nombre de jours de `de` à `a` : positif si `a` est après `de`. */
export function joursEntre(de: DateDeTache, a: DateDeTache): number {
	return Math.round((versUtc(a).getTime() - versUtc(de).getTime()) / 86_400_000);
}

/** Le lundi qui suit, jamais le jour même : un lundi donne le lundi d'après. */
export function lundiSuivant(jour: DateDeTache): DateDeTache {
	const semaine = versUtc(jour).getUTCDay();
	const ecart = (8 - semaine) % 7 || 7;
	return decalerLeJour(jour, ecart);
}

function formater(jour: DateDeTache, options: Intl.DateTimeFormatOptions): string {
	return new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' }).format(versUtc(jour));
}

function majuscule(texte: string): string {
	return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** « ven. 4 déc. » */
export function dateAbregee(jour: DateDeTache): string {
	return formater(jour, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** « 7 déc. » */
export function jourEtMois(jour: DateDeTache): string {
	return formater(jour, { day: 'numeric', month: 'short' });
}

/* ── Les groupes ─────────────────────────────────────────────────────────── */

export type GroupeDeTache = 'retard' | 'aujourdhui' | 'semaine' | 'plus-tard' | 'sans-date';

/** Les groupes, dans l'ordre de la page. « Dans les 7 jours » plutôt que « Cette semaine ». */
export const GROUPES_DE_TACHES: readonly {
	readonly cle: GroupeDeTache;
	readonly libelle: string;
}[] = [
	{ cle: 'retard', libelle: 'En retard' },
	{ cle: 'aujourdhui', libelle: 'Aujourd’hui' },
	{ cle: 'semaine', libelle: 'Dans les 7 jours' },
	{ cle: 'plus-tard', libelle: 'Plus tard' },
	{ cle: 'sans-date', libelle: 'Sans date' }
];

export function groupeDeLEcheance(echeance: DateDeTache | null, jour: DateDeTache): GroupeDeTache {
	if (echeance === null) return 'sans-date';
	const ecart = joursEntre(jour, echeance);
	if (ecart < 0) return 'retard';
	if (ecart === 0) return 'aujourdhui';
	if (ecart <= 7) return 'semaine';
	return 'plus-tard';
}

/** Ce que les regroupements lisent d'une tâche. */
export interface TacheDatee {
	readonly cle: string;
	readonly echeance: DateDeTache | null;
	/** Le jour où elle a été faite, `null` tant qu'elle est ouverte. */
	readonly faiteLe: DateDeTache | null;
}

/** Une tâche faite reste « récemment terminée » pendant ce nombre de jours. */
export const JOURS_DES_TERMINEES = 30;

export interface TachesGroupees<T extends TacheDatee> {
	/** Les groupes non vides, dans l'ordre de la page. */
	readonly groupes: readonly {
		readonly cle: GroupeDeTache;
		readonly libelle: string;
		readonly taches: readonly T[];
	}[];
	/** Les tâches faites depuis moins de trente jours, la plus récente d'abord. */
	readonly terminees: readonly T[];
	readonly ouvertes: number;
	readonly duJour: number;
	readonly enRetard: number;
}

/**
 * LA PAGE « TÂCHES » EN UNE LISTE GROUPÉE. `enPlace` nomme les tâches qu'on vient de
 * cocher : elles restent dans leur groupe le temps d'un « Annuler », au lieu de sauter
 * dans « Terminées récemment » sous le doigt. L'ordre reçu est conservé à échéance égale.
 */
export function grouperLesTaches<T extends TacheDatee>(
	taches: readonly T[],
	jour: DateDeTache,
	enPlace: ReadonlySet<string> = new Set()
): TachesGroupees<T> {
	const parGroupe = new Map<GroupeDeTache, T[]>(GROUPES_DE_TACHES.map((g) => [g.cle, []]));
	const terminees: T[] = [];
	const limite = decalerLeJour(jour, -JOURS_DES_TERMINEES);
	let ouvertes = 0;
	for (const tache of taches) {
		if (tache.faiteLe !== null && !enPlace.has(tache.cle)) {
			if (tache.faiteLe >= limite) terminees.push(tache);
			continue;
		}
		if (tache.faiteLe === null) ouvertes += 1;
		parGroupe.get(groupeDeLEcheance(tache.echeance, jour))?.push(tache);
	}
	const parEcheance = (a: T, b: T): number =>
		a.echeance === b.echeance ? 0 : (a.echeance ?? '') < (b.echeance ?? '') ? -1 : 1;
	const groupes = GROUPES_DE_TACHES.map((g) => ({
		...g,
		taches: [...(parGroupe.get(g.cle) ?? [])].sort(parEcheance)
	})).filter((g) => g.taches.length > 0);
	terminees.sort((a, b) => ((a.faiteLe ?? '') < (b.faiteLe ?? '') ? 1 : -1));
	const ouvertesDe = (cle: GroupeDeTache): number =>
		(parGroupe.get(cle) ?? []).filter((t) => t.faiteLe === null).length;
	return {
		groupes,
		terminees,
		ouvertes,
		duJour: ouvertesDe('aujourdhui'),
		enRetard: ouvertesDe('retard')
	};
}

/**
 * LE SEGMENT « À FAIRE » DE L'ACCUEIL — trois lignes au plus : les retards du plus
 * ancien au plus récent, puis aujourd'hui, puis les sept jours suivants s'il reste de
 * la place. Les tâches sans date ou lointaines n'y viennent pas.
 */
export function tachesDeLAccueil<T extends TacheDatee>(
	taches: readonly T[],
	jour: DateDeTache,
	enPlace: ReadonlySet<string> = new Set(),
	maximum = 3
): readonly T[] {
	const { groupes } = grouperLesTaches(
		taches.filter((t) => t.faiteLe === null || enPlace.has(t.cle)),
		jour,
		enPlace
	);
	return groupes
		.filter((g) => g.cle === 'retard' || g.cle === 'aujourdhui' || g.cle === 'semaine')
		.flatMap((g) => g.taches)
		.slice(0, maximum);
}

/** Le nombre du rail : les retards et les tâches du jour, ouvertes. */
export function tachesAFaire(taches: readonly TacheDatee[], jour: DateDeTache): number {
	return taches.filter((t) => t.faiteLe === null && t.echeance !== null && t.echeance <= jour)
		.length;
}

/* ── Les pastilles ───────────────────────────────────────────────────────── */

export type TonDePastille = 'retard' | 'jour' | 'futur' | 'vide';

/** Ce que dit la pastille d'échéance d'une tâche ouverte. */
export function pastilleDEcheance(
	echeance: DateDeTache | null,
	jour: DateDeTache
): { readonly texte: string; readonly ton: TonDePastille } {
	if (echeance === null) return { texte: 'Ajouter une date', ton: 'vide' };
	const ecart = joursEntre(jour, echeance);
	if (ecart < 0) return { texte: `En retard de ${-ecart} j`, ton: 'retard' };
	if (ecart === 0) return { texte: 'Aujourd’hui', ton: 'jour' };
	if (ecart === 1) return { texte: 'Demain', ton: 'futur' };
	const memeAnnee = echeance.slice(0, 4) === jour.slice(0, 4);
	const texte = majuscule(dateAbregee(echeance));
	return {
		texte: memeAnnee || ecart < 180 ? texte : `${texte} ${echeance.slice(0, 4)}`,
		ton: 'futur'
	};
}

/** La pastille d'une tâche faite, ou d'une date passée affichée telle quelle. */
export function dateDeTache(jour: DateDeTache): string {
	return majuscule(dateAbregee(jour));
}

/* ── L'invite d'échéance ─────────────────────────────────────────────────── */

export type ChoixDEcheance =
	| {
			readonly cle: 'aujourdhui' | 'demain' | 'lundi';
			readonly libelle: string;
			readonly date: DateDeTache;
			readonly detail: string;
	  }
	| { readonly cle: 'choisir'; readonly libelle: string }
	| { readonly cle: 'sans-date'; readonly libelle: string };

/** Les cinq choix de l'invite, dans l'ordre : le premier est présélectionné. */
export function choixDEcheance(jour: DateDeTache): readonly ChoixDEcheance[] {
	const demain = decalerLeJour(jour, 1);
	const lundi = lundiSuivant(jour);
	return [
		{ cle: 'aujourdhui', libelle: 'Aujourd’hui', date: jour, detail: dateAbregee(jour) },
		{ cle: 'demain', libelle: 'Demain', date: demain, detail: dateAbregee(demain) },
		{ cle: 'lundi', libelle: 'Lundi', date: lundi, detail: jourEtMois(lundi) },
		{ cle: 'choisir', libelle: 'Choisir une date…' },
		{ cle: 'sans-date', libelle: 'Sans date' }
	];
}
