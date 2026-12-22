# The hub, ready to run on the server. "podman build ." makes the same on a computer.

FROM docker.io/library/node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /src
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# The commit, which the test site shows at the top of every page.
ARG HUB_VERSION=unknown
RUN HUB_VERSION="$HUB_VERSION" npm run build

FROM docker.io/library/node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
LABEL org.opencontainers.image.source=https://github.com/Aurora-Viewer/Aurora-Hub
LABEL org.opencontainers.image.licenses=GPL-3.0-or-later
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
COPY package.json LICENSE NOTICE.md server/healthy.js ./
COPY --from=build /src/build ./build
COPY --from=build /src/drizzle ./drizzle
USER node
EXPOSE 3000
CMD ["node", "build"]
