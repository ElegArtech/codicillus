/**
 * LES GESTES DES TÂCHES DEPUIS LE NAVIGATEUR — les mêmes actions de formulaire qu'un
 * outil externe, appelées sans recharger la page. Au succès, toutes les données sont
 * relues : la page, l'accueil et le nombre du rail suivent.
 */
import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import { resolve } from '$app/paths';

export type GesteDeTache = 'creer' | 'modifier' | 'cocher' | 'supprimer';

export interface IssueDuGeste {
	readonly ok: boolean;
	readonly erreur?: string;
	readonly donnees?: unknown;
}

export async function agirSurUneTache(
	geste: GesteDeTache,
	champs: Record<string, string>,
	{ relire = true }: { relire?: boolean } = {}
): Promise<IssueDuGeste> {
	const corps = new FormData();
	for (const [nom, valeur] of Object.entries(champs)) corps.append(nom, valeur);
	try {
		const reponse = await fetch(`${resolve('/taches')}?/${geste}`, {
			method: 'POST',
			headers: { 'x-sveltekit-action': 'true' },
			body: corps
		});
		const resultat = deserialize(await reponse.text());
		if (resultat.type === 'success') {
			if (relire) await invalidateAll();
			return { ok: true, donnees: resultat.data };
		}
		if (resultat.type === 'failure') {
			const erreur = (resultat.data as { erreur?: string } | undefined)?.erreur;
			return { ok: false, erreur: erreur ?? 'Le geste n’a pas abouti.' };
		}
		return { ok: false, erreur: 'Cette tâche n’existe plus. Rechargez la page.' };
	} catch {
		return { ok: false, erreur: 'Le serveur ne répond pas. Réessayez dans un instant.' };
	}
}
