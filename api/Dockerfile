FROM php:8.4-cli
RUN docker-php-ext-install pdo_mysql
WORKDIR /srv
COPY --chown=www-data:www-data mobile/fields.json fields.json
COPY --chown=www-data:www-data api/ api/
USER www-data
CMD ["php","-d","display_errors=0","-d","upload_max_filesize=100M","-d","post_max_size=1G","-d","max_file_uploads=11","-S","0.0.0.0:8080","-t","api/public","api/public/index.php"]
