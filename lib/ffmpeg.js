const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs').promises;

/**
 * Monta os filtros FFmpeg para conversão
 */
function buildFfmpegFilters(cropYNormalized, cropZoom, videoSpeed, hasAudio) {
    // cropZoom: 1 = sem zoom, 2 = 2x zoom (corta metade da área). cropSize = min(iw,ih)/zoom
    const z = String(cropZoom);
    const y = String(cropYNormalized);
    const cropSize = `min(iw\\,ih)/${z}`;
    const cropYExpr = `(ih-min(iw\\,ih)/${z})*${y}`;
    const cropXExpr = `(iw-min(iw\\,ih)/${z})/2`;
    const speedFilter = videoSpeed !== 1 ? `,setpts=PTS/${videoSpeed}` : '';
    const baseFilter = `crop=${cropSize}:${cropSize}:${cropXExpr}:${cropYExpr},scale=200:200,unsharp=3:3:0.3:3:3:0,fps=15${speedFilter}`;
    const audioFilter = hasAudio && videoSpeed !== 1 ? `-af "atempo=${videoSpeed}"` : '';
    const audioFilterComplex = hasAudio && videoSpeed !== 1 ? `;[0:a]atempo=${videoSpeed}[a]` : '';
    const mapAudio = hasAudio && videoSpeed !== 1 ? ' -map "[a]"' : hasAudio ? ' -map 0:a?' : '';
    return { baseFilter, audioFilter, audioFilterComplex, mapAudio };
}

/**
 * Converte vídeo/GIF para WebM
 */
async function runConvert(opts) {
    const {
        inputPath,
        overlayPath,
        outputPath,
        startTime,
        duration,
        cropYNormalized,
        cropZoom = 1,
        videoSpeed,
        hasAudio
    } = opts;

    const { baseFilter, audioFilter, audioFilterComplex, mapAudio } = buildFfmpegFilters(
        cropYNormalized,
        cropZoom,
        videoSpeed,
        hasAudio
    );

    // -ss e -t ANTES de -i = opções de input: extrai exatamente [startTime, startTime+duration] do vídeo
    // Depois o setpts acelera, gerando duration/videoSpeed segundos de saída
    const inputSeek = `-ss ${startTime} -t ${duration} -i "${inputPath}"`;

    let ffmpegCommand;
    if (overlayPath) {
        const videoFilter = `[0:v]${baseFilter}[v0];[1:v]scale=200:200[overlay];[v0][overlay]overlay=0:H-h[v]${audioFilterComplex}`;
        ffmpegCommand = `ffmpeg ${inputSeek} -i "${overlayPath}" -filter_complex "${videoFilter}" -map "[v]"${mapAudio} -c:v libvpx-vp9 -crf 20${hasAudio ? ' -c:a libopus' : ' -an'} "${outputPath}" -y`;
    } else {
        if (hasAudio) {
            ffmpegCommand = `ffmpeg ${inputSeek} -vf "${baseFilter}" ${audioFilter} -c:v libvpx-vp9 -c:a libopus -crf 20 "${outputPath}" -y`.replace(/\s+/g, ' ').trim();
        } else {
            ffmpegCommand = `ffmpeg ${inputSeek} -vf "${baseFilter}" -c:v libvpx-vp9 -crf 20 -an "${outputPath}" -y`;
        }
    }

    await runFfmpeg(ffmpegCommand);
    await fs.access(outputPath);
}

/**
 * Executa comando ffmpeg usando spawn (evita problemas de escape no shell)
 */
function runFfmpeg(commandString) {
    return new Promise((resolve, reject) => {
        // Parse do comando: separa ffmpeg dos argumentos
        const parts = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < commandString.length; i++) {
            const c = commandString[i];
            if (c === '"' || c === "'") {
                inQuotes = !inQuotes;
            } else if ((c === ' ' || c === '\t') && !inQuotes) {
                if (current) {
                    parts.push(current);
                    current = '';
                }
            } else {
                current += c;
            }
        }
        if (current) parts.push(current);

        const [bin, ...args] = parts;
        const proc = spawn(bin, args, { stdio: 'pipe' });
        let stderr = '';
        proc.stderr.on('data', (d) => { stderr += d.toString(); });
        proc.on('close', (code) => {
            if (code === 0) resolve();
            else reject(new Error(`ffmpeg exit ${code}: ${stderr.slice(-500)}`));
        });
        proc.on('error', reject);
    });
}

/**
 * Extrai áudio do WebM para M4A
 */
async function extractAudio(outputPath) {
    const audioPath = path.join(path.dirname(outputPath), `audio-${Date.now()}.m4a`);
    try {
        await runFfmpeg(`ffmpeg -i "${outputPath}" -vn -acodec aac -b:a 64k -ar 16000 "${audioPath}" -y`);
        await fs.access(audioPath);
        const audioFilename = path.basename(audioPath);
        return `/${audioFilename}`;
    } catch (err) {
        console.log('Aviso: Não foi possível extrair áudio:', err.message);
        return null;
    }
}

/**
 * Verifica se o vídeo tem stream de áudio (usando ffprobe)
 */
async function hasAudioStream(inputPath) {
    return new Promise((resolve) => {
        const proc = spawn('ffprobe', [
            '-v', 'error',
            '-select_streams', 'a',
            '-show_entries', 'stream=codec_type',
            '-of', 'json',
            inputPath
        ], { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        proc.stdout?.on('data', (d) => { out += d.toString(); });
        proc.stderr?.on('data', (d) => { out += d.toString(); });
        proc.on('close', (code) => {
            try {
                const json = JSON.parse(out);
                const streams = json?.streams || [];
                resolve(streams.some((s) => s.codec_type === 'audio'));
            } catch {
                resolve(false);
            }
        });
        proc.on('error', () => resolve(false));
    });
}

/**
 * Retorna metadados do vídeo (duration, width, height) via ffprobe
 */
async function getVideoMetadata(inputPath) {
    return new Promise((resolve) => {
        const proc = spawn('ffprobe', [
            '-v', 'error',
            '-select_streams', 'v:0',
            '-show_entries', 'stream=width,height,duration',
            '-show_entries', 'format=duration',
            '-of', 'json',
            inputPath
        ], { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        proc.stdout?.on('data', (d) => { out += d.toString(); });
        proc.stderr?.on('data', (d) => { out += d.toString(); });
        proc.on('close', (code) => {
            try {
                const json = JSON.parse(out);
                const stream = json?.streams?.[0];
                const format = json?.format || {};
                const duration = stream?.duration ?? format?.duration ?? 0;
                const width = stream?.width ?? 0;
                const height = stream?.height ?? 0;
                resolve({ duration: parseFloat(duration) || 0, width: parseInt(width, 10) || 0, height: parseInt(height, 10) || 0 });
            } catch {
                resolve({ duration: 0, width: 0, height: 0 });
            }
        });
        proc.on('error', () => resolve({ duration: 0, width: 0, height: 0 }));
    });
}

/**
 * Re codifica vídeo para MP4 H.264 baseline - compatibilidade com todos os dispositivos.
 * Se audioPath for informado, combina vídeo + áudio (útil para Instagram que serve separado).
 *
 * @param {string} inputPath - Caminho do vídeo
 * @param {string} outputPath - Caminho de saída
 * @param {string} [audioPath] - Caminho do áudio (opcional, ex: faixa m78 do Instagram)
 */
async function reencodeForPreview(inputPath, outputPath, audioPath = null) {
    if (audioPath) {
        // Instagram: vídeo e áudio separados. Usar -c copy para NÃO reencodar - preserva qualidade original.
        try {
            const cmd = `ffmpeg -i "${inputPath}" -i "${audioPath}" -map 0:v -map 1:a -c:v copy -c:a copy -shortest -movflags +faststart "${outputPath}" -y`;
            await runFfmpeg(cmd);
        } catch (err) {
            // Se copy falhar (codec incompatível), fallback para reencode com alta qualidade
            const videoOpts = '-c:v libx264 -profile:v main -level 4.0 -crf 15 -preset slow -pix_fmt yuv420p -movflags +faststart';
            const cmd = `ffmpeg -i "${inputPath}" -i "${audioPath}" -map 0:v -map 1:a -shortest ${videoOpts} -c:a aac -b:a 192k -ar 44100 "${outputPath}" -y`;
            await runFfmpeg(cmd);
        }
    } else {
        // Vídeo único: reencode com qualidade máxima (CRF 15, main profile, preset slow)
        const hasAudio = await hasAudioStream(inputPath);
        const videoOpts = '-c:v libx264 -profile:v main -level 4.0 -crf 15 -preset slow -pix_fmt yuv420p -movflags +faststart';
        const vf = '-vf "scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos"';
        const audioMap = hasAudio ? ' -map 0:a? -c:a aac -b:a 192k -ar 44100' : ' -an';
        const cmd = `ffmpeg -i "${inputPath}" ${videoOpts} ${vf}${audioMap} "${outputPath}" -y`;
        await runFfmpeg(cmd);
    }
    await fs.access(outputPath);
}

/**
 * Remove áudio do WebM, gerando versão só-vídeo (para envio como sticker).
 * whatsapp-web.js falha ao converter WebM com áudio via pipe.
 *
 * @param {string} inputPath - WebM com áudio
 * @param {string} outputPath - WebM só-vídeo
 */
async function stripAudioFromWebm(inputPath, outputPath) {
    const cmd = `ffmpeg -i "${inputPath}" -an -c:v copy "${outputPath}" -y`;
    await runFfmpeg(cmd);
    await fs.access(outputPath);
}

/**
 * Extrai áudio do WebM e converte para MP3 (compatível com envio como mensagem de voz).
 *
 * @param {string} webmPath - WebM com áudio
 * @param {string} outputPath - Caminho do MP3 de saída
 * @returns {Promise<boolean>} - true se extraiu com sucesso
 */
async function extractAudioFromWebmToMp3(webmPath, outputPath) {
    try {
        const hasAudio = await hasAudioStream(webmPath);
        if (!hasAudio) return false;
        const cmd = `ffmpeg -i "${webmPath}" -vn -acodec libmp3lame -b:a 64k -ar 16000 "${outputPath}" -y`;
        await runFfmpeg(cmd);
        await fs.access(outputPath);
        return true;
    } catch (err) {
        console.log('Aviso: Não foi possível extrair áudio do WebM:', err.message);
        return false;
    }
}

module.exports = { buildFfmpegFilters, runConvert, extractAudio, hasAudioStream, getVideoMetadata, reencodeForPreview, stripAudioFromWebm, extractAudioFromWebmToMp3 };
