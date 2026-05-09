FROM node:20-alpine
RUN apk add --no-cache docker-cli docker-cli-compose
WORKDIR /app
COPY package.json .
RUN npm install --production
COPY . .
EXPOSE 4000
CMD ["node", "index.js"]
