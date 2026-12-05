-- LES TÂCHES DE NOTE, DÉRIVÉES PAR LA BASE.
--
-- Une tâche de note vit dans le corps, et nulle part ailleurs : une case `taskItem` qui
-- porte un `id`. Cette colonne générée en porte les ATTRIBUTS (id, coche, échéance, date
-- de fin) pour les deux registres, sur le modèle de `liens_internes` (migration 015).
-- Elle n'est jamais écrite par le produit. `$.**` peut rendre deux fois le même nœud :
-- la lecture dédoublonne par `id`.

ALTER TABLE notes
	ADD COLUMN taches_de_note jsonb
		GENERATED ALWAYS AS (
			jsonb_path_query_array(
				corps_reference,
				'$.** ? (@.type == "taskItem" && exists(@.attrs.id)).attrs'
			)
			|| coalesce(
				jsonb_path_query_array(
					corps_operationnel,
					'$.** ? (@.type == "taskItem" && exists(@.attrs.id)).attrs'
				),
				'[]'::jsonb
			)
		) STORED;

CREATE INDEX notes_auteurs_de_taches ON notes (auteur_id) WHERE taches_de_note <> '[]'::jsonb;

-- LA VERSION COURANTE SUIT L'ÉTAT DES TÂCHES. Cocher ou dater depuis la liste ne crée pas
-- de version (le plafond en chasserait les vraies), mais met à jour la tâche dans la
-- dernière version. La version reste immuable pour tout le reste : seule l'écriture
-- ciblée, qui le déclare dans sa transaction, peut toucher ses deux corps, et rien d'autre.
CREATE OR REPLACE FUNCTION versions_refuser_reecriture() RETURNS trigger AS $corps$
BEGIN
	IF TG_OP = 'UPDATE'
		AND coalesce(current_setting('codicillus.ecriture_de_tache', true), '') = 'oui'
		AND NEW.id = OLD.id AND NEW.note_id = OLD.note_id AND NEW.numero = OLD.numero
		AND NEW.le = OLD.le AND NEW.auteur_id = OLD.auteur_id AND NEW.resume = OLD.resume
		AND NEW.ajout = OLD.ajout AND NEW.retrait = OLD.retrait AND NEW.titre = OLD.titre
		AND NEW.cree_le = OLD.cree_le
	THEN
		RETURN NEW;
	END IF;
	RAISE EXCEPTION
		'RG-M07-02 : une version est immuable — % refusé sur versions', TG_OP
		USING ERRCODE = 'restrict_violation';
END;
$corps$ LANGUAGE plpgsql;
