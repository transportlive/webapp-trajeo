# Trajeo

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

Cette API vit dans `tools/`. Elle n'est jamais incluse dans l'app et ne sert jamais de secours. Elle répond aussi au contrat 1.1 (adresses, zones, tableau) ; `MOCK_V11=0` imite un serveur qui ne le connaît pas, `MOCK_FILM=general` ou `MOCK_FILM=none` un serveur qui ne montre pas le passé des bus dans une zone, ou pas du tout. `MOCK_MAIL=none` imite un serveur qui n'envoie pas d'e-mails ; sinon `GET /mock/mails` montre les liens, et rien ne part. `MOCK_SILENT=sncb` rend un transporteur muet, `MOCK_EXTRA=1` en ajoute un cinquième, `MOCK_HEADWAY=75` met près de 5 000 véhicules sur la carte.

## Configuration

Tout passe par `.env` (voir `.env.example`). Les valeurs `EXPO_PUBLIC_*` sont lisibles dans l'app publiée : **n'y mettez jamais de secret**. La clé Belgian Mobility reste sur le serveur.

| Variable | Rôle |
|---|---|
| `EXPO_PUBLIC_API_URL` | Adresse du serveur, avec son chemin s'il en a un (`https://example.org/api`, sans `/v1`). Un build de production s'arrête si elle manque ou n'est pas en HTTPS ; une adresse locale en `http://` ne vaut qu'en développement. |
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

- [ ] **Identifiants des stores, à confirmer avant le premier build : ils ne changent plus jamais ensuite.** `iosBundleIdentifier` et `androidPackage` dans `identity.json` valent `be.trajeo.app`.
- [ ] Nom : `identity.json`, et `public/manifest.webmanifest` (un test vérifie qu'ils concordent). Vérifier qu'il est libre comme marque.
- [ ] Éditeur : toutes les variables `EXPO_PUBLIC_PUBLISHER_*`. Une page légale affiche « À compléter » pour chaque champ obligatoire vide.
- [ ] Textes légaux (`src/i18n/fr/legalPages.ts`, et leurs traductions dans `nl` et `en`) : ce sont des projets, à faire valider par un juriste. En attendant, les traductions disent que la version française prévaut.
- [ ] Versions des conditions et de la licence photo : `src/config.ts` doit porter les mêmes que le serveur, sinon l'inscription est refusée.
- [ ] Droits sur la mascotte (`assets/brand/mascot-source.webp`), qui sert aussi de logo.
- [ ] Notifications : identifiants APNs et Firebase, côté serveur et dans le build.
- [ ] Notifications du site : une clé côté serveur (`WEB_PUSH_PRIVATE_KEY`, voir son README) et rien ici. `public/sw.js` ne fait que les afficher : pas de cache. Sur iPhone, il faut d'abord ajouter le site à l'écran d'accueil.
- [ ] Photos : elles restent masquées tant que le serveur ne les active pas. Il faut un modérateur ; ses écrans ne sont pas dans cette app.

## Publier le web

```sh
npm run export:web   # produit dist/
```

L'hébergeur doit renvoyer `index.html` pour toute adresse de l'app, sinon les liens vers une ligne ou un arrêt échouent. Le serveur doit autoriser l'origine du site (CORS).

`deploy/` contient des exemples d'en-têtes de sécurité et de CSP, pour nginx et pour un hébergeur qui lit `_headers`. Remplacez-y `api.example.org`. Les tests de bout en bout font tourner l'app sous cette CSP.

## Image Docker du web

Une seule image sert tout le monde : l'adresse du serveur est lue au démarrage du conteneur.

```sh
docker run -d -p 8080:8080 --read-only --tmpfs /tmp --cap-drop ALL \
  -e API_URL=https://api.example.org <compte>/trajeo-web:edge
```

| Variable | Rôle |
|---|---|
| `API_URL` | Adresse du serveur en HTTPS, avec un chemin simple si besoin : `https://api.example.org` ou `https://example.org/api`. Le conteneur refuse de démarrer sinon. |
| `SITE_URL` | Origine publique de ce site, par exemple `https://trajeo.be`. La même valeur va au serveur. **Sans elle, le site demande aux moteurs de recherche de ne pas l'indexer** : c'est voulu pour un essai. Voir `docs/visibility.md`. |
| `PAGES_URL` | Origine où le conteneur lit les pages pour moteurs de recherche, par exemple `http://backend:8080` sur un réseau privé. Par défaut `API_URL` ; obligatoire quand celle-ci a un chemin et que `SITE_URL` est là. |
| `PUBLISHER_NAME`, `PUBLISHER_ADDRESS`, `PUBLISHER_EMAIL`, `PUBLISHER_COMPANY_NUMBER`, `PUBLISHER_VAT_NUMBER`, `PUBLISHER_HOSTING`, `MODERATION_CONTACT` | Identité de l'éditeur, affichée dans les pages légales. Une ligne chacune (seule la TVA est facultative), 40 à 254 caractères au plus. Une valeur mal formée empêche le démarrage. |
| `LOCAL_API=1` | Pour essayer : accepte aussi `http://` vers cette machine ou un réseau privé. |

Le conteneur sert du HTTP sur le port 8080, sans droits d'administrateur : mettez devant lui un proxy qui fait le HTTPS. Le serveur doit autoriser l'origine du site (`CORS_ORIGINS`). La CSP est celle de `deploy/_headers`, avec `API_URL`.

Pour servir l'app et l'API sous le même nom, avec `API_URL=https://example.org/api`, le proxy retire `/api` avant de transmettre :

```nginx
# Dans le bloc http. Vide pour une demande ordinaire : la connexion au serveur est réutilisée.
map $http_upgrade $connection_header { default upgrade; "" ""; }

server {
  listen 443 ssl;
  server_name example.org;
  # ssl_certificate, ssl_certificate_key

  # https://example.org/api/v1/... devient /v1/... Les barres finales comptent.
  location /api/ {
    proxy_pass http://backend:8080/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    # Le direct est un WebSocket.
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_header;
    # Remplacé, jamais complété : le serveur compte ses limites par adresse.
    proxy_set_header X-Forwarded-For $remote_addr;
    client_max_body_size 6m;
  }
  location / {
    proxy_pass http://web:8080;
  }
}
```

Reprenez aussi les limites de débit et de taille du proxy de `backend-bus/deploy`.

`deploy/nginx.conf` et `deploy/docker-compose.production.yml` du dépôt backend montrent les trois conteneurs : `/api/v1/` va au serveur, le reste à ce conteneur.

Un nouvel écran de l'app dont l'adresse commence par un mot nouveau s'ajoute à la liste de `deploy/image/nginx.conf`. `tests/siteRoutes.test.ts` le vérifie. Toute autre adresse répond 404.

Les télévisions ouvrent `/tv`, qui affiche un code à taper dans « Connecter une télévision ». Le code JavaScript exporté utilise une syntaxe que seuls les navigateurs à partir de Chromium 85 lisent : une télévision plus ancienne reste sur une page vide et demande un boîtier ou un ordinateur. Aucune vraie télévision n'a été essayée.

Tout éditeur qui ouvre un site au public doit donner son identité, par exemple dans un fichier passé avec `--env-file` :

```
API_URL=https://api.example.org
PUBLISHER_NAME=Exemple ASBL
PUBLISHER_ADDRESS=Rue de l'Exemple 1, 1000 Bruxelles
PUBLISHER_EMAIL=contact@example.org
```

Sans elle, le conteneur démarre, mais son journal nomme ce qui manque et les pages légales affichent « À compléter ». Les apps iOS et Android gardent les valeurs `EXPO_PUBLIC_PUBLISHER_*` de leur build.

## GitHub et Docker Hub

- `ci.yml` : types, lint, tests, parcours, avis de sécurité des paquets livrés, image, recherche de secrets. Le contrôle à exiger sur `main` est « CI passed ».
- `merge.yml` : fusionne dans `main` une merge request qui porte l'étiquette `merge`, une fois la CI verte.
- `publish.yml` : publie l'image pour amd64 et arm64. `main` donne `edge` et `sha-…`, une étiquette git `v1.2.3` donne `1.2.3` et `1.2`. Jamais `latest`.

À régler une fois dans le dépôt GitHub : l'environnement `docker-hub`, limité à `main` et aux étiquettes `v*`, les variables `DOCKERHUB_IMAGE` (par exemple `compte/trajeo-web`) et `DOCKERHUB_USERNAME`, et le secret `DOCKERHUB_TOKEN`.

## Vérifier

```sh
npm run typecheck
npm run lint
npm test
npm run e2e   # E2E_BROWSER=/chemin/vers/chrome si nécessaire
docker build -t trajeo-web . && npm run e2e:image -- trajeo-web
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
| `src/i18n` | Tous les textes : `fr` fait foi, `nl` et `en` ont les mêmes clés (voir « Langues ») |
| `src/theme`, `src/ui` | Couleurs, tailles et composants |
| `tools` | API de développement, icônes, pictogrammes de la carte |

Aucun transporteur n'est écrit dans l'app : noms, couleurs, moyens de transport, capacités et liens viennent de `GET /v1/carriers`. Seule exception, `src/features/idMigration.ts` : les identifiants gardés avant le contrat 1.2 sont ceux du TEC. Aucun fichier de code ne dépasse 500 lignes (`max-lines` dans eslint), et eslint refuse aussi un import qui remonte d'un dossier vers un autre qui dépend de lui (voir `eslint.config.js`).

`npm run icons` régénère toutes les icônes à partir de la mascotte. Le personnage est recadré et réduit, jamais redessiné.

`npm run vehicles` découpe les dessins de bus, tram, métro et train dans `assets/brand/vehicles-source.webp` (le damier de l'image source est retiré). Origine et droits de cette image : à confirmer avant publication, comme pour la mascotte.

## Langues

L'app est en français, en néerlandais (Belgique) et en anglais. Elle suit le choix de la personne, sinon l'appareil, sinon le français.

Ajouter un texte :

1. Écrivez-le dans `src/i18n/fr/…`.
2. `npm run typecheck` et `npm run texts` donnent la liste des clés qui manquent en `nl` et en `en`, avec la phrase française.
3. Écrivez les deux traductions au même endroit dans `src/i18n/nl/…` et `src/i18n/en/…`. La vérification des types échoue tant qu'il en manque une.

À savoir :

- `strings` change avec la langue. Lisez-le au moment d'afficher : `const TITLES = { a: strings.a }` en tête de fichier garderait la première langue. Un test le refuse.
- Les noms d'arrêts, de destinations et de lignes passent par `placeName(name)` à l'affichage. On garde et on envoie toujours le nom d'origine.
- Dates, heures, nombres et prix viennent de `src/i18n/formats.ts` et de `src/lib` : jamais de `'fr-BE'` écrit à la main.
- Un texte d'un transporteur dont la langue est connue la porte avec `spokenIn(language)`, pour les lecteurs d'écran.
- La page d'accueil lue par les moteurs de recherche est dans `deploy/image/home/`, une fois par langue.

## Licence

Code : [AGPL-3.0](LICENSE). Qui modifie ce code et l'offre en ligne doit publier ses changements. Elle ne couvre ni le nom Trajeo, ni l'abeille, ni les données des transporteurs, ni les caractères et icônes, qui gardent leur licence.
