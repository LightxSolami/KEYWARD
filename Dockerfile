FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --chown=node:node server/proxy.mjs ./server/proxy.mjs
USER node
EXPOSE 8787
CMD ["node","server/proxy.mjs"]
