# Rapport de tests et de sécurité

23 décembre 2026. Application web de production (Expo SDK 56), Brave sans interface piloté par `playwright-core`, backend réel en mode démonstration dans un conteneur séparé. Aucun appel à l'API de l'opérateur. iOS et Android n'ont pas pu être exécutés ici.

## Défauts

| Gravité | Défaut prouvé | État |
|---|---|---|
| Haute | La carte ne se cadrait pas sur un arrêt, une ligne ou un itinéraire ouvert avant la fin du chargement de la carte (lien direct, onglet Trajet) : l'ordre de cadrage était perdu | Corrigé |
| Haute | Au lancement, heures fausses quelques secondes : « il y a 1 h », « LETEC n'envoie plus de positions », et « Départ maintenant » pour un bus partant 26 minutes plus tard. L'écran ignorait la correction de l'horloge | Corrigé |
| Haute | `/vehicle/abc` faisait planter l'écran | Corrigé, y compris `/report/abc` |
| Haute | Position exacte de l'utilisateur déductible du centre de la zone demandée dans l'URL, contraire au texte de confidentialité | Corrigé : zones alignées sur une grille de 0,01° (environ 1 km), aussi pour le WebSocket. Texte ajusté |
| Moyenne | Le compteur incluait les véhicules sous la fiche, la carte d'état, les boutons et l'attribution | Corrigé : écart de 0 à 2 avec un comptage indépendant, sur 9 cas |
| Moyenne | « En direct » affiché en démonstration | Corrigé : ces mots exigent `feedMode: live` |
| Moyenne | « Passé » s'ouvrait sur un trou | Corrigé : premier instant enregistré |
| Moyenne | Glisser sur une journée de passé envoyait 59 requêtes, dont 37 refus 429 et 21 erreurs 500 | Corrigé : 1 requête |
| Moyenne | Bus suivi décentré, jusqu'à 57 px | Corrigé : 4 px au plus sur les trois derniers bus mesurés (21 px sur un trajet courbe avant la dernière retouche) |
| Moyenne | Marges de la carte comptées deux fois : cadrage refusé par MapLibre | Corrigé |
| Moyenne | « Aucun véhicule sur la ligne » affiché quand le serveur refusait la requête | Corrigé, sans test automatique |
| Moyenne | Trouvés à la lecture : délai d'attente qui ne couvrait pas le corps de la réponse ; données d'un compte gardées en mémoire après déconnexion ; session non rétablie après un lancement hors ligne ; page pouvant rester vide après un retour rapide | Corrigé. Tests unitaires, sauf la nouvelle tentative de session |
| Basse | Démonstration : si l'enregistrement reboucle pendant le lancement, positions annoncées vieilles de 7 minutes | Corrigé |
| Basse | Plan des routes `/_sitemap` accessible, en anglais | Corrigé |
| Basse | Fiche et curseur sans valeur pour un lecteur d'écran, liste mal structurée, fiche insensible aux flèches, interrupteurs hauts de 20 px | Corrigé (28 px) |
| Basse | À 360 px, « D » (dimanche) seul sur une deuxième ligne | Corrigé |
| Basse | Textes : jeu de données en anglais, « 1 février », période d'un seul jour, titre « Chargement » sur une erreur, apostrophes mélangées, promesses inexactes (équivalent de chaque geste, « quelques secondes ») | Corrigé |
| Basse | À 200 % de texte dans le navigateur, la carte d'état couvre presque toute la carte ; certains mots sont coupés | Corrigé : carte d'état sur une ligne, commandes regroupées dans « Calques » quand la place manque |
| Basse | À 360 × 640, peu de carte visible sous la carte d'état de démonstration | Corrigé |
| Basse | L'appui long sur la carte n'a pas d'équivalent en bouton | Corrigé : « Utiliser le centre de la carte » |

## Parcours vérifiés

- Toucher un bus, le suivre, ouvrir sa ligne et ses arrêts ; suivre une ligne avec jours et heures.
- Recherche : accents et casse sans effet. « LIEGE GUILEMINS » ne trouve presque rien : une faute de frappe dans un mot n'est pas bien tolérée (recherche du serveur).
- Itinéraire : maintenant, partir à, arriver à (demain, 08:15).
- Affluence : près du bus, trop loin, position refusée.
- Inscription, connexion, mauvais mot de passe, export, envoi de photo, suppression (la connexion est ensuite refusée).
- Pannes : serveur injoignable, 500, 429, page HTML à la place du JSON, résultats vides, trames illisibles, coupure et retour du socket, hors ligne, géolocalisation refusée. Message français à chaque fois, et reprise vérifiée pour le socket et les trames.
- L'alerte de flux ancien s'affiche, mais seulement vue lors de la fausse alerte ci-dessus : la démonstration reboucle avant le délai de deux minutes.
- Captures en 390 × 844, 360 × 640 et 1280 × 800, clair et sombre. Les écrans avec compte et les résultats d'itinéraire n'ont été vus qu'en 390 × 844.

## Mesures

Sur ce Mac, toute la Wallonie à l'écran (environ 510 à 530 véhicules).

| Mesure | Résultat |
|---|---|
| Images pendant 60 s | médiane 16,7 ms, maximum 16,8 ms, aucune tâche longue |
| Processeur, fil principal | 5,4 % (3,9 % avant corrections, une mesure chacune) |
| Mémoire JavaScript | 15,1 puis 15,5 Mo |
| 168 changements d'écran | 20,1 puis 22,5 Mo, nœuds stables. Environ 11 écouteurs de plus par série de 24 écrans, corrigé depuis |
| Onglet caché, 25 s | 0 dessin, 0 requête, 19 ms de calcul |
| Réseau 1,6 Mbit/s, latence 300 ms, processeur ralenti 4 fois | interface 4,9 s, premiers véhicules 17,3 s, puis 8,2 s : la carte n'attend plus le fond ni les polices |
| JavaScript compressé | 732 ko (688 ko avant la 3D, les adresses, les zones et le tableau), plus 249 ko pour la carte et 7 ko pour la 3D, à la demande |
| 100 véhicules en 3D | image médiane 16,7 ms, 95 % sous 18,5 ms ; processeur ralenti 4 fois : 16,6 et 30,5 ms |

L'onglet caché a été simulé par l'événement de visibilité du navigateur.

axe-core sur 26 écrans, deux thèmes : aucun défaut de contraste. Les défauts critiques sont corrigés. Restent la page Confidentialité, dont la zone défilante n'est pas atteignable au clavier dans tous les navigateurs, et l'absence de régions de page (bonne pratique). Les couleurs dessinées dans la carte ne sont pas couvertes.

## Sécurité

- Web : aucun jeton, e-mail ni mot de passe dans le stockage ou les cookies ; session en mémoire seulement. Mobile, à la lecture : jeton dans le trousseau, non transférable. Jeton d'accès valable 15 minutes.
- Injection : balises dans une alerte affichées comme du texte, lien `javascript:` refusé. Le HTTP local n'est plus accepté que pour l'adresse du serveur configuré.
- iOS autorisait tout trafic non chiffré (`NSAllowsArbitraryLoads`) : désactivé. Android : `SYSTEM_ALERT_WINDOW` retirée. À confirmer sur un vrai build.
- Aucune carte de sources dans l'export, aucun secret trouvé dans le dépôt.
- `npm audit` hors développement : 15 alertes (8 hautes, 7 moyennes), surtout l'outillage. `decode-uri-component` est très lent sur une entrée hostile (27 s pour 5 ko), mais le routeur Expo n'utilise pas cette fonction et un lien hostile s'ouvre en 0,2 s. Pas de mise à jour forcée.
- Hébergement : exemples d'en-têtes et de CSP dans `deploy/`, essayés par les tests de bout en bout.
- Sans `EXPO_PUBLIC_API_URL`, un build de production s'arrête avec un message. Metro pouvait aussi reprendre l'adresse d'un ancien build : `export:web` vide maintenant son cache.

## Expo SDK 57

Recommandation : passer à SDK 57 (57.0.9 au minimum, 57.0.34 aujourd'hui) avant la publication mobile, sur une branche dédiée. Rien n'a été mis à jour.

- `expo-doctor` signale la version actuelle, 56.0.24. La fuite de Hermes touche les apps avec `react-native-worklets` ou `react-native-reanimated`, donc celle-ci. Le correctif arrive avec React Native 0.86.2 ([Expo SDK 57](https://expo.dev/changelog/sdk-57), [signalement 46519](https://github.com/expo/expo/issues/46519)).
- React reste en 19.2 et React Native 0.86 est annoncé sans rupture.
- Risque : la bibliothèque de carte 11.5.2 accepte Expo 54 et plus, React Native 0.80 et plus, mais elle est développée avec Expo 56.0.8 et React Native 0.85.3 (registre npm). SDK 57 n'y est donc pas prouvé.
- Condition : essais sur un vrai iPhone et un vrai Android (carte, gestes, suivi, une heure de mémoire). Le web n'est pas touché par ce défaut de Hermes.
- SDK 58 est déjà publié. Rester sur 57 limite les changements simultanés.

## Pour le backend

1. `/v1/history/range` donne un `from` antérieur à la première image (arrondi à 5 minutes).
2. `/v1/history` renvoie 500 pour une période sans rapport avec l'enregistrement : panique « range start is greater than range end in BTreeSet ». Exemple : `from=1797971400&to=1797972000`.
3. `/v1/open/datasets` : titre et méthode en anglais. L'app les traduit pour le jeu de ponctualité seulement.

## Non testé

iOS et Android : notifications, trousseau, appareil photo, lecteurs d'écran, gestes, batterie, mémoire. Aussi : Safari et Firefox, flux réellement en direct, longue durée, tablette.

## Relancer

```
npm run typecheck && npm run lint && npm test
npm run e2e         # E2E_BROWSER=/chemin/vers/chrome si nécessaire
npm run export:web
```

186 tests unitaires et 27 parcours sans interface. Les parcours utilisent l'API factice et un fond de carte vide. La CI les lance, mais elle n'a pas encore tourné.

## Plusieurs transporteurs (24 décembre 2026)

Contrat 1.2, avec l'API de développement. Le vrai serveur à quatre transporteurs a été essayé ensuite (voir la dernière section).

- 214 tests unitaires et 35 parcours de bout en bout. Nouveaux : filtre, positions estimées, trains et voies, trajet sur deux réseaux, cinquième transporteur inconnu, transporteur muet, bloc sans retards, reprise des anciens identifiants.
- Charge : 4 900 véhicules, pays entier à l'écran, au repos pendant 30 s : image médiane 16,7 ms, 2,7 % du fil principal, mémoire stable à 19 Mo. Processeur ralenti 4 fois : 4,5 %. Voir la section suivante pour les déplacements de la carte.
- Ces mesures sont faites sur ce Mac, dans Brave sans interface. Aucun téléphone n'a été essayé.

## Revue de qualité (24 décembre 2026)

- 247 tests unitaires et 35 parcours de bout en bout. Nouveaux : fin de session pendant un renouvellement, suivi d'une ligne retirée des horaires, copie locale abîmée, passé quitté avant sa réponse, bloc suivant du film en échec, graphique dont la période change, jeton de notification remplacé, trajet dont les lieux changent, flux d'un véhicule hors filtre, rues de la vue 3D.
- Déplacement de la carte, 4 900 véhicules, processeur ralenti 4 fois : chaque affichage de l'écran rebranchait la carte et renvoyait tous les véhicules. Déplacement continu pendant 8 s dès l'ouverture : image médiane de 117 à 17 ms, 95e centile de 133 à 17 ms. Il restait environ une image de 100 ms par seconde, quand la liste entière est envoyée à la carte : voir la section suivante.
- Mesuré sur ce Mac, dans Brave sans interface. Aucun téléphone n'a été essayé.

## Essai avec le vrai serveur (24 décembre 2026)

- 411 tests unitaires et 63 parcours de bout en bout. Nouveaux : pages pour développeurs et jetons, déviations, panneau masqué (grand écran, tablette, téléphone), API sous un chemin derrière un proxy, trafic, pages pour moteurs de recherche, mouvement des véhicules selon le rythme des positions, demandes de participation, positions rares, lien vers un véhicule ou un arrêt avec une carte lente, réponse du direct coupée en morceaux, changement de quai, échelle des parts à l'heure, zone demandée au serveur, lignes d'un arrêt regroupées par nom.
- Un lien pouvait laisser la carte au niveau du pays dans deux cas : carte chargée après les véhicules, ou zone du serveur reçue après la page. Les deux ont été reproduits, puis corrigés.
- Le serveur envoie au plus 128 véhicules par message. L'app attend la fin de la rafale (100 ms sans message, 1,5 s au plus) : la carte ne passe plus par 128 véhicules avant de revenir à 4 900.
- Glissements à la souris pendant 9 s, pays entier, 4 900 véhicules, processeur ralenti 4 fois, médiane de trois essais avant et après : images de plus de 50 ms de 12 à 2, envois de la liste entière de 19 à 1. Une vue large demande maintenant tout le pays en une fois.
- Mesuré sur ce Mac, dans Brave sans interface. Aucun téléphone n'a été essayé.
