# The console site is web files and nothing else.
#
# The console used to be one image that served the old Console.Api and the web build from the same container, with the
# API pointed at its own database. The site now calls the backend's console API directly, from its own origin, so that
# old API is not part of this image at all: the container serves the built web files and nothing else.
#
# The backend address is read at container start (BACKEND_URL) and handed to the browser in /config.js, so one image
# serves any environment. Removing the api/ project itself is a later change; its database stays as it is, untouched,
# as a backup.

FROM node:22-bookworm-slim AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM nginx:1.27-alpine

# Where the browser sends API calls. Override per environment; the default is the test backend.
ENV BACKEND_URL=https://moonlight-backend-test.onrender.com

# Writes /config.js and the Content-Security-Policy for that address before nginx starts.
COPY deploy/console-config.sh /docker-entrypoint.d/40-console-config.sh
RUN chmod +x /docker-entrypoint.d/40-console-config.sh

COPY deploy/default.conf /etc/nginx/conf.d/default.conf
COPY --from=web /src/web/dist/clinic-console-web/browser/ /usr/share/nginx/html/

EXPOSE 8080
