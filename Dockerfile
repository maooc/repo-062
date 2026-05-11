FROM postgres:15-bookworm

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y \
    curl \
    gnupg \
    ca-certificates \
    git \
    && mkdir -p /etc/apt/keyrings \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_20.x nodistro main" | tee /etc/apt/sources.list.d/nodesource.list \
    && apt-get update \
    && apt-get install -y nodejs \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma/
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src/
RUN npx tsc

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

COPY .gitignore ./

ENV DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/renewal_mvp"
ENV JWT_SECRET="renewal-warning-super-secret-jwt-key-2024"
ENV JWT_EXPIRES_IN="24h"
ENV PORT=3000
ENV NODE_ENV="production"
ENV SCAN_WINDOW_DAYS=30

RUN git config --global user.email "docker@example.com" && git config --global user.name "Docker" && git init && git add -A && git commit -m "baseline"

EXPOSE 3000

CMD ["/entrypoint.sh"]
