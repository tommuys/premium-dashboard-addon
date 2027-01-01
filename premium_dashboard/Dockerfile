ARG BUILD_FROM
FROM ${BUILD_FROM}

# Node.js voor de backend. Reproduceerbaar: afhankelijkheden uit package-lock.json (npm ci).
RUN apk add --no-cache nodejs npm

WORKDIR /app
COPY package.json package-lock.json /app/
RUN npm ci --omit=dev --no-audit --no-fund

COPY server.js allowlist.json waste.js energie-server.js laden-server.js sterren-server.js /app/
COPY public /app/public

# Draait zonder extra rechten; geen poorten buiten Ingress.
CMD ["/command/with-contenv", "node", "/app/server.js"]
