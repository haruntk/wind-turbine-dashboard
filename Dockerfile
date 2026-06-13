# ---- build stage ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# VITE_API_BASE_URL is baked at build time (static SPA).
ARG VITE_API_BASE_URL=https://wind-turbine-api-523929779985.europe-west3.run.app
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build

# ---- serve stage ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# Cloud Run injects PORT; nginx.conf listens on 8080 (Cloud Run default).
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
