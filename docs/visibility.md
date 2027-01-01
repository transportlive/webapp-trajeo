# Être trouvé : moteurs de recherche et assistants

Ce que vous devez faire après la mise en ligne, dans l'ordre. Le fonctionnement technique est dans `docs/pages.md` du dépôt backend. Écrit le 24 décembre 2026.

**Personne ne peut promettre une place dans les résultats.** Le site est lisible, exact et rapide ; le reste dépend du temps, des liens que d'autres font vers lui et des concurrents.

## 1. Avant d'ouvrir

1. **Les deux domaines ont chacun leur sujet.** Deux pages qui répondent à la même question se gênent.
   - `trajeo.be` : l'app, les lignes, arrêts, villes, transporteurs, la carte, l'itinéraire, les statistiques, l'aide.
   - `transportlive.be` : le projet, sa méthode, l'histoire de l'open data, les développeurs, la presse.
   - `transportlive.eu` et `monbus.be` : une redirection **301** vers `https://transportlive.be/`, sans page à eux.
2. **Une seule adresse par site.** `www.trajeo.be` et `http://` redirigent (301) vers `https://trajeo.be`.
3. **Les réglages**, identiques sur le serveur et sur le conteneur web :

   | Réglage | Valeur | Où |
   |---|---|---|
   | `SITE_URL` | `https://trajeo.be` | les deux |
   | `API_URL` | `https://trajeo.be/api` | les deux |
   | `PAGES_URL` | `http://backend:8080` | web |
   | `PROJECT_URL` | `https://transportlive.be` | serveur |

   Sur un site d'essai, ne mettez pas `SITE_URL` : rien n'y sera indexé.
4. **L'éditeur.** Remplissez les `PUBLISHER_*` du conteneur web (`PUBLISHER_EMAIL=contact@trajeo.be`). Vérifiez que cette boîte reçoit bien les messages. Le droit belge demande un nom, une adresse, un contact et un numéro d'entreprise faciles à trouver (Code de droit économique, art. XII.6). S'il n'y a pas d'entreprise, faites vérifier ce que le site doit publier : une ville seule n'est pas une adresse complète.
5. **Les robots.** Par défaut : moteurs de recherche oui, assistants qui citent leurs sources oui, entraînement des modèles non. À changer avec `ROBOTS_SEARCH`, `ROBOTS_ANSWERS` et `ROBOTS_TRAINING` (`allow` ou `refuse`).

## 2. Le jour de l'ouverture

Vérifiez depuis un autre réseau :

```sh
curl -sI https://trajeo.be/ | grep -i x-robots-tag        # ne doit rien afficher
curl -s  https://trajeo.be/robots.txt                     # finit par « Sitemap: https://trajeo.be/sitemap.xml »
curl -sI https://trajeo.be/account | grep -i x-robots-tag # noindex
curl -sI https://trajeo.be/nimporte-quoi | head -1        # 404
```

Vérifiez aussi l'aperçu d'un arrêt partagé, qui doit donner son nom : partagez un arrêt dans l'app, puis `curl -s <le lien> | grep -o '<title>.*</title>'`. Envoyez-vous ensuite ce lien par WhatsApp et par Messenger.

## 3. La première semaine

1. **Google Search Console** : créez une propriété « Domaine », prouvez-la par un enregistrement DNS (aucun fichier ni script à ajouter au site), puis envoyez `https://trajeo.be/sitemap.xml`. Regardez le réglage qui concerne les réponses par IA : le site doit y être accepté pour y paraître.
2. **Bing Webmaster Tools** : importez la propriété de Google, envoyez le même sitemap. D'autres moteurs s'appuient sur l'index de Bing.
3. Demandez l'indexation de quelques pages à la main : `/`, `/fr/`, `/nl/`, `/en/`, les quatre transporteurs. Le reste suivra par les liens et le sitemap.
4. Testez une page d'arrêt et la page open data dans le **test des résultats enrichis** de Google, et une page dans l'outil d'aperçu d'un réseau social.
5. Refaites 1 et 2 pour `transportlive.be`.

## 4. Le premier mois : les liens

Un lien d'un site reconnu compte plus que tout réglage. Demandez-les, ne les achetez jamais.

| À qui | Quoi demander | Quelle page |
|---|---|---|
| Belgian Mobility Company (`data.belgianmobility.io`) | paraître parmi les réutilisations des données | `transportlive.be` |
| `transportdata.be` (point d'accès national) et `data.gov.be` | signaler la réutilisation et le jeu de données de ponctualité | `trajeo.be/fr/open-data` |
| Les quatre transporteurs, service open data | être cité parmi les applications tierces | page de leur transporteur |
| Communes, offices du tourisme, écoles, hôpitaux, festivals | un lien « venir en transport en commun » | page de la ville ou de l'arrêt |
| Associations de voyageurs et de cyclistes, OpenStreetMap Belgique | un avis, une présentation | `transportlive.be` |
| Presse locale | un chiffre local et vérifiable tiré des statistiques | `trajeo.be/fr/statistiques` |

Nous n'avons pas pu confirmer que `data.gov.be` et `transportdata.be` ont un formulaire pour les réutilisations : commencez par leur écrire.

## 5. Les magasins d'applications

- Nom : « Trajeo ». Jamais le nom d'un transporteur dans le nom de l'app.
- Description : « application indépendante », les quatre transporteurs cités en texte simple, la source des données.
- Adresse du site : `https://trajeo.be`. Une fois l'app publiée, ajoutez les liens vers les magasins dans l'aide.
- Ne demandez pas d'avis contre un avantage, et n'en écrivez pas vous-même.

## 6. Ensuite, chaque mois

- Search Console : pages indexées, requêtes réelles, erreurs. Ces requêtes valent mieux que toute liste de mots, la nôtre comprise.
- Un texte change ? Modifiez sa date `updated` (voir `docs/pages.md`), et seulement dans ce cas.
- Posez les questions du tableau ci-dessous à quelques assistants et notez s'ils citent le site, et s'ils disent vrai.

## 7. Quelle page répond à quelle recherche

Aucun volume de recherche n'est donné : nous n'avons pas de source fiable. La colonne « chances » est un jugement.

| Recherche (fr) | (nl) | (en) | Page | Chances |
|---|---|---|---|---|
| trajeo | trajeo | trajeo | `/` | bonnes |
| carte bus en direct Belgique, carte trains temps réel Belgique | live kaart bussen, treinen live kaart België | live train map Belgium, live bus map Belgium | `/fr/`, `/nl/`, `/en/` | réelles : peu de pages y répondent |
| quels transporteurs publient la position, comment voir les trams STIB en direct | welke vervoerders publiceren posities | which Belgian operators publish vehicle positions | `/fr/temps-reel`… | réelles, surtout chez les assistants |
| horaire bus + nom d'un arrêt | dienstregeling + halte | – | pages d'arrêt | réelles pour les petits arrêts |
| ligne 4 TEC Namur, bus 11 De Lijn Gent | lijn 11 De Lijn Gent | – | pages de ligne | moyennes : le transporteur est devant |
| transport en commun Namur, bus Charleroi | openbaar vervoer Gent | public transport Bruges | pages de ville | moyennes |
| itinéraire bus et train Belgique | routeplanner trein bus | journey planner Belgium | `/fr/itineraire`… | faibles : SNCB, Google Maps |
| ponctualité SNCB, retard De Lijn statistiques | stiptheid NMBS, vertraging De Lijn | train punctuality Belgium | `/fr/statistiques`… | moyennes, après quelques mois de données |
| open data transport Belgique, API De Lijn | open data openbaar vervoer | Belgian transit API | `/fr/open-data`, `/fr/api` ; le récit sur `transportlive.be` | moyennes |
| LETEC temps réel, De Lijn live | De Lijn live, MIVB realtime | STIB live map | pages de transporteur | faibles à moyennes |
| bus, train, SNCB, STIB, De Lijn, LETEC, trajet, mobilité | bus, trein, NMBS, MIVB | train | aucune | **pas réalistes** : la personne cherche le site officiel |

## 8. Qui répond aujourd'hui

- Les sites et apps des quatre transporteurs. Le planificateur de la [SNCB](https://www.belgiantrain.be/fr/news/realtime-data-otherpto) montre désormais aussi le temps réel des trois autres.
- Google Maps, Citymapper, Moovit pour l'itinéraire.
- [Timey](https://thetimey.com) : arrêts, lignes et carte en direct, en français et en néerlandais. Le plus proche de nous.
- La SNCB a annoncé la [fin de sa « Train Map »](https://www.belgiantrain.be/nl/news/trainmap). Nous n'avons pas pu lire la page elle-même. Une carte des trains est donc une vraie place à prendre, en disant que nos positions de trains sont estimées.

## 9. Les liens entre nos deux sites

| De | Vers | Texte |
|---|---|---|
| pied de page de `trajeo.be` | `transportlive.be` | « Le projet » (fait, avec `PROJECT_URL`) |
| `trajeo.be/fr/open-data`, `/fr/api` (et nl, en) | `transportlive.be` | « Pourquoi ce projet, et avec quelle méthode » (fait) |
| accueil de `transportlive.be` | `trajeo.be/` | « Ouvrir la carte » |
| sa page sur la méthode | `trajeo.be/fr/temps-reel` | transporteur par transporteur |
| sa page open data | `trajeo.be/fr/open-data` | télécharger les fichiers |
| sa page développeurs | `trajeo.be/fr/api` | utiliser l'API |
| sa page sources | les quatre `trajeo.be/fr/transporteur/…` | chaque transporteur |

## 10. Ce qu'il ne faut pas faire

- Texte caché, listes de mots, pages de villes vides, faux avis, achat de liens : les moteurs les punissent, et la loi belge interdit une partie de ces pratiques.
- Laisser croire à un lien avec un transporteur : ni logo, ni « officiel », ni leur nom dans le nom du site (Code de droit économique, art. VI.97 et VI.100 ; droit des marques). Les noms servent seulement à décrire.
- Présenter une position estimée comme mesurée. De Lijn et la SNCB n'en publient pas, et la STIB ne publie pas le retard.
- Un itinéraire classé selon qui paie : le règlement européen 2017/1926 (art. 8) demande des critères transparents et sans considération commerciale. `/fr/itineraire` les explique.
- Un outil de mesure d'audience sans consentement. Search Console suffit : elle ne met rien sur le site.
