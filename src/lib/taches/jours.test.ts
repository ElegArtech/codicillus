import { describe, expect, it } from 'vitest';
import {
	aujourdhui,
	choixDEcheance,
	decalerLeJour,
	estUneDateDeTache,
	grouperLesTaches,
	joursEntre,
	lundiSuivant,
	pastilleDEcheance,
	tachesAFaire,
	tachesDeLAccueil
} from './jours';

const t = (cle: string, echeance: string | null, faiteLe: string | null = null) => ({
	cle,
	echeance,
	faiteLe
});

describe('les jours des tâches', () => {
	it('aujourd’hui suit le fuseau du produit, pas celui du serveur', () => {
		expect(aujourdhui(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
		expect(aujourdhui(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
	});

	it('reconnaît une vraie date de calendrier', () => {
		expect(estUneDateDeTache('2026-02-28')).toBe(true);
		expect(estUneDateDeTache('2026-02-30')).toBe(false);
		expect(estUneDateDeTache('2026-2-3')).toBe(false);
		expect(estUneDateDeTache(null)).toBe(false);
	});

	it('décale à travers les mois et le changement d’heure', () => {
		expect(decalerLeJour('2026-10-24', 2)).toBe('2026-10-26');
		expect(decalerLeJour('2026-12-31', 1)).toBe('2027-01-01');
		expect(joursEntre('2026-12-04', '2026-12-02')).toBe(-2);
	});

	it('lundi suivant n’est jamais le jour même', () => {
		expect(lundiSuivant('2026-12-04')).toBe('2026-12-07');
		expect(lundiSuivant('2026-12-07')).toBe('2026-12-14');
		expect(lundiSuivant('2026-12-06')).toBe('2026-12-07');
	});

	it('les pastilles disent le retard, le jour et la date', () => {
		const jour = '2026-12-04';
		expect(pastilleDEcheance('2026-12-02', jour)).toEqual({
			texte: 'En retard de 2 j',
			ton: 'retard'
		});
		expect(pastilleDEcheance(jour, jour).ton).toBe('jour');
		expect(pastilleDEcheance('2026-12-07', jour).texte).toBe('Lun. 7 déc.');
		expect(pastilleDEcheance('2027-01-15', jour).texte).toBe('Ven. 15 janv.');
		expect(pastilleDEcheance(null, jour)).toEqual({ texte: 'Ajouter une date', ton: 'vide' });
	});

	it('groupe sans afficher de groupe vide, et range les terminées récentes', () => {
		const jour = '2026-12-04';
		const r = grouperLesTaches(
			[
				t('a', '2026-12-03'),
				t('b', '2026-12-01'),
				t('c', jour),
				t('d', '2026-12-11'),
				t('e', '2026-12-12'),
				t('f', null),
				t('g', jour, '2026-12-04'),
				t('h', jour, '2026-10-01')
			],
			jour
		);
		expect(r.groupes.map((g) => [g.cle, g.taches.map((x) => x.cle)])).toEqual([
			['retard', ['b', 'a']],
			['aujourdhui', ['c']],
			['semaine', ['d']],
			['plus-tard', ['e']],
			['sans-date', ['f']]
		]);
		expect(r.terminees.map((x) => x.cle)).toEqual(['g']);
		expect([r.ouvertes, r.duJour, r.enRetard]).toEqual([6, 1, 2]);
	});

	it('une tâche qu’on vient de cocher reste en place', () => {
		const r = grouperLesTaches([t('a', '2026-12-04', '2026-12-04')], '2026-12-04', new Set(['a']));
		expect(r.groupes[0]?.taches.map((x) => x.cle)).toEqual(['a']);
		expect(r.terminees).toEqual([]);
	});

	it('l’accueil montre trois lignes : retards, jour, puis sept jours', () => {
		const jour = '2026-12-04';
		const liste = [
			t('loin', '2027-01-01'),
			t('sem', '2026-12-06'),
			t('jour', jour),
			t('ret', '2026-12-01'),
			t('sd', null)
		];
		expect(tachesDeLAccueil(liste, jour).map((x) => x.cle)).toEqual(['ret', 'jour', 'sem']);
		expect(tachesDeLAccueil([t('sd', null)], jour)).toEqual([]);
		expect(tachesAFaire(liste, jour)).toBe(2);
	});

	it('l’invite propose cinq choix, aujourd’hui en premier', () => {
		const choix = choixDEcheance('2026-12-04');
		expect(choix.map((c) => c.cle)).toEqual([
			'aujourdhui',
			'demain',
			'lundi',
			'choisir',
			'sans-date'
		]);
		expect(choix[0]).toMatchObject({ date: '2026-12-04', detail: 'ven. 4 déc.' });
		expect(choix[2]).toMatchObject({ date: '2026-12-07', detail: '7 déc.' });
	});
});
