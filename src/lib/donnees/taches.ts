/**
 * LES TÂCHES — lecture et écriture.
 *
 * « Mes tâches » réunit les tâches autonomes du compte (table `taches`). Chaque
 * écriture porte le compte qui agit : une tâche d'un autre compte n'est ni lue, ni
 * modifiée, ni supprimée, et la réponse ne dit pas si elle existe.
 *
 * L'option se lit à chaque requête, comme tout réglage : la désactiver masque les écrans
 * sans rien effacer.
 */
import { and, asc, count, eq, gte, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import type { Base } from '../base/acces';
import { CLES_DE_PARAMETRE, CONFIGURATION_PAR_DEFAUT, parametres, taches } from '../base/schema';
import type { Identite } from '../droits/resolution';
import { FUSEAU_PAR_DEFAUT, formaterDateIso } from '../dates';
import { estUneDateDeTache, JOURS_DES_TERMINEES, type DateDeTache } from '../taches/jours';
import type { TacheAffichee } from '../taches/types';
import { compterLesTachesDeMesNotesAFaire, lireLesTachesDeMesNotes } from './taches-de-note';

export type { TacheAffichee } from '../taches/types';

/** L'option est-elle allumée sur cette instance ? Une lecture d'une seule clé. */
export async function gestionDesTachesActive(base: Base): Promise<boolean> {
	const [ligne] = await base
		.select({ valeur: parametres.valeur })
		.from(parametres)
		.where(eq(parametres.cle, CLES_DE_PARAMETRE.gestionDesTaches))
		.limit(1);
	return typeof ligne?.valeur === 'boolean'
		? ligne.valeur
		: CONFIGURATION_PAR_DEFAUT.gestionDesTaches;
}

function jourLocal(instant: Date): DateDeTache {
	return formaterDateIso(instant, FUSEAU_PAR_DEFAUT);
}

type LigneDeTache = typeof taches.$inferSelect;

function tacheAutonome(l: LigneDeTache): TacheAffichee {
	return {
		cle: `a:${l.id}`,
		origine: 'autonome',
		id: l.id,
		titre: l.titre,
		echeance: l.echeance,
		faiteLe: l.faiteLe === null ? null : jourLocal(l.faiteLe),
		contexte: l.contexte,
		modifiable: true,
		supprimable: l.source === null,
		source: l.source,
		referenceExterne: l.referenceExterne,
		faiteA: l.faiteLe === null ? null : l.faiteLe.toISOString(),
		modifieLe: l.modifieLe.toISOString()
	};
}

/**
 * LES TÂCHES DU COMPTE : les ouvertes, les faites depuis moins de trente jours, et toutes
 * celles qui portent une source — un outil externe doit pouvoir relire ce qu'il a envoyé,
 * même fait depuis longtemps.
 */
export async function lireMesTaches(
	base: Base,
	identite: Identite,
	maintenant: Date = new Date()
): Promise<readonly TacheAffichee[]> {
	if (identite.type !== 'authentifie') return [];
	const limite = new Date(maintenant.getTime() - (JOURS_DES_TERMINEES + 1) * 86_400_000);
	const lignes = await base
		.select()
		.from(taches)
		.where(
			and(
				eq(taches.compteId, identite.compteId),
				or(isNull(taches.faiteLe), gte(taches.faiteLe, limite), isNotNull(taches.source))
			)
		)
		.orderBy(sql`${taches.echeance} ASC NULLS LAST`, asc(taches.creeLe));
	return [
		...lignes.map(tacheAutonome),
		...(await lireLesTachesDeMesNotes(base, identite, maintenant))
	];
}

/** Le nombre du rail : tâches ouvertes en retard ou du jour. */
export async function compterLesTachesAFaire(
	base: Base,
	identite: Identite,
	jour: DateDeTache
): Promise<number> {
	if (identite.type !== 'authentifie') return 0;
	const [ligne] = await base
		.select({ n: count() })
		.from(taches)
		.where(
			and(
				eq(taches.compteId, identite.compteId),
				isNull(taches.faiteLe),
				lte(taches.echeance, jour)
			)
		);
	return (ligne?.n ?? 0) + (await compterLesTachesDeMesNotesAFaire(base, identite, jour));
}

/* ── Les saisies ─────────────────────────────────────────────────────────── */

export class ErreurDeTache extends Error {
	constructor(
		public readonly statut: 400 | 404,
		message: string
	) {
		super(message);
	}
}

const LONGUEUR_TITRE = 500;
const LONGUEUR_CONTEXTE = 2000;
const LONGUEUR_REFERENCE = 200;

/** Un lecteur de formulaire : `undefined` quand le champ est absent. */
export type LecteurDeChamps = (nom: string) => string | undefined;

export function lecteurDeFormulaire(champs: FormData): LecteurDeChamps {
	return (nom) => {
		const valeur = champs.get(nom);
		return typeof valeur === 'string' ? valeur.replace(/\r\n?/g, '\n') : undefined;
	};
}

function titreSaisi(brut: string): string {
	const titre = brut.replace(/\s+/g, ' ').trim();
	if (titre === '') throw new ErreurDeTache(400, 'Donnez un titre à la tâche.');
	if (titre.length > LONGUEUR_TITRE) {
		throw new ErreurDeTache(400, `Le titre ne dépasse pas ${LONGUEUR_TITRE} caractères.`);
	}
	return titre;
}

function echeanceSaisie(brut: string): DateDeTache | null {
	const valeur = brut.trim();
	if (valeur === '') return null;
	if (!estUneDateDeTache(valeur)) {
		throw new ErreurDeTache(400, 'L’échéance est une date de la forme AAAA-MM-JJ.');
	}
	return valeur;
}

function contexteSaisi(brut: string): string | null {
	const valeur = brut.trim();
	if (valeur === '') return null;
	if (valeur.length > LONGUEUR_CONTEXTE) {
		throw new ErreurDeTache(400, `Le contexte ne dépasse pas ${LONGUEUR_CONTEXTE} caractères.`);
	}
	return valeur;
}

function faiteSaisie(brut: string): boolean {
	if (brut === 'oui') return true;
	if (brut === 'non') return false;
	throw new ErreurDeTache(400, 'Le champ « faite » vaut oui ou non.');
}

function referenceSaisie(
	lire: LecteurDeChamps
): { source: string; referenceExterne: string } | null {
	const source = (lire('source') ?? '').trim();
	const reference = (lire('reference_externe') ?? '').trim();
	if (source === '' && reference === '') return null;
	if (source === '' || reference === '') {
		throw new ErreurDeTache(400, 'La source et la référence externe vont ensemble.');
	}
	if (source.length > LONGUEUR_REFERENCE || reference.length > LONGUEUR_REFERENCE) {
		throw new ErreurDeTache(400, `Une référence ne dépasse pas ${LONGUEUR_REFERENCE} caractères.`);
	}
	return { source, referenceExterne: reference };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function identifiantSaisi(lire: LecteurDeChamps): string {
	const id = (lire('id') ?? '').trim();
	if (!UUID.test(id)) throw new ErreurDeTache(404, 'Tâche introuvable.');
	return id;
}

function compteDe(identite: Identite): string {
	if (identite.type !== 'authentifie') throw new ErreurDeTache(404, 'Tâche introuvable.');
	return identite.compteId;
}

/* ── Les écritures ───────────────────────────────────────────────────────── */

/**
 * CRÉER — ou mettre à jour, quand le couple (source, référence externe) existe déjà pour
 * ce compte : un outil externe qui renvoie la même tâche ne la double pas. Le champ
 * `faite` est facultatif ; absent, l'état de la tâche existante ne change pas.
 */
export async function creerUneTache(
	base: Base,
	identite: Identite,
	lire: LecteurDeChamps,
	maintenant: Date = new Date()
): Promise<TacheAffichee> {
	const compteId = compteDe(identite);
	const titre = titreSaisi(lire('titre') ?? '');
	const echeance = echeanceSaisie(lire('echeance') ?? '');
	const contexte = contexteSaisi(lire('contexte') ?? '');
	const reference = referenceSaisie(lire);
	const faiteBrut = lire('faite');
	const faite = faiteBrut === undefined || faiteBrut === '' ? undefined : faiteSaisie(faiteBrut);

	const valeurs = {
		compteId,
		titre,
		echeance,
		contexte,
		source: reference?.source ?? null,
		referenceExterne: reference?.referenceExterne ?? null,
		faiteLe: faite === true ? maintenant : null,
		creeLe: maintenant,
		modifieLe: maintenant
	};
	if (reference === null) {
		const [ligne] = await base.insert(taches).values(valeurs).returning();
		if (ligne === undefined) throw new Error('insertion de tâche sans retour');
		return tacheAutonome(ligne);
	}
	const [ligne] = await base
		.insert(taches)
		.values(valeurs)
		.onConflictDoUpdate({
			target: [taches.compteId, taches.source, taches.referenceExterne],
			set: {
				titre,
				echeance,
				contexte,
				modifieLe: maintenant,
				/* Une tâche déjà faite garde sa date de fin si on la redit faite. */
				...(faite === undefined
					? {}
					: { faiteLe: faite ? sql`coalesce(${taches.faiteLe}, ${maintenant})` : null })
			}
		})
		.returning();
	if (ligne === undefined) throw new Error('insertion de tâche sans retour');
	return tacheAutonome(ligne);
}

/** MODIFIER — seuls les champs présents changent ; une échéance vide retire la date. */
export async function modifierUneTache(
	base: Base,
	identite: Identite,
	lire: LecteurDeChamps,
	maintenant: Date = new Date()
): Promise<TacheAffichee> {
	const compteId = compteDe(identite);
	const id = identifiantSaisi(lire);
	const changements: Partial<typeof taches.$inferInsert> = { modifieLe: maintenant };
	const titre = lire('titre');
	if (titre !== undefined) changements.titre = titreSaisi(titre);
	const echeance = lire('echeance');
	if (echeance !== undefined) changements.echeance = echeanceSaisie(echeance);
	const contexte = lire('contexte');
	if (contexte !== undefined) changements.contexte = contexteSaisi(contexte);
	const [ligne] = await base
		.update(taches)
		.set(changements)
		.where(and(eq(taches.id, id), eq(taches.compteId, compteId)))
		.returning();
	if (ligne === undefined) throw new ErreurDeTache(404, 'Tâche introuvable.');
	return tacheAutonome(ligne);
}

/** COCHER ou décocher. Une tâche déjà faite garde sa date de fin. */
export async function cocherUneTache(
	base: Base,
	identite: Identite,
	lire: LecteurDeChamps,
	maintenant: Date = new Date()
): Promise<TacheAffichee> {
	const compteId = compteDe(identite);
	const id = identifiantSaisi(lire);
	const faite = faiteSaisie(lire('faite') ?? '');
	const [ligne] = await base
		.update(taches)
		.set({
			faiteLe: faite ? sql`coalesce(${taches.faiteLe}, ${maintenant})` : null,
			modifieLe: maintenant
		})
		.where(and(eq(taches.id, id), eq(taches.compteId, compteId)))
		.returning();
	if (ligne === undefined) throw new ErreurDeTache(404, 'Tâche introuvable.');
	return tacheAutonome(ligne);
}

/**
 * SUPPRIMER — une tâche autonome seulement. L'écran ne l'offre pas pour une tâche qui
 * porte une source, qui reviendrait au passage suivant de l'outil ; l'outil, lui, peut
 * la supprimer.
 */
export async function supprimerUneTache(
	base: Base,
	identite: Identite,
	lire: LecteurDeChamps
): Promise<{ readonly id: string }> {
	const compteId = compteDe(identite);
	const id = identifiantSaisi(lire);
	const [ligne] = await base
		.delete(taches)
		.where(and(eq(taches.id, id), eq(taches.compteId, compteId)))
		.returning({ id: taches.id });
	if (ligne === undefined) throw new ErreurDeTache(404, 'Tâche introuvable.');
	return ligne;
}
