const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const express = require('express');
const qrcode = require('qrcode-terminal');
const multer = require('multer');
const fs = require('fs').promises;
const path = require('path');
const https = require('https');
const http = require('http');
const { URL } = require('url');
const { instagramGetUrl } = require('instagram-url-direct');
const { parseConvertParams, validateTimeRange } = require('./lib/convertUtils');
const { runConvert, extractAudio } = require('./lib/ffmpeg');
const whatsapp = require('./lib/whatsapp');
const app = express();

// Função para limpar locks do Chrome/Puppeteer
async function clearChromeLocks() {
    const authDir = path.join(__dirname, 'auth');
    try {
        // Verifica se o diretório existe
        await fs.access(authDir);

        // Função recursiva para buscar e remover locks
        async function removeLocks(dir) {
            const entries = await fs.readdir(dir, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    await removeLocks(fullPath);
                } else if (entry.name.includes('.lock') || entry.name.includes('SingletonLock') || entry.name.endsWith('.lock')) {
                    try {
                        await fs.unlink(fullPath);
                        console.log(`Removido lock: ${fullPath}`);
                    } catch (err) {
                        // Ignora erros ao remover locks
                    }
                }
            }
        }

        await removeLocks(authDir);
    } catch (err) {
        // Se o diretório não existir, não faz nada
        if (err.code !== 'ENOENT') {
            console.log('Aviso ao limpar locks:', err.message);
        }
    }
}

// Limpa locks antes de inicializar (será chamado antes de initializeWhatsApp)

// Configuração do multer para upload de arquivos
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        const tempDir = path.join(__dirname, 'temp');
        try {
            await fs.mkdir(tempDir, { recursive: true });
            cb(null, tempDir);
        } catch (error) {
            cb(error);
        }
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'video-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('video/') || file.mimetype === 'image/png') {
            cb(null, true);
        } else {
            cb(new Error('Apenas arquivos de vídeo ou PNG são permitidos!'));
        }
    },
});

const uploadTemp = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('video/') || file.mimetype === 'image/gif') {
            cb(null, true);
        } else {
            cb(new Error('Apenas vídeos ou GIF são permitidos!'));
        }
    },
});

// Desabilita CORS - permite requisições de qualquer origem
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');

    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

app.use(express.json());
app.use(express.static('temp')); // Serve arquivos estáticos da pasta temp

// Auth routes
app.use('/auth', require('./routes/auth'));
app.use('/feed', require('./routes/feed'));
app.use('/users', require('./routes/users'));
app.use('/packs', require('./routes/packs'));
app.use('/stickers', require('./routes/stickers'));
app.use('/notifications', require('./routes/notifications'));

const client = (whatsapp.client = new Client({
    // Aqui está a mágica:
    authStrategy: new LocalAuth({
        clientId: "client-one", // Nome da pasta que será criada
        dataPath: "auth"
    }),
    puppeteer: {
        headless: true, // Roda sem abrir a janela do Chrome
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--single-process',
            '--disable-gpu',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-renderer-backgrounding'
        ]
    }
}));

// 1. Inicializa o Bot e gera o QR Code no terminal
client.on('qr', (qr) => {
    qrcode.generate(qr, { small: true });
    console.log('QR RECEIVED', qr);
});

client.on('ready', () => {
    console.log('Bot pronto para converter GIFs!');
});

app.get('/', (req, res) => {
    res.send('Hello World');
});

// Rota para converter vídeo
app.post('/converter', upload.fields([
    { name: 'video', maxCount: 1 },
    { name: 'overlay', maxCount: 1 }
]), async (req, res) => {
    const { start, finish, ...body } = req.body;
    const videoFile = req.files?.video?.[0];
    const overlayFile = req.files?.overlay?.[0];

    if (!videoFile) {
        return res.status(400).json({ error: 'Nenhum arquivo de vídeo foi enviado' });
    }
    const { cropYNormalized, cropZoom, videoSpeed } = parseConvertParams(body);
    const timeResult = validateTimeRange(start, finish, videoSpeed);
    if (timeResult.error) {
        await fs.unlink(videoFile.path).catch(() => { });
        return res.status(400).json({ error: timeResult.error });
    }
    const { startTime, duration } = timeResult;

    try {
        const inputPath = videoFile.path;
        const outputPath = path.join(path.dirname(inputPath), `output-${Date.now()}.webm`);
        await runConvert({
            inputPath,
            overlayPath: overlayFile?.path,
            outputPath,
            startTime,
            duration,
            cropYNormalized,
            cropZoom,
            videoSpeed,
            hasAudio: true
        });

        const audioUrl = await extractAudio(outputPath);
        const outputFilename = path.basename(outputPath);
        const webmUrl = `/${outputFilename}`;

        await fs.unlink(inputPath).catch(() => { });
        if (overlayFile) await fs.unlink(overlayFile.path).catch(() => { });

        res.json({ success: true, webmUrl, audioUrl, filename: outputFilename });
    } catch (error) {
        console.error('Erro ao converter vídeo:', error);
        await fs.unlink(videoFile.path).catch(() => { });
        if (overlayFile) await fs.unlink(overlayFile.path).catch(() => { });
        res.status(500).json({ error: 'Erro ao processar vídeo', details: error.message });
    }
});

// Função auxiliar para baixar arquivo de URL
async function downloadFile(url, outputPath) {
    return new Promise((resolve, reject) => {
        const parsedUrl = new URL(url);
        const client = parsedUrl.protocol === 'https:' ? https : http;

        const file = require('fs').createWriteStream(outputPath);
        client.get(url, (response) => {
            if (response.statusCode === 301 || response.statusCode === 302) {
                // Segue redirects
                return downloadFile(response.headers.location, outputPath)
                    .then(resolve)
                    .catch(reject);
            }
            if (response.statusCode !== 200) {
                file.close();
                fs.unlink(outputPath).catch(() => { });
                reject(new Error(`Falha ao baixar arquivo: ${response.statusCode}`));
                return;
            }
            response.pipe(file);
            file.on('finish', () => {
                file.close();
                resolve();
            });
        }).on('error', (err) => {
            file.close();
            fs.unlink(outputPath).catch(() => { });
            reject(err);
        });
    });
}

// Rota para converter GIF de link para WebM
app.post('/converter-gif', async (req, res) => {
    const { gifUrl, start, finish, overlay, preview, ...body } = req.body;
    if (!gifUrl) {
        return res.status(400).json({ error: 'URL do GIF é obrigatória' });
    }
    const { cropYNormalized, cropZoom, videoSpeed } = parseConvertParams(body);
    const timeResult = validateTimeRange(start, finish, videoSpeed, preview);
    if (timeResult.error) {
        return res.status(400).json({ error: timeResult.error });
    }
    const { startTime, duration } = timeResult;

    let gifPath = null;
    let overlayPath = null;
    try {
        const tempDir = path.join(__dirname, 'temp');
        await fs.mkdir(tempDir, { recursive: true });
        gifPath = path.join(tempDir, `gif-${Date.now()}.gif`);
        await downloadFile(gifUrl, gifPath);
        await fs.access(gifPath);

        if (overlay) {
            overlayPath = path.join(tempDir, `overlay-gif-${Date.now()}.png`);
            await fs.writeFile(overlayPath, Buffer.from(overlay, 'base64'));
        }

        const outputPath = path.join(tempDir, `output-gif-${Date.now()}.webm`);
        await runConvert({
            inputPath: gifPath,
            overlayPath,
            outputPath,
            startTime,
            duration,
            cropYNormalized,
            cropZoom,
            videoSpeed,
            hasAudio: false
        });

        const outputFilename = path.basename(outputPath);
        const webmUrl = `/${outputFilename}`;
        await fs.unlink(gifPath).catch(() => { });
        if (overlayPath) await fs.unlink(overlayPath).catch(() => { });

        res.json({ success: true, webmUrl, audioUrl: null, filename: outputFilename });
    } catch (error) {
        console.error('Erro ao converter GIF:', error);
        if (gifPath) await fs.unlink(gifPath).catch(() => { });
        if (overlayPath) await fs.unlink(overlayPath).catch(() => { });
        res.status(500).json({ error: 'Erro ao processar GIF', details: error.message });
    }
});

// Rota para fazer upload temporário (GIF, vídeo) - retorna URL local
app.post('/upload-temp', uploadTemp.single('file'), async (req, res) => {
    const file = req.file;
    if (!file) {
        return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    }
    const filename = path.basename(file.path);
    const fileUrl = `/${filename}`;
    res.json({ success: true, url: fileUrl, filename });
});

// Rota para baixar vídeo de qualquer URL
app.post('/download-video', async (req, res) => {
    const { videoUrl } = req.body;
    if (!videoUrl) {
        return res.status(400).json({ error: 'URL do vídeo é obrigatória' });
    }
    let videoPath = null;
    try {
        const tempDir = path.join(__dirname, 'temp');
        await fs.mkdir(tempDir, { recursive: true });
        videoPath = path.join(tempDir, `video-url-${Date.now()}.mp4`);
        await downloadFile(videoUrl, videoPath);
        await fs.access(videoPath);
        const filename = path.basename(videoPath);
        const localUrl = `/${filename}`;
        res.json({ success: true, videoUrl: localUrl, filename });
    } catch (error) {
        console.error('Erro ao baixar vídeo:', error);
        if (videoPath) await fs.unlink(videoPath).catch(() => { });
        res.status(500).json({ error: 'Erro ao baixar vídeo', details: error.message });
    }
});

// Rota para baixar vídeo do Instagram
app.post('/download-instagram', async (req, res) => {
    const { instagramUrl } = req.body;

    // Validação
    if (!instagramUrl) {
        return res.status(400).json({ error: 'URL do Instagram é obrigatória' });
    }

    // Valida se é uma URL do Instagram
    if (!instagramUrl.includes('instagram.com')) {
        return res.status(400).json({ error: 'URL inválida. Deve ser um link do Instagram' });
    }

    let videoPath = null;

    try {
        // Cria diretório temp se não existir
        const tempDir = path.join(__dirname, 'temp');
        await fs.mkdir(tempDir, { recursive: true });

        // Obtém a URL direta do vídeo do Instagram
        const result = await instagramGetUrl(instagramUrl);

        if (!result || !result.url_list || result.url_list.length === 0) {
            throw new Error('Não foi possível obter o vídeo do Instagram');
        }

        // Pega a primeira URL de vídeo (geralmente a melhor qualidade)
        const videoUrl = result.url_list[0];

        // Baixa o vídeo
        videoPath = path.join(tempDir, `instagram-${Date.now()}.mp4`);
        await downloadFile(videoUrl, videoPath);

        // Verifica se o arquivo foi baixado
        try {
            await fs.access(videoPath);
        } catch {
            throw new Error('Falha ao baixar vídeo do Instagram');
        }

        // Gera o nome do arquivo para URL
        const videoFilename = path.basename(videoPath);
        const videoUrlLocal = `/${videoFilename}`;

        // Retorna a URL do vídeo baixado
        res.json({
            success: true,
            videoUrl: videoUrlLocal,
            filename: videoFilename
        });

    } catch (error) {
        console.error('Erro ao baixar vídeo do Instagram:', error);

        // Limpa arquivo temporário em caso de erro
        if (videoPath) {
            await fs.unlink(videoPath).catch(() => { });
        }

        res.status(500).json({
            error: 'Erro ao processar vídeo do Instagram',
            details: error.message
        });
    }
});

// Rota para converter vídeo via URL (Instagram, etc)
app.post('/converter-url', async (req, res) => {
    const { videoUrl, start, finish, overlay, ...body } = req.body;
    if (!videoUrl) {
        return res.status(400).json({ error: 'URL do vídeo é obrigatória' });
    }
    const { cropYNormalized, cropZoom, videoSpeed } = parseConvertParams(body);
    const timeResult = validateTimeRange(start, finish, videoSpeed);
    if (timeResult.error) {
        return res.status(400).json({ error: timeResult.error });
    }
    const { startTime, duration } = timeResult;

    let videoPath = null;
    let overlayPath = null;
    try {
        const tempDir = path.join(__dirname, 'temp');
        await fs.mkdir(tempDir, { recursive: true });
        const urlParts = new URL(videoUrl);
        const filename = urlParts.pathname.split('/').pop();
        videoPath = path.join(tempDir, filename);
        try {
            await fs.access(videoPath);
        } catch {
            videoPath = path.join(tempDir, `video-url-${Date.now()}.mp4`);
            await downloadFile(videoUrl, videoPath);
        }

        if (overlay) {
            overlayPath = path.join(tempDir, `overlay-url-${Date.now()}.png`);
            await fs.writeFile(overlayPath, Buffer.from(overlay, 'base64'));
        }

        const outputPath = path.join(tempDir, `output-url-${Date.now()}.webm`);
        await runConvert({
            inputPath: videoPath,
            overlayPath,
            outputPath,
            startTime,
            duration,
            cropYNormalized,
            cropZoom,
            videoSpeed,
            hasAudio: true
        });

        const audioUrl = await extractAudio(outputPath);
        const outputFilename = path.basename(outputPath);
        const webmUrl = `/${outputFilename}`;
        if (overlayPath) await fs.unlink(overlayPath).catch(() => { });

        res.json({ success: true, webmUrl, videoUrl: webmUrl, audioUrl, filename: outputFilename });
    } catch (error) {
        console.error('Erro ao converter vídeo URL:', error);
        if (videoPath?.includes('video-url-')) await fs.unlink(videoPath).catch(() => { });
        if (overlayPath) await fs.unlink(overlayPath).catch(() => { });
        res.status(500).json({ error: 'Erro ao processar vídeo URL', details: error.message });
    }
});

// 2. Rota que o seu site vai chamar
app.post('/enviar-sticker', async (req, res) => {
    const { numero, gifUrl, audioUrl, stickerName, stickerAuthor } = req.body;

    // Validação dos parâmetros obrigatórios
    if (!numero || !gifUrl || !stickerName || !stickerAuthor) {
        return res.status(400).send("Parâmetros obrigatórios: numero, gifUrl, stickerName, stickerAuthor");
    }

    try {
        // Verifica se o cliente está pronto
        if (!client.info) {
            return res.status(503).send("Cliente WhatsApp não está pronto. Aguarde a conexão.");
        }

        // Garante que o número sempre seja do Brasil (código 55)
        let numeroFormatado = numero.toString().replace(/\D/g, ''); // Remove caracteres não numéricos

        // Se não começar com 55, adiciona o código do Brasil
        if (!numeroFormatado.startsWith('55')) {
            numeroFormatado = '55' + numeroFormatado;
        }

        // Valida a URL do arquivo
        if (!gifUrl || typeof gifUrl !== 'string') {
            return res.status(400).send("URL do arquivo inválida");
        }
        // Resolve paths relativos para URL absoluta (backend precisa baixar o arquivo)
        const resolvedGifUrl = gifUrl.startsWith('/') ? `http://localhost:3000${gifUrl}` : gifUrl;
        const resolvedAudioUrl = audioUrl && audioUrl.startsWith('/') ? `http://localhost:3000${audioUrl}` : audioUrl;

        // Tenta obter o ID do número primeiro (pode não funcionar se o número não estiver nos contatos)
        let numberId;
        try {
            numberId = await client.getNumberId(`${numeroFormatado}@c.us`);
        } catch (e) {
            // Se getNumberId falhar, tenta usar o formato direto
            console.log('getNumberId falhou, tentando formato direto');
        }

        // Usa o ID obtido ou o formato direto
        const chatId = numberId ? numberId._serialized : `${numeroFormatado}@s.whatsapp.net`;

        // Baixa e valida o arquivo de mídia
        let media;
        try {
            media = await MessageMedia.fromUrl(resolvedGifUrl);

            // Valida se o arquivo foi baixado corretamente
            if (!media || !media.data) {
                throw new Error('Falha ao baixar arquivo de mídia');
            }

            // Valida o tamanho do arquivo (WhatsApp tem limite de ~16MB para stickers)
            const fileSizeInMB = Buffer.from(media.data, 'base64').length / (1024 * 1024);
            if (fileSizeInMB > 16) {
                return res.status(400).send(`Arquivo muito grande (${fileSizeInMB.toFixed(2)}MB). O limite é 16MB.`);
            }
        } catch (mediaErr) {
            console.error('Erro ao processar mídia:', mediaErr);
            return res.status(400).send(`Erro ao processar arquivo: ${mediaErr.message}`);
        }

        // Envia o sticker primeiro
        try {
            console.log(`Enviando sticker para ${chatId}, tamanho: ${Buffer.from(media.data, 'base64').length} bytes`);
            console.log(`Mimetype: ${media.mimetype}, filename: ${media.filename || 'N/A'}`);

            await client.sendMessage(chatId, media, {
                sendMediaAsSticker: true,
                stickerName: stickerName,
                stickerAuthor: stickerAuthor
            });

            console.log('Sticker enviado com sucesso!');
        } catch (sendErr) {
            console.error('Erro ao enviar sticker:', sendErr);
            console.error('Stack trace:', sendErr.stack);

            // Tenta obter mais detalhes do erro
            const errorMessage = sendErr.message || sendErr.toString() || '';
            const errorString = JSON.stringify(sendErr, Object.getOwnPropertyNames(sendErr));

            console.error('Erro completo:', errorString);

            if (errorMessage.includes('t: t') || errorMessage.length < 10 || !errorMessage) {
                return res.status(500).send("Erro ao enviar sticker. O arquivo pode estar corrompido ou em formato inválido. Tente converter novamente.");
            }
            throw sendErr;
        }

        // Se houver áudio, envia após o sticker
        if (resolvedAudioUrl) {
            try {
                const audioMedia = await MessageMedia.fromUrl(resolvedAudioUrl);
                await client.sendMessage(chatId, audioMedia, {
                    sendAudioAsVoice: true
                });
            } catch (audioErr) {
                console.error('Erro ao enviar áudio:', audioErr);
                // Não falha a requisição se o áudio falhar, apenas loga o erro
            }
        }

        res.status(200).send("Figurinha e áudio enviados!");
    } catch (err) {
        console.error('Erro ao enviar sticker:', err);

        // Mensagens de erro mais específicas
        if (err.message.includes('No LID for user')) {
            return res.status(400).send("Número não encontrado. Certifique-se de que o número está nos seus contatos do WhatsApp.");
        }

        res.status(500).send("Erro ao processar GIF: " + err.message);
    }
});

// Inicializa o cliente WhatsApp com tratamento de erro
async function initializeWhatsApp() {
    // Limpa locks antes de inicializar
    await clearChromeLocks();

    try {
        await client.initialize();
    } catch (error) {
        console.error('Erro ao inicializar WhatsApp:', error.message);
        // Tenta limpar locks novamente e reinicializar após 5 segundos
        console.log('Tentando limpar locks e reinicializar em 5 segundos...');
        await clearChromeLocks();
        setTimeout(async () => {
            try {
                await client.initialize();
            } catch (retryError) {
                console.error('Erro ao reinicializar WhatsApp:', retryError.message);
            }
        }, 5000);
    }
}

// Inicia o servidor
app.listen(3000, '0.0.0.0', () => {
    console.log('Servidor rodando na porta 3000');
    // Inicializa WhatsApp após o servidor estar pronto
    initializeWhatsApp();
});