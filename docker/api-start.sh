#!/bin/sh
set -eu
cd /app/apps/api
prisma generate
prisma migrate deploy

# BusyBox sh: keep the user-count query in single quotes so $disconnect
# is not expanded, and avoid nested double quotes that break on Alpine.
USER_COUNT="$(node -e 'const {PrismaClient}=require("@prisma/client");const p=new PrismaClient();p.user.count().then(function(c){return p.$disconnect().then(function(){console.log(String(c));});}).catch(function(e){console.error(e);process.exit(1);});')"

if [ "$USER_COUNT" = "0" ]; then
  echo "Empty database: seeding demo data"
  tsx prisma/seed.ts
fi

exec node dist/main.js
