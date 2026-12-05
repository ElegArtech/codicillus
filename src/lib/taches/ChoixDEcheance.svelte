<script lang="ts">
	/**
	 * LA PASTILLE D'ÉCHÉANCE, ET L'INVITE QU'ELLE OUVRE. Un clic, ou Entrée, ouvre
	 * l'invite sous la pastille ; un choix la referme et rend le foyer à la pastille.
	 */
	import InviteDEcheance from './InviteDEcheance.svelte';
	import { pastilleDEcheance, type DateDeTache, type TonDePastille } from './jours';

	interface Proprietes {
		echeance: DateDeTache | null;
		jour: DateDeTache;
		onchanger: (date: DateDeTache | null) => void;
		/** Sans droit de modification : une pastille qui ne s'ouvre pas. */
		desactive?: boolean;
		/** Le libellé accessible du bouton. */
		etiquette?: string;
	}

	const {
		echeance,
		jour,
		onchanger,
		desactive = false,
		etiquette = 'Changer l’échéance'
	}: Proprietes = $props();

	const pastille = $derived(pastilleDEcheance(echeance, jour));
	let ouverte = $state(false);
	let bouton: HTMLButtonElement | undefined = $state();
	let racine: HTMLSpanElement | undefined = $state();

	function fermer(): void {
		ouverte = false;
		bouton?.focus();
	}

	function surClicDehors(evenement: MouseEvent): void {
		if (ouverte && racine !== undefined && !racine.contains(evenement.target as Node)) {
			ouverte = false;
		}
	}

	const classe = (ton: TonDePastille): string => 'tc-pastille tc-pastille--' + ton;
</script>

<svelte:window onmousedown={surClicDehors} />

<span class="tc-echeance" bind:this={racine}>
	{#if desactive}
		<span class={classe(pastille.ton)}>{pastille.texte}</span>
	{:else}
		<button
			type="button"
			class={classe(pastille.ton)}
			aria-haspopup="listbox"
			aria-expanded={ouverte}
			aria-label={etiquette + ' : ' + pastille.texte}
			bind:this={bouton}
			onclick={() => (ouverte = !ouverte)}>{pastille.texte}</button
		>
	{/if}
	{#if ouverte}
		<span class="tc-echeance__invite">
			<InviteDEcheance
				{jour}
				actuelle={echeance}
				onchoisir={(date) => {
					fermer();
					onchanger(date);
				}}
				onfermer={fermer}
			/>
		</span>
	{/if}
</span>
