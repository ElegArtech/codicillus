/**
 * LES TÂCHES DE NOTE — des cases qui portent un `id`, dans le corps de la note et nulle
 * part ailleurs. Ce module ne lit et n'écrit que des documents canoniques : il sert au
 * serveur (écriture ciblée, fusion à l'enregistrement, liste) comme à l'éditeur.
 *
 * Tout ce qu'il rend repasse par `analyserDocument` : une transformation qui produirait
 * un document hors format lèverait ici plutôt que d'être écrite.
 */
import {
	analyserDocument,
	estUneTache,
	textes,
	type AttributsDeTache,
	type Bloc,
	type Document,
	type Tache
} from './document';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Un identifiant de tâche neuf : dix caractères, assez pour une note, lisibles en Markdown. */
export function nouvelIdDeTache(): string {
	const octets = new Uint8Array(10);
	crypto.getRandomValues(octets);
	return Array.from(octets, (o) => ALPHABET[o % ALPHABET.length]).join('');
}

/** L'état d'une tâche que la liste peut changer sans l'éditeur. */
export interface EtatDeTache {
	readonly checked: boolean;
	readonly echeance: string | null;
	readonly faiteLe: string | null;
}

export interface TacheDeDocument extends EtatDeTache {
	readonly id: string;
	/** Le texte du premier bloc de la case — ce que la liste affiche. */
	readonly titre: string;
}

type Noeud = { type: string; attrs?: Record<string, unknown>; content?: Noeud[] };

/** Parcourt tous les nœuds, en profondeur, dans l'ordre du document. */
function* noeuds(racine: Noeud): Generator<Noeud> {
	for (const enfant of racine.content ?? []) {
		yield enfant;
		yield* noeuds(enfant);
	}
}

/** Recopie l'arbre en appliquant `f` à chaque case, de haut en bas. */
function transformer(racine: Noeud, f: (tache: Noeud) => Noeud): Noeud {
	const copie: Noeud = racine.type === 'taskItem' ? f({ ...racine }) : { ...racine };
	if (copie.content !== undefined) copie.content = copie.content.map((n) => transformer(n, f));
	return copie;
}

function titreDeLaCase(tache: Tache): string {
	const premier: Bloc | undefined = tache.content[0];
	if (premier === undefined) return '';
	return [...textes(premier)].map((t) => t.text).join('');
}

/**
 * Les tâches d'un document, dans l'ordre. Un `id` en double n'est rendu qu'une fois :
 * c'est la première occurrence qui compte, comme pour l'écriture ciblée.
 */
export function tachesDuDocument(document: Document): readonly TacheDeDocument[] {
	const vues = new Set<string>();
	const rendues: TacheDeDocument[] = [];
	for (const n of noeuds(document as unknown as Noeud)) {
		if (n.type !== 'taskItem') continue;
		const tache = n as unknown as Tache;
		if (!estUneTache(tache.attrs) || vues.has(tache.attrs.id)) continue;
		vues.add(tache.attrs.id);
		rendues.push({
			id: tache.attrs.id,
			checked: tache.attrs.checked,
			echeance: tache.attrs.echeance,
			faiteLe: tache.attrs.faiteLe,
			titre: titreDeLaCase(tache)
		});
	}
	return rendues;
}

/** L'état des tâches, par `id` — ce que l'éditeur retient à l'ouverture. */
export function etatDesTaches(document: Document | null): Record<string, EtatDeTache> {
	const etat: Record<string, EtatDeTache> = {};
	if (document === null) return etat;
	for (const t of tachesDuDocument(document)) {
		etat[t.id] = { checked: t.checked, echeance: t.echeance, faiteLe: t.faiteLe };
	}
	return etat;
}

/** Lit un état soumis par le navigateur. Ce qui n'en est pas un vaut « aucun ». */
export function etatDesTachesSoumis(brut: unknown): Record<string, EtatDeTache> | null {
	let valeur = brut;
	if (typeof valeur === 'string') {
		if (valeur === '') return null;
		try {
			valeur = JSON.parse(valeur);
		} catch {
			return null;
		}
	}
	if (typeof valeur !== 'object' || valeur === null || Array.isArray(valeur)) return null;
	const etat: Record<string, EtatDeTache> = {};
	const date = (d: unknown): d is string | null =>
		d === null || (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
	for (const [id, e] of Object.entries(valeur as Record<string, unknown>)) {
		if (typeof e !== 'object' || e === null) continue;
		const { checked, echeance, faiteLe } = e as Record<string, unknown>;
		if (typeof checked !== 'boolean' || !date(echeance) || !date(faiteLe)) continue;
		etat[id] = { checked, echeance, faiteLe };
	}
	return etat;
}

function memeEtat(a: EtatDeTache, b: EtatDeTache): boolean {
	return a.checked === b.checked && a.echeance === b.echeance && a.faiteLe === b.faiteLe;
}

/**
 * LA NOTE OUVERTE DANS L'ÉDITEUR — l'enregistrement remplace tout le corps, et une tâche
 * cochée depuis la liste entre-temps serait décochée. Pour chaque `id` : si l'éditeur ne
 * l'a pas changé depuis l'ouverture, l'état en base est conservé ; s'il l'a changé,
 * l'éditeur l'emporte. Sans état d'ouverture, le corps saisi est pris tel quel.
 */
export function fusionnerLesTaches(
	saisi: Document,
	enBase: Document | null,
	ouverture: Record<string, EtatDeTache> | null
): Document {
	if (ouverture === null || enBase === null) return saisi;
	const base = etatDesTaches(enBase);
	let change = false;
	const fusionne = transformer(saisi as unknown as Noeud, (n) => {
		const attrs = n.attrs as unknown as Tache['attrs'];
		if (!estUneTache(attrs)) return n;
		const depart = ouverture[attrs.id];
		const actuel = base[attrs.id];
		if (depart === undefined || actuel === undefined) return n;
		if (!memeEtat(depart, attrs) || memeEtat(actuel, attrs)) return n;
		change = true;
		return { ...n, attrs: { ...attrs, ...actuel } };
	});
	return change ? analyserDocument(fusionne) : saisi;
}

/**
 * Les `id` neufs. `doublons` : seul un `id` déjà vu plus haut dans le document est
 * régénéré (un copier-coller dans la note). `tous` : chaque tâche en reçoit un neuf (une
 * note née d'un gabarit ou d'une copie). `dejaPris` évite de reprendre un `id` existant.
 */
export function renouvelerLesIdsDeTache(
	document: Document,
	mode: 'doublons' | 'tous',
	dejaPris: Iterable<string> = []
): Document {
	const vus = new Set<string>(mode === 'tous' ? dejaPris : []);
	let change = false;
	const neuf = (): string => {
		let id = nouvelIdDeTache();
		while (vus.has(id)) id = nouvelIdDeTache();
		return id;
	};
	const rendu = transformer(document as unknown as Noeud, (n) => {
		const attrs = n.attrs as unknown as Tache['attrs'];
		if (!estUneTache(attrs)) return n;
		if (mode === 'doublons' && !vus.has(attrs.id)) {
			vus.add(attrs.id);
			return n;
		}
		const id = neuf();
		vus.add(id);
		change = true;
		return { ...n, attrs: { ...attrs, id } };
	});
	return change ? analyserDocument(rendu) : document;
}

export interface ChangementDeTache {
	/** `true` coche et date la fin de `jour` ; `false` décoche et efface la date de fin. */
	readonly faite?: boolean;
	/** Une date, ou `null` pour « Sans date ». */
	readonly echeance?: string | null;
}

/**
 * L'ÉCRITURE CIBLÉE — le seul nœud dont l'`id` est visé change, et seulement ce que le
 * changement nomme. Rend `null` quand le document ne porte pas cette tâche.
 */
export function modifierLaTache(
	document: Document,
	id: string,
	changement: ChangementDeTache,
	jour: string
): Document | null {
	let trouvee = false;
	const rendu = transformer(document as unknown as Noeud, (n) => {
		const attrs = n.attrs as unknown as Tache['attrs'];
		if (trouvee || !estUneTache(attrs) || attrs.id !== id) return n;
		trouvee = true;
		const suite: AttributsDeTache = {
			...attrs,
			...(changement.faite === undefined
				? {}
				: changement.faite
					? { checked: true, faiteLe: attrs.checked ? (attrs.faiteLe ?? jour) : jour }
					: { checked: false, faiteLe: null }),
			...(changement.echeance === undefined ? {} : { echeance: changement.echeance })
		};
		return { ...n, attrs: { ...suite } };
	});
	return trouvee ? analyserDocument(rendu) : null;
}

/**
 * Le RENOMMAGE — le premier bloc de la case reçoit le nouveau texte, sans marque. C'est
 * une modification du contenu : l'appelant l'enregistre comme telle, avec sa version.
 */
export function renommerLaTache(document: Document, id: string, titre: string): Document | null {
	let trouvee = false;
	const rendu = transformer(document as unknown as Noeud, (n) => {
		const attrs = n.attrs as unknown as Tache['attrs'];
		if (trouvee || !estUneTache(attrs) || attrs.id !== id) return n;
		trouvee = true;
		const [premier, ...reste] = n.content ?? [];
		const paragraphe = { type: 'paragraph', content: [{ type: 'text', text: titre }] };
		if (premier !== undefined && premier.type !== 'paragraph') {
			return { ...n, content: [paragraphe, premier, ...reste] };
		}
		return { ...n, content: [paragraphe, ...reste] };
	});
	return trouvee ? analyserDocument(rendu) : null;
}
