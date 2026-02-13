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
    const baseFilter = `crop=${cropSize}:${cropSize}:${cropXExpr}:${cropYExpr},scale=200:200,fps=15${speedFilter}`;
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

module.exports = { buildFfmpegFilters, runConvert, extractAudio, hasAudioStream };
