#!/usr/bin/env bash
# Build the web app and copy all generated assets to the running doviz-web container.
# Kullanım: bash scripts/deploy-web.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/web"

echo "▶ Building @doviz/web..."
pnpm run build

ASSET_DIR="$(pwd)/dist/assets"
echo "▶ Copying assets to doviz-web container..."

# Eski hash'li dosyaları temizle (örn eski index-*.js / index-*.css)
docker exec doviz-web sh -c "
  for f in /usr/share/nginx/html/assets/index-*.js /usr/share/nginx/html/assets/index-*.css; do
    [ -e \"\$f\" ] || continue
    case \"\$f\" in
      *.map) continue ;;
    esac
    rm -f \"\$f\"
  done
"

# Yeni dosyaları kopyala
docker cp "$ASSET_DIR/." doviz-web:/usr/share/nginx/html/assets/

# index.html'i her zaman yenile (overlay script vs. güncel kalsın)
docker cp "$(pwd)/dist/index.html" doviz-web:/usr/share/nginx/html/index.html

echo "▶ Deployed assets:"
docker exec doviz-web ls -la /usr/share/nginx/html/assets/ | grep -E "\.(js|css)$" | grep -v map

echo "▶ HTTP smoke:"
JS=$(docker exec doviz-web sh -c "ls /usr/share/nginx/html/assets/index-*.js | head -1 | xargs basename")
CSS=$(docker exec doviz-web sh -c "ls /usr/share/nginx/html/assets/index-*.css | head -1 | xargs basename")
WEB_PORT="${DOVIZ_WEB_PORT:-5180}"
curl -s -o /dev/null -w "  /  → %{http_code}\n" "http://localhost:${WEB_PORT}/"
curl -s -o /dev/null -w "  /$JS → %{http_code} (%{size_download} bytes)\n" "http://localhost:${WEB_PORT}/assets/$JS"
curl -s -o /dev/null -w "  /$CSS → %{http_code} (%{size_download} bytes)\n" "http://localhost:${WEB_PORT}/assets/$CSS"

echo "✓ Deploy tamamlandı"
