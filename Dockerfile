FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl git python3 make g++ postgresql-15 postgresql-client-15 \
      nginx certbot python3-certbot-nginx sudo \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default \
    && printf 'node ALL=(root) NOPASSWD: ALL\n' > /etc/sudoers.d/atico \
    && chmod 0440 /etc/sudoers.d/atico \
    && install -d -o node -g node /home/node/shop

COPY --chown=node:node . /opt/atico
ENV ATICO_DOCKER=1 ATICO_NO_BROWSER=1 WIZARD_PORT=8787 \
    XDG_STATE_HOME=/home/node/shop/state XDG_DATA_HOME=/home/node/shop/data \
    NPM_CONFIG_REGISTRY=https://registry.npmjs.org
USER node
ENTRYPOINT ["bash", "/opt/atico/deploy/container.sh"]
CMD ["serve"]
