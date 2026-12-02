FROM node:20-slim

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY hardhat.config.* ./

COPY contracts ./contracts

COPY scripts ./scripts

# Compile at build time: the image already holds the compiler and the artifacts
RUN npx hardhat compile

EXPOSE 8545

CMD ["npx", "hardhat", "node", "--hostname", "0.0.0.0"]
