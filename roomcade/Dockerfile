FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev && npm cache clean --force
COPY entrypoint.sh ./
COPY server ./server
COPY public ./public
COPY tools ./tools
COPY seed-games ./seed-games
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["sh", "/app/entrypoint.sh"]
CMD ["node", "server/index.js"]
