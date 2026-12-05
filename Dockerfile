# The console site is web files and nothing else.
#
# The console used to be one image that served the old Console.Api and the web build from the same container, with the
# API pointed at its own database. The site now talks to the backend's console API on its own domain (/api/*), so that
# old API is not part of this image at all: the container serves the built web files and proxies /api/* to the backend.
#
# The backend address is read at container start (BACKEND_URL), so one image serves any environment. Removing the api/
# project itself is a later change; its database stays as it is, untouched, as a backup.

FROM node:22-bookworm-slim AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM nginx:1.27-alpine

# Where /api/* goes. Override per environment; the default is the test backend.
ENV BACKEND_URL=https://moonlight-backend-test.onrender.com

# The nginx image expands every *.template under /etc/nginx/templates into /etc/nginx/conf.d at start-up.
COPY deploy/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=web /src/web/dist/clinic-console-web/browser/ /usr/share/nginx/html/

EXPOSE 8080
