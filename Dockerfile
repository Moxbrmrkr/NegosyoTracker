FROM node:24-alpine AS frontend
WORKDIR /source/Front-End
COPY Front-End/package*.json ./
RUN npm ci
COPY Front-End/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS backend
WORKDIR /source
COPY Back-End/Negosyo.API/Negosyo.API.csproj Back-End/Negosyo.API/
COPY Back-End/Negosyo.Domain/Negosyo.Domain.csproj Back-End/Negosyo.Domain/
COPY Back-End/Negosyo.Service/Negosyo.Service.csproj Back-End/Negosyo.Service/
COPY Back-End/Negosyo.Repository/Negosyo.Repository.csproj Back-End/Negosyo.Repository/
RUN dotnet restore Back-End/Negosyo.API/Negosyo.API.csproj
COPY Back-End/ Back-End/
COPY --from=frontend /source/Back-End/Negosyo.API/wwwroot Back-End/Negosyo.API/wwwroot/
RUN dotnet publish Back-End/Negosyo.API/Negosyo.API.csproj --no-restore -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=backend /app ./
ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Negosyo.API.dll"]
