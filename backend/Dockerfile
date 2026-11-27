# Stage 1: Restore & publish .NET 10 Clean Architecture PMS API
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Aurelia.sln ./
COPY src/Aurelia.Domain/Aurelia.Domain.csproj src/Aurelia.Domain/
COPY src/Aurelia.Api/Aurelia.Api.csproj src/Aurelia.Api/
RUN dotnet restore src/Aurelia.Api/Aurelia.Api.csproj

COPY src/ src/
RUN dotnet publish src/Aurelia.Api/Aurelia.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore

# Stage 2: Lean ASP.NET Core 10 runtime image (non-root)
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish .
USER $APP_UID

EXPOSE 8080

HEALTHCHECK --interval=20s --timeout=3s --start-period=10s --retries=3 \
  CMD bash -c 'exec 3<>/dev/tcp/127.0.0.1/8080 && printf "GET /health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n" >&3 && grep -q "200" <&3' || exit 1

ENTRYPOINT ["dotnet", "Aurelia.Api.dll"]
