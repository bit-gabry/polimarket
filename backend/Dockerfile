FROM node:20-alpine

ENV NODE_ENV=production
WORKDIR /app
RUN chown -R node:node /app

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node src ./src

USER node
EXPOSE 5000

CMD ["node", "src/server.js"]
