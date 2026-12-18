# Parcours de démonstration — nouveautés Repousse

À suivre à l’écran avec la cliente. Version de travail sur l’ordinateur de Lenny, pas le site public.

Avant de commencer : ouvrir http://www.localhost. Les codes de connexion sont dans http://localhost:8025.

Compte à utiliser en premier : `superadmin@repousse.local`. Il a déjà les parcours adoptant et famille d’accueil, et une adhésion marquée à jour. Il voit donc les trois menus et l’administration.

Dire clairement : « Ce n’est pas encore en ligne. Sur le site public, créer un compte est encore bloqué, le code ne part pas. Ça se règle sur le serveur. »

## 1. Connexion

1. Aller sur http://www.localhost/auth/v2/login.
2. Montrer qu’il n’y a plus de bouton « clé d’identification ».
3. Montrer la phrase sous le titre : « Votre session reste ouverte 14 jours sur cet appareil. »
4. Saisir `superadmin@repousse.local`, continuer, choisir le code d’accès.
5. Lire le code dans Mailpit et le saisir.
6. Constater l’arrivée directe sur le profil, pas sur une page vide.

Si un mot de passe est proposé, montrer le bouton Afficher.

## 2. Le menu selon le parcours

Rester sur le superadmin.

Dans Mes ressources, montrer les trois entrées :

- Mes nurseries
- Distributions
- Projets de plantation

Dire : « Famille d’accueil = nurseries. Adoptant = distributions et projets. Les deux parcours = les trois menus. Tant que la demande n’est pas acceptée, le menu n’apparaît pas. »

Le parcours Bénévole n’est plus dans les réglages. Ne pas le chercher.

## 3. Profil

Sur http://www.localhost/membres/me, montrer le bouton **Je souhaite adhérer à Repousse à prix libre**. Il ouvre https://www.helloasso.com/associations/repousse.

Si le compte a déjà les parcours adoptant et famille d’accueil, les boutons « devenir famille d’accueil » et « devenir adoptant » ne s’affichent plus. Les pastilles Adoptant et Famille d’accueil restent.

## 4. Devenir famille d’accueil

Pour ne pas modifier le compte de démo, ouvrir les réglages et le formulaire sans forcément l’envoyer, ou l’envoyer puis le refuser ensuite.

1. Aller sur http://www.localhost/famille-accueil. Avec un compte membre, c’est l’entrée Devenir famille d’accueil du menu de gauche, des raccourcis de l’accueil ou du profil.
2. La page explique le rôle en trois points, puis montre le formulaire « Faire ma demande ». Une demande en cours ou acceptée s’affiche sur la même page.
3. Parcourir les cases : département 44, arrosage, ombre, pleine terre, mise à jour de la liste, soin des arbres, jauge, racines nues, carte, conservation des informations, lien vers repousse.org.
4. Montrer aussi l’adresse, le téléphone et le nombre de plants.
5. Si la demande est envoyée : Administration, Demandes de parcours. Ouvrir le détail et montrer les conditions cochées.
6. Dans Mailpit, montrer qu’un message « Nouvelle demande » est prêt pour desnouvelles.repousse@gmail.com. Dire qu’en local il n’arrive pas dans la vraie boîte.

## 5. Mettre à jour les stocks

1. Profil, onglet Nurseries, bouton Mettre à jour mes stocks.
2. Sur http://www.localhost/mes-nurseries, ajouter une espèce et une quantité.
3. Montrer Retirer sur une ligne de test, ou l’expliquer sans supprimer un stock utile.
4. Sur une ligne, cliquer Déposé à la clé des champs, choisir combien (par exemple 1 arbousier sur 10), puis Confirmer le dépôt. Il en reste 9 dans la nurserie.
5. En bas, montrer « Déjà déposés à la clé des champs ».
6. Si un projet adoptant existe déjà, montrer Donné en direct : choisir combien, chercher un nom, choisir le projet. Ces arbres quittent la nurserie et s’ajoutent au projet.

## 6. Dispo à la clé des champs

Menu Administration, Dispo à la clé des champs.

1. Montrer les arbres déposés.
2. Corriger une quantité, ou expliquer le champ.
3. Montrer Ajouter au stock : des arbres qui arrivent sans famille d’accueil.
4. Choisir une distribution et Verser ce stock dans la distribution.
5. Montrer plus bas « Déjà versés en distribution ».

Puis Administration, Familles d’accueil, Modifier la liste sur une nurserie. Dire que ça sert à corriger une nurserie créée en double.

## 7. Projet de plantation

Menu Projets de plantation, ou http://www.localhost/mes-projets.

1. Créer un projet : nom, adresse, niveau, paillage, type de lieu.
2. Dire que ça crée aussi la demande de parcours adoptant si elle n’existe pas encore. Aucun e-mail n’est plus envoyé à l’association pour ça.
3. Sur le projet, montrer Modifier (nom, adresse, nombre d’arbres souhaités).
4. Supprimer n’apparaît que tant que le projet n’a reçu aucun arbre. Ensuite, il reste dans l’historique de l’association.
5. Sur le projet, montrer « Comment vont vos arbres ? » : on indique environ combien ont repris (Tous, Les trois quarts, La moitié, Un quart, Aucun) ou le pourcentage exact, puis Envoyer. La ligne de l’année affiche « environ 75 % ont repris ».
6. En dessous de 100 %, la liste des raisons s’affiche : gel, canicule, maladie, arrosage, sol, faune, etc.
7. Une personne de l’ancien tableur qui se connecte avec la même adresse e-mail retrouve son projet dans Projets de plantation, avec la mention « Projet enregistré avant Baobab ». Elle n’a pas besoin d’en créer un nouveau, et ne peut pas le supprimer.
8. Côté administration, Projets de plantation a deux onglets : « Sur Baobab » et « Avant Baobab ».

## 7 bis. L’espace adhérent

Se connecter avec un compte membre (pas administrateur).

1. Accueil : quatre étapes dans l’ordre, Compléter votre profil, Adhérer, Décrire votre projet, Réserver. Le prénom et le nom se remplissent sur place.
2. Étape Adhérer : « J’ai déjà adhéré : vérifier » cherche tout de suite l’adhésion sur HelloAsso, avec l’adresse e-mail du compte. Si rien n’est trouvé, le message donne l’adresse cherchée. Baobab relit aussi HelloAsso toutes les 6 heures, et compte tous les formulaires d’adhésion de l’année.
3. Menu de gauche, sans sous-menu : Accueil, Projets de plantation, Distributions, Devenir famille d’accueil, puis « Mon compte » (Mon profil, Paramètres) et « Pour vous aider », une seule page avec le guide, le tutoriel, l’encyclopédie et leurs documents.
4. Paramètres : une seule page. Les pastilles en haut mènent à chaque rubrique.
5. Les listes d’espèces sont dans l’ordre alphabétique, y compris le stock de la clé des champs.

## 8. Distributions et jour J

1. Menu Distributions.
2. Dire : sans adhésion à jour, le bouton réserver est bloqué et un message HelloAsso s’affiche. Le compte de démo est à jour, donc la réservation est possible.
3. Ouvrir une distribution, bloc Remise du jour, ou le menu Remise des plants (visible pour un coordinateur).
4. Saisir une quantité récupérée et enregistrer.
5. Revenir sur le projet : la quantité apparaît dans « Arbres reçus ».

## 9. Impact

Administration, Impact.

1. Enregistrer quelques arbres déjà offerts.
2. Enregistrer une haie, une longueur et un taux de reprise.
3. Sur la haie, Modifier : passer la reprise à 30 %. Supprimer sert pour un doublon, avec une confirmation.
4. Montrer que les totaux et la reprise moyenne changent.
5. Import du tableur : choisir le fichier CSV (exporté de Google Sheets ou enregistré depuis Excel, points-virgules et accents compris), puis « Importer ce fichier ». Le nombre de lignes importées reste affiché. Un fichier sans colonne « Nombre » ou sans arbre est refusé, et l’import précédent est gardé. La colonne « Typologie de bénéficiaire » reprend les catégories des projets (Particulier, Agriculteur, École, Copropriété…). La répartition s’affiche sous l’import.
6. Dire que les tonnes de CO₂ ne sont pas encore calculées : il manque le chiffre au mètre de haie et le fichier de Gaëtan.

## 10. Pour vous aider et historique d’une famille d’accueil

1. Administration, Pages d’aide : sous chaque texte, « Ajouter un document » (PDF, Word, image… 15 Mo maximum).
2. Dans le texte, les adresses (https://… ou www.…) deviennent des liens. Un lien copié depuis un document ou une page web garde son adresse. Pour un lien sur des mots : [les mots](https://adresse).
3. Côté membre, menu « Pour vous aider » : le texte, les liens cliquables et les documents, qui s’ouvrent dans un nouvel onglet. Connecté en administrateur, chaque partie a un lien « Modifier » qui mène à son texte dans Pages d’aide.
4. Ouvrir le profil d’une famille d’accueil (Administration, Familles d’accueil, puis son nom), onglet Nurseries : « Arbres donnés » liste les dépôts à la clé des champs et les dons directs à un projet. La famille voit la même liste sur son profil ; les autres membres ne la voient pas.

## Ce qu’il ne faut pas chercher pendant la démo

- Le dessin du baobab manquant : il est maintenant sur le panneau de connexion.
- Un autre lien que la page HelloAsso de l’association pour « prix libre ».
- L’adhésion qui se met à jour toute seule.
- Des photos ou vidéos dans le back-office (les documents PDF sont possibles dans Pour vous aider).
- Les arbres déjà plantés importés depuis l’ancien fichier.
- La création de compte sur le site public.

## À leur demander à la fin

- Le visuel baobab.
- Les clés HelloAsso.
- Qui, en plus des coordinateurs, peut modifier le stock de la clé des champs.
- Sur quel écran déposer des documents.
- Le tableur de Gaëtan et le chiffre de CO₂ pour un mètre de haie.
