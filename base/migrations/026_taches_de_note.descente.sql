CREATE OR REPLACE FUNCTION versions_refuser_reecriture() RETURNS trigger AS $corps$
BEGIN
	RAISE EXCEPTION
		'RG-M07-02 : une version est immuable — % refusé sur versions', TG_OP
		USING ERRCODE = 'restrict_violation';
END;
$corps$ LANGUAGE plpgsql;
DROP INDEX notes_auteurs_de_taches;
ALTER TABLE notes DROP COLUMN taches_de_note;
