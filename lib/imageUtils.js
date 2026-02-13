const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs').promises;

/** WebP magic bytes: RIFF....WEBP */
async function isWebP(filePath) {
    try {
        const fd = await fs.open(filePath, 'r');
        const buf = Buffer.alloc(12);
        await fd.read(buf, 0, 12, 0);
        await fd.close();
        return buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP';
    } catch {
        return false;
    }
}

/**
 * Converte WebP animado para GIF via ImageMagick (FFmpeg não suporta ANIM/ANMF)
 */
async function convertWebpToGif(webpPath, gifPath) {
    return new Promise((resolve, reject) => {
        // magick (ImageMagick 7) ou convert (ImageMagick 6)
        const proc = spawn('convert', [webpPath, gifPath], { stdio: 'pipe' });
        let stderr = '';
        proc.stderr.on('data', (d) => { stderr += d.toString(); });
        proc.on('close', (code) => {
            if (code === 0) resolve();
            else reject(new Error(`ImageMagick convert exit ${code}: ${stderr.slice(-500)}`));
        });
        proc.on('error', (err) => reject(new Error(`ImageMagick não encontrado: ${err.message}`)));
    });
}

/**
 * Se o arquivo for WebP, converte para GIF e retorna o path do GIF. Senão retorna o path original.
 */
async function ensureGifForConvert(inputPath, tempDir) {
    const isWebp = await isWebP(inputPath);
    if (!isWebp) return inputPath;

    const gifPath = path.join(tempDir, `webp-converted-${Date.now()}.gif`);
    await convertWebpToGif(inputPath, gifPath);
    await fs.access(gifPath);
    return gifPath;
}

module.exports = { isWebP, convertWebpToGif, ensureGifForConvert };
