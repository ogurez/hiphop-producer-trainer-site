/** Original, deterministic educational signal. No external audio or musical material. */
export const TEMPOS = [88, 140];
export const MAX_BYTES = 16 * 1024 * 1024;
export const MAX_SECONDS = 30;
export const MAX_VOLUME = 0.4;
export const RATE = 48000;
export function loopSeconds(bpm) {
    return 240 / bpm;
}
export function signal(bpm, rate = RATE, metronome = false) {
    const size = Math.round(loopSeconds(bpm) * rate);
    const data = new Float32Array(size);
    for (let i = 0; i < size; i++) {
        const t = i / rate, beat = (t * bpm) / 60, part = beat % 1, step = Math.floor(beat);
        const env = Math.exp(-part * 22);
        const thump = Math.sin(2 * Math.PI * (53 * t + 2 * (1 - Math.exp(-part * 30)))) *
            env *
            0.32;
        const pulse = Math.sin(2 * Math.PI * 110 * t) *
            (1 - Math.exp(-part * 90)) *
            Math.exp(-part * 7) *
            0.17;
        const tick = Math.sin(2 * Math.PI * (step === 0 ? 1100 : 780) * t) *
            Math.exp(-part * 110) *
            (metronome ? 0.14 : 0);
        const edge = Math.min(1, i / 128, (size - i - 1) / 128);
        data[i] = edge === 0 ? 0 : (thump + pulse + tick) * edge;
    }
    return data;
}
export function normalizeImport(input, size) {
    const output = new Float32Array(size);
    const n = Math.min(size, input.length);
    for (let i = 0; i < n; i++)
        output[i] =
            Math.max(-1, Math.min(1, input[i] || 0)) *
                Math.min(1, i / 128, (n - i - 1) / 128);
    return output;
}
export function peaks(data, count = 88) {
    const values = [];
    for (let b = 0; b < count; b++) {
        let v = 0;
        for (let i = Math.floor((b * data.length) / count); i < Math.floor(((b + 1) * data.length) / count); i++)
            v = Math.max(v, Math.abs(data[i]));
        values.push(v);
    }
    return values;
}
export function makeBuffer(ctx, data) {
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.getChannelData(0).set(data);
    return buffer;
}
export function wav(data, rate = RATE) {
    const output = new ArrayBuffer(44 + data.length * 2);
    const view = new DataView(output);
    const word = (offset, s) => {
        for (let i = 0; i < s.length; i++)
            view.setUint8(offset + i, s.charCodeAt(i));
    };
    word(0, "RIFF");
    view.setUint32(4, output.byteLength - 8, true);
    word(8, "WAVE");
    word(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    word(36, "data");
    view.setUint32(40, data.length * 2, true);
    for (let i = 0; i < data.length; i++) {
        const v = Math.max(-1, Math.min(1, data[i] || 0));
        view.setInt16(44 + i * 2, Math.round(v * (v < 0 ? 32768 : 32767)), true);
    }
    return output;
}
export async function renderWav(data, volume, rate = RATE) {
    const ctx = new OfflineAudioContext(1, data.length, rate);
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = makeBuffer(ctx, data);
    gain.gain.value = Math.min(MAX_VOLUME, Math.max(0, volume));
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    return wav((await ctx.startRendering()).getChannelData(0), rate);
}
