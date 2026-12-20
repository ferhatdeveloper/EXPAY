#!/usr/bin/env bash
# EXPAY Exchange — Veritabanını sıfırlama script'i
# Tüm tabloları TRUNCATE eder ve migrate deploy + seed çalıştırır.
#
# Kullanım:
#   bash scripts/reset-db.sh           # truncate + migrate + seed
#   bash scripts/reset-db.sh --no-seed  # sadece truncate + migrate
#   bash scripts/reset-db.sh --no-migrate  # sadece truncate + seed
#
# DİKKAT: Bu işlem TÜM veriyi siler. Üretim ortamında çalıştırmayın!

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

DO_MIGRATE=true
DO_SEED=true
for arg in "$@"; do
  case "$arg" in
    --no-seed) DO_SEED=false ;;
    --no-migrate) DO_MIGRATE=false ;;
    *) echo "Bilinmeyen argüman: $arg"; exit 1 ;;
  esac
done

echo "▶ Sıfırlama başlıyor..."
echo "  migrate: $DO_MIGRATE, seed: $DO_SEED"

# 1) Tüm tabloları TRUNCATE
echo ""
echo "▶ Tablolar truncate ediliyor..."
docker exec -i doviz-postgres psql -U doviz -d doviz_db <<'SQL'
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
    EXECUTE 'TRUNCATE TABLE "' || r.tablename || '" RESTART IDENTITY CASCADE;';
  END LOOP;
END $$;
SQL

echo "✓ Tüm tablolar boşaltıldı."

# 2) Migration
if [ "$DO_MIGRATE" = true ]; then
  echo ""
  echo "▶ Migration deploy ediliyor..."
  docker exec -i -w /app/apps/api doviz-api ./node_modules/.bin/prisma migrate deploy
  echo "✓ Migration tamamlandı."
fi

# 3) Seed
if [ "$DO_SEED" = true ]; then
  echo ""
  echo "▶ Seed çalıştırılıyor..."
  docker exec -i -w /app/apps/api doviz-api ./node_modules/.bin/tsx prisma/seed.ts
  echo "✓ Seed tamamlandı."
fi

echo ""
echo "============================================"
echo "  Sıfırlama tamamlandı!"
echo "============================================"
echo "  • DB sıfırlandı"
echo "  • Migration: $DO_MIGRATE"
echo "  • Seed: $DO_SEED"
echo ""
