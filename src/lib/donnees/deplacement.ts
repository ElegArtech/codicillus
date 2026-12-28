/**
 * LE DÉPLACEMENT D'UN LOT — des dossiers et des notes, d'où qu'ils viennent, vers un seul
 * dossier. Tout le lot s'écrit dans UNE transaction : il est déplacé en entier, ou pas du
 * tout.
 *
 * Aucune règle n'est réécrite ici. Les droits viennent de `capacites()`, le plafond, le
 * cycle et l'homonymie de `planDuDeplacement()`, l'écriture d'un dossier
 * d'`ecrireLeDeplacement()` — les mêmes que le renommage d'un seul dossier.
 */
import { inArray, sql } from 'drizzle-orm';
import type { Base } from '../base/acces';
import { dossiers, notes } from '../base/schema';
import { capacites, type DroitDeDossier } from '../droits/resolution';
import {
	BRANCHE_RESTREINTE,
	DESTINATION_MANQUANTE,
	DeplacementRefuse,
	REFUS_MUET,
	VERROU_DE_L_ARBORESCENCE,
	brancheAdministree,
	ecrireLeDeplacement,
	lignesApresLeDeplacement,
	planDuDeplacement,
	type RefusDEcriture
} from './dossiers-ecriture';
import type { LigneDeDossier } from './rangement';

export interface DemandeDeLot {
	/** Les identifiants lisibles des notes. */
	readonly notes: readonly string[];
	/** Les identifiants de base des dossiers. */
	readonly dossiers: readonly string[];
	readonly destinationId: string;
	/** L'arborescence entière, telle que `ouvrirLAcces()` l'a lue. */
	readonly lignes: readonly LigneDeDossier[];
	readonly droit: (dossierId: string) => DroitDeDossier | null;
}

export interface LotDeplace {
	readonly fait: true;
	/** Les notes dont le chemin a changé, à réindexer après la transaction. */
	readonly notes: readonly string[];
}

/**
 * Les dossiers du lot qu'aucun autre dossier du lot ne contient. Un sous-dossier choisi
 * avec son parent suit son parent : le déplacer à part l'en sortirait.
 */
export function dossiersDeTete(
	lignes: readonly LigneDeDossier[],
	choisis: readonly string[]
): readonly string[] {
	const parId = new Map(lignes.map((d) => [d.id, d]));
	const lot = new Set(choisis);
	return [...lot].filter((id) => {
		const vus = new Set<string>([id]);
		let parent = parId.get(id)?.parentId ?? null;
		while (parent !== null && !vus.has(parent)) {
			if (lot.has(parent)) return false;
			vus.add(parent);
			parent = parId.get(parent)?.parentId ?? null;
		}
		return true;
	});
}

/** Le motif, précédé du nom du dossier quand il ne le porte pas déjà. */
function motifNomme(nom: string, motif: string): string {
	return motif.includes(`« ${nom} »`) ? motif : `« ${nom} » : ${motif}`;
}

export async function deplacerUnLot(
	base: Base,
	demande: DemandeDeLot
): Promise<LotDeplace | RefusDEcriture> {
	const { lignes, droit } = demande;
	const parId = new Map(lignes.map((d) => [d.id, d]));
	const tetes = dossiersDeTete(lignes, demande.dossiers);

	/* LES DROITS D'ABORD, SUR TOUT LE LOT : un élément interdit et un élément inconnu
	   sortent par la même porte, sans message (`RG-ACC-04`). */
	for (const id of tetes) {
		const dossier = parId.get(id);
		if (dossier === undefined || dossier.parentId === null) return REFUS_MUET;
		if (!capacites(droit(id)).administrerLeDossier) return REFUS_MUET;
		if (!brancheAdministree(lignes, id, droit)) {
			return { fait: false, message: motifNomme(dossier.nom, BRANCHE_RESTREINTE) };
		}
	}
	const surLaCible = capacites(droit(demande.destinationId));
	if (tetes.length > 0 && !surLaCible.creerDesSousDossiers) return REFUS_MUET;
	const demandees = [...new Set(demande.notes)];
	if (demandees.length > 0 && !surLaCible.ecrireDesNotes) return REFUS_MUET;

	const maintenant = new Date();
	try {
		return await base.transaction(async (tx) => {
			/* Le même verrou que le déplacement d'un seul dossier : l'arbre relu ici ne
			   bouge plus jusqu'à la fin du lot. */
			await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${VERROU_DE_L_ARBORESCENCE}))`);
			let arbre: readonly LigneDeDossier[] = await tx
				.select({
					id: dossiers.id,
					parentId: dossiers.parentId,
					domaineId: dossiers.domaineId,
					nom: dossiers.nom,
					profondeur: dossiers.profondeur,
					position: dossiers.position
				})
				.from(dossiers);
			const destination = arbre.find((d) => d.id === demande.destinationId);
			if (destination === undefined) throw new DeplacementRefuse(DESTINATION_MANQUANTE);

			const touchees = new Set<string>();
			const emportes = new Set<string>();
			for (const id of tetes) {
				const dossier = arbre.find((d) => d.id === id);
				if (dossier === undefined) throw new DeplacementRefuse('');
				const plan = planDuDeplacement(arbre, id, destination.id, dossier.nom);
				if ('message' in plan) {
					throw new DeplacementRefuse(motifNomme(dossier.nom, plan.message));
				}
				const branche = plan.branche.map((d) => d.id);
				for (const d of branche) emportes.add(d);
				/* Déjà à sa place : rien à écrire, mais son contenu reste avec lui. */
				if (dossier.parentId === destination.id) continue;
				const contenues = await tx
					.select({ id: notes.id, identifiant: notes.identifiant, dossierId: notes.dossierId })
					.from(notes)
					.where(inArray(notes.dossierId, branche));
				await ecrireLeDeplacement(tx as unknown as Base, plan, dossier.nom, contenues, maintenant);
				for (const n of contenues) touchees.add(n.identifiant);
				arbre = lignesApresLeDeplacement(plan, dossier.nom);
			}

			if (demandees.length > 0) {
				const lues = await tx
					.select({ id: notes.id, identifiant: notes.identifiant, dossierId: notes.dossierId })
					.from(notes)
					.where(inArray(notes.identifiant, demandees));
				if (
					lues.length !== demandees.length ||
					lues.some((n) => !capacites(droit(n.dossierId)).ecrireDesNotes)
				) {
					throw new DeplacementRefuse('');
				}
				/* Une note choisie avec son dossier suit son dossier. */
				const seules = lues.filter(
					(n) => n.dossierId !== destination.id && !emportes.has(n.dossierId)
				);
				if (seules.length > 0) {
					await tx
						.update(notes)
						.set({
							domaineId: destination.domaineId,
							dossierId: destination.id,
							modifieLe: maintenant
						})
						.where(
							inArray(
								notes.id,
								seules.map((n) => n.id)
							)
						);
					for (const n of seules) touchees.add(n.identifiant);
				}
			}
			return { fait: true as const, notes: [...touchees] };
		});
	} catch (cause) {
		if (cause instanceof DeplacementRefuse) {
			return cause.message === '' ? REFUS_MUET : { fait: false, message: cause.message };
		}
		throw cause;
	}
}
