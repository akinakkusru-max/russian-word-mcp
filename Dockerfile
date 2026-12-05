# Runs the russian-word-mcp server over stdio.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY bin ./bin
COPY src ./src
COPY data ./data
CMD ["node", "bin/russian-word-mcp.mjs"]
