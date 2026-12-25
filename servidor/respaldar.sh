#!/usr/bin/env bash
# Respaldo de la base de GP Bolsas (pg_dump comprimido). Lo corre el cron de preparar.sh:
#   respaldar.sh hora   cada hora, guarda 48 horas
#   respaldar.sh dia    una vez por dia, guarda 30 dias
# Ademas el droplet tiene los respaldos diarios de DigitalOcean (todo el disco).
# Restaurar uno (con la app detenida):
#   docker exec -i gp-bolsas-postgres-1 pg_restore -U gp -d gp_bolsas --clean --if-exists < archivo.dump
set -euo pipefail

tipo="${1:?uso: respaldar.sh hora|dia}"
case "$tipo" in
  hora) guardar_min=$((48 * 60)) ;;
  dia) guardar_min=$((30 * 24 * 60)) ;;
  *) echo "tipo desconocido: $tipo" >&2; exit 1 ;;
esac

destino="/srv/gp-bolsas/respaldos/$tipo"
mkdir -p "$destino"
archivo="$destino/gp-bolsas-$(date -u +%Y%m%d-%H%M).dump"
docker exec gp-bolsas-postgres-1 pg_dump -U gp -Fc gp_bolsas > "$archivo.tmp"
mv "$archivo.tmp" "$archivo"
find "$destino" -name 'gp-bolsas-*.dump' -mmin +"$guardar_min" -delete
echo "$(date -u +%FT%TZ) respaldo $tipo: $archivo ($(du -h "$archivo" | cut -f1))"
