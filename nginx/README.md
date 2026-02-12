# Configuração Nginx - AnimaSticker

## Docker

```bash
# 1. Build da web (usa /api para o docker)
cd web
VITE_API_URL=/api npm run build

# 2. Subir os containers
cd ..
docker-compose up -d
```

Acesse `http://localhost` - o nginx serve o frontend e faz proxy de `/api` para o backend.

## Setup manual (produção)

### 1. Build da web

```bash
cd web
VITE_API_URL=https://api.animasticker.com npm run build
```

O build sai em `web/dist/`.

### 2. Copiar arquivos

```bash
# Criar diretório e copiar build
sudo mkdir -p /var/www/animasticker/web
sudo cp -r web/dist/* /var/www/animasticker/web/
```

### 3. Instalar configuração nginx

```bash
sudo cp nginx/animasticker.conf /etc/nginx/sites-available/animasticker
sudo ln -s /etc/nginx/sites-available/animasticker /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 4. DNS

Apontar no seu provedor de DNS:

- `animasticker.com` e `www.animasticker.com` → IP do servidor
- `api.animasticker.com` → IP do servidor

### 5. API (Node.js)

A API deve rodar na porta 3000 (ou ajuste em `proxy_pass` no nginx).

```bash
# Com PM2, por exemplo
pm2 start index.js --name animasticker-api
```

### 6. SSL (Let's Encrypt)

```bash
sudo certbot --nginx -d animasticker.com -d www.animasticker.com -d api.animasticker.com
```

Depois descomente os blocos HTTPS no `animasticker.conf` e remova os redirects nos blocos HTTP.
