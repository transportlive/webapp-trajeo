# Navibee

Carte en direct des trains, métros, trams et bus de Belgique, pour iOS, Android et le web. Application indépendante, non affiliée aux transporteurs ni approuvée par eux. Le serveur est dans `backend-bus`.

Expo SDK 56, TypeScript strict, expo-router, MapLibre.

## Démarrer

Node 24 ou plus récent.

```sh
npm install
cp .env.example .env
npm run web        # http://localhost:8081, avec le serveur sur http://localhost:8080
```

Sans le serveur, une API de développement rejoue un petit réseau :

```sh
npm run mock       # http://localhost:8090
npm run web:mock   # le web, branché sur cette API
```

Cette API vit dans `tools/`. Elle n'est jamais incluse dans l'app et ne sert jamais de secours. Elle répond aussi au contrat 1.1 (adresses, zones, tableau) ; `MOCK_V11=0` imite un serveur qui ne le connaît pas, `MOCK_FILM=general` ou `MOCK_FILM=none` un serveur qui ne montre pas le passé des bus dans une zone, ou pas du tout. `MOCK_SILENT=sncb` rend un transporteur muet, `MOCK_EXTRA=1` en ajoute un cinquième, `MOCK_HEADWAY=75` met près de 5 000 véhicules sur la carte.

## Configuration

Tout passe par `.env` (voir `.env.example`). Les valeurs `EXPO_PUBLIC_*` sont lisibles dans l'app publiée : **n'y mettez jamais de secret**. La clé Belgian Mobility reste sur le serveur.

| Variable | Rôle |
|---|---|
| `EXPO_PUBLIC_API_URL` | Adresse du serveur. Un build de production s'arrête si elle manque ou n'est pas en HTTPS ; une adresse locale en `http://` ne vaut qu'en développement. |
| `EXPO_PUBLIC_UPDATE_3D_MS` | Délai entre deux mises à jour des véhicules en 3D, 100 ms par défaut. |
| `EXPO_PUBLIC_MAP_STYLE_LIGHT`, `_DARK` | Styles MapLibre. OpenFreeMap par défaut. |
| `EXPO_PUBLIC_PUBLISHER_*`, `EXPO_PUBLIC_MODERATION_CONTACT` | Identité de l'éditeur, affichée dans les pages légales. |

## iOS et Android

MapLibre et les notifications demandent un build de développement : Expo Go ne suffit pas. Il faut Xcode ou le SDK Android.

```sh
npm run ios
npm run android
```

`ios/` et `android/` sont générés et ignorés par git. Sur un téléphone, `EXPO_PUBLIC_API_URL` doit désigner une adresse que le téléphone peut joindre, pas `localhost`.

## À compléter avant toute publication

- [ ] **Identifiants des stores, à confirmer avant le premier build : ils ne changent plus jamais ensuite.** `iosBundleIdentifier` et `androidPackage` dans `identity.json` valent encore `be.example.navibee`.
- [ ] Nom : `identity.json`, et `public/manifest.webmanifest` (un test vérifie qu'ils concordent). Vérifier qu'il est libre comme marque.
- [ ] Éditeur : toutes les variables `EXPO_PUBLIC_PUBLISHER_*`. Une page légale affiche « À compléter » pour chaque champ obligatoire vide.
- [ ] Textes légaux (`src/i18n/fr/legalPages.ts`) : ce sont des projets, à faire valider par un juriste.
- [ ] Versions des conditions et de la licence photo : `src/config.ts` doit porter les mêmes que le serveur, sinon l'inscription est refusée.
- [ ] Droits sur la mascotte (`assets/brand/mascot-source.webp`), qui sert aussi de logo.
- [ ] Notifications : identifiants APNs et Firebase, côté serveur et dans le build.
- [ ] Photos : elles restent masquées tant que le serveur ne les active pas. Il faut un modérateur ; ses écrans ne sont pas dans cette app.

## Publier le web

```sh
npm run export:web   # produit dist/
```

L'hébergeur doit renvoyer `index.html` pour toute adresse inconnue, sinon les liens vers une ligne ou un arrêt échouent. Le serveur doit autoriser l'origine du site (CORS).

`deploy/` contient des exemples d'en-têtes de sécurité et de CSP, pour nginx et pour un hébergeur qui lit `_headers`. Remplacez-y `api.example.org`. Les tests de bout en bout font tourner l'app sous cette CSP.

## Vérifier

```sh
npm run typecheck
npm run lint
npm test
npm run e2e   # E2E_BROWSER=/chemin/vers/chrome si nécessaire
```

## Repères dans le code

| Dossier | Contenu |
|---|---|
| `src/app` | Écrans (expo-router) |
| `src/live` | Trames binaires, connexion, interpolation des positions |
| `src/map` | Carte : `LiveMap.tsx` (natif) et `LiveMap.web.tsx` derrière la même interface. `vehicle3d` n'est chargé qu'à la demande |
| `src/models` | Un fichier par objet du serveur |
| `src/api` | Client HTTP, session, puis un fichier de requêtes par module du serveur |
| `src/features` | Logique des écrans. `transit` : les signes et les rangées des lignes, partagés par les écrans |
| `src/lib` | Outils sans état ni affichage : temps, géométrie, graphiques, stockage |
| `src/i18n` | Tous les textes |
| `src/theme`, `src/ui` | Couleurs, tailles et composants |
| `tools` | API de développement, icônes, pictogrammes de la carte |

Aucun transporteur n'est écrit dans l'app : noms, couleurs, moyens de transport, capacités et liens viennent de `GET /v1/carriers`. Seule exception, `src/features/idMigration.ts` : les identifiants gardés avant le contrat 1.2 sont ceux du TEC. Aucun fichier de code ne dépasse 500 lignes (`max-lines` dans eslint), et eslint refuse aussi un import qui remonte d'un dossier vers un autre qui dépend de lui (voir `eslint.config.js`).

`npm run icons` régénère toutes les icônes à partir de la mascotte. Le personnage est recadré et réduit, jamais redessiné.

`npm run vehicles` découpe les dessins de bus, tram, métro et train dans `assets/brand/vehicles-source.webp` (le damier de l'image source est retiré). Origine et droits de cette image : à confirmer avant publication, comme pour la mascotte.
