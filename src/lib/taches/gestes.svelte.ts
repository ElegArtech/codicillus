/**
 * LES GESTES SUR UNE LISTE DE TÂCHES — partagés par la page et l'accueil.
 *
 * Cocher répond tout de suite à l'écran, puis l'action part. La ligne cochée reste en
 * place quelques secondes avec « Annuler », puis rejoint « Terminées récemment ». Un
 * refus du serveur rétablit la case et dit pourquoi.
 */
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { agirSurUneTache } from './client';
import type { DateDeTache } from './jours';
import type { TacheAffichee } from './types';

/** La durée pendant laquelle « Annuler » reste offert. */
export const DUREE_DU_SURSIS = 5000;

/** Les champs qui désignent une tâche pour les actions. */
export function designation(tache: TacheAffichee): Record<string, string> {
	if (tache.note)
		return { note: tache.note.identifiant, registre: tache.note.registre, id: tache.id };
	return { id: tache.id };
}

export class GestesDeTaches {
	/** L'état coché affiché avant que le serveur ait répondu. */
	readonly cochees = new SvelteMap<string, boolean>();
	/** Les tâches qu'on vient de cocher, gardées à leur place. */
	readonly enPlace = new SvelteSet<string>();
	erreur = $state('');
	/* Pas d'état réactif : une minuterie ne s'affiche pas. */
	private minuteries: Record<string, ReturnType<typeof setTimeout>> = {};

	faite(tache: TacheAffichee): boolean {
		return this.cochees.get(tache.cle) ?? tache.faiteLe !== null;
	}

	private relacher(cle: string): void {
		const minuterie = this.minuteries[cle];
		if (minuterie !== undefined) clearTimeout(minuterie);
		delete this.minuteries[cle];
		this.enPlace.delete(cle);
	}

	async cocher(tache: TacheAffichee, faite: boolean): Promise<void> {
		this.erreur = '';
		this.cochees.set(tache.cle, faite);
		this.relacher(tache.cle);
		if (faite && tache.faiteLe === null) {
			this.enPlace.add(tache.cle);
			this.minuteries[tache.cle] = setTimeout(() => this.relacher(tache.cle), DUREE_DU_SURSIS);
		}
		const issue = await agirSurUneTache('cocher', {
			...designation(tache),
			faite: faite ? 'oui' : 'non'
		});
		this.cochees.delete(tache.cle);
		if (!issue.ok) {
			this.relacher(tache.cle);
			this.erreur = issue.erreur ?? '';
		}
	}

	/** « Annuler » : la tâche se rouvre et reste où elle était. */
	async annuler(tache: TacheAffichee): Promise<void> {
		this.relacher(tache.cle);
		await this.cocher(tache, false);
	}

	async renommer(tache: TacheAffichee, titre: string): Promise<boolean> {
		this.erreur = '';
		const issue = await agirSurUneTache('modifier', { ...designation(tache), titre });
		if (!issue.ok) this.erreur = issue.erreur ?? '';
		return issue.ok;
	}

	async dater(tache: TacheAffichee, echeance: DateDeTache | null): Promise<void> {
		this.erreur = '';
		const issue = await agirSurUneTache('modifier', {
			...designation(tache),
			echeance: echeance ?? ''
		});
		if (!issue.ok) this.erreur = issue.erreur ?? '';
	}

	async supprimer(tache: TacheAffichee): Promise<void> {
		this.erreur = '';
		const issue = await agirSurUneTache('supprimer', designation(tache));
		if (!issue.ok) this.erreur = issue.erreur ?? '';
	}

	async creer(titre: string, echeance: DateDeTache | null): Promise<boolean> {
		this.erreur = '';
		const issue = await agirSurUneTache('creer', { titre, echeance: echeance ?? '' });
		if (!issue.ok) this.erreur = issue.erreur ?? '';
		return issue.ok;
	}

	detruire(): void {
		for (const m of Object.values(this.minuteries)) clearTimeout(m);
		this.minuteries = {};
	}
}
