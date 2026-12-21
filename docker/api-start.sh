#!/bin/sh
set -eu
cd /app/apps/api
prisma generate
prisma migrate deploy
USER_COUNT="$(node -e "const {PrismaClient}=require('@prisma/client'); const p=new PrismaClient(); p.user.count().then((c)=>p.\$disconnect().then(()=>console.log(c))).catch(async (e)=>{console.error(e); await p.\$disconnect(); process.exit(1);}")")"
if [ "$USER_COUNT" = "0" ]; then
  echo "Empty database: seeding demo data"
  tsx prisma/seed.ts
fi
exec node dist/main.js
