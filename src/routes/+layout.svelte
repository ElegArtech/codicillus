<script lang="ts">
	// Enveloppe provisoire — lot T-002.
	// La coquille applicative réelle (navigation, en-tête, panneaux) est le lot
	// T-016, adossée à la maquette V-37. Rien n'est anticipé ici.

	// Le socle. Importé ici, et ici seulement : la mise en page racine est le point
	// d'entrée global de SvelteKit, et un import de feuille depuis un `<script>`
	// n'est pas encapsulé par le compilateur Svelte. `src/socle.css` est extrait
	// mécaniquement du premier bloc `<style>` de la maquette V-07 par
	// `pnpm socle:extraire` ; il ne s'édite pas (ADR-002).
	import '../socle.css';
	import '../vues/Requetes.css';
	/* Les tâches : la page, le segment de l'accueil, l'entrée du rail et l'invite de
	   date de l'éditeur. Montée ici parce que ces quatre lieux n'ont pas de vue commune. */
	import '../vues/Taches.css';
	/* LA FEUILLE DE LA PALETTE — montée ici parce que la palette l'est : une
	   superposition invoquée depuis n'importe quelle route ne peut pas dépendre de la
	   feuille de la vue courante. C'est le bloc « palette » de `src/vues/V-09.css`,
	   recopié à la déclaration près (ADR-002). */
	import '../palette.css';
	/* LA FEUILLE DU DIAGRAMME RENDU — montée ici pour la même raison que la
	   palette : un diagramme s'affiche sur six vues, et aucune feuille de vue ne
	   les voit toutes. */
	import '../diagramme.css';
	import { onMount, setContext } from 'svelte';
	import Volets from '$lib/volets/Volets.svelte';
	import { page } from '$app/state';
	import PaletteDeRecherche from '$lib/coquille/PaletteDeRecherche.svelte';
	import { cablerLaCoquille } from '$lib/cablage/coquille';
	import { cablerLesTiroirs } from '$lib/coquille/tiroirs';
	import { observerLesDiagrammes } from '$lib/contenu/diagrammes';
	import { CLE_IDENTITE, type IdentiteDeCoquille } from '$lib/coquille/identite';
	import { formesDuMot } from '$lib/vocabulaire';
	import { titreDeLaPage } from '$lib/coquille/titre';
	import type { LayoutData } from './$types';

	let { children, data }: { children: import('svelte').Snippet; data: LayoutData } = $props();

	/**
	 * LE MOT RENOMMABLE, DÉRIVÉ UNE FOIS ET ICI SEULEMENT.
	 *
	 * `$lib/vocabulaire.ts` calculait ses quatre formes À L'IMPORT : une constante de
	 * module, figée au chargement et partagée par toutes les requêtes du serveur, ne
	 * peut pas suivre une configuration — et `RG-M14-09` promet un recalcul immédiat.
	 *
	 * Les QUATRE FORMES descendent, pas le mot brut : dix-sept composants
	 * rappelleraient sinon `pluriel()` et `initialeMinuscule()` chacun de son côté.
	 * `$derived` plutôt qu'un accesseur qui recalcule à chaque lecture.
	 *
	 * La page d'erreur peut être rendue sans données de gabarit — le mot vaut alors
	 * `Fiche`.
	 */
	const vocabulaire = $derived(formesDuMot(data.motFiche ?? ''));

	/**
	 * L'IDENTITÉ RÉELLE DESCEND PAR CONTEXTE, ET D'ICI SEULEMENT.
	 *
	 * `Coquille.svelte` exige une propriété `compte` ; les vues la remplissent depuis
	 * `MOI` de `seeds/corpus.ts` et aucune route ne la passait — la barre supérieure
	 * affichait le même compte pour tout le monde.
	 *
	 * Le contexte plutôt que la propriété : trente `+page.svelte` qui recopieraient
	 * chacun le même passage divergeraient au premier oubli (`P-35`). La coquille lit
	 * le contexte quand il existe, et retombe sur sa propriété sinon.
	 */
	setContext<IdentiteDeCoquille>(CLE_IDENTITE, {
		get compte() {
			return data.compte;
		},
		get administrateur() {
			return data.administrateur;
		},
		get univers() {
			/* La page d'erreur peut être rendue sans données de gabarit. */
			return data.univers ?? [];
		},
		get domaines() {
			return data.domaines ?? [];
		},
		/* LES FEUILLES DE L'ARBRE DU RAIL — les notes, lues une fois par le
		   gabarit racine. Elles venaient de la propriété `notes` que chaque vue
		   passait, c'est-à-dire du corpus de SA page : l'arbre changeait de
		   contenu d'un écran à l'autre. Vide sur la page d'erreur. */
		get notes() {
			return data.notes ?? [];
		},
		/* LES DOSSIERS RÉELS DU RAIL — leur table est la seule source qui puisse
		   conserver un dossier vide dans la navigation. */
		get dossiers() {
			return data.dossiers ?? [];
		},
		/* LES CINQ DERNIÈRES NOTES CONSULTÉES PAR CE COMPTE. Le gel en écrit cinq
		   en dur ; les servir aurait annoncé à chacun les lectures des autres.
		   Vide sans session et sans consultation : la section ne se rend pas. */
		get recents() {
			return data.recents ?? [];
		},
		/* La version du paquet, pas le `1.0.0` du jeu de semence. `null` sur la
		   page d'erreur, qui peut être rendue sans données de gabarit. */
		get version() {
			return data.version ?? null;
		},
		/* LE NOM DE L'ORGANISATION, LU SUR LA TABLE `parametres` — pas la
		   « Direction technique » que huit vues écrivaient en dur, et que toute
		   autre organisation lisait comme un fait sur SON instance. Un accesseur,
		   comme les autres membres : le renommage fait en console descend sans
		   que le contexte soit réémis. Chaîne vide sur une instance qui ne s'est
		   pas nommée, et sur la page d'erreur, qui peut être rendue sans données
		   de gabarit — les vues rendent alors « Codicillus » seul, le nom du
		   LOGICIEL, qui n'est pas concerné. */
		get nomOrganisation() {
			return data.nomOrganisation ?? '';
		},
		/* AUCUNE SOURCE N'EXISTE — aucune table ne porte l'instant de la dernière
		   synchronisation. Constante, et non un accesseur sur `data` : il n'y a
		   rien à suivre. `V-07.svelte` lit ce `null` et n'émet pas la ligne
		   « Dernière synchronisation … » du pied, plutôt que la date fabriquée du
		   jeu de semence. */
		synchro: null,
		/* LE RATTACHEMENT DÉCIDE DE CE QUE LA BARRE ÉMET. Les deux entrées du
		   menu « Créer » qui exigent un domaine étaient servies puis retirées
		   par le câblage, après hydratation : `P-09` les veut absentes, donc
		   non émises. La page d'erreur peut être rendue sans données de
		   gabarit — la coquille retombe alors sur son rendu par défaut. */
		get rangement() {
			return data.rangement;
		},
		/* LE MOT DE M14.7, LU SUR LA TABLE `parametres` — pas celui du jeu de
		   démonstration. Un accesseur, comme les autres membres : la configuration
		   change, `data` change, et les quinze vues qui affichent le mot suivent
		   sans que le contexte soit réémis. */
		get vocabulaire() {
			return vocabulaire;
		},
		/* LES IDENTIFIANTS D'ADRESSE DES UNIVERS ET DES DOMAINES, PAR LEUR NOM —
		   lus en base par le chargeur racine, dans les requêtes qu'il émettait
		   déjà pour le rail. Les vues ne reçoivent que des noms d'affichage et
		   composaient l'adresse en les slugifiant ; l'identifiant, lui, est
		   persisté et ne suit pas les renommages (`RG-M12-11`), et renommer un
		   univers ou un domaine rendait donc 404 toutes ses adresses. Un
		   accesseur, comme les autres membres : la table suit une navigation sans
		   que le contexte soit réémis. Absente sur la page d'erreur et pour
		   l'anonyme, qui n'ont pas de données de gabarit — la composition retombe
		   alors sur la dérivation du nom. */
		get designations() {
			return data.designations;
		},
		/* L'ENTRÉE « TÂCHES » DU RAIL ET SON NOMBRE — `null` quand l'option est
		   éteinte, et sur la page d'erreur. */
		get taches() {
			return data.taches ?? null;
		}
	});

	/**
	 * LA PALETTE DE RECHERCHE RAPIDE — V-09, montée ici et ici seulement.
	 *
	 * `docs/routes.md:206` : « aucune adresse », « montée sur toutes les routes portant
	 * la coquille ». La mise en page racine est le seul endroit qui les voit toutes, et
	 * le seul qui sache s'il y a une session : sans session il n'y a pas de coquille,
	 * donc pas de palette, et le champ de recherche public a son propre câblage.
	 *
	 * `Ctrl` `K` ET LE CLIC SUR LE CHAMP DE LA BARRE MÈNENT AU MÊME GESTE, et c'est ici
	 * qu'ils se rejoignent : la palette écoute le raccourci elle-même — elle seule sait
	 * qu'elle est déjà ouverte, cas où `UC-M02-01` veut un focus replacé et non une
	 * fermeture — et le câblage de la coquille lui passe le clic. Les deux
	 * NAVIGUAIENT vers `/recherche` : le contexte était perdu à chaque recherche.
	 *
	 * `onMount` de l'enfant court AVANT celui du parent : la référence est posée quand
	 * le câblage la lit.
	 */
	let palette: ReturnType<typeof PaletteDeRecherche> | undefined = $state();

	/**
	 * LA COQUILLE EST CÂBLÉE ICI, ET UNE SEULE FOIS.
	 *
	 * Sa barre supérieure est rendue par trente-quatre vues, et ses boutons portent
	 * des comportements que `ARB-011` retire des transcriptions. Aucun n'était
	 * câblé : la façon la plus évidente de créer une note ne créait rien, et se
	 * déconnecter demandait de taper l'adresse à la main.
	 *
	 * La mise en page racine est le seul endroit qui les voit tous. Le câblage y est
	 * délégué sur le document, donc insensible au changement de page.
	 */
	/**
	 * LES DIAGRAMMES SONT RENDUS ICI, ET UNE SEULE FOIS.
	 *
	 * Le serveur émet la SOURCE d'un diagramme dans `<pre class="mermaid">`
	 * (`rendu.ts`) et l'éditeur en émet un identique dans sa vue de nœud ; le
	 * dessin, lui, est l'affaire du navigateur. Personne ne l'y faisait : `mermaid`
	 * était en dépendance et n'était importé nulle part, une note qui décrivait un
	 * schéma en affichait le texte, et « Agrandir » ouvrait une boîte vide.
	 *
	 * Ici plutôt que dans chacune des six routes qui affichent un corps rédigé —
	 * celle qu'on oublierait n'aurait pas de dessin. Le moteur n'est chargé que
	 * s'il y a un diagramme à l'écran.
	 */
	onMount(() => observerLesDiagrammes(document));

	/**
	 * LES TIROIRS DE LA COQUILLE — le rail sous 1024 px, la colonne de contexte sous
	 * 1180 px. Ici plutôt que dans chaque route : les seuils appartiennent à la
	 * coquille, et la mise en page racine est le seul endroit qui les voit toutes.
	 */
	onMount(() => cablerLesTiroirs(document));

	onMount(() =>
		cablerLaCoquille(document, {
			rangement: data.rangement,
			administrateur: data.administrateur,
			/* `P-03` — « Nouvelle note » et « Importer des fichiers » ne mènent nulle
			   part tant que l'appelant ne peut écrire nulle part. Même verdict que la
			   garde des deux routes, et il vient d'ici. */
			ecriture: data.ecriture,
			ouvrirLaPalette: data.session ? () => palette?.ouvrir() : undefined
		})
	);

	/**
	 * L'ÉCRAN COURANT, NOMMÉ SUR `<html>` — la suite de ce que pose
	 * `src/hooks.server.ts` au rendu.
	 *
	 * Chaque feuille de vue est portée par `@scope (html[data-route="…"])` : sans
	 * cet attribut, aucune ne s'applique. Le routeur charge la feuille de la vue
	 * VISÉE dès le clic et n'ouvre la vue qu'une fois sa donnée arrivée ; tant que
	 * l'attribut n'a pas basculé, cette feuille ne touche pas l'écran qu'on regarde
	 * encore. Il bascule ICI, dans le même passage que le remplacement du contenu :
	 * le style et le balisage de la nouvelle vue arrivent donc sur la même image.
	 *
	 * `$effect` et non `onMount` : la valeur change à chaque navigation, pas une
	 * fois. La route est nulle sur la page d'erreur — l'attribut vaut alors la
	 * chaîne vide, et aucune feuille de vue ne s'applique, ce qui est exact : la
	 * page d'erreur porte la sienne par la tête du document.
	 */
	$effect(() => {
		document.documentElement.dataset.route = page.route.id ?? '';
	});

	/* Le titre de l'onglet — `$lib/coquille/titre`. Une erreur ne nomme rien de ce
	   qu'elle cache. */
	const titre = $derived(
		page.error
			? (page.status === 404 ? 'Introuvable' : 'Erreur') + ' · Codicillus'
			: titreDeLaPage(page.route.id, page.data)
	);
</script>

<svelte:head>
	{#if titre !== null}<title>{titre}</title>{/if}
</svelte:head>

<Volets
	session={data.session ?? false}
	compte={data.compte?.courriel ?? ''}
	ecriture={data.ecriture ?? false}>{@render children()}</Volets
>

{#if data.session}<PaletteDeRecherche bind:this={palette} ecriture={data.ecriture} />{/if}
