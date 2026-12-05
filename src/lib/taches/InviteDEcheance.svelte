<script lang="ts">
	/**
	 * L'INVITE D'ÉCHÉANCE — la même dans la page « Tâches » et dans l'éditeur.
	 *
	 * Aujourd'hui, Demain, Lundi, Choisir une date…, Sans date. Les flèches déplacent la
	 * sélection, Entrée valide, Échap ferme sans rien choisir. Le premier choix est
	 * présélectionné. « Choisir une date… » ouvre un champ de date dans l'invite.
	 */
	import { onMount, tick } from 'svelte';
	import { choixDEcheance, estUneDateDeTache, type DateDeTache } from './jours';

	interface Proprietes {
		jour: DateDeTache;
		/** La date déjà posée : « Choisir une date… » s'ouvre dessus. */
		actuelle?: DateDeTache | null;
		/** Une date, ou `null` pour « Sans date ». */
		onchoisir: (date: DateDeTache | null) => void;
		onfermer: () => void;
		/** La légende Entrée / Échap de l'éditeur. */
		legende?: string | null;
		/** L'invite prend le foyer clavier à l'ouverture (page), ou le laisse (éditeur). */
		foyer?: boolean;
	}

	const {
		jour,
		actuelle = null,
		onchoisir,
		onfermer,
		legende = null,
		foyer = true
	}: Proprietes = $props();

	const choix = $derived(choixDEcheance(jour));
	let selection = $state(0);
	let saisieOuverte = $state(false);
	let date = $state('');
	let liste: HTMLDivElement | undefined = $state();
	let champDate: HTMLInputElement | undefined = $state();

	onMount(() => {
		if (foyer) liste?.focus();
	});

	function valider(rang: number): void {
		const c = choix[rang];
		if (c === undefined) return;
		if (c.cle === 'choisir') {
			saisieOuverte = true;
			date = actuelle ?? jour;
			void tick().then(() => {
				champDate?.focus();
				try {
					champDate?.showPicker?.();
				} catch {
					/* Le sélecteur natif n'est pas ouvert sans geste : le champ suffit. */
				}
			});
			return;
		}
		onchoisir(c.cle === 'sans-date' ? null : c.date);
	}

	/** Le clavier de l'invite — exporté pour l'éditeur, où le foyer reste dans le texte. */
	export function clavier(evenement: KeyboardEvent): boolean {
		if (saisieOuverte) return false;
		if (evenement.key === 'ArrowDown') {
			selection = (selection + 1) % choix.length;
		} else if (evenement.key === 'ArrowUp') {
			selection = (selection - 1 + choix.length) % choix.length;
		} else if (evenement.key === 'Enter') {
			valider(selection);
		} else if (evenement.key === 'Escape') {
			onfermer();
		} else {
			return false;
		}
		evenement.preventDefault();
		evenement.stopPropagation();
		return true;
	}

	function validerLaDate(): void {
		if (estUneDateDeTache(date)) onchoisir(date);
	}
</script>

<div
	class="tc-invite"
	role="listbox"
	aria-label="Échéance"
	tabindex="0"
	bind:this={liste}
	onkeydown={clavier}
	onmousedown={(e) => {
		/* Dans l'éditeur, cliquer un choix ne doit pas ôter le foyer du texte. */
		if (!foyer && !(e.target instanceof HTMLInputElement)) e.preventDefault();
	}}
>
	<div class="tc-invite__titre">Échéance</div>
	{#each choix as c, rang (c.cle)}
		<button
			type="button"
			class="tc-invite__choix"
			role="option"
			aria-selected={rang === selection}
			tabindex="-1"
			onpointermove={(e) => {
				/* Un mouvement réel de souris, jamais l'apparition de l'invite sous un doigt
				   ou un pointeur immobile : sinon Entrée validerait un autre choix. */
				if (e.pointerType === 'mouse') selection = rang;
			}}
			onclick={() => valider(rang)}
			><span>{c.libelle}</span>{#if 'detail' in c}<span class="tc-invite__detail">{c.detail}</span
				>{/if}</button
		>
	{/each}
	{#if saisieOuverte}
		<form
			class="tc-invite__date"
			onsubmit={(e) => {
				e.preventDefault();
				validerLaDate();
			}}
		>
			<input
				class="saisie"
				type="date"
				aria-label="Date d’échéance"
				bind:value={date}
				bind:this={champDate}
				onkeydown={(e) => {
					if (e.key === 'Escape') {
						e.preventDefault();
						e.stopPropagation();
						saisieOuverte = false;
						liste?.focus();
					}
				}}
			/>
			<button class="btn btn--principal" type="submit" disabled={!estUneDateDeTache(date)}
				>Valider</button
			>
		</form>
	{/if}
	{#if legende !== null}
		<div class="tc-invite__legende">
			<span><kbd class="touche">Entrée</kbd> valider</span>
			<span><kbd class="touche">Échap</kbd> {legende}</span>
		</div>
	{/if}
</div>
