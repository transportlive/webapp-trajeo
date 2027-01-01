# syntax=docker/dockerfile:1
# The web app. The same files serve everyone: API_URL is read when the container starts.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
WORKDIR /app
COPY package.json package-lock.json ./
# No package needs its install script here.
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund
COPY app.config.ts identity.json tsconfig.json ./
COPY public ./public
COPY assets ./assets
COPY tools/copy-map-worker.mjs ./tools/
COPY src ./src
ENV CI=1 EXPO_NO_TELEMETRY=1 EXPO_PUBLIC_RUNTIME_API=1
RUN npm run -s export:web \
    && test -z "$(find dist -name '*.map')" \
    && mkdir /page && mv dist/index.html /page/ \
    && find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.ttf' -o -name '*.svg' -o -name '*.webmanifest' \) -exec gzip -9 -k -n {} +

FROM nginxinc/nginx-unprivileged:stable-alpine-slim@sha256:5d8bb9437d74a600ec5dbf90c035451c724dc33eac8d3a71078f6f8612c345f6
# Corrections published since that image.
USER root
# nginx comes from its own repository, whose signing key is in the image; its version is pinned there.
RUN . /etc/os-release \
    && apk add --no-cache --upgrade --repositories-file /dev/null -X "https://nginx.org/packages/alpine/v${VERSION_ID%.*}/main" nginx \
    && apk upgrade --no-cache
USER 101
COPY --from=build /app/dist /srv/trajeo
COPY --from=build /page/index.html /etc/nginx/trajeo/
COPY deploy/_headers deploy/image/nginx.conf deploy/image/pages.conf deploy/image/preview.conf deploy/image/*.html deploy/image/*.txt /etc/nginx/trajeo/
COPY deploy/image/home /etc/nginx/trajeo/home
COPY --chmod=755 deploy/image/start.sh /start.sh
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
ENTRYPOINT ["/start.sh"]
