# Utiliser Codicillus

## Premiers pas sur une instance vide

1. Se connecter avec le premier administrateur créé pendant l'installation.
2. Ouvrir **Console → Univers** et créer un univers, par exemple « Exploitation ».
3. Ouvrir **Console → Domaines**, choisir cet univers et créer un domaine.
4. Ouvrir le domaine, puis créer une note. Ajouter des dossiers si le rangement le nécessite.
5. Rédiger le registre Référence, enregistrer, puis vérifier la note après relecture.

La console permet aussi de créer les comptes, les types de fiches, les types de relations et les
modèles de note. Aucun contenu de démonstration n'est nécessaire pour utiliser l'application.

## Organiser les connaissances

Un **univers** regroupe des **domaines**. Un domaine contient des notes, éventuellement rangées dans
des dossiers imbriqués jusqu'à dix niveaux. Les **étiquettes** permettent de retrouver des sujets
transversaux sans déplacer les notes.

Une **fiche** est une note portant un type et des propriétés structurées : application, serveur,
équipement réseau ou contact, selon les types créés sur l'instance. Les relations qualifient les
liens entre notes, par exemple « héberge » ou « dépend de ».

Les modules disponibles dans un domaine se règlent dans la console. Les signets regroupent les
liens externes ; la cartographie et la modélisation permettent d'explorer les relations.

## Référence et Opérationnel

Chaque note possède un registre **Référence**. Un registre **Opérationnel** peut le compléter avec
les étapes à suivre, commandes et points de contrôle. Les deux contenus se modifient séparément et
peuvent avoir des durées de validité et des dates de vérification différentes.

L'éditeur permet notamment les titres, listes, tâches, tableaux, blocs de code, liens, images et
schémas. Enregistrer conserve le contenu et son historique. Vérifier atteste une relecture ; ce
n'est pas la même action qu'enregistrer une modification.

## Lire la vivacité

| État | Sens |
|---|---|
| À jour | La prochaine échéance est encore éloignée |
| Bientôt à vérifier | L'échéance approche, ou tombe aujourd'hui |
| À vérifier | L'échéance est dépassée depuis peu |
| À revoir | Le retard est plus important, ou une révision a été demandée |
| Obsolète | La durée de retard a atteint le dernier seuil |

Le signal concerne le registre affiché. La vivacité indique le temps écoulé et les demandes de
révision ; elle ne garantit pas l'exactitude du contenu. Un utilisateur habilité peut vérifier le
registre après relecture. Les [règles détaillées](vivacite.md) expliquent le calcul et les seuils.

## Gérer ses tâches

La gestion des tâches est une option de l'instance, désactivée par défaut. L'administrateur
l'active dans **Console → Configuration**, groupe « Tâches ». Désactivée, l'entrée « Tâches »
de la navigation, le segment « À faire » de l'accueil et la page `/taches` disparaissent ; rien
n'est effacé, et la réactiver retrouve les tâches et leurs dates.

Une fois l'option active :

- l'entrée **Tâches** apparaît en haut de la navigation, avec le nombre de tâches en retard ou
  prévues aujourd'hui ;
- l'accueil montre un segment **À faire** : trois tâches au plus, les retards d'abord, puis
  celles du jour et des sept jours suivants. On y coche sur place et on y ajoute une tâche en
  une ligne ;
- la page **Tâches** réunit toutes les tâches ouvertes, groupées : En retard, Aujourd'hui,
  Dans les 7 jours, Plus tard, Sans date. Cliquer sur le titre le renomme, cliquer sur la
  pastille change la date. Une tâche cochée reste quelques secondes en place avec « Annuler »,
  puis rejoint « Terminées récemment », qui garde trente jours.

Chaque compte voit ses propres tâches, et les tâches des notes dont il est l'auteur.
« Aujourd'hui » se calcule dans le fuseau Europe/Paris, partout.

### Les tâches dans une note

Dans l'éditeur, le bouton **Liste de tâches** ouvre une petite invite au curseur : Aujourd'hui,
Demain, Lundi, Choisir une date…, Sans date. Les flèches et Entrée choisissent ; taper
directement le texte date la tâche d'aujourd'hui ; Échap laisse une **simple case**, sans date
ni suivi. Entrée à la fin d'une tâche en crée une autre à la même date ; Entrée sur une ligne
vide sort de la liste. La pastille d'une tâche change sa date ; « Ajouter une date » transforme
une simple case en tâche.

Une tâche de note apparaît dans la page **Tâches** avec le nom de sa note, qui ouvre la note
sur sa ligne. Elle se coche depuis la liste ou directement dans la note en lecture, si le
compte peut modifier la note ; sinon la case reste inactive. Une note que le compte ne peut
pas lire n'apparaît pas. Une tâche de note ne se supprime que dans sa note.

Cocher une tâche ou changer sa date ne crée pas de version et ne change ni la date de
modification ni la vivacité de la note : la version courante est mise à jour. Renommer une
tâche depuis la liste modifie le texte de la note et crée une version. Une case cochée depuis
la liste pendant que la note est ouverte dans l'éditeur reste cochée à l'enregistrement, sauf
si l'éditeur a lui-même changé cette case.

En Markdown, une tâche porte ses repères à la fin de sa ligne : 📅 pour l'échéance, ✅ pour la
date de fin, 🆔 pour son identifiant, par exemple `- [ ] Relancer 📅 2026-12-10 🆔 k3v9x2m1qa`.
À l'import, une case qui porte 📅 ou 🆔 devient une tâche ; une case sans repère reste une
simple case.

### Synchroniser avec un outil externe

La page `/taches` expose quatre actions de formulaire qu'un script authentifié appelle comme un
navigateur : il se connecte par le formulaire de `/connexion`, garde le cookie de session, et
envoie ses requêtes `POST` avec l'en-tête `Origin` de l'instance.

| Action | Champs |
|---|---|
| `?/creer` | `titre`, `echeance` (AAAA-MM-JJ, vide pour aucune), `contexte`, `source` et `reference_externe` (ensemble ou pas du tout), `faite` (`oui` ou `non`, facultatif) |
| `?/modifier` | `id`, puis les seuls champs à changer : `titre`, `echeance`, `contexte` |
| `?/cocher` | `id`, `faite` (`oui` ou `non`) |
| `?/supprimer` | `id` |

Une tâche de note se désigne par `note` (l'identifiant de la note), `registre` (`reference` ou
`operationnel`) et `id` (l'identifiant de la tâche) au lieu du seul `id`. Elle accepte
`modifier` (`titre`, `echeance`) et `cocher` ; `supprimer` répond 400.

Un `creer` dont le couple `source` et `reference_externe` existe déjà pour ce compte met la tâche
à jour au lieu de la doubler. Le chargeur de la page (`/taches/__data.json`) rend pour chaque
tâche `source`, `referenceExterne`, `faiteA` et `modifieLe`, ce qui permet au script de savoir
ce qui a changé depuis son passage précédent. Une tâche qui porte une `source` ne se supprime pas
depuis l'écran, puisqu'elle reviendrait au passage suivant ; le script, lui, peut la supprimer.

## Retrouver et relier les notes

La recherche par mots-clés accepte des filtres selon le périmètre et les droits du compte.
La palette de recherche permet un accès rapide depuis la navigation. Les relations et les liens
internes offrent un autre chemin pour parcourir le corpus.

## Importer et exporter

L'import accepte du Markdown et du texte. Les PDF, images et tableurs XLS, XLSX et ODS peuvent
être importés directement dans un domaine ou un dossier : chaque fichier apparaît dans
l'arborescence et s'ouvre dans la zone de lecture, sans devoir le joindre à une note existante.
L'import d'un dossier conserve leur rangement.

La lecture des tableurs permet de changer de feuille, parcourir toutes les lignes et colonnes par
défilement continu et agrandir la grille. Sélectionner une cellule permet de lire sa valeur complète.
Elle affiche les valeurs enregistrées, sans recalcul des formules. Le téléchargement conserve le
fichier original, avec sa mise en forme et ses graphiques.

Le service de conversion ajoute les formats DOCX et PPTX. Le résultat d'une conversion dépend de
la structure du fichier ; vérifier les notes obtenues avant de les considérer comme une référence.

L'interface d'import permet de choisir le rangement et de consulter les résultats par fichier.
Les exports se trouvent dans la console. Un export de contenu facilite un transfert de corpus ;
la sauvegarde complète de l'instance relève de la [procédure d'exploitation](exploitation.md).

## Comptes, droits et publication

L'administrateur gère les comptes et l'accès à la console. Les droits de dossier se transmettent
dans l'arborescence, avec priorité au droit explicite le plus proche. Les actions proposées dans
l'interface dépendent des droits effectifs.

Les notes internes demandent un accès autorisé. Une note publique doit aussi être publiée pour
être accessible sans connexion, et reste soumise aux règles du périmètre public.
Ne pas confondre la visibilité d'une note avec le caractère public du code source de Codicillus.

## Historique et profil

L'historique permet de retrouver les versions et les vérifications d'une note. La comparaison
montre les différences entre versions ; la restauration remet un ancien contenu en service selon
les droits du compte.

Le profil permet de modifier les informations personnelles et le mot de passe. Les nouveaux
comptes créés depuis la console doivent changer leur mot de passe temporaire à la première connexion.
