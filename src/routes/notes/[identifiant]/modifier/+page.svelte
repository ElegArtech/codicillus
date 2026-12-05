<script lang="ts">
	import { resolve } from '$app/paths';
	/**
	 * `/notes/{identifiant}/modifier` — V-17 Éditeur d'une note, modification. Six
	 * propriétés viennent de la base, dont la NOTE REPRISE — celle que l'adresse désigne.
	 *
	 * LE CORPS RÉDIGÉ ENTRE DANS L'ÉCRAN PAR LE CONVERTISSEUR UNIQUE : `data.corps` porte
	 * le document canonique du registre Référence, `data.corpsRendu` en est le HTML. Sans
	 * propriété pour le recevoir, la vue écrivait l'extrait d'une procédure de
	 * démonstration, que le câblage remplaçait APRÈS le montage — flash avec JavaScript,
	 * contenu PERMANENT sans lui. Le câblage monte l'éditeur sur le MÊME document, et la
	 * sérialisation passe par `serialiserEnMarkdown()`, le convertisseur unique : le texte
	 * posé est celui que la soumission renverra si rien n'est frappé.
	 *
	 * LE RANGEMENT SERVI EST CELUI DE LA BASE : sans lui, la vue retombait sur les
	 * constantes du jeu de semence. `horsDePorteeDeLEditeur` reste non montré — la liste
	 * est vide quand la note s'ouvre entière, et aucun nœud du gel ne l'accueillerait.
	 */
	import { onMount } from 'svelte';
	import Vue from '../../../../vues/V-17.svelte';
	import '../../../../vues/V-17.css';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { cablerLEditeur } from '$lib/cablage/formulaires';
	import { monterLEditeur } from '$lib/edition/editeur-client';
	import { deposerImageDansLaNote } from '$lib/edition/images-client';
	import {
		cablerLesGestesDEdition,
		resolveurDuCorpusServi,
		DOCUMENT_VIDE,
		type GestesCables,
		peindreLeRefusDEdition
	} from '$lib/edition/gestes';
	import {
		cablerLeBrouillonLocal,
		cleDeBrouillon,
		type BrouillonCable
	} from '$lib/edition/brouillon';
	import { cablerLAvertissementDeDoublon } from '$lib/edition/doublons';
	import { adresseDeNote } from '$lib/rangement/adresses';
	import type { ActionData, PageData } from './$types';

	const { data, form }: { data: PageData; form: ActionData } = $props();

	/* LE COMPTE RÉEL, ET L'UNIVERS DE LA NOTE. Le repli était `MOI` de
	   `seeds/corpus.ts` : la pastille nommait « Karim Belhadj » et le fil
	   d'Ariane plaçait la note dans l'univers du jeu de démonstration. Le
	   gabarit racine sert le compte connecté ; sans lui — il n'y en a pas — le
	   compte est VIDE, jamais celui des maquettes. `universDuCompte` est ici
	   l'univers du domaine PORTEUR : c'est lui que le fil rend en modification,
	   aux côtés du domaine de la note. */
	const compte = $derived(page.data.compte ?? { nom: '', initiales: '', role: '', domaine: '' });

	let formulaire: HTMLFormElement;
	/** LE BROUILLON LOCAL — `RG-NF-02`. Câblé au montage, effacé par la soumission qui aboutit. */
	let brouillon: BrouillonCable | null = null;

	/**
	 * L'ENREGISTREMENT ABOUTI EFFACE LE BROUILLON. Un refus le GARDE : c'est le moment
	 * où il sert, et l'effacer là ferait perdre le travail que le refus vient de
	 * refuser d'écrire.
	 */
	const surEnvoi: SubmitFunction = () => {
		return async ({ result, update }) => {
			if (result.type === 'error') {
				peindreLeRefusDEdition(formulaire, {
					motif: 'Enregistrement impossible. Votre saisie est conservée ; réessayez.'
				});
				return;
			}
			if (result.type === 'redirect' || result.type === 'success') brouillon?.effacer();
			await update({ reset: false });
		};
	};

	/**
	 * LE REFUS D'ENREGISTREMENT SE VOIT — il était muet : `400 { motif: … }` et
	 * l'écran ne disait rien, ni message, ni témoin, ni foyer. Les deux blocs du gel
	 * — `#erreur-titre`, `#erreur-dossier` — existaient depuis le début.
	 */
	$effect(() => {
		if (formulaire === undefined) return;
		peindreLeRefusDEdition(formulaire, form ?? null);
	});

	/**
	 * L'ÉDITEUR REÇOIT LE DOCUMENT CANONIQUE, pas une transposition : il entre par
	 * `noeudDepuisDocument()` et en ressort par `documentDepuisNoeud()`, de sorte que
	 * ce qui est réenregistré sans une frappe est identique à ce qui a été ouvert.
	 */
	onMount(() => {
		const zone = formulaire.querySelector<HTMLElement>('#redaction');
		/* LE NŒUD ENTRE LES DEUX CÂBLAGES — voir `/notes/nouvelle`, même raison :
		   l'éditeur est monté avant les gestes et ne peut pas s'y référer. */
		let gestes: GestesCables | null = null;
		const editeur =
			zone === null
				? null
				: monterLEditeur(zone, data.corps, formulaire, {
						surChangement: () => {
							gestes?.signalerUneModification();
							brouillon?.signaler();
						},
						identifiantDeNote: page.params['identifiant'] ?? '',
						taches: (page.data as { taches?: unknown }).taches != null,
						deposerImage: (fichier) =>
							deposerImageDansLaNote(page.params['identifiant'] ?? '', fichier)
					});
		/* PAS DE `rechargerSurDomaine` ICI, ET C'EST VOULU. Changer de domaine doit
		   refaire l'arbre des dossiers — sans quoi déplacer une note est impossible
		   —, mais un rechargement de page jetterait le corps en cours de rédaction.
		   V-17 suit désormais la valeur vive du sélecteur et refait l'arbre
		   elle-même ; le dossier repris tombe, comme l'aide du champ le promet. */
		const defaire = cablerLEditeur(formulaire, {
			/* LE RÉFÉRENTIEL ET L'ÉTAT DE FICHE — sans le premier, `#m-fiche` reste
			   inerte et sa valeur n'est pas soumise ; sans le second, l'écran rouvre
			   une fiche sur « Aucun — note simple » et l'enregistrement la
			   dépouille de son type. */
			typesFiche: data.typesFiche,
			ficheDeDepart:
				data.noteModifiee.typeFiche === undefined
					? null
					: { type: data.noteModifiee.typeFiche, proprietes: data.proprietesDeFiche },
			surSaisie: () => gestes?.signalerUneModification(),
			...(editeur === null
				? {}
				: { editeur: () => editeur.document(), ouverture: () => editeur.ouverture() })
		});
		gestes = cablerLesGestesDEdition(formulaire, {
			document: () => editeur?.document() ?? data.corps ?? DOCUMENT_VIDE,
			resoudre: resolveurDuCorpusServi(data.notes),
			/* « Annuler » ramène à la LECTURE de la note qu'on modifiait — la
			   destination que `docs/routes.md` donne à cette famille, et celle
			   qu'un enregistrement réussi emprunte déjà. */
			retour: data.requete
				? resolve('/console/requetes/[identifiant]', { identifiant: data.requete.id })
				: adresseDeNote(page.params['identifiant'] ?? '')
		});
		/* LE BROUILLON LOCAL — et ici il est PROPOSÉ, jamais imposé : la note en base
		   porte peut-être le travail d'un autre, et `enregistreeLe` dit à l'avis si le
		   brouillon lui est antérieur. */
		brouillon =
			editeur === null
				? null
				: cablerLeBrouillonLocal(formulaire, {
						cle: cleDeBrouillon(data.empreinteDuCompte, page.params['identifiant'] ?? ''),
						document: () => editeur.document(),
						remplacer: (document) => editeur.remplacer(document),
						ouverture: () => editeur.ouverture(),
						poserLOuverture: (etat) => editeur.poserLOuverture(etat),
						enregistreeLe: data.enregistreeLe
					});

		/* L'AVERTISSEMENT DE DOUBLON — la note qu'on modifie est exclue de la
		   comparaison : elle ressemble à elle-même par construction. */
		const defaireLesDoublons = cablerLAvertissementDeDoublon(formulaire, {
			notes: data.notes,
			adresse: (id) => adresseDeNote(id),
			exclure: String(data.noteModifiee.id)
		});
		if (page.url.searchParams.get('ajouter') === 'image') editeur?.ajouterUneImage();

		return () => {
			defaireLesDoublons();
			brouillon?.defaire();
			gestes?.defaire();
			defaire();
			editeur?.detruire();
		};
	});
</script>

<!-- LE REFUS NE DOIT PAS EMPORTER LE BROUILLON — mesuré le 25/08/2026.
     Sans amélioration progressive, la soumission fait une navigation complète :
     la réponse 400 réaffiche l'écran NEUF, et le titre, le corps, les
     étiquettes, le type de fiche et ses valeurs sont perdus. `peindreLeRefusDEdition()`
     n'avait alors plus de champ où se poser, et le refus d'une propriété
     obligatoire ne pouvait pas être « signalé à l'endroit du champ »
     (`BRIEF-VUES.md:973`) : le champ n'existait plus. Avec elle, la soumission
     part en arrière-plan, le document reste, et le refus se peint dessus. -->
<form method="POST" use:enhance={surEnvoi} bind:this={formulaire} style="display:contents">
	<Vue
		requete={data.requete}
		domaines={page.data.domaines}
		universDuCompte={data.noteModifiee.univers}
		dossiersParDomaine={data.dossiersParDomaine}
		{compte}
		vecteur={data.vecteur}
		notes={data.notes}
		noteModifiee={data.noteModifiee}
		corps={data.corpsRendu}
		typesNote={data.typesNote}
		typesFiche={data.typesFiche}
		templates={data.templates}
		dernierEnregistrement={data.dernierEnregistrement}
	/>
</form>
