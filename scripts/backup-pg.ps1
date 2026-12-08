# Backup de la base de produccion (Neon) con pg_dump, desde esta PC.
# Lee la URL de conexion de .env.production.local (DATABASE_URL_UNPOOLED o DATABASE_URL).
# Con sslmode=verify-full, pg_dump necesita la CA raiz en %APPDATA%\postgresql\root.crt (ver README).
# Restaurar: pg_restore -c -d "<url directa>" <archivo>.dump

$Proyecto = Split-Path -Parent $PSScriptRoot
$Destino = "C:\Backups\gp-bolsas"
$DiasAConservar = 30
$PgBin = "C:\Program Files\PostgreSQL\18\bin"

$env = Get-Content (Join-Path $Proyecto ".env.production.local") | Where-Object { $_ -match "^(DATABASE_URL_UNPOOLED|DATABASE_URL)=" }
$url = ($env | Where-Object { $_ -like "DATABASE_URL_UNPOOLED=*" } | Select-Object -First 1)
if (-not $url) { $url = ($env | Where-Object { $_ -like "DATABASE_URL=*" } | Select-Object -First 1) }
if (-not $url) { Write-Error "No hay DATABASE_URL en .env.production.local"; exit 1 }
$url = ($url -split "=", 2)[1].Trim().Trim('"')

New-Item -ItemType Directory -Force -Path $Destino | Out-Null
$archivo = Join-Path $Destino ("gp_bolsas_" + (Get-Date -Format "yyyyMMdd_HHmm") + ".dump")

& (Join-Path $PgBin "pg_dump.exe") -Fc -d $url -f $archivo
if ($LASTEXITCODE -ne 0) {
    Write-Error "pg_dump fallo con codigo $LASTEXITCODE"
    exit 1
}

Get-ChildItem $Destino -Filter "gp_bolsas_*.dump" |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$DiasAConservar) } |
    Remove-Item -Force -Confirm:$false

Write-Output "Backup OK: $archivo"
