<script lang="ts">
	/**
	 * UNE LIGNE DE TÂCHE — cocher, cliquer sur le titre pour renommer, cliquer sur la
	 * pastille pour changer la date. Sans droit de modification, la case est inactive.
	 * « Supprimer » n'est offert que pour une tâche autonome sans source externe.
	 */
	import { tick } from 'svelte';
	import ChoixDEcheance from './ChoixDEcheance.svelte';
	import type { GestesDeTaches } from './gestes.svelte';
	import { dateDeTache, type DateDeTache } from './jours';
	import type { TacheAffichee } from './types';

	interface Proprietes {
		tache: TacheAffichee;
		jour: DateDeTache;
		gestes: GestesDeTaches;
		/** L'accueil : ni renommage, ni suppression, la ligne reste courte. */
		compacte?: boolean;
	}

	const { tache, jour, gestes, compacte = false }: Proprietes = $props();

	const faite = $derived(gestes.faite(tache));
	const enSursis = $derived(gestes.enPlace.has(tache.cle));
	let edition = $state(false);
	let titre = $state('');
	let champ: HTMLInputElement | undefined = $state();

	async function ouvrirLEdition(): Promise<void> {
		titre = tache.titre;
		edition = true;
		await tick();
		champ?.focus();
		champ?.select();
	}

	async function enregistrer(): Promise<void> {
		if (!edition) return;
		const nouveau = titre.trim();
		edition = false;
		if (nouveau === '' || nouveau === tache.titre) return;
		await gestes.renommer(tache, nouveau);
	}
</script>

<li class="tc-ligne" class:tc-ligne--faite={faite}>
	<input
		class="tc-case"
		type="checkbox"
		checked={faite}
		disabled={!tache.modifiable}
		aria-label={(faite ? 'Rouvrir « ' : 'Cocher « ') + tache.titre + ' »'}
		onchange={(e) => void gestes.cocher(tache, e.currentTarget.checked)}
	/>
	<div class="tc-ligne__corps">
		{#if edition}
			<input
				class="tc-ligne__champ"
				type="text"
				aria-label="Titre de la tâche"
				maxlength="500"
				bind:value={titre}
				bind:this={champ}
				onblur={() => void enregistrer()}
				onkeydown={(e) => {
					if (e.key === 'Enter') {
						e.preventDefault();
						void enregistrer();
					} else if (e.key === 'Escape') {
						e.preventDefault();
						edition = false;
					}
				}}
			/>
		{:else if tache.modifiable && !compacte && !faite}
			<button
				type="button"
				class="tc-ligne__titre"
				title="Renommer"
				onclick={() => void ouvrirLEdition()}>{tache.titre}</button
			>
		{:else}
			<span class="tc-ligne__titre">{tache.titre}</span>
		{/if}
		{#if tache.contexte}<span class="tc-ligne__contexte">{tache.contexte}</span>{/if}
	</div>
	<div class="tc-ligne__fin">
		{#if enSursis}
			<button type="button" class="tc-ligne__annuler" onclick={() => void gestes.annuler(tache)}
				>Annuler</button
			>
		{:else if faite}
			{#if tache.faiteLe}<span class="tc-pastille tc-pastille--faite"
					>{dateDeTache(tache.faiteLe)}</span
				>{/if}
		{:else}
			<ChoixDEcheance
				echeance={tache.echeance}
				{jour}
				desactive={!tache.modifiable}
				onchanger={(date) => void gestes.dater(tache, date)}
			/>
		{/if}
		{#if tache.supprimable && !compacte && !enSursis}
			<button
				type="button"
				class="tc-ligne__supprimer"
				aria-label={'Supprimer « ' + tache.titre + ' »'}
				title="Supprimer"
				onclick={() => void gestes.supprimer(tache)}
				><svg
					width="14"
					height="14"
					viewBox="0 0 16 16"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg
				></button
			>
		{/if}
	</div>
</li>
