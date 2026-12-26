#!/usr/bin/env bash
# Revision nocturna de la oficina de agentes.
#
#   scripts/oficina-nocturna.sh       si hubo cambios desde la ultima revision del jefe,
#                                     corre "/jefe noche" sin nadie mirando y deja el log
#                                     y el resumen en .data/revision/oficina/
#   scripts/oficina-nocturna.sh ref   imprime la referencia de lo que hay ahora (HEAD y,
#                                     si hay cambios sin commitear, una huella de ellos);
#                                     el jefe la guarda en .data/revision/oficina/ultima-ref
#
# Lo corre el cron de WSL (ver CLAUDE.md, "Agentes"). Necesita la PC prendida y Docker andando.
# Los agentes trabajan con --permission-mode dontAsk: lo que no esta en PERMISOS se les niega
# solo (no queda esperando a nadie) y lo anotan como "no pude revisar".
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

referencia() {
  local ref cambios
  ref=$(git rev-parse HEAD)
  cambios=$(git status --porcelain)
  if [ -n "$cambios" ]; then
    ref="$ref+$( { echo "$cambios"; git diff HEAD; } | sha1sum | cut -c1-10)"
  fi
  echo "$ref"
}

if [ "${1:-}" = "ref" ]; then
  referencia
  exit 0
fi

dir=.data/revision/oficina
mkdir -p "$dir"
log="$dir/noche-$(TZ=America/Argentina/Buenos_Aires date +%Y-%m-%d).log"
echo "== $(TZ=America/Argentina/Buenos_Aires date '+%Y-%m-%d %H:%M') $(referencia)" >>"$log"

if [ -f "$dir/ultima-ref" ] && [ "$(cat "$dir/ultima-ref")" = "$(referencia)" ]; then
  echo "Sin cambios desde la ultima revision: no se manda a nadie." >>"$log"
  exit 0
fi

# Los revisores corren tests y consultas adentro del contenedor.
docker compose up -d app postgres >>"$log" 2>&1

# Solo leer, correr tests adentro de Docker y escribir en .data/revision/.
# Nada de git que cambie algo, ni push, ni migraciones.
PERMISOS=(
  "Agent" "Read" "Grep" "Glob"
  "Write(./.data/revision/**)" "Edit(./.data/revision/**)"
  "Bash(docker compose exec -T app npx tsc:*)" "Bash(docker compose exec -T app npx vitest:*)"
  "Bash(docker compose exec -T app npm test:*)" "Bash(docker compose exec -T app npm run lint:*)"
  "Bash(docker compose exec -T app npx tsx --env-file=.env.pruebas.local:*)"
  "Bash(docker compose exec -T app node --env-file=.env.pruebas.local:*)"
  "Bash(git log:*)" "Bash(git diff:*)" "Bash(git show:*)" "Bash(git status:*)" "Bash(git rev-parse:*)"
  "Bash(git ls-tree:*)" "Bash(git ls-files:*)" "Bash(git merge-base:*)"
  "Bash(ls:*)" "Bash(wc:*)" "Bash(head:*)" "Bash(tail:*)" "Bash(mkdir -p .data/revision/:*)"
  "Bash(TZ=America/Argentina/Buenos_Aires date:*)" "Bash(scripts/oficina-nocturna.sh ref:*)"
  "Bash(curl -s http://localhost:8005/:*)"
)

claude -p "/jefe noche" --permission-mode dontAsk --allowedTools "${PERMISOS[@]}" >>"$log" 2>&1 || {
  echo "La corrida termino con error (codigo $?)." >>"$log"
  exit 1
}
