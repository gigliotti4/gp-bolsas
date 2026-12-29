#!/usr/bin/env bash
# Prende las notificaciones al celular en el servidor: genera las claves VAPID en .env si
# faltan y vuelve a levantar la version publicada. Se puede correr mas de una vez.
set -euo pipefail

cd /srv/gp-bolsas
exec 9>.publicando
flock -n 9 || { echo "hay una publicacion en curso: proba en unos minutos" >&2; exit 1; }
grep -q PUSH_CLAVE_PUBLICA compose.yaml || { echo "falta actualizar compose.yaml (servidor/compose.yaml del repo)" >&2; exit 1; }
version="$(cat version)"

if grep -Eq '^PUSH_CLAVE_(PUBLICA|PRIVADA)=.+' .env; then
  echo "Las claves ya estaban: no se cambian"
else
  claves="$(docker run --rm "gp-bolsas-app:$version" node -e '
    const { publicKey, privateKey } = require("crypto").generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const p = publicKey.export({ format: "jwk" });
    const b = (x) => Buffer.from(x, "base64url");
    console.log("PUSH_CLAVE_PUBLICA=" + Buffer.concat([Buffer.from([4]), b(p.x), b(p.y)]).toString("base64url"));
    console.log("PUSH_CLAVE_PRIVADA=" + privateKey.export({ format: "jwk" }).d);
  ')"
  [ "$(grep -Ec '^PUSH_CLAVE_(PUBLICA=.{87}|PRIVADA=.{43})$' <<<"$claves")" = 2 ] || { echo "no se pudieron generar las claves" >&2; exit 1; }
  printf '\n%s\n' "$claves" >> .env
  echo "Claves generadas"
fi

VERSION="$version" docker compose up -d --wait
echo "Listo: notificaciones prendidas"
