/**
 * LES TÂCHES DE NOTE CÔTÉ SERVEUR — la liste, l'écriture ciblée et le renommage.
 *
 * ÉCRITURE CIBLÉE : cocher ou dater depuis la liste ne modifie que le nœud visé par son
 * `id`, dans une transaction qui verrouille la note. Le droit est celui de l'éditeur,
 * par la même résolution (`resoudreLEditionDUneNote`). Aucune version n'est créée — le
 * plafond en chasserait les vraies —, la tâche est mise à jour dans la version courante,
 * et ni la vérification ni les dates de modification des corps ne bougent : la vivacité
 * n'en sait rien.
 *
 * RENOMMER modifie le texte de la note : c'est un enregistrement ordinaire, avec sa version.
 */
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Meilisearch } from 'meilisearch';
import type { Base } from '../base/acces';
import { notes, versions } from '../base/schema';
import { analyserDocument } from '../contenu/document';
import {
	modifierLaTache,
	renommerLaTache,
	tachesDuDocument,
	type ChangementDeTache
} from '../contenu/taches';
import {
	capacites,
	noteLisible,
	resoudreDroitDeDossier,
	type Identite
} from '../droits/resolution';
import { aujourdhui, joursEntre, JOURS_DES_TERMINEES, type DateDeTache } from '../taches/jours';
import type { TacheAffichee } from '../taches/types';
import { enregistrerLaNote, resoudreLEditionDUneNote } from './edition';
import { lireSeuils } from './lecture';
import { lireIndexDesDroits, perimetreDeLaLectureDUneNote, type Registre } from './note';

export class TacheDeNoteIntrouvable extends Error {}

const COLONNES = { reference: 'corpsReference', operationnel: 'corpsOperationnel' } as const;

/** L'adresse de lecture d'une note, au bon registre, ouverte sur la tâche. */
function adresseDeLaTache(identifiant: string, registre: Registre, id: string): string {
	const note = '/notes/' + identifiant;
	return (registre === 'operationnel' ? note + '?registre=operationnel' : note) + '#tache-' + id;
}

interface LigneDeNote {
	readonly identifiant: string;
	readonly titre: string;
	readonly dossierId: string;
	readonly visibilite: 'interne' | 'publique';
	readonly statut: Parameters<typeof noteLisible>[1]['statut'];
}

/**
 * Les notes dont l'appelant est l'auteur, qui portent des tâches et qu'il peut lire —
 * avec, pour chacune, s'il peut la modifier. Sans droit de lecture, la note n'apparaît pas.
 */
async function mesNotesATaches<T extends LigneDeNote>(
	base: Base,
	identite: Identite,
	lignes: readonly T[]
): Promise<readonly { ligne: T; modifiable: boolean }[]> {
	if (lignes.length === 0) return [];
	const index = await lireIndexDesDroits(base, identite);
	const perimetre = perimetreDeLaLectureDUneNote(identite, index);
	return lignes
		.filter((l) =>
			noteLisible(
				identite,
				{ dossierId: l.dossierId, visibilite: l.visibilite, statut: l.statut },
				perimetre
			)
		)
		.map((ligne) => ({
			ligne,
			modifiable: capacites(resoudreDroitDeDossier(identite, ligne.dossierId, index)).ecrireDesNotes
		}));
}

const AUTEUR_DE_TACHES = (compteId: string) =>
	and(eq(notes.auteurId, compteId), sql`${notes.tachesDeNote} <> '[]'::jsonb`);

/**
 * LES TÂCHES DES NOTES DONT JE SUIS L'AUTEUR — les ouvertes, et les faites depuis moins
 * de trente jours. Une case cochée sans date de fin (venue d'un import) est rangée parmi
 * les anciennes : elle ne s'affiche pas.
 */
export async function lireLesTachesDeMesNotes(
	base: Base,
	identite: Identite,
	maintenant: Date
): Promise<readonly TacheAffichee[]> {
	if (identite.type !== 'authentifie') return [];
	const lignes = await base
		.select({
			identifiant: notes.identifiant,
			titre: notes.titre,
			dossierId: notes.dossierId,
			visibilite: notes.visibilite,
			statut: notes.statut,
			corpsReference: notes.corpsReference,
			corpsOperationnel: notes.corpsOperationnel
		})
		.from(notes)
		.where(AUTEUR_DE_TACHES(identite.compteId));
	const jour = aujourdhui(maintenant);
	const rendues: TacheAffichee[] = [];
	for (const { ligne, modifiable } of await mesNotesATaches(base, identite, lignes)) {
		for (const registre of ['reference', 'operationnel'] as const) {
			const brut = ligne[COLONNES[registre]];
			if (brut === null || brut === undefined) continue;
			for (const t of tachesDuDocument(analyserDocument(brut))) {
				if (t.checked && (t.faiteLe === null || joursEntre(t.faiteLe, jour) > JOURS_DES_TERMINEES))
					continue;
				rendues.push({
					cle: `n:${ligne.identifiant}:${registre}:${t.id}`,
					origine: 'note',
					id: t.id,
					titre: t.titre === '' ? 'Tâche sans titre' : t.titre,
					echeance: t.echeance,
					faiteLe: t.checked ? t.faiteLe : null,
					contexte: null,
					modifiable,
					supprimable: false,
					source: null,
					referenceExterne: null,
					faiteA: null,
					modifieLe: '',
					note: {
						identifiant: ligne.identifiant,
						titre: ligne.titre,
						registre,
						adresse: adresseDeLaTache(ligne.identifiant, registre, t.id)
					}
				});
			}
		}
	}
	return rendues;
}

/**
 * Le nombre du rail, pour les tâches de note : ouvertes, en retard ou du jour. Il ne lit
 * que la colonne générée, jamais les corps — il tourne à chaque page.
 */
export async function compterLesTachesDeMesNotesAFaire(
	base: Base,
	identite: Identite,
	jour: DateDeTache
): Promise<number> {
	if (identite.type !== 'authentifie') return 0;
	const lignes = await base
		.select({
			identifiant: notes.identifiant,
			titre: notes.titre,
			dossierId: notes.dossierId,
			visibilite: notes.visibilite,
			statut: notes.statut,
			taches: notes.tachesDeNote
		})
		.from(notes)
		.where(AUTEUR_DE_TACHES(identite.compteId));
	let n = 0;
	for (const { ligne } of await mesNotesATaches(base, identite, lignes)) {
		const vues = new Set<string>();
		for (const a of (ligne.taches ?? []) as {
			id: string;
			checked: boolean;
			echeance: string | null;
		}[]) {
			if (vues.has(a.id)) continue;
			vues.add(a.id);
			if (!a.checked && a.echeance !== null && a.echeance <= jour) n += 1;
		}
	}
	return n;
}

export interface DesignationDeTacheDeNote {
	readonly note: string;
	readonly registre: Registre;
	readonly id: string;
}

async function contexteDeLecture(base: Base, maintenant: Date) {
	return { maintenant, seuils: await lireSeuils(base) };
}

/**
 * COCHER OU DATER UNE TÂCHE DE NOTE. Lève `TacheDeNoteIntrouvable` quand la note n'est
 * pas modifiable par l'appelant, ou ne porte pas cette tâche — la même réponse.
 */
export async function ecrireUneTacheDeNote(
	base: Base,
	identite: Identite,
	cible: DesignationDeTacheDeNote,
	changement: ChangementDeTache,
	maintenant: Date
): Promise<void> {
	const acces = await resoudreLEditionDUneNote(base, {
		identifiant: cible.note,
		registre: cible.registre,
		identite,
		contexte: await contexteDeLecture(base, maintenant)
	});
	if (!acces.trouve) throw new TacheDeNoteIntrouvable();
	const colonne = COLONNES[cible.registre];
	const jour = aujourdhui(maintenant);
	await base.transaction(async (tx) => {
		const [ligne] = await tx
			.select({
				id: notes.id,
				corpsReference: notes.corpsReference,
				corpsOperationnel: notes.corpsOperationnel
			})
			.from(notes)
			.where(eq(notes.identifiant, cible.note))
			.for('update');
		const brut = ligne?.[colonne];
		if (ligne === undefined || brut === null || brut === undefined)
			throw new TacheDeNoteIntrouvable();
		const document = modifierLaTache(analyserDocument(brut), cible.id, changement, jour);
		if (document === null) throw new TacheDeNoteIntrouvable();
		/* Le seul corps visé, et rien d'autre : ni `modifie_le`, ni la date du corps,
		   ni la vérification. */
		await tx
			.update(notes)
			.set({ [colonne]: document })
			.where(eq(notes.id, ligne.id));
		const [courante] = await tx
			.select({
				id: versions.id,
				corpsReference: versions.corpsReference,
				corpsOperationnel: versions.corpsOperationnel
			})
			.from(versions)
			.where(eq(versions.noteId, ligne.id))
			.orderBy(desc(versions.numero))
			.limit(1);
		const corpsDeVersion = courante?.[colonne];
		if (courante === undefined || corpsDeVersion === null || corpsDeVersion === undefined) return;
		const dansLaVersion = modifierLaTache(
			analyserDocument(corpsDeVersion),
			cible.id,
			changement,
			jour
		);
		if (dansLaVersion === null) return;
		await tx.execute(sql`select set_config('codicillus.ecriture_de_tache', 'oui', true)`);
		await tx
			.update(versions)
			.set({ [colonne]: dansLaVersion })
			.where(eq(versions.id, courante.id));
	});
}

/** RENOMMER UNE TÂCHE DE NOTE — un enregistrement de la note, avec sa version. */
export async function renommerUneTacheDeNote(
	base: Base,
	client: Meilisearch,
	identite: Identite,
	cible: DesignationDeTacheDeNote,
	titre: string,
	maintenant: Date
): Promise<void> {
	const contexte = await contexteDeLecture(base, maintenant);
	const acces = await resoudreLEditionDUneNote(base, {
		identifiant: cible.note,
		registre: cible.registre,
		identite,
		contexte
	});
	if (!acces.trouve || acces.ressource.document === null) throw new TacheDeNoteIntrouvable();
	const document = renommerLaTache(acces.ressource.document, cible.id, titre);
	if (document === null) throw new TacheDeNoteIntrouvable();
	const issue = await enregistrerLaNote(base, client, {
		identifiant: cible.note,
		registre: cible.registre,
		identite,
		contexte,
		maintenant,
		modification: { corps: { saisi: document } }
	});
	if (!issue.trouve) throw new TacheDeNoteIntrouvable();
}
