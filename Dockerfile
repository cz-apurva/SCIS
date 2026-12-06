FROM node:20-alpine

WORKDIR /app

# Install backend & frontend dependencies
COPY package.json ./
COPY backend/package*.json ./backend/
COPY frontend/package*.json ./frontend/
RUN npm run install:all

# Copy source and build frontend
COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 5000

CMD ["npm", "start"]
