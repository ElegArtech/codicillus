/**
 * LES DÉPLACEMENTS POSÉS ET PAS ENCORE CONFIRMÉS. Le rail les montre faits ; ils partent
 * au serveur l'un après l'autre, dans l'ordre des dépôts, et l'arborescence n'est relue
 * qu'une fois la file vide.
 *
 * LA FILE VIT HORS DU COMPOSANT : chaque page monte son propre rail, et changer de page
 * pendant un envoi ferait sinon réapparaître les éléments à leur ancienne place. Le
 * serveur n'y écrit jamais — seul un dépôt, donc un navigateur, la remplit.
 */
import type { LotADeplacer } from './deplacement';

let enAttente = $state.raw<readonly LotADeplacer[]>([]);
let enCours = false;

export function deplacementsEnAttente(): readonly LotADeplacer[] {
	return enAttente;
}

async function envoyer(adresse: string, lot: LotADeplacer): Promise<void> {
	const reponse = await fetch(adresse, {
		method: 'POST',
		headers: { accept: 'application/json', 'content-type': 'application/json' },
		body: JSON.stringify(lot)
	});
	if (reponse.ok) return;
	const refus = (await reponse.json().catch(() => null)) as { message?: unknown } | null;
	throw new Error(
		reponse.status === 422 && typeof refus?.message === 'string'
			? refus.message
			: 'Ce déplacement a été refusé. Vos droits ne le permettent pas, ou un élément a changé de place entre-temps.'
	);
}

/**
 * Ajoute un lot à la file, et la vide si personne ne le fait déjà.
 *
 * @param relire recharge l'arborescence ; reçoit les lots que le serveur a acceptés
 * @param annoncer dit un refus — l'écran est alors déjà revenu à l'état du serveur
 */
export async function deposerUnLot(
	adresse: string,
	lot: LotADeplacer,
	relire: (faits: readonly LotADeplacer[]) => Promise<void>,
	annoncer: (message: string) => Promise<void>
): Promise<void> {
	enAttente = [...enAttente, lot];
	if (enCours) return;
	enCours = true;
	try {
		while (enAttente.length > 0) {
			const faits: LotADeplacer[] = [];
			let refus: string | null = null;
			for (let suivant = enAttente[0]; suivant !== undefined; suivant = enAttente[faits.length]) {
				try {
					await envoyer(adresse, suivant);
					faits.push(suivant);
				} catch (erreur) {
					refus = erreur instanceof Error ? erreur.message : 'Le déplacement a échoué.';
					/* Les dépôts suivants pouvaient dépendre de celui-ci : ils sont rendus aussi. */
					enAttente = faits.slice();
					break;
				}
			}
			try {
				await relire(faits);
			} finally {
				enAttente = enAttente.slice(faits.length);
			}
			if (refus !== null) await annoncer(refus);
		}
	} finally {
		enAttente = [];
		enCours = false;
	}
}
