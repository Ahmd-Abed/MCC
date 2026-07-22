#!/bin/sh
set -eu

mkdir -p /home/mcc/data /home/mcc/storage

if [ ! -f /home/mcc/data/demo.db ]; then
  cp /app/seed/data/demo.db /home/mcc/data/demo.db
fi

if [ ! -f /home/mcc/storage/.initialized ]; then
  cp -R /app/seed/storage/. /home/mcc/storage/
  touch /home/mcc/storage/.initialized
fi

exec node server.js
