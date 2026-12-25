#!/usr/bin/env bash
# Vuelve a la version publicada antes de la actual (o a la que se pase), con las imagenes
# que ya estan en el servidor. Ojo: las migraciones no se deshacen; sirve cuando la version
# nueva no cambio la base o la cambio solo agregando cosas.
#   sudo -u deploy /srv/gp-bolsas/volver.sh [commit]
set -euo pipefail
cd /srv/gp-bolsas
destino="${1:-$(cat version-anterior)}"
exec /srv/gp-bolsas/recibir.sh "$destino"
