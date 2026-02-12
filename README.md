# WhatsApp Sticker Bot

Bot para converter vídeos em stickers do WhatsApp.

## Requisitos

- Docker
- Docker Compose

## Como usar

### 1. Instalar dependências (primeira vez)

```bash
npm install
```

### 2. Iniciar o servidor com Docker Compose

```bash
docker-compose up --build
```

O servidor estará rodando em `http://localhost:3000` com hot reload ativado.

### 3. Conectar o WhatsApp

Ao iniciar, um QR Code será exibido no terminal. Escaneie com o WhatsApp para conectar.

## Rotas da API

### POST `/converter`

Converte e processa um vídeo para formato de sticker.

**Parâmetros:**
- `video` (multipart/form-data): Arquivo de vídeo
- `start` (number): Tempo de início em segundos
- `finish` (number): Tempo de fim em segundos

**Exemplo:**
```bash
curl -X POST http://localhost:3000/converter \
  -F "video=@video.mp4" \
  -F "start=5" \
  -F "finish=10"
```

**Resposta:**
- Arquivo `.webm` processado (cortado, escalado para altura 196px, sem áudio)

### POST `/enviar-sticker`

Envia um sticker via WhatsApp.

**Body (JSON):**
```json
{
  "numero": "11999999999",
  "gifUrl": "https://exemplo.com/video.webm",
  "stickerName": "Meu Sticker",
  "stickerAuthor": "Autor"
}
```

## Estrutura do Projeto

```
.
├── index.js              # Servidor Express
├── docker-compose.yml    # Configuração Docker Compose
├── Dockerfile           # Imagem Docker
├── nodemon.json         # Configuração hot reload
├── package.json         # Dependências Node.js
├── auth/                # Dados de autenticação WhatsApp (gerado automaticamente)
└── temp/                 # Arquivos temporários de processamento (gerado automaticamente)

