DROP TRIGGER notes_extrait_oublie ON notes;
DROP FUNCTION oublier_l_extrait_d_une_note();
ALTER TABLE notes DROP COLUMN extrait;
