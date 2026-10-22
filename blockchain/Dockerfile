FROM node:20-alpine

WORKDIR /app
RUN chown -R node:node /app

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci && npm cache clean --force

COPY --chown=node:node hardhat.config.js ./

USER node
EXPOSE 8545

CMD ["npm", "run", "node"]
