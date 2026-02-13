const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const express = require('express');
const qrcode = require('qrcode-terminal');
const multer = require('multer');
const fs = require('fs').promises;
const path = require('path');
const https = require('https');
const http = require('http');
const { URL } = require('url');
const { getInstagramVideoUrl, ensurePoolReady } = require('./lib/instagramVideo');
const { parseConvertParams, validateTimeRange } = require('./lib/convertUtils');
const { runConvert, extractAudio, hasAudioStream, getVideoMetadata, reencodeForPreview } = require('./lib/ffmpeg');
const { ensureGifForConvert } = require('./lib/imageUtils');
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
        if (file.mimetype.startsWith('video/') || file.mimetype === 'image/gif' || file.mimetype === 'image/webp') {
            cb(null, true);
        } else {
            cb(new Error('Apenas vídeos, GIF ou WebP são permitidos!'));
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

// Stripe webhook precisa do body raw (antes do express.json)
app.post('/stripe/webhook', express.raw({ type: 'application/json' }), require('./routes/stripe').handleWebhook);

app.use(express.json());
app.use((req, res, next) => {
    const ext = path.extname(req.path).toLowerCase();
    if (['.mp4', '.webm', '.m4a'].includes(ext)) {
        const types = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.m4a': 'audio/mp4' };
        res.setHeader('Content-Type', types[ext]);
        res.setHeader('Accept-Ranges', 'bytes');
    }
    next();
});
app.use(express.static('temp'));

// Auth routes
app.use('/auth', require('./routes/auth'));
app.use('/', require('./routes/send'));
app.use('/stripe', require('./routes/stripe').router);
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
    let inputPathForConvert = null; // gif ou webp convertido
    let overlayPath = null;
    try {
        const tempDir = path.join(__dirname, 'temp');
        await fs.mkdir(tempDir, { recursive: true });
        gifPath = path.join(tempDir, `gif-${Date.now()}.gif`);
        await downloadFile(gifUrl, gifPath);
        await fs.access(gifPath);

        // WebP animado não é suportado pelo FFmpeg; converte para GIF via ImageMagick
        inputPathForConvert = await ensureGifForConvert(gifPath, tempDir);

        if (overlay) {
            overlayPath = path.join(tempDir, `overlay-gif-${Date.now()}.png`);
            await fs.writeFile(overlayPath, Buffer.from(overlay, 'base64'));
        }

        const outputPath = path.join(tempDir, `output-gif-${Date.now()}.webm`);
        await runConvert({
            inputPath: inputPathForConvert,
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
        const metadata = preview ? await getVideoMetadata(outputPath) : null;
        await fs.unlink(gifPath).catch(() => { });
        if (inputPathForConvert && inputPathForConvert !== gifPath) await fs.unlink(inputPathForConvert).catch(() => { });
        if (overlayPath) await fs.unlink(overlayPath).catch(() => { });

        const json = { success: true, webmUrl, audioUrl: null, filename: outputFilename };
        if (metadata?.duration) Object.assign(json, { duration: metadata.duration, width: metadata.width, height: metadata.height });
        res.json(json);
    } catch (error) {
        console.error('Erro ao converter GIF:', error);
        if (gifPath) await fs.unlink(gifPath).catch(() => { });
        if (inputPathForConvert && inputPathForConvert !== gifPath) await fs.unlink(inputPathForConvert).catch(() => { });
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
        const metadata = await getVideoMetadata(videoPath);
        res.json({ success: true, videoUrl: localUrl, filename, duration: metadata.duration, width: metadata.width, height: metadata.height });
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

        // Obtém a URL direta do vídeo do Instagram via Puppeteer (network intercept)
        const videoUrl = await getInstagramVideoUrl(instagramUrl);

        const rawPath = path.join(tempDir, `instagram-raw-${Date.now()}.mp4`);
        await downloadFile(videoUrl, rawPath);
        try {
            await fs.access(rawPath);
        } catch {
            throw new Error('Falha ao baixar vídeo do Instagram');
        }

        videoPath = path.join(tempDir, `instagram-${Date.now()}.mp4`);
        await reencodeForPreview(rawPath, videoPath);
        await fs.unlink(rawPath).catch(() => {});

        const videoFilename = path.basename(videoPath);
        const videoUrlLocal = `/${videoFilename}`.replace(/\/+/g, '/');
        const metadata = await getVideoMetadata(videoPath);

        res.json({
            success: true,
            videoUrl: videoUrlLocal,
            filename: videoFilename,
            duration: metadata.duration,
            width: metadata.width,
            height: metadata.height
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
        const filename = videoUrl.startsWith('/') ? videoUrl.split('/').pop() : new URL(videoUrl).pathname.split('/').pop();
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

        const hasAudio = await hasAudioStream(videoPath);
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
            hasAudio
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

// Inicia o servidor após a pool de browsers estar pronta
(async () => {
    await ensurePoolReady();
    console.log('Pool de browsers do Instagram iniciada');
    app.listen(3000, '0.0.0.0', () => {
        console.log('Servidor rodando na porta 3000');
        initializeWhatsApp();
    });
})();