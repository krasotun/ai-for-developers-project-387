FROM node:24-bookworm-slim AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/angular.json frontend/tsconfig.json frontend/tsconfig.app.json ./
COPY frontend/public ./public
COPY frontend/src ./src
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0.404 AS backend
WORKDIR /src/backend
COPY backend/Backend.csproj backend/Directory.Build.props backend/global.json ./
RUN dotnet restore Backend.csproj
COPY backend/ ./
RUN dotnet publish Backend.csproj -c Release --no-restore -o /publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=backend /publish ./
COPY --from=frontend /src/frontend/dist/frontend/browser/ ./wwwroot/
ENV Calendar__UseMemoryStore=true \
    PORT=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Backend.dll"]
