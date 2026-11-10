-- L'EXTRAIT D'UNE NOTE, GARDÉ EN BASE. Toute liste de notes relisait le corps entier de
-- chaque note pour en tirer deux cents caractères : 43 Mo de JSON par page de dossier sur
-- l'instance de recette, près d'une seconde de calcul par requête. L'extrait se calcule
-- dans l'application (`extraitDuCorps`) ; la base ne fait que le garder, et l'oublier
-- dès que le corps de Référence change. Une colonne vide se recalcule à la lecture
-- suivante. Aucune écriture du produit n'a donc à le tenir à jour.
ALTER TABLE notes ADD COLUMN extrait text;

CREATE FUNCTION oublier_l_extrait_d_une_note() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
	IF NEW.corps_reference IS DISTINCT FROM OLD.corps_reference THEN
		NEW.extrait := NULL;
	END IF;
	RETURN NEW;
END;
$$;

CREATE TRIGGER notes_extrait_oublie
	BEFORE UPDATE OF corps_reference ON notes
	FOR EACH ROW
	EXECUTE FUNCTION oublier_l_extrait_d_une_note();
