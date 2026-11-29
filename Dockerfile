# Stage 1: install production dependencies.
#
# better-sqlite3 ships prebuilt binaries, but `npm ci` still runs
# `node-gyp rebuild` for it (npm reads the lockfile entry, which lacks the
# package's gypfile:false), so a compiler is needed here. It stays out of the
# runtime image below.
FROM node:26-alpine AS deps

RUN apk add --no-cache python3 make g++

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Stage 2: runtime image.
FROM node:26-alpine

# https://github.com/Yelp/dumb-init
# ADD --chmod=755 https://github.com/Yelp/dumb-init/releases/download/v1.2.5/dumb-init_1.2.5_x86_64 /usr/bin/dumb-init
RUN apk add --no-cache dumb-init

# Only node runs here. The base image's npm is never started, and its own
# packages held every high finding of an image scan: it is taken out, and
# the Alpine packages are brought to their fixed versions (AW-174).
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

USER node
WORKDIR /app

# node -e "require('https').get('https://example.com', v => console.log('OK', v.statusCode)).on('error', e => console.error(e))"
ENV LISTEN=0.0.0.0 \
    PORT=3000 \
    AUTHWALL_LOGGER=stdout \
    NODE_ENV=production \
    NODE_OPTIONS=--use-openssl-ca

COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node --from=deps /app/node_modules ./node_modules

# Copy only files required at runtime. Keep this list explicit: using
# `COPY . .` can accidentally persist credentials or repository history in an
# image layer when a local file is not covered by .dockerignore.
COPY --chown=node:node config ./config
COPY --chown=node:node db ./db
COPY --chown=node:node design/emails ./design/emails
COPY --chown=node:node design/public_html ./design/public_html
COPY --chown=node:node src ./src
COPY --chown=node:node knexfile.js ./
COPY --chown=node:node bin/password-hash ./bin/password-hash
COPY --chown=node:node bin/activity-summary ./bin/activity-summary

ARG AUTHWALL_CREATED
ARG AUTHWALL_REVISION
ARG AUTHWALL_SOURCE="https://github.com/vbarbarosh/authwall"
ARG AUTHWALL_VERSION

LABEL org.opencontainers.image.title="vbarbarosh/authwall" \
      org.opencontainers.image.description="Minimal login gateway for protecting internal apps" \
      org.opencontainers.image.created="${AUTHWALL_CREATED}" \
      org.opencontainers.image.revision="${AUTHWALL_REVISION}" \
      org.opencontainers.image.source="${AUTHWALL_SOURCE}" \
      org.opencontainers.image.version="${AUTHWALL_VERSION}" \
      org.opencontainers.image.licenses="MIT"

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
# A blank LISTEN, as an env file's "LISTEN=" passes, replaces the 0.0.0.0
# above; filled in again here, it binds what this image binds, where from
# source a blank one binds 127.0.0.1. exec leaves node dumb-init's child.
CMD ["sh", "-c", "LISTEN=${LISTEN:-0.0.0.0} exec node src/index.js"]
