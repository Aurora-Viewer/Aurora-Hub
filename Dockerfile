# The hub, ready to run on the server. "podman build ." makes the same on a computer.

FROM docker.io/library/node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /src
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# The commit, which the test site shows at the top of every page.
ARG HUB_VERSION=unknown
RUN HUB_VERSION="$HUB_VERSION" npm run build

# What stays next to the built hub: the library that reads the pictures is made for each system, and
# cannot go inside.
FROM docker.io/library/node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS packages
WORKDIR /src
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts

FROM docker.io/library/node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
LABEL org.opencontainers.image.source=https://github.com/Aurora-Viewer/Aurora-Hub
LABEL org.opencontainers.image.licenses=GPL-3.0-or-later
# It listens on a file, not on a port: docs/SERVER.md says why.
ENV NODE_ENV=production SOCKET_PATH=/run/hub/hub.sock
# Six pictures of 4 MB and the text around them. Without an account, far less: src/hooks.server.ts.
ENV BODY_SIZE_LIMIT=25M
WORKDIR /app
COPY package.json LICENSE NOTICE.md server/healthy.js ./
COPY --from=packages /src/node_modules ./node_modules
COPY --from=build /src/build ./build
COPY --from=build /src/drizzle ./drizzle
USER node
CMD ["node", "build"]
