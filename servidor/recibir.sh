#!/usr/bin/env bash
# Publica una version de GP Bolsas. Lo ejecuta la llave de GitHub Actions y nada mas: en
# /home/deploy/.ssh/authorized_keys va con command="/srv/gp-bolsas/recibir.sh",restrict.
# Recibe por la entrada estandar las dos imagenes de la version (docker save | gzip) y el
# commit como unico argumento (SSH_ORIGINAL_COMMAND). Si las migraciones fallan, la app
# anterior sigue atendiendo. Para volver a la version anterior: volver.sh.
set -euo pipefail

version="${SSH_ORIGINAL_COMMAND:-${1:-}}"
[[ "$version" =~ ^[0-9a-f]{7,40}$ ]] || { echo "version invalida: '$version'" >&2; exit 1; }

cd /srv/gp-bolsas
exec 9>.publicando
flock -n 9 || { echo "ya hay una publicacion en curso" >&2; exit 1; }

if [ -n "${SSH_ORIGINAL_COMMAND:-}" ]; then
  gunzip | docker load
else
  echo "Uso las imagenes que ya estan cargadas"
fi
docker image inspect "gp-bolsas-app:$version" "gp-bolsas-migrar:$version" >/dev/null

anterior="$(cat version 2>/dev/null || true)"
echo "Publicando $version (antes: ${anterior:-ninguna})"
VERSION="$version" docker compose up -d --wait --remove-orphans
echo "$version" > version
[ -n "$anterior" ] && [ "$anterior" != "$version" ] && echo "$anterior" > version-anterior

# Quedan las imagenes de las ultimas 3 versiones, para poder volver atras.
for repo in gp-bolsas-app gp-bolsas-migrar; do
  docker image ls "$repo" --format '{{.CreatedAt}}\t{{.Tag}}' | sort -r | tail -n +4 | cut -f2 |
    while read -r tag; do docker image rm "$repo:$tag" >/dev/null || true; done
done
echo "Listo: $version"
