/**
 * `/taches` — LA PAGE « TÂCHES », ET LES QUATRE ACTIONS QU'UN OUTIL EXTERNE EMPLOIE
 * COMME UN NAVIGATEUR : créer, modifier, cocher, supprimer.
 *
 * L'OPTION FERMÉE, LA PAGE ET SES ACTIONS RÉPONDENT 404 — la même réponse qu'une adresse
 * qui n'existe pas. Rien n'est effacé : la rallumer retrouve les tâches.
 *
 * Le chargeur rend, pour chaque tâche autonome, `source`, `referenceExterne`, `faiteA` et
 * `modifieLe` : un outil externe sait ainsi ce qui a changé depuis son dernier passage.
 */
import { error, fail } from '@sveltejs/kit';
import { basePartagee } from '$lib/base/acces';
import { MESSAGE_INTROUVABLE } from '$lib/donnees/rangement';
import {
	cocherUneTache,
	creerUneTache,
	ErreurDeTache,
	gestionDesTachesActive,
	lecteurDeFormulaire,
	lireMesTaches,
	modifierUneTache,
	supprimerUneTache,
	type LecteurDeChamps
} from '$lib/donnees/taches';
import {
	ecrireUneTacheDeNote,
	renommerUneTacheDeNote,
	TacheDeNoteIntrouvable,
	type DesignationDeTacheDeNote
} from '$lib/donnees/taches-de-note';
import type { Identite } from '$lib/droits/resolution';
import { moteurPartage } from '$lib/recherche/acces';
import { aujourdhui, estUneDateDeTache } from '$lib/taches/jours';
import type { Actions, PageServerLoad } from './$types';

async function ouvrir(locals: App.Locals): Promise<void> {
	if (locals.identite.type !== 'authentifie') error(404, MESSAGE_INTROUVABLE);
	if (!(await gestionDesTachesActive(basePartagee()))) error(404, MESSAGE_INTROUVABLE);
}

export const load: PageServerLoad = async ({ locals }) => {
	await ouvrir(locals);
	const maintenant = new Date();
	return {
		jour: aujourdhui(maintenant),
		taches: await lireMesTaches(basePartagee(), locals.identite, maintenant)
	};
};

/**
 * UNE ACTION, SON REFUS. Une saisie invalide sort en 400 avec son message ; une tâche
 * d'un autre compte, ou qui n'existe pas, en 404 — sans dire laquelle des deux.
 */
function agir<T>(
	geste: (
		base: ReturnType<typeof basePartagee>,
		identite: Identite,
		lire: LecteurDeChamps
	) => Promise<T>
) {
	return async ({ locals, request }: { locals: App.Locals; request: Request }) => {
		await ouvrir(locals);
		const lire = lecteurDeFormulaire(await request.formData());
		try {
			return { tache: await geste(basePartagee(), locals.identite, lire) };
		} catch (e) {
			if (e instanceof ErreurDeTache) {
				if (e.statut === 404) error(404, MESSAGE_INTROUVABLE);
				return fail(400, { erreur: e.message });
			}
			throw e;
		}
	};
}

/**
 * UNE TÂCHE DE NOTE est désignée par `note` (l'identifiant de la note), `registre` et
 * `id`. Ses gestes passent par l'écriture ciblée ; elle ne se supprime que dans sa note.
 */
function tacheDeNote(lire: LecteurDeChamps): DesignationDeTacheDeNote | null {
	const note = lire('note');
	if (note === undefined || note === '') return null;
	const id = lire('id') ?? '';
	if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new ErreurDeTache(400, 'Tâche inconnue.');
	return { note, registre: lire('registre') === 'operationnel' ? 'operationnel' : 'reference', id };
}

async function surUneNote(geste: () => Promise<void>): Promise<null> {
	try {
		await geste();
		return null;
	} catch (e) {
		if (e instanceof TacheDeNoteIntrouvable) throw new ErreurDeTache(404, 'Tâche introuvable.');
		throw e;
	}
}

function echeanceSoumise(lire: LecteurDeChamps): string | null | undefined {
	const brut = lire('echeance');
	if (brut === undefined) return undefined;
	if (brut === '') return null;
	if (!estUneDateDeTache(brut)) throw new ErreurDeTache(400, 'La date doit s’écrire AAAA-MM-JJ.');
	return brut;
}

export const actions: Actions = {
	creer: agir((base, identite, lire) => creerUneTache(base, identite, lire)),
	modifier: agir(async (base, identite, lire) => {
		const cible = tacheDeNote(lire);
		if (cible === null) return modifierUneTache(base, identite, lire);
		const maintenant = new Date();
		const titre = lire('titre')?.trim();
		const echeance = echeanceSoumise(lire);
		if (titre !== undefined) {
			if (titre === '' || titre.length > 500)
				throw new ErreurDeTache(400, 'Le titre doit compter de 1 à 500 caractères.');
			await surUneNote(() =>
				renommerUneTacheDeNote(base, moteurPartage(), identite, cible, titre, maintenant)
			);
		}
		if (echeance !== undefined) {
			await surUneNote(() => ecrireUneTacheDeNote(base, identite, cible, { echeance }, maintenant));
		}
		return null;
	}),
	cocher: agir((base, identite, lire) => {
		const cible = tacheDeNote(lire);
		if (cible === null) return cocherUneTache(base, identite, lire);
		const faite = lire('faite');
		if (faite !== 'oui' && faite !== 'non')
			throw new ErreurDeTache(400, 'Champ « faite » : oui ou non.');
		return surUneNote(() =>
			ecrireUneTacheDeNote(base, identite, cible, { faite: faite === 'oui' }, new Date())
		);
	}),
	supprimer: agir((base, identite, lire) => {
		if (tacheDeNote(lire) !== null)
			throw new ErreurDeTache(400, 'Une tâche de note se supprime dans sa note.');
		return supprimerUneTache(base, identite, lire);
	})
};
