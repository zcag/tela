# tela deck render sidecar — Slidev + headless Chromium for export.
FROM node:24-slim

ENV PORT=3344 \
    DECK_CACHE=/data \
    DECK_BUILD_USER=10001:10001 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

WORKDIR /app

# Chromium (+ system deps) in its OWN early layer, keyed only to the pinned
# Playwright version — so changing app deps (slidev/tahta/echarts/…) no longer
# invalidates and re-pushes this ~340MB layer. Keep this version in lockstep with
# the `playwright-chromium` pin in package.json so the browser revision matches.
RUN npx --yes playwright@1.60.0 install --with-deps chromium

# Decks are code and compile at build time, so every Slidev run drops to this user,
# who can read the app but none of the cache (isolate.mjs). The server itself stays
# root only to make that switch.
RUN groupadd --system --gid 10001 deckbuild && \
    useradd --system --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin deckbuild

# App deps + code: the layers that actually change on a normal deploy. The
# browser download is skipped (env above) — playwright-chromium reuses the
# Chromium installed above at PLAYWRIGHT_BROWSERS_PATH.
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY . .

VOLUME /data
EXPOSE 3344
CMD ["node", "server.mjs"]
