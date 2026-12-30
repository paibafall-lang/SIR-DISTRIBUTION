#!/usr/bin/env bash
# Archive pour un sous-domaine de recette dédié. Aucun secret dans le ZIP.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
out=$(mktemp -d)
mkdir -p "$out/private/api/public" "$out/www"
cp -R dist/. "$out/www/"
cp api/{access,db,validate}.php "$out/private/api/"
cp api/public/index.php "$out/private/api/public/"
cp mobile/fields.json "$out/private/"
sed '/^USE sir;$/d' api/schema.sql api/002_permissions.sql > "$out/private/base-neuve.sql"
cat > "$out/www/api.php" <<'PHP'
<?php
declare(strict_types=1);
require dirname(__DIR__).'/private/api/public/index.php';
PHP
cat > "$out/www/.htaccess" <<'APACHE'
Options -Indexes
RewriteEngine On
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]
RewriteRule ^api/v1/ api.php [END]
<IfModule mod_headers.c>
Header always set X-Content-Type-Options "nosniff"
Header always set Referrer-Policy "no-referrer"
Header always set Content-Security-Policy "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
</IfModule>
APACHE
cp deploy/README.md "$out/"
chmod -R u=rwX,go=rX "$out/www"
chmod -R u=rwX,go= "$out/private"
mkdir -p artifacts
dest="$PWD/artifacts/SIR-recette.zip"
(cd "$out" && zip -FSqr "$dest" private www README.md)
