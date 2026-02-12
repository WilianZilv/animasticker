const VALID_SPEEDS = [0.5, 1, 1.25, 1.5, 2, 2.5, 3];
const OUTPUT_MAX_DURATION = 5;

/**
 * Parse e valida parâmetros de conversão
 */
function parseConvertParams(body) {
    const cropY = body.cropOffsetY !== undefined ? parseFloat(body.cropOffsetY) : 0.5;
    const cropYNormalized = Math.max(0, Math.min(1, cropY));
    const zoom = body.cropZoom !== undefined ? parseFloat(body.cropZoom) : 1;
    const cropZoom = Math.max(1, Math.min(2.5, zoom));
    // videoSpeed pode vir como string (form/JSON) - parse robusto
    const speedVal = body.videoSpeed;
    let videoSpeed = 1;
    if (speedVal !== undefined && speedVal !== null && speedVal !== '') {
        const parsed = parseFloat(String(speedVal).trim());
        if (!isNaN(parsed)) {
            const found = VALID_SPEEDS.find(s => Math.abs(s - parsed) < 0.01);
            videoSpeed = found !== undefined ? found : Math.max(0.5, Math.min(3, parsed));
        }
    }
    return { cropYNormalized, cropZoom, videoSpeed };
}

/**
 * Valida intervalo de tempo (start, finish)
 * @returns {{ startTime, finishTime, duration } | { error: string }}
 */
function validateTimeRange(start, finish, videoSpeed, preview = false) {
    if (start === undefined || start === null || finish === undefined || finish === null) {
        return { error: 'Parâmetros start e finish são obrigatórios' };
    }
    const startTime = parseFloat(start);
    const finishTime = parseFloat(finish);
    if (isNaN(startTime) || isNaN(finishTime) || startTime < 0 || finishTime <= startTime) {
        return { error: 'Valores de start e finish inválidos' };
    }
    const duration = finishTime - startTime;
    const maxInputDuration = preview ? 10 : OUTPUT_MAX_DURATION * videoSpeed;
    if (duration > maxInputDuration) {
        return {
            error: `Duração máxima permitida é de ${maxInputDuration} segundos para ${videoSpeed}x`
        };
    }
    return { startTime, finishTime, duration };
}

module.exports = { parseConvertParams, validateTimeRange, VALID_SPEEDS, OUTPUT_MAX_DURATION };
