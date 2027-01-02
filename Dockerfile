# The Node and pnpm versions are the ones in mise.toml.
FROM node:26.15.1-slim AS build
WORKDIR /src
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@12.31.0
# Downloads only again when the lockfile changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@status-board/app..."
RUN pnpm --filter "@status-board/app..." run build

FROM node:26.15.1-slim
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /src/apps/app/.next/standalone /app
COPY LICENSE /app/
USER node
WORKDIR /app
EXPOSE 3000
HEALTHCHECK --interval=10s --start-period=30s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "apps/app/server.js"]
