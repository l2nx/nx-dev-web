# syntax=docker/dockerfile:1
FROM node:26-alpine AS builder
# Node 26 no longer bundles corepack; it pins pnpm to the packageManager version of package.json.
RUN npm install -g corepack && corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

FROM nginxinc/nginx-unprivileged:1.31-alpine
# Alpine security fixes land before the base image is rebuilt.
USER root
RUN apk upgrade --no-cache
USER nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 8080
