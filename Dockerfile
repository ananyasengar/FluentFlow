FROM oven/bun:1.4.4-slim

WORKDIR /app

# Install dependencies first so Docker can cache this layer between code changes.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .

ENV NODE_ENV=development
EXPOSE 8080

# Vite must listen on all interfaces to be reachable outside the container.
CMD ["bun", "run", "dev", "--", "--host", "0.0.0.0", "--port", "8080", "--strictPort"]
