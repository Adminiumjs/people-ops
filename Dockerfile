# Multi-stage build: compile the static site with Node, serve it with Caddy.
# Works on any container host ("host anywhere").

# --- build ---
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# The image serves the demo build: Foundry held in the page. The installed app
# is served by Adminium itself and needs no image.
RUN npm run build

# --- serve ---
FROM caddy:2-alpine
COPY --from=build /app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
EXPOSE 80
