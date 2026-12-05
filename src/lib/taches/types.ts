/**
 * LA FORME D'UNE TÂCHE AFFICHÉE — partagée par le serveur, la page, l'accueil et le
 * rail. Un module sans dépendance : il entre dans le graphe du navigateur sans y tirer
 * la base.
 */
import type { DateDeTache, TacheDatee } from './jours';

/** Une tâche telle que la page, l'accueil et un outil externe la lisent. */
export interface TacheAffichee extends TacheDatee {
	/** Unique dans la liste : `a:` suivi de l'identifiant pour une tâche autonome. */
	readonly cle: string;
	readonly origine: 'autonome';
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
