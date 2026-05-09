FROM node:20-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --registry https://registry.npmmirror.com/

COPY tsconfig.json libs.d.ts ./
COPY src/ ./src/
COPY configs/ ./configs/
COPY public/ ./public/

RUN npm run build

FROM node:20-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --registry https://registry.npmmirror.com/

COPY --from=build /app/dist ./dist
COPY --from=build /app/configs ./configs
COPY --from=build /app/public ./public

RUN mkdir -p tmp logs

ENV SERVER_ENV=dev
ENV SERVER_HOST=0.0.0.0
ENV SERVER_PORT=5678
ENV CHATGLM_REFRESH_TOKEN=
ENV API_KEY=

EXPOSE 5678

HEALTHCHECK --interval=30s --timeout=3s CMD node -e "require('http').get('http://localhost:5678/config', r => { process.exit(r.statusCode === 200 ? 0 : 1) })"

CMD ["npm", "start"]
