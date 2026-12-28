import { describe, expect, it } from 'vitest';
import { dossiersDeTete } from './deplacement';
import type { LigneDeDossier } from './rangement';

const ligne = (id: string, parentId: string | null, profondeur: number): LigneDeDossier =>
	({ id, parentId, domaineId: 'd', nom: id, profondeur, position: 0 }) as LigneDeDossier;
const LIGNES = [
	ligne('racine', null, 1),
	ligne('a', 'racine', 2),
	ligne('a1', 'a', 3),
	ligne('a2', 'a1', 4),
	ligne('b', 'racine', 2)
];

describe('les dossiers qu’un lot déplace vraiment', () => {
	it('un dossier choisi avec son ancêtre suit cet ancêtre', () => {
		expect(dossiersDeTete(LIGNES, ['a2', 'a', 'b'])).toEqual(['a', 'b']);
	});
	it('deux dossiers sans lien partent tous les deux', () => {
		expect(dossiersDeTete(LIGNES, ['a1', 'b', 'b'])).toEqual(['a1', 'b']);
	});
});
