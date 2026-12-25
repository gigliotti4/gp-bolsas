#!/usr/bin/env bash
# Prepara el droplet de GP Bolsas (Ubuntu 24.04). Se corre como root y se puede repetir:
#   scp -r servidor root@IP:/root/ && ssh root@IP bash /root/servidor/preparar.sh
# Deja Docker, Caddy, firewall, fail2ban, swap, actualizaciones automaticas, el usuario admin
# (lucas, con sudo y la misma llave que root), el usuario deploy (GitHub Actions, solo puede
# correr recibir.sh), /srv/gp-bolsas con sus secretos y el cron de respaldos.
# Con CERRAR_ROOT=1 ademas apaga el ingreso de root por SSH: hacerlo despues de comprobar
# que lucas entra (ssh lucas@IP sudo true).
set -euo pipefail
cd "$(dirname "$0")"
export DEBIAN_FRONTEND=noninteractive
ADMIN=lucas
BASE=/srv/gp-bolsas

echo "== Paquetes"
apt-get update -q
apt-get -yq -o Dpkg::Options::=--force-confold upgrade
apt-get -yq install ca-certificates curl gnupg ufw fail2ban unattended-upgrades

echo "== Docker"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get -yq install docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
# Logs de los contenedores con tope, para que no llenen el disco.
cat > /etc/docker/daemon.json <<'JSON'
{ "log-driver": "local", "log-opts": { "max-size": "20m", "max-file": "5" } }
JSON
systemctl restart docker

echo "== Caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get -yq install caddy
fi
install -m 644 Caddyfile /etc/caddy/Caddyfile
systemctl reload caddy

echo "== Swap de 2 GB"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
echo 'vm.swappiness=10' > /etc/sysctl.d/90-gp-bolsas.conf
sysctl -q --system

echo "== Firewall interno (el de DigitalOcean, produccion-web, abre lo mismo)"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
# Docker publica la app solo en 127.0.0.1, asi que no queda expuesta saltando ufw.

echo "== Actualizaciones de seguridad automaticas (reinicia si hace falta a las 4:30 de la fabrica)"
cat > /etc/apt/apt.conf.d/52gp-bolsas <<'APT'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "07:30";
APT
systemctl enable --now unattended-upgrades fail2ban >/dev/null

echo "== Usuarios"
id "$ADMIN" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$ADMIN" >/dev/null
usermod -aG sudo,docker "$ADMIN"
echo "$ADMIN ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/90-$ADMIN && chmod 440 /etc/sudoers.d/90-$ADMIN
install -d -m 700 -o "$ADMIN" -g "$ADMIN" /home/$ADMIN/.ssh
install -m 600 -o "$ADMIN" -g "$ADMIN" /root/.ssh/authorized_keys /home/$ADMIN/.ssh/authorized_keys
id deploy >/dev/null 2>&1 || adduser --disabled-password --gecos "" deploy >/dev/null
usermod -aG docker deploy
usermod -aG deploy "$ADMIN"   # para leer /srv/gp-bolsas sin sudo
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys && chown deploy:deploy /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys

echo "== $BASE"
install -d -m 750 -o deploy -g deploy "$BASE" "$BASE/respaldos"
install -m 644 -o deploy -g deploy compose.yaml "$BASE/compose.yaml"
install -m 755 -o deploy -g deploy recibir.sh volver.sh respaldar.sh "$BASE/"
if [ ! -f "$BASE/.env" ]; then
  ( umask 077
    printf 'POSTGRES_PASSWORD=%s\nSESSION_SECRET=%s\nCOTIZADOR_WEB_ORIGENES=%s\n' \
      "$(openssl rand -hex 24)" "$(openssl rand -hex 32)" \
      "https://www.gpbolsas.com.ar,https://gpbolsas.com.ar,https://pruebas.gpbolsas.com.ar" > "$BASE/.env" )
  chown deploy:deploy "$BASE/.env"
fi

echo "== Respaldos (cron)"
cat > /etc/cron.d/gp-bolsas <<CRON
# Respaldos de la base de GP Bolsas (servidor/respaldar.sh). Horas en UTC.
15 * * * * root [ -f $BASE/version ] && $BASE/respaldar.sh hora >> /var/log/gp-bolsas-respaldos.log 2>&1
30 6 * * * root [ -f $BASE/version ] && $BASE/respaldar.sh dia >> /var/log/gp-bolsas-respaldos.log 2>&1
CRON

if [ "${CERRAR_ROOT:-}" = 1 ]; then
  echo "== SSH: sin root ni contrasenas"
  printf 'PermitRootLogin no\nPasswordAuthentication no\nKbdInteractiveAuthentication no\n' > /etc/ssh/sshd_config.d/10-gp-bolsas.conf
  sshd -t && systemctl reload ssh
fi
echo "Listo."
