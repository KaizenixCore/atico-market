#!/usr/bin/env bash
set -euo pipefail

fixture=$(mktemp -d)
container=atico-ssh-test
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
ssh-keygen -q -t ed25519 -N '' -f "$fixture/id_ed25519"
cat > "$fixture/Dockerfile" <<'DOCKERFILE'
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssh-server \
    && mkdir -p /run/sshd /root/.ssh && chmod 700 /root/.ssh
DOCKERFILE
docker build -q -t atico-ssh-test "$fixture"
docker run -d --name "$container" -p 127.0.0.1::22 \
  --mount "type=bind,source=$PWD,target=/source,readonly" \
  --mount "type=bind,source=$fixture/id_ed25519.pub,target=/tmp/atico-ci.pub,readonly" \
  atico-ssh-test bash -euc '
    install -m 0600 /tmp/atico-ci.pub /root/.ssh/authorized_keys
    node /source/deploy/installer/server.mjs > /tmp/atico-installer.log 2>&1 &
    exec /usr/sbin/sshd -De -o PermitRootLogin=prohibit-password \
      -o "ForceCommand=cat /tmp/atico-installer.log; sleep 6"
  ' >/dev/null

port=$(docker port "$container" 22/tcp)
printf '[127.0.0.1]:%s %s\n' "${port##*:}" "$(docker exec "$container" cat /etc/ssh/ssh_host_ed25519_key.pub)" > "$fixture/known_hosts"
cat > "$fixture/ssh_config" <<CONFIG
Host atico-ci
  HostName 127.0.0.1
  Port ${port##*:}
  User root
  IdentityFile $fixture/id_ed25519
  UserKnownHostsFile $fixture/known_hosts
  StrictHostKeyChecking yes
  BatchMode yes
CONFIG
mkdir "$fixture/bin"
cat > "$fixture/bin/ssh" <<'SH'
#!/usr/bin/env bash
exec /usr/bin/ssh -F "$ATICO_TEST_SSH_CONFIG" "$@"
SH
cat > "$fixture/bin/xdg-open" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
curl --noproxy '*' -fsS -o /dev/null http://127.0.0.1:8787/
printf '%s\n' "$1" > "$ATICO_TEST_BROWSER_URL"
SH
chmod +x "$fixture/bin/"*
for (( attempt=0; attempt<15; attempt++ )); do
  if docker exec "$container" node -e 'fetch("http://127.0.0.1:8787").then(r => { if (!r.ok) process.exit(1) })' >/dev/null 2>&1; then break; fi
  sleep 1
done
PATH="$fixture/bin:$PATH" DISPLAY=:atico-ci ATICO_TEST_SSH_CONFIG="$fixture/ssh_config" \
  ATICO_TEST_BROWSER_URL="$fixture/browser-url" bash bootstrap.sh --ssh atico-ci > "$fixture/ssh-output"
grep -Eq '^http://127\.0\.0\.1:8787/#[0-9a-f]{64}$' "$fixture/browser-url"
printf '%s\n' 'OpenSSH forwarded the real installer and delivered its valid session link to the local browser command.'
