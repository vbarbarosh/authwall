# Both stages start from node:26-alpine by the digest of its multi-platform
# index: a tag moved to another image changes no build. Node's fixes come
# with the newer digest Dependabot proposes once a month; the Alpine
# packages of the runtime stage come to their fixed versions at every build
# (apk upgrade, below).

# Stage 1: install production dependencies.
#
# No dependency's install script runs: package.json's allowScripts denies
# each one, so this stage needs no compiler. bcrypt and better-sqlite3
# load the binaries they ship for Alpine on x64 and arm64, and Authwall
# never loads ssh2 and cpu-features, which @vbarbarosh/node-helpers brings.
# A dependency whose install script has no decision there yet stops the
# build (--strict-allow-scripts), where npm 11 would run it with a warning.
FROM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS deps

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --strict-allow-scripts && npm cache clean --force

# Stage 2: runtime image.
FROM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e

# https://github.com/Yelp/dumb-init
# ADD --chmod=755 https://github.com/Yelp/dumb-init/releases/download/v1.2.5/dumb-init_1.2.5_x86_64 /usr/bin/dumb-init
RUN apk add --no-cache dumb-init

# Only node runs here. The base image's npm is never started, and its own
# packages held every high finding of an image scan: it is taken out, and
# the Alpine packages are brought to their fixed versions (AW-174).
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

WORKDIR /app

# node -e "require('https').get('https://example.com', v => console.log('OK', v.statusCode)).on('error', e => console.error(e))"
#
# LISTEN=:: is every address of the container, IPv6 and IPv4 at once: under
# 0.0.0.0 it refused its own IPv6 one, and nobody reached it on an IPv6
# network. Where the kernel has IPv6 off, Authwall opens 0.0.0.0 instead
# (src/helpers/express/express_run.js).
ENV LISTEN=:: \
    PORT=3000 \
    AUTHWALL_LOGGER=stdout \
    NODE_ENV=production \
    NODE_OPTIONS=--use-openssl-ca

COPY package.json package-lock.json ./
COPY --from=deps /app/node_modules ./node_modules

# Copy only files required at runtime. Keep this list explicit: using
# `COPY . .` can accidentally persist credentials or repository history in an
# image layer when a local file is not covered by .dockerignore.
COPY config ./config
COPY db ./db
COPY design/emails ./design/emails
COPY design/public_html ./design/public_html
COPY src ./src
COPY bin/account-remove ./bin/account-remove
COPY bin/password-set ./bin/password-set
COPY knexfile.js ./
COPY bin/password-hash ./bin/password-hash
COPY bin/activity-summary ./bin/activity-summary
COPY bin/provider-connect ./bin/provider-connect

# The program above is root's. The service's user reads it and writes data/
# alone, so a process taken over rewrites no code it runs (AW-53). It reads
# it whatever the checkout allowed: one made under umask 077 holds files
# closed to every user but their owner.
RUN chmod -R go+rX,go-w bin config db design knexfile.js package.json package-lock.json src \
    && mkdir data \
    && chown node:node data
USER node

# SQLite makes its temporary files, for a sort larger than its cache or a
# VACUUM, in data/ too: on a read-only root (`docker run --read-only`) it
# found no folder to write them in, and failed with SQLITE_IOERR_GETTEMPPATH.
# It removes each one as it opens it, so none is left there.
ENV SQLITE_TMPDIR=/app/data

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
# A blank LISTEN, as an env file's "LISTEN=" passes, replaces the "::"
# above; filled in again here, it binds what this image binds, where from
# source a blank one binds 127.0.0.1. exec leaves node dumb-init's child.
CMD ["sh", "-c", "LISTEN=${LISTEN:-::} exec node src/index.js"]
