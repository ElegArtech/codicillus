/**
 * LA FORME D'UNE TÂCHE AFFICHÉE — partagée par le serveur, la page, l'accueil et le
 * rail. Un module sans dépendance : il entre dans le graphe du navigateur sans y tirer
 * la base.
 */
import type { DateDeTache, TacheDatee } from './jours';

/** La note d'une tâche de note — son nom, et le lien qui ouvre la note sur la tâche. */
export interface NoteDeTache {
	readonly identifiant: string;
	readonly titre: string;
	readonly registre: 'reference' | 'operationnel';
	readonly adresse: string;
}

/** Une tâche telle que la page, l'accueil et un outil externe la lisent. */
export interface TacheAffichee extends TacheDatee {
	/** Unique dans la liste : `a:` pour une tâche autonome, `n:` pour une tâche de note. */
	readonly cle: string;
	readonly origine: 'autonome' | 'note';
	/** La note qui porte la tâche, `null` pour une tâche autonome. */
	readonly note?: NoteDeTache | null;
	readonly id: string;
	readonly titre: string;
	readonly echeance: DateDeTache | null;
	readonly faiteLe: DateDeTache | null;
	readonly contexte: string | null;
	/** La case est active : l'appelant peut modifier la tâche. */
	readonly modifiable: boolean;
	/** « Supprimer » est offert à l'écran : tâche autonome sans source externe. */
	readonly supprimable: boolean;
	readonly source: string | null;
	readonly referenceExterne: string | null;
	/** L'instant exact où elle a été faite, pour un outil externe. */
	readonly faiteA: string | null;
	readonly modifieLe: string;
}
