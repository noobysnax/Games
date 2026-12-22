#!/bin/sh
# New disks belong to root. Hand the data folder to the plain "node" user, then run as that user.
set -e
mkdir -p "$DATA_DIR"
[ "$(stat -c %U "$DATA_DIR")" = node ] || chown -R node:node "$DATA_DIR"
exec setpriv --reuid=node --regid=node --init-groups "$@"
