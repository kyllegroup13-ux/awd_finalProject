#!/usr/bin/env sh
set -eu

cd /var/www/html

mkdir -p storage/framework/cache storage/framework/sessions \
         storage/framework/views storage/logs bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache
chmod -R ug+rwx storage bootstrap/cache

# Run package discovery at runtime, when production environment variables exist.
php artisan package:discover --ansi

# Cache configuration and views for production.
php artisan config:cache
php artisan view:cache

exec "$@"
