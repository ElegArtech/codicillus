<script lang="ts">
	/**
	 * AJOUTER UNE TÂCHE EN UNE LIGNE — un titre, Entrée, et la date de la pastille,
	 * « Aujourd'hui » par défaut. La date choisie reste pour la tâche suivante.
	 */
	import { resolve } from '$app/paths';
	import ChoixDEcheance from './ChoixDEcheance.svelte';
	import type { GestesDeTaches } from './gestes.svelte';
	import type { DateDeTache } from './jours';

	interface Proprietes {
		jour: DateDeTache;
		gestes: GestesDeTaches;
		/** `page` : le grand champ encadré ; `accueil` : la ligne au pied du segment. */
		variante?: 'page' | 'accueil';
	}

	const { jour, gestes, variante = 'page' }: Proprietes = $props();

	let titre = $state('');
	// svelte-ignore state_referenced_locally
	let echeance: DateDeTache | null = $state(jour);
	let envoi = $state(false);

	async function ajouter(): Promise<void> {
		const valeur = titre.trim();
		if (valeur === '' || envoi) return;
		envoi = true;
		const ok = await gestes.creer(valeur, echeance);
		envoi = false;
		if (ok) titre = '';
	}
</script>

<form
	class={'tc-ajout tc-ajout--' + variante}
	method="POST"
	action={resolve('/taches') + '?/creer'}
	onsubmit={(e) => {
		e.preventDefault();
		void ajouter();
	}}
>
	<span class="tc-ajout__signe" aria-hidden="true">+</span>
	<input type="hidden" name="echeance" value={echeance ?? ''} />
	<input
		class="tc-ajout__champ"
		type="text"
		name="titre"
		maxlength="500"
		autocomplete="off"
		placeholder="Ajouter une tâche"
		aria-label="Ajouter une tâche"
		bind:value={titre}
		disabled={envoi}
	/>
	<ChoixDEcheance
		{echeance}
		{jour}
		etiquette="Échéance de la nouvelle tâche"
		onchanger={(date) => (echeance = date)}
	/>
</form>
