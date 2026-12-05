/**
 * LES TÂCHES DANS L'ÉDITEUR.
 *
 *  1. « Liste de tâches » (bouton ou commande `/`) crée la case et ouvre l'invite au
 *     curseur : Aujourd'hui (présélectionné), Demain, Lundi, Choisir une date, Sans date.
 *  2. Entrée dans l'invite date la tâche ; « Sans date » en fait une tâche sans date ; Échap
 *     laisse une simple case ; taper du texte ferme l'invite, date « Aujourd'hui », et le
 *     caractère tapé n'est pas perdu.
 *  3. La date reste en pastille au bout de la ligne ; un clic la change. Une simple case
 *     offre « Ajouter une date », qui la transforme en tâche.
 *  4. Entrée à la fin d'une tâche crée une tâche de même date, sans invite ; à la fin d'une
 *     simple case, une simple case ; sur une ligne vide, sort de la liste.
 *
 * Cocher une tâche pose sa date de fin, la décocher l'efface. « Aujourd'hui » vient de
 * `taches/jours.ts`, le seul endroit où il se calcule.
 */
import { mount, unmount } from 'svelte';
import { Plugin, PluginKey, TextSelection, type Command, type EditorState } from '@tiptap/pm/state';
import type { EditorView, NodeView } from '@tiptap/pm/view';
import type { Node as NoeudProseMirror, NodeType, Schema } from '@tiptap/pm/model';
import { liftListItem, splitListItem, wrapInList } from '@tiptap/pm/schema-list';
import { nouvelIdDeTache } from '../contenu/taches';
import { aujourdhui, pastilleDEcheance, type DateDeTache } from '../taches/jours';
import InviteDEcheance from '../taches/InviteDEcheance.svelte';

interface AttributsDeCase {
	checked: boolean;
	id: string | null;
	echeance: string | null;
	faiteLe: string | null;
}

type ModeDInvite = 'creation' | 'changement';

interface EtatDInvite {
	/** La position de la case, suivie à travers les transactions. */
	readonly pos: number;
	readonly mode: ModeDInvite;
}

const CLE = new PluginKey<EtatDInvite | null>('taches');

export interface OutilsDesTaches {
	readonly plugin: Plugin;
	/** Le bouton « Liste de tâches » et la commande `/`. */
	readonly creer: Command;
	/** Entrée dans une case. */
	readonly entree: Command;
	/** Majuscule + Tab dans une case. */
	readonly remonter: Command;
	detruire(): void;
}

function jourCourant(): DateDeTache {
	return aujourdhui(new Date());
}

export function outilsDesTaches(schema: Schema, actives: boolean): OutilsDesTaches {
	const tache = schema.nodes['taskItem'] as NodeType;
	const liste = schema.nodes['taskList'] as NodeType;
	let vueCourante: EditorView | null = null;
	let porteur: HTMLDivElement | null = null;
	let invite: { clavier: (e: KeyboardEvent) => boolean } | null = null;
	let ouverte: EtatDInvite | null = null;

	const caseA = (etat: EditorState, pos: number): NoeudProseMirror | null => {
		const n = etat.doc.nodeAt(pos);
		return n !== null && n.type === tache ? n : null;
	};

	const poser = (vue: EditorView, pos: number, attrs: Partial<AttributsDeCase>): void => {
		const n = caseA(vue.state, pos);
		if (n === null) return;
		vue.dispatch(vue.state.tr.setNodeMarkup(pos, undefined, { ...n.attrs, ...attrs }));
	};

	const fermer = (vue: EditorView | null, avecTransaction = true): void => {
		if (invite !== null) {
			void unmount(invite as Record<string, unknown>);
			invite = null;
		}
		porteur?.ownerDocument.defaultView?.cancelAnimationFrame(image);
		porteur?.remove();
		porteur = null;
		ouverte = null;
		if (avecTransaction && vue !== null && !vue.isDestroyed && CLE.getState(vue.state) !== null) {
			vue.dispatch(vue.state.tr.setMeta(CLE, null));
		}
	};

	/** Le choix de l'invite : la case devient une tâche, avec cette date ou sans date. */
	const choisir = (vue: EditorView, date: DateDeTache | null): void => {
		const etat = CLE.getState(vue.state);
		if (etat === null || etat === undefined) return;
		const n = caseA(vue.state, etat.pos);
		fermer(vue);
		if (n === null) return;
		const attrs = n.attrs as AttributsDeCase;
		poser(vue, etat.pos, { id: attrs.id ?? nouvelIdDeTache(), echeance: date });
		vue.focus();
	};

	/**
	 * L'invite SUIT SA CASE tant qu'elle est ouverte : un avis qui apparaît au-dessus de
	 * l'éditeur, le défilement ou le clavier du téléphone déplacent la ligne. Elle reste
	 * dans la largeur de l'écran.
	 */
	let image = 0;
	const placer = (vue: EditorView): void => {
		const etat = CLE.getState(vue.state);
		if (porteur === null || vue.isDestroyed || etat === null || etat === undefined) return;
		const fenetre = vue.dom.ownerDocument.defaultView;
		const coords = vue.coordsAtPos(Math.min(etat.pos + 2, vue.state.doc.content.size));
		const largeur = porteur.offsetWidth;
		const maximum = (fenetre?.innerWidth ?? 0) - largeur - 8;
		porteur.style.left = `${Math.max(8, Math.min(coords.left, maximum))}px`;
		const hauteur = porteur.offsetHeight;
		const ecran = fenetre?.innerHeight ?? 0;
		/* Trop bas pour tenir sous la ligne : l'invite passe au-dessus. */
		const dessous = coords.bottom + 6 + hauteur <= ecran - 8 || coords.top - hauteur - 6 < 8;
		porteur.style.top = `${dessous ? coords.bottom + 6 : coords.top - hauteur - 6}px`;
		image = fenetre?.requestAnimationFrame(() => placer(vue)) ?? 0;
	};

	const ouvrir = (vue: EditorView, pos: number, mode: ModeDInvite): void => {
		fermer(vue);
		const n = caseA(vue.state, pos);
		if (n === null) return;
		/* La sélection est posée DANS la case : l'invite se ferme dès qu'elle en sort. */
		const tr = vue.state.tr.setMeta(CLE, { pos, mode });
		const dedans = caseDeLaSelection(vue.state);
		if (dedans === null || dedans.pos !== pos) {
			tr.setSelection(TextSelection.near(tr.doc.resolve(pos + n.nodeSize - 1), -1));
		}
		vue.dispatch(tr);
		ouverte = { pos, mode };
		const document = vue.dom.ownerDocument;
		porteur = document.createElement('div');
		porteur.className = 'tc-invite-flottante';
		document.body.append(porteur);
		placer(vue);
		invite = mount(InviteDEcheance, {
			target: porteur,
			props: {
				jour: jourCourant(),
				actuelle: (n.attrs as AttributsDeCase).echeance,
				legende: mode === 'creation' ? 'simple case' : 'fermer',
				foyer: false,
				onchoisir: (date: DateDeTache | null) => choisir(vue, date),
				onfermer: () => {
					fermer(vue);
					vue.focus();
				}
			}
		}) as unknown as { clavier: (e: KeyboardEvent) => boolean };
	};

	/** La case qui contient la sélection, et sa position. */
	const caseDeLaSelection = (
		etat: EditorState
	): { noeud: NoeudProseMirror; pos: number } | null => {
		const { $from } = etat.selection;
		for (let d = $from.depth; d > 0; d -= 1) {
			const n = $from.node(d);
			if (n.type === tache) return { noeud: n, pos: $from.before(d) };
		}
		return null;
	};

	const creer: Command = (etat, envoyer, vue) => {
		if (!wrapInList(liste)(etat, envoyer)) return false;
		if (envoyer !== undefined && vue !== undefined && actives) {
			/* L'invite s'ouvre APRÈS que la case existe : la transaction vient de partir. */
			queueMicrotask(() => {
				const trouvee = caseDeLaSelection(vue.state);
				if (trouvee !== null) ouvrir(vue, trouvee.pos, 'creation');
			});
		}
		return true;
	};

	const entree: Command = (etat, envoyer) => {
		const { $from } = etat.selection;
		if ($from.depth < 2 || $from.node(-1).type !== tache) return false;
		const attrs = $from.node(-1).attrs as AttributsDeCase;
		const suivants: AttributsDeCase =
			attrs.id === null
				? { checked: false, id: null, echeance: null, faiteLe: null }
				: { checked: false, id: nouvelIdDeTache(), echeance: attrs.echeance, faiteLe: null };
		const scinde = splitListItem(tache, suivants)(
			etat,
			envoyer &&
				((tr) => {
					const $n = tr.selection.$from;
					if ($n.depth >= 2 && $n.node(-1).type === tache) {
						tr.setNodeMarkup($n.before(-1), undefined, suivants);
					}
					envoyer(tr);
				})
		);
		if (scinde) return true;
		/* Une ligne vide : on sort de la liste. */
		return liftListItem(tache)(etat, envoyer);
	};

	const remonter: Command = liftListItem(tache);

	class VueDeCase implements NodeView {
		dom: HTMLLIElement;
		contentDOM: HTMLDivElement;
		private readonly coche: HTMLInputElement;
		private readonly pastille: HTMLButtonElement;
		private noeud: NoeudProseMirror;

		constructor(
			noeud: NoeudProseMirror,
			private readonly vue: EditorView,
			private readonly position: () => number | undefined
		) {
			this.noeud = noeud;
			const document = vue.dom.ownerDocument;
			this.dom = document.createElement('li');
			this.dom.setAttribute('data-type', 'taskItem');
			const etiquette = document.createElement('label');
			etiquette.contentEditable = 'false';
			this.coche = document.createElement('input');
			this.coche.type = 'checkbox';
			this.coche.addEventListener('mousedown', (e) => e.preventDefault());
			this.coche.addEventListener('click', (e) => {
				e.preventDefault();
				const pos = this.position();
				if (pos === undefined) return;
				const a = this.noeud.attrs as AttributsDeCase;
				poser(this.vue, pos, { checked: !a.checked });
			});
			etiquette.append(this.coche);
			this.contentDOM = document.createElement('div');
			this.pastille = document.createElement('button');
			this.pastille.type = 'button';
			this.pastille.contentEditable = 'false';
			this.pastille.addEventListener('mousedown', (e) => e.preventDefault());
			this.pastille.addEventListener('click', (e) => {
				e.preventDefault();
				const pos = this.position();
				if (pos !== undefined) ouvrir(this.vue, pos, 'changement');
			});
			this.dom.append(etiquette, this.contentDOM);
			if (actives) this.dom.append(this.pastille);
			this.rendre();
		}

		private rendre(): void {
			const a = this.noeud.attrs as AttributsDeCase;
			this.dom.setAttribute('data-checked', a.checked ? 'true' : 'false');
			if (a.id === null) this.dom.removeAttribute('data-id');
			else this.dom.setAttribute('data-id', a.id);
			this.coche.checked = a.checked;
			this.coche.setAttribute('aria-label', a.id === null ? 'Case à cocher' : 'Tâche faite');
			if (a.id === null) {
				this.pastille.className = 'tc-pastille tc-pastille--vide tc-editeur__ajout';
				this.pastille.textContent = 'Ajouter une date';
				this.pastille.hidden = a.checked;
				return;
			}
			const { texte, ton } = pastilleDEcheance(a.echeance, jourCourant());
			this.pastille.className = 'tc-pastille tc-pastille--' + ton + ' tc-editeur__pastille';
			this.pastille.textContent = a.echeance === null ? 'Sans date' : texte;
			this.pastille.hidden = a.checked;
		}

		update(noeud: NoeudProseMirror): boolean {
			if (noeud.type !== tache) return false;
			this.noeud = noeud;
			this.rendre();
			return true;
		}

		stopEvent(evenement: Event): boolean {
			const cible = evenement.target as Node | null;
			return cible !== null && (this.coche.contains(cible) || this.pastille.contains(cible));
		}

		ignoreMutation(mutation: MutationRecord | { type: 'selection'; target: Node }): boolean {
			return mutation.type !== 'selection' && !this.contentDOM.contains(mutation.target);
		}
	}

	const plugin = new Plugin<EtatDInvite | null>({
		key: CLE,
		state: {
			init: () => null,
			apply(tr, valeur) {
				const meta = tr.getMeta(CLE) as EtatDInvite | null | undefined;
				if (meta !== undefined) return meta;
				if (valeur === null) return null;
				const pos = tr.mapping.mapResult(valeur.pos);
				return pos.deleted ? null : { ...valeur, pos: pos.pos };
			}
		},
		view: (vue) => {
			vueCourante = vue;
			return {
				update: (v) => {
					if (ouverte === null) return;
					const etat = CLE.getState(v.state);
					/* La case a disparu, ou la sélection l'a quittée : l'invite se ferme comme
					   par Échap — une simple case en création, rien de changé sinon. */
					const dedans = caseDeLaSelection(v.state);
					if (etat === null || etat === undefined || dedans === null || dedans.pos !== etat.pos) {
						fermer(v, false);
					}
				},
				destroy: () => fermer(null)
			};
		},
		props: {
			nodeViews: {
				taskItem: (noeud, vue, position) => new VueDeCase(noeud, vue, position)
			},
			handleKeyDown(vue, evenement) {
				if (invite === null || ouverte === null) return false;
				if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(evenement.key)) {
					return invite.clavier(evenement);
				}
				/* Taper directement : la tâche est datée d'aujourd'hui, et le caractère
				   passe à ProseMirror — rien n'est perdu. */
				const imprimable =
					evenement.key.length === 1 &&
					!evenement.ctrlKey &&
					!evenement.metaKey &&
					!evenement.altKey;
				if (imprimable && ouverte.mode === 'creation') choisir(vue, jourCourant());
				else if (imprimable) fermer(vue);
				return false;
			}
		},
		appendTransaction(transactions, _avant, apres) {
			if (!transactions.some((t) => t.docChanged)) return null;
			const jour = jourCourant();
			let tr = null as ReturnType<EditorState['tr']['setNodeMarkup']> | null;
			apres.doc.descendants((n, pos) => {
				if (n.type !== tache) return true;
				const a = n.attrs as AttributsDeCase;
				let suite: AttributsDeCase | null = null;
				if (a.id === null && (a.echeance !== null || a.faiteLe !== null)) {
					suite = { ...a, echeance: null, faiteLe: null };
				} else if (a.id !== null && a.checked && a.faiteLe === null) {
					suite = { ...a, faiteLe: jour };
				} else if (a.id !== null && !a.checked && a.faiteLe !== null) {
					suite = { ...a, faiteLe: null };
				}
				if (suite !== null) tr = (tr ?? apres.tr).setNodeMarkup(pos, undefined, suite);
				return true;
			});
			return tr;
		}
	});

	return {
		plugin,
		creer,
		entree,
		remonter,
		detruire: () => fermer(vueCourante)
	};
}
