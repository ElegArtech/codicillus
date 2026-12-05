import { describe, expect, it } from 'vitest';
import { analyserDocument } from './document';
import { analyserMarkdown, serialiserEnMarkdown } from './markdown';
import {
	etatDesTaches,
	etatDesTachesSoumis,
	fusionnerLesTaches,
	modifierLaTache,
	renommerLaTache,
	renouvelerLesIdsDeTache,
	tachesDuDocument
} from './taches';

type Attrs = { checked: boolean; id?: string; echeance?: string | null; faiteLe?: string | null };
const tache = (texte: string, attrs: Attrs) => ({
	type: 'taskItem',
	attrs:
		attrs.id === undefined
			? { checked: attrs.checked }
			: { echeance: null, faiteLe: null, ...attrs },
	content: [{ type: 'paragraph', content: [{ type: 'text', text: texte }] }]
});
const doc = (...cases: unknown[]) =>
	analyserDocument({ type: 'doc', content: [{ type: 'taskList', content: cases }] });

const base = doc(
	tache('Prévenir', { checked: false, id: 'a1', echeance: '2026-12-06' }),
	tache('Arrêter', { checked: false, id: 'b2' }),
	tache('Simple', { checked: false })
);

describe('les tâches d’un document', () => {
	it('ne compte que les cases qui portent un identifiant', () => {
		expect(tachesDuDocument(base).map((t) => t.titre)).toEqual(['Prévenir', 'Arrêter']);
	});
	it('ne rend un identifiant en double qu’une fois', () => {
		const d = doc(
			tache('Un', { checked: false, id: 'x' }),
			tache('Deux', { checked: true, id: 'x' })
		);
		expect(tachesDuDocument(d)).toHaveLength(1);
		expect(tachesDuDocument(d)[0]?.titre).toBe('Un');
	});
});

describe('l’écriture ciblée', () => {
	it('coche, date la fin, et ne touche à rien d’autre', () => {
		const d = modifierLaTache(base, 'b2', { faite: true }, '2026-12-05');
		const t = tachesDuDocument(d!);
		expect(t[1]).toMatchObject({ checked: true, faiteLe: '2026-12-05' });
		expect(t[0]).toMatchObject({ checked: false, echeance: '2026-12-06', faiteLe: null });
	});
	it('décocher efface la date de fin', () => {
		const coche = modifierLaTache(base, 'a1', { faite: true }, '2026-12-05')!;
		const d = modifierLaTache(coche, 'a1', { faite: false }, '2026-12-07')!;
		expect(tachesDuDocument(d)[0]).toMatchObject({ checked: false, faiteLe: null });
	});
	it('change l’échéance, ou la retire', () => {
		const d = modifierLaTache(base, 'a1', { echeance: null }, '2026-12-05')!;
		expect(tachesDuDocument(d)[0]?.echeance).toBeNull();
	});
	it('rend null pour une tâche absente', () => {
		expect(modifierLaTache(base, 'zz', { faite: true }, '2026-12-05')).toBeNull();
	});
	it('renomme le premier bloc', () => {
		const d = renommerLaTache(base, 'b2', 'Arrêter le service')!;
		expect(tachesDuDocument(d)[1]?.titre).toBe('Arrêter le service');
	});
});

describe('la note ouverte dans l’éditeur', () => {
	const ouverture = etatDesTaches(base);
	const enBase = modifierLaTache(base, 'a1', { faite: true }, '2026-12-05')!;

	it('garde la coche faite depuis la liste quand l’éditeur n’y a pas touché', () => {
		const fusion = fusionnerLesTaches(base, enBase, ouverture);
		expect(tachesDuDocument(fusion)[0]).toMatchObject({ checked: true, faiteLe: '2026-12-05' });
	});
	it('laisse l’éditeur l’emporter sur une case qu’il a changée', () => {
		const saisi = modifierLaTache(base, 'a1', { echeance: '2026-12-31' }, '2026-12-05')!;
		const fusion = fusionnerLesTaches(saisi, enBase, ouverture);
		expect(tachesDuDocument(fusion)[0]).toMatchObject({ checked: false, echeance: '2026-12-31' });
	});
	it('prend le corps saisi tel quel sans état d’ouverture', () => {
		expect(fusionnerLesTaches(base, enBase, null)).toBe(base);
	});
	it('relit un état soumis, et refuse ce qui n’en est pas un', () => {
		expect(etatDesTachesSoumis(JSON.stringify(ouverture))).toEqual(ouverture);
		expect(etatDesTachesSoumis('pas du JSON')).toBeNull();
		expect(etatDesTachesSoumis('{"a":{"checked":"oui"}}')).toEqual({});
	});
});

describe('les identifiants neufs', () => {
	it('régénère un doublon et garde le premier', () => {
		const d = doc(
			tache('Un', { checked: false, id: 'x' }),
			tache('Deux', { checked: false, id: 'x' })
		);
		const ids = tachesDuDocument(renouvelerLesIdsDeTache(d, 'doublons')).map((t) => t.id);
		expect(ids[0]).toBe('x');
		expect(new Set(ids).size).toBe(2);
	});
	it('donne à chaque tâche un identifiant neuf en mode « tous »', () => {
		const ids = tachesDuDocument(renouvelerLesIdsDeTache(base, 'tous')).map((t) => t.id);
		expect(ids).not.toContain('a1');
		expect(ids).not.toContain('b2');
	});
});

describe('le Markdown des tâches', () => {
	it('écrit les repères et les relit à l’identique', () => {
		const d = modifierLaTache(base, 'b2', { faite: true }, '2026-12-05')!;
		const md = serialiserEnMarkdown(d);
		expect(md).toContain('- [ ] Prévenir 📅 2026-12-06 🆔 a1');
		expect(md).toContain('- [x] Arrêter ✅ 2026-12-05 🆔 b2');
		expect(md).toContain('- [ ] Simple');
		expect(analyserMarkdown(md)).toEqual(d);
	});
	it('une case importée sans repère reste une simple case', () => {
		expect(tachesDuDocument(analyserMarkdown('- [ ] Rien de daté\n'))).toHaveLength(0);
	});
	it('une case avec une échéance sans identifiant devient une tâche', () => {
		const t = tachesDuDocument(analyserMarkdown('- [ ] Relancer 📅 2026-12-10\n'));
		expect(t).toHaveLength(1);
		expect(t[0]).toMatchObject({ titre: 'Relancer', echeance: '2026-12-10' });
	});
});
