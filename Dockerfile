FROM nginx:alpine
RUN apk upgrade --no-cache
COPY index.html style.css editor.js /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
RUN chmod 755 /usr/share/nginx/html && chmod 644 /usr/share/nginx/html/index.html /usr/share/nginx/html/style.css /usr/share/nginx/html/editor.js /etc/nginx/conf.d/default.conf
EXPOSE 80
