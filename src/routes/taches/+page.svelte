<script lang="ts">
	/**
	 * `/taches` — UNE SEULE LISTE, GROUPÉE : En retard, Aujourd'hui, Dans les 7 jours,
	 * Plus tard, Sans date. Un groupe vide n'est pas affiché. Le champ d'ajout reste en
	 * haut. Les tâches faites depuis moins de trente jours sont repliées en bas.
	 */
	import { onDestroy } from 'svelte';
	import Coquille from '$lib/coquille/Coquille.svelte';
	import AjoutDeTache from '$lib/taches/AjoutDeTache.svelte';
	import LigneDeTache from '$lib/taches/LigneDeTache.svelte';
	import { GestesDeTaches } from '$lib/taches/gestes.svelte';
	import { grouperLesTaches } from '$lib/taches/jours';
	import { accord } from '$lib/vocabulaire';
	import type { PageData } from './$types';

	const { data }: { data: PageData } = $props();

	const gestes = new GestesDeTaches();
	onDestroy(() => gestes.detruire());

	const liste = $derived(grouperLesTaches(data.taches, data.jour, gestes.enPlace));

	const resume = $derived.by(() => {
		const { ouvertes, duJour, enRetard } = liste;
		if (ouvertes === 0) return 'Aucune tâche ouverte.';
		const precisions = [
			duJour > 0 ? duJour + ' pour aujourd’hui' : '',
			enRetard > 0 ? enRetard + ' en retard' : ''
		].filter((p) => p !== '');
		const debut = ouvertes + ' ' + accord(ouvertes, 'ouverte', 'ouvertes');
		return precisions.length === 0 ? debut : debut + ', dont ' + precisions.join(' et ');
	});
</script>

<Coquille
	fil={['Accueil', 'Tâches']}
	univers={[]}
	domaines={[]}
	notes={[]}
	compte={{ nom: '', initiales: '', role: '', domaine: '' }}
	version=""
	classeContenu="tc-page"
	idContenu="contenu"
>
	{#snippet enfants()}
		<div class="tc-colonne">
			<header class="tc-tete">
				<h1 class="tc-titre">Tâches</h1>
				<p class="tc-resume">{resume}</p>
			</header>

			<AjoutDeTache jour={data.jour} {gestes} />

			{#if gestes.erreur}
				<p class="tc-erreur" role="alert">{gestes.erreur}</p>
			{/if}

			{#if liste.groupes.length === 0}
				<p class="tc-vide">
					Rien à faire pour l’instant. Ajoutez une tâche ci-dessus : elle prend la date
					d’aujourd’hui, ou celle que vous choisissez sur la pastille.
				</p>
			{/if}

			{#each liste.groupes as groupe (groupe.cle)}
				<section class={'tc-groupe tc-groupe--' + groupe.cle} aria-labelledby={'g-' + groupe.cle}>
					<h2 class="tc-groupe__titre" id={'g-' + groupe.cle}>
						{groupe.libelle}<span class="tc-groupe__nombre">{groupe.taches.length}</span>
					</h2>
					<ul class="tc-liste">
						{#each groupe.taches as tache (tache.cle)}
							<LigneDeTache {tache} jour={data.jour} {gestes} />
						{/each}
					</ul>
				</section>
			{/each}

			{#if liste.terminees.length > 0}
				<details class="tc-terminees">
					<summary>Terminées récemment ({liste.terminees.length})</summary>
					<ul class="tc-liste">
						{#each liste.terminees as tache (tache.cle)}
							<LigneDeTache {tache} jour={data.jour} {gestes} />
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	{/snippet}
</Coquille>
