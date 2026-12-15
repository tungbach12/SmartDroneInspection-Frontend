# Stage 1: Build static assets
FROM node:22-alpine AS build
WORKDIR /app

# Install dependencies deterministically
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

# Copy source code and build
COPY . .
ARG VITE_PAYMENT_MOCK_ENABLED=false
ENV VITE_PAYMENT_MOCK_ENABLED=$VITE_PAYMENT_MOCK_ENABLED
RUN npm run build

# Stage 2: Serve with Nginx
FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=5 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
