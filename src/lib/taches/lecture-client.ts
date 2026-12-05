/**
 * LES TÂCHES DANS LA LECTURE D'UNE NOTE. Le rendu (`contenu/rendu.ts`) écrit chaque tâche
 * avec son `id`, sa case inactive et, en lecture interne, sa date brute. Ce câblage :
 *
 *  - réécrit la date en pastille relative (« En retard de 2 j »), sur le jour du lecteur ;
 *  - active la case pour qui peut modifier la note, et la coche par l'écriture ciblée.
 *
 * Les simples cases restent en lecture seule. Option éteinte, les pastilles disparaissent
 * et rien n'est activé.
 */
import { agirSurUneTache } from './client';
import { aujourdhui, estUneDateDeTache, pastilleDEcheance } from './jours';

export interface CablageDesTachesDeLaNote {
	readonly identifiant: string;
	readonly registre: 'reference' | 'operationnel';
	/** L'appelant peut modifier la note. */
	readonly ecriture: boolean;
	/** La gestion des tâches est allumée sur l'instance. */
	readonly actives: boolean;
}

export function cablerLesTachesDeLaNote(
	racine: HTMLElement,
	options: CablageDesTachesDeLaNote
): () => void {
	const pastilles = Array.from(racine.querySelectorAll<HTMLElement>('.tc-pastille[data-echeance]'));
	if (!options.actives) {
		for (const p of pastilles) p.remove();
		return () => {};
	}
	const jour = aujourdhui(new Date());
	for (const p of pastilles) {
		const date = p.dataset['echeance'] ?? '';
		if (!estUneDateDeTache(date)) continue;
		const { texte, ton } = pastilleDEcheance(date, jour);
		p.textContent = texte;
		p.className = 'tc-pastille tc-pastille--' + ton;
	}
	if (!options.ecriture) return () => {};

	const cases = Array.from(
		racine.querySelectorAll<HTMLInputElement>('li[data-tache] > input[type="checkbox"]')
	);
	for (const c of cases) c.disabled = false;

	const surChangement = async (evenement: Event): Promise<void> => {
		const caseCochee = evenement.target;
		if (!(caseCochee instanceof HTMLInputElement)) return;
		const ligne = caseCochee.parentElement;
		const id = ligne?.dataset['tache'];
		if (ligne === null || id === undefined) return;
		const faite = caseCochee.checked;
		caseCochee.disabled = true;
		const issue = await agirSurUneTache('cocher', {
			note: options.identifiant,
			registre: options.registre,
			id,
			faite: faite ? 'oui' : 'non'
		});
		caseCochee.disabled = false;
		if (!issue.ok) {
			caseCochee.checked = !faite;
			window.alert(issue.erreur ?? 'La tâche n’a pas pu être modifiée.');
		}
	};
	const ecouteur = (e: Event): void => void surChangement(e);
	racine.addEventListener('change', ecouteur);
	return () => racine.removeEventListener('change', ecouteur);
}
