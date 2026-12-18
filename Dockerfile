FROM node:20-alpine
WORKDIR /app
COPY package.json ./
# 无外部依赖，不需要 npm install；保留这一步以便将来加依赖时直接用
COPY server.js ./
COPY public ./public
RUN mkdir -p /app/data && chown -R node:node /app
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
USER node
CMD ["node", "server.js"]
