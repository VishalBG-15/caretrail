# CareTrail: one image that serves both the website and the API (used by Render).

# ---- 1. Build the React website. In a production build it calls the API on its own address. ----
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- 2. Build the Spring Boot jar with the website inside it (served from /static). ----
FROM maven:3.9-eclipse-temurin-17 AS api
WORKDIR /app
COPY backend/pom.xml ./
COPY backend/src ./src
COPY --from=web /web/dist ./src/main/resources/static
RUN mvn -B -q -DskipTests package

# ---- 3. Small runtime image. ----
FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=api /app/target/caretrail-backend-1.0.0.jar app.jar
# Render's free plan has 512 MB of memory.
ENV SPRING_PROFILES_ACTIVE=render \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65 -XX:+UseSerialGC"
EXPOSE 10000
CMD ["java", "-jar", "app.jar"]
