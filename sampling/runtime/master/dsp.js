/** Offline 48 kHz stereo mastering. Monitoring never enters this processing path. */
export const RATE = 48000;
export const DEFAULT = {
    trim: 0,
    low: 0,
    high: 0,
    compressor: false,
    drive: 8,
    ceiling: -1,
    release: 100,
};
export const db = (x) => 20 * Math.log10(x);
export const gain = (x) => 10 ** (x / 20);
const pre = [
    1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241,
    0.73248077421585,
];
const rlb = [1, -2, 1, -1.99004745483398, 0.99007225036621];
function filter(c) {
    let z1 = 0, z2 = 0;
    return (x) => {
        const y = c[0] * x + z1;
        z1 = c[1] * x - c[3] * y + z2;
        z2 = c[2] * x - c[4] * y;
        return y;
    };
}
// Four-phase, 24-tap Blackman-windowed sinc. Educational estimate, not certified.
const radius = 12;
const phases = [0.25, 0.5, 0.75].map((f) => {
    const values = Array.from({ length: radius * 2 }, (_, i) => {
        const x = i - radius + 1 - f;
        const w = 0.42 +
            0.5 * Math.cos((Math.PI * x) / radius) +
            0.08 * Math.cos((2 * Math.PI * x) / radius);
        return (w * Math.sin(Math.PI * x)) / (Math.PI * x);
    });
    const sum = values.reduce((a, b) => a + b, 0);
    return values.map((v) => v / sum);
});
export function truePeak(pcm) {
    let max = 0;
    for (const d of pcm) {
        for (let i = 0; i < d.length; i++) {
            max = Math.max(max, Math.abs(d[i]));
            for (const h of phases) {
                let v = 0;
                const start = i - radius + 1;
                if (start >= 0 && start + h.length <= d.length) {
                    for (let j = 0; j < h.length; j++)
                        v += d[start + j] * h[j];
                }
                else {
                    for (let j = 0; j < h.length; j++)
                        v += (d[start + j] ?? 0) * h[j];
                }
                max = Math.max(max, Math.abs(v));
            }
        }
    }
    return max;
}
export function measure(pcm) {
    const n = pcm[0].length;
    if (n !== pcm[1].length || !n)
        throw Error("Invalid stereo PCM");
    const hop = RATE / 10;
    const energies = new Float64Array(Math.floor(n / hop));
    let sum = 0, peak = 0, clipped = 0, shortEnergy = 0;
    for (const d of pcm) {
        const a = filter(pre), b = filter(rlb);
        let energy = 0;
        for (let i = 0; i < n; i++) {
            const x = d[i];
            if (!Number.isFinite(x))
                throw Error("Non-finite PCM");
            sum += x * x;
            peak = Math.max(peak, Math.abs(x));
            if (Math.abs(x) >= 1)
                clipped++;
            const k = b(a(x));
            energy += k * k;
            if (i >= n - 3 * RATE)
                shortEnergy += k * k;
            if ((i + 1) % hop === 0) {
                energies[(i + 1) / hop - 1] += energy / hop;
                energy = 0;
            }
        }
    }
    const loud = (e) => -0.691 + 10 * Math.log10(e);
    const blocks = [];
    for (let i = 3; i < energies.length; i++) {
        const e = (energies[i] + energies[i - 1] + energies[i - 2] + energies[i - 3]) /
            4;
        if (loud(e) >= -70)
            blocks.push(e);
    }
    const avg = (v) => v.reduce((a, b) => a + b, 0) / v.length;
    const gate = avg(blocks) / 10;
    const gated = blocks.filter((e) => e >= gate);
    const short = n >= 3 * RATE ? shortEnergy / (3 * RATE) : 0;
    const rms = Math.sqrt(sum / (n * 2));
    return {
        peak: db(peak),
        truePeak: db(truePeak(pcm)),
        rms: db(rms),
        integrated: gated.length ? loud(avg(gated)) : -Infinity,
        shortTerm: loud(short),
        crest: rms ? db(peak / rms) : 0,
        clipped,
    };
}
function shelf(high, boost) {
    if (!boost)
        return [1, 0, 0, 0, 0];
    const A = 10 ** (boost / 40), w = (2 * Math.PI * (high ? 6000 : 100)) / RATE, c = Math.cos(w), s = Math.sin(w), r = Math.sqrt(2 * A) * s;
    const sign = high ? 1 : -1;
    const a0 = A + 1 - sign * (A - 1) * c + r;
    return [
        (A * (A + 1 + sign * (A - 1) * c + r)) / a0,
        (-2 * sign * A * (A - 1 + sign * (A + 1) * c)) / a0,
        (A * (A + 1 + sign * (A - 1) * c - r)) / a0,
        (2 * sign * (A - 1 - sign * (A + 1) * c)) / a0,
        (A + 1 - sign * (A - 1) * c - r) / a0,
    ];
}
export function validateSettings(value) {
    if (!value || typeof value !== "object")
        return { ...DEFAULT };
    const s = value;
    const limits = {
        trim: [-18, 6],
        low: [-6, 6],
        high: [-6, 6],
        drive: [0, 26],
        ceiling: [-3, -0.5],
        release: [40, 300],
    };
    if (typeof s.compressor !== "boolean" ||
        Object.entries(limits).some(([k, [a, b]]) => {
            const x = s[k];
            return !Number.isFinite(x) || x < a || x > b;
        }))
        return { ...DEFAULT };
    return {
        trim: s.trim,
        low: s.low,
        high: s.high,
        compressor: s.compressor,
        drive: s.drive,
        ceiling: s.ceiling,
        release: s.release,
    };
}
export function scale(pcm, g) {
    return [pcm[0].map((x) => x * g), pcm[1].map((x) => x * g)];
}
export function processMaster(input, s) {
    const premaster = scale(input, gain(s.trim));
    const output = [
        new Float32Array(input[0].length),
        new Float32Array(input[0].length),
    ];
    const filters = output.map(() => [filter(shelf(false, s.low)), filter(shelf(true, s.high))]);
    let compEnv = 0;
    const attack = Math.exp(-1 / (RATE * 0.025)), rel = Math.exp(-1 / (RATE * 0.15));
    const boost = gain(s.drive), threshold = gain(-15);
    for (let i = 0; i < output[0].length; i++) {
        const l = filters[0][1](filters[0][0](premaster[0][i])), r = filters[1][1](filters[1][0](premaster[1][i]));
        const level = Math.max(Math.abs(l), Math.abs(r));
        const coef = level > compEnv ? attack : rel;
        compEnv = coef * compEnv + (1 - coef) * level;
        const g = s.compressor && compEnv > threshold ? (threshold / compEnv) ** 0.5 : 1;
        output[0][i] = l * g * boost;
        output[1][i] = r * g * boost;
    }
    // Linked lookahead peak envelope. Smooth advance attenuation, release without stereo-image shift.
    const ceiling = gain(s.ceiling - 0.6), n = output[0].length;
    const envelope = new Float32Array(n);
    const anticipation = Math.exp(-1 / (RATE * 0.003));
    let next = 1;
    for (let i = n - 1; i >= 0; i--) {
        const peak = Math.max(Math.abs(output[0][i]), Math.abs(output[1][i]));
        const target = Math.min(1, ceiling / Math.max(peak, 1e-12));
        next = Math.min(target, 1 - (1 - next) * anticipation);
        envelope[i] = next;
    }
    let applied = 1, minGain = 1;
    const release = Math.exp(-1 / ((RATE * s.release) / 1000));
    for (let i = 0; i < n; i++) {
        applied = Math.min(envelope[i], 1 - (1 - applied) * release);
        minGain = Math.min(minGain, applied);
        output[0][i] *= applied;
        output[1][i] *= applied;
    }
    // Intersample overshoot can survive a sample limiter. Correct derived peak globally.
    const tp = truePeak(output);
    const correction = Math.min(1, ceiling / Math.max(tp, 1e-12));
    if (correction < 1)
        for (const d of output)
            for (let i = 0; i < n; i++)
                d[i] *= correction;
    return {
        premaster,
        master: output,
        reduction: -db(minGain),
        correction: -db(correction),
    };
}
/** Stereo 24-bit PCM. Refuse clipping; don't silently normalize or clamp. */
export function encodeWav(pcm) {
    const n = pcm[0].length;
    if (n !== pcm[1].length || !n)
        throw Error("Invalid stereo PCM");
    const b = new ArrayBuffer(44 + n * 6), v = new DataView(b);
    const tag = (o, t) => {
        for (let i = 0; i < t.length; i++)
            v.setUint8(o + i, t.charCodeAt(i));
    };
    tag(0, "RIFF");
    v.setUint32(4, b.byteLength - 8, true);
    tag(8, "WAVE");
    tag(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 2, true);
    v.setUint32(24, RATE, true);
    v.setUint32(28, RATE * 6, true);
    v.setUint16(32, 6, true);
    v.setUint16(34, 24, true);
    tag(36, "data");
    v.setUint32(40, n * 6, true);
    for (let i = 0; i < n; i++)
        for (let ch = 0; ch < 2; ch++) {
            const x = pcm[ch][i];
            if (!Number.isFinite(x) || Math.abs(x) >= 1)
                throw Error("PCM clips");
            const q = Math.max(-8388608, Math.min(8388607, Math.round(x * 8388608))), o = 44 + i * 6 + ch * 3;
            v.setUint8(o, q & 255);
            v.setUint8(o + 1, (q >> 8) & 255);
            v.setUint8(o + 2, (q >> 16) & 255);
        }
    return b;
}
export function decodeExport(bytes) {
    const v = new DataView(bytes);
    const tag = (o, t) => Array.from(t).every((c, i) => v.getUint8(o + i) === c.charCodeAt(0));
    if (v.byteLength < 44 ||
        !tag(0, "RIFF") ||
        !tag(8, "WAVE") ||
        !tag(12, "fmt ") ||
        !tag(36, "data") ||
        v.getUint32(4, true) !== v.byteLength - 8 ||
        v.getUint32(16, true) !== 16 ||
        v.getUint16(20, true) !== 1 ||
        v.getUint32(28, true) !== RATE * 6 ||
        v.getUint16(32, true) !== 6 ||
        v.getUint16(22, true) !== 2 ||
        v.getUint32(24, true) !== RATE ||
        v.getUint16(34, true) !== 24 ||
        v.getUint32(40, true) !== v.byteLength - 44 ||
        (v.byteLength - 44) % 6 !== 0)
        throw Error("Unexpected WAV");
    const n = (v.byteLength - 44) / 6, pcm = [new Float32Array(n), new Float32Array(n)];
    for (let i = 0; i < n; i++)
        for (let ch = 0; ch < 2; ch++) {
            const o = 44 + i * 6 + ch * 3, q = v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getUint8(o + 2) << 16);
            pcm[ch][i] = ((q << 8) >> 8) / 8388608;
        }
    return pcm;
}
