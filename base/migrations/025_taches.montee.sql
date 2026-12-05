-- LES TÂCHES AUTONOMES — celles qui ne vivent dans aucune note. Les tâches de note restent
-- dans le corps de leur note, et nulle part ailleurs. Un couple (source, référence externe)
-- désigne une tâche tenue par un outil externe : les deux ou aucun, et uniques par compte,
-- pour que le même envoi répété mette à jour au lieu de doubler.
CREATE TABLE taches (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	compte_id uuid NOT NULL REFERENCES comptes(id) ON DELETE CASCADE,
	titre text NOT NULL,
	echeance date,
	faite_le timestamptz,
	contexte text,
	source text,
	reference_externe text,
	cree_le timestamptz NOT NULL DEFAULT now(),
	modifie_le timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT taches_titre_longueur CHECK (char_length(btrim(titre)) BETWEEN 1 AND 500),
	CONSTRAINT taches_source_et_reference CHECK ((source IS NULL) = (reference_externe IS NULL)),
	CONSTRAINT taches_reference_unique UNIQUE (compte_id, source, reference_externe)
);

CREATE INDEX taches_compte_idx ON taches (compte_id, faite_le, echeance);
