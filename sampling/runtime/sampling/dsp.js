import { RATE } from "../audio.js";
import { PAD_COUNT, STEPS, TRACKS, } from "./project.js";
const tau = Math.PI * 2;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
export const stepFrame = (index, bpm) => Math.round((index * RATE * 60) / bpm / 4);
export function sliceAudio(source, slice, maxOutput = RATE * 60) {
    const start = Math.max(0, Math.min(source.length - 1, Math.round(slice.start)));
    const end = Math.max(start + 1, Math.min(source.length, Math.round(slice.end)));
    const ratio = 2 ** (slice.semitones / 12);
    const size = Math.max(1, Math.min(maxOutput, Math.ceil((end - start) / ratio)));
    const data = new Float32Array(size);
    const attack = Math.round((slice.fadeIn * RATE) / 1000);
    // Add a tiny release when a gate truncates a longer sample.
    const release = Math.max(size < Math.ceil((end - start) / ratio) ? 96 : 0, Math.round((slice.fadeOut * RATE) / 1000));
    for (let i = 0; i < size; i++) {
        const offset = Math.min(end - start - 1, i * ratio);
        const pos = slice.reverse ? end - 1 - offset : start + offset;
        const a = Math.floor(pos), b = Math.min(end - 1, a + 1);
        const frac = pos - a;
        const envelope = Math.min(1, attack ? i / attack : 1, release ? (size - i - 1) / release : 1);
        data[i] =
            (source[a] * (1 - frac) + source[b] * frac) * Math.max(0, envelope);
    }
    return data;
}
export function planEvents(project) {
    const events = [];
    for (let step = 0; step < STEPS; step++) {
        const frame = stepFrame(step, project.bpm), gateFrames = stepFrame(step + 1, project.bpm) - frame;
        for (let track = 0; track < TRACKS; track++)
            if (project.pattern[track][step] &&
                (track >= PAD_COUNT || project.pads[track]))
                events.push({ track, step, frame, gateFrames });
    }
    return events;
}
function drum(track, subNote, gateFrames) {
    const length = track === 8
        ? Math.round(RATE * 0.23)
        : track === 9
            ? Math.round(RATE * 0.18)
            : track === 10
                ? Math.round(RATE * 0.065)
                : gateFrames;
    const data = new Float32Array(length);
    let seed = 16191 + track, last = 0;
    for (let i = 0; i < length; i++) {
        const t = i / RATE;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = (seed / 4294967296) * 2 - 1;
        const high = noise - last;
        last = noise;
        let x = 0;
        if (track === 8)
            x =
                0.46 *
                    Math.sin(tau * (53 * t + 2.6 * (1 - Math.exp(-45 * t)))) *
                    Math.exp(-t * 18);
        else if (track === 9)
            x =
                (0.18 * noise + 0.15 * Math.sin(tau * 175 * t) * Math.exp(-t * 44)) *
                    Math.exp(-t * 23);
        else if (track === 10)
            x = 0.095 * high * Math.exp(-t * 65);
        else
            x =
                (0.27 * Math.sin(tau * hz(subNote) * t) +
                    0.045 * Math.sin(tau * hz(subNote) * 2 * t)) *
                    Math.exp(-t * 1.6);
        data[i] = x * Math.min(1, i / 96, (length - i - 1) / 240);
    }
    return data;
}
export function renderBeat(source, project) {
    const length = stepFrame(STEPS, project.bpm), data = new Float32Array(length);
    const cache = new Map();
    for (const event of planEvents(project)) {
        const pad = project.pads[event.track];
        const gate = pad?.mode === "gate" || event.track === 11 ? event.gateFrames : undefined;
        const key = event.track + ":" + (gate ?? "full");
        let snd = cache.get(key);
        if (!snd) {
            snd = pad
                ? sliceAudio(source, pad, gate)
                : drum(event.track, project.subNote, event.gateFrames);
            cache.set(key, snd);
        }
        const gain = pad?.mode === "gate" ? 0.48 : pad?.mode === "one-shot" ? 0.42 : 1;
        // Fold every tail into the repeating buffer, including multiple wraps.
        for (let i = 0, pos = event.frame; i < snd.length;) {
            const count = Math.min(snd.length - i, length - pos);
            for (let j = 0; j < count; j++)
                data[pos + j] += snd[i + j] * gain;
            i += count;
            pos = 0;
        }
    }
    let peak = 0;
    for (const x of data)
        peak = Math.max(peak, Math.abs(x));
    const scale = peak > 0.85 ? 0.85 / peak : 1;
    for (let i = 0; i < length; i++)
        data[i] *= scale * Math.min(1, i / 96, (length - i - 1) / 96);
    return data;
}
export function waveform(source, start, end, count = 96) {
    const view = source.subarray(Math.max(0, start), Math.min(source.length, end));
    return Array.from({ length: count }, (_, bin) => {
        let v = 0;
        const a = Math.floor((bin * view.length) / count), b = Math.max(a + 1, Math.floor(((bin + 1) * view.length) / count));
        for (let j = a; j < Math.min(b, view.length); j++)
            v = Math.max(v, Math.abs(view[j]));
        return v;
    });
}
function vlq(value) {
    const bytes = [value & 127];
    for (value >>= 7; value; value >>= 7)
        bytes.unshift((value & 127) | 128);
    return bytes;
}
/** SMF format 0, 480 PPQ. Pad triggers on ch 1, sub on ch 2, drums on ch 10. */
export function midi(project) {
    const division = 480, tempo = Math.round(60_000_000 / project.bpm);
    const events = [];
    for (const event of planEvents(project)) {
        const tick = event.step * 120, track = event.track;
        const channel = track < PAD_COUNT ? 0 : track === 11 ? 1 : 9;
        const note = track < PAD_COUNT
            ? 36 + track
            : track === 11
                ? project.subNote
                : [36, 38, 42][track - PAD_COUNT];
        events.push({ tick, data: [0x90 | channel, note, 100], off: false }, { tick: tick + 120, data: [0x80 | channel, note, 0], off: true });
    }
    events.sort((a, b) => a.tick - b.tick || Number(b.off) - Number(a.off));
    const body = [
        0,
        0xff,
        0x51,
        3,
        (tempo >> 16) & 255,
        (tempo >> 8) & 255,
        tempo & 255,
    ];
    let prev = 0;
    for (const event of events) {
        body.push(...vlq(event.tick - prev), ...event.data);
        prev = event.tick;
    }
    body.push(...vlq(STEPS * 120 - prev), 0xff, 0x2f, 0);
    const header = new Uint8Array(22 + body.length), view = new DataView(header.buffer);
    header.set([77, 84, 104, 100], 0);
    view.setUint32(4, 6);
    view.setUint16(8, 0);
    view.setUint16(10, 1);
    view.setUint16(12, division);
    header.set([77, 84, 114, 107], 14);
    view.setUint32(18, body.length);
    header.set(body, 22);
    return header;
}
/** Nearest crossing in a bounded window, or leave the boundary unchanged. End is exclusive. */
export function snapBoundary(data, frame, radius = 240) {
    const lower = Math.max(1, frame - radius), upper = Math.min(data.length - 1, frame + radius);
    let best = frame, distance = radius + 1;
    for (let i = lower; i <= upper; i++) {
        const a = data[i - 1], b = data[i];
        if ((a <= 0 && b >= 0) || (a >= 0 && b <= 0)) {
            const d = Math.abs(i - frame);
            if (d < distance) {
                best = i;
                distance = d;
            }
        }
    }
    return best;
}
