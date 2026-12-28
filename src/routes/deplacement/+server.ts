/**
 * `/deplacement` — LE DÉPÔT D'UN LOT DEPUIS L'ARBORESCENCE. Aucun écran ici : le rail
 * envoie les ADRESSES des dossiers et les identifiants des notes, et reçoit `204`, ou un
 * refus à afficher. Les identifiants de base ne sortent pas.
 */
import { error, json } from '@sveltejs/kit';
import { z } from 'zod';
import { basePartagee } from '$lib/base/acces';
import { deplacerUnLot } from '$lib/donnees/deplacement';
import {
	droitEffectif,
	dossiersDuDomaine,
	lireDomaineParIdentifiants,
	lireModulesDuDomaine,
	moduleActif,
	ouvrirLAcces,
	resoudreLeChemin,
	MESSAGE_INTROUVABLE,
	type LigneDeDossier
} from '$lib/donnees/rangement';
import { moteurPartage } from '$lib/recherche/acces';
import { entretenirLIndex } from '$lib/recherche/entretien';
import type { RequestHandler } from './$types';

const ADRESSE = z.object({
	univers: z.string(),
	domaine: z.string(),
	chemin: z.array(z.string())
});
const LOT = z.object({
	notes: z.array(z.string()),
	dossiers: z.array(ADRESSE),
	destination: ADRESSE
});

export const POST: RequestHandler = async ({ locals, request }) => {
	if (locals.identite.type !== 'authentifie') error(404, MESSAGE_INTROUVABLE);
	const lu = LOT.safeParse(await request.json().catch(() => null));
	if (!lu.success) error(400, 'Ce déplacement est mal formé.');
	const lot = lu.data;

	const base = basePartagee();
	const acces = await ouvrirLAcces(base, locals.identite, new Date());

	/* Chaque domaine n'est lu qu'une fois, quel que soit le nombre d'éléments. */
	const domaines = new Map<
		string,
		Promise<{ lignes: readonly LigneDeDossier[]; rangement: boolean } | null>
	>();
	const domaineDe = (univers: string, domaine: string) => {
		const cle = JSON.stringify([univers, domaine]);
		let lecture = domaines.get(cle);
		if (lecture === undefined) {
			lecture = (async () => {
				const ligne = await lireDomaineParIdentifiants(base, univers, domaine);
				if (ligne === null) return null;
				return {
					lignes: dossiersDuDomaine(acces, ligne.id),
					rangement: moduleActif(await lireModulesDuDomaine(base, ligne.id), 'dossiers')
				};
			})();
			domaines.set(cle, lecture);
		}
		return lecture;
	};

	const cible = await domaineDe(lot.destination.univers, lot.destination.domaine);
	if (cible === null) error(404, MESSAGE_INTROUVABLE);
	const destination =
		lot.destination.chemin.length === 0
			? cible.lignes.find((d) => d.parentId === null)
			: resoudreLeChemin(cible.lignes, lot.destination.chemin);
	if (!destination) error(404, MESSAGE_INTROUVABLE);
	/* Le module Dossiers gouverne l'arborescence, pas le rangement des notes. */
	if (lot.dossiers.length > 0 && !cible.rangement) error(404, MESSAGE_INTROUVABLE);

	const dossiers: string[] = [];
	for (const adresse of lot.dossiers) {
		const domaine = await domaineDe(adresse.univers, adresse.domaine);
		const dossier = domaine?.rangement ? resoudreLeChemin(domaine.lignes, adresse.chemin) : null;
		if (dossier === null) error(404, MESSAGE_INTROUVABLE);
		dossiers.push(dossier.id);
	}

	const fait = await deplacerUnLot(base, {
		notes: lot.notes,
		dossiers,
		destinationId: destination.id,
		lignes: acces.dossiers,
		droit: (id) => droitEffectif(acces, id)
	});
	if (!fait.fait) {
		if (fait.message === '') error(404, MESSAGE_INTROUVABLE);
		return json({ message: fait.message }, { status: 422 });
	}
	if (fait.notes.length > 0) await entretenirLIndex(base, moteurPartage(), fait.notes);
	return new Response(null, { status: 204 });
};
