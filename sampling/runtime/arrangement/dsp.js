import { RATE } from "../audio.js";
import { TRACKS, chordNotes, } from "./project.js";
// Swing percentages describe pair split. 50% is equal sixteenths; 66% delays odd steps.
export function stepFrame(step, bpm, swing = 50) {
    return Math.round(((step + (step % 2 === 1 ? (swing - 50) / 50 : 0)) * RATE * 15) / bpm);
}
export function scopeSteps(scope) {
    return scope === "song" ? 512 : scope === "AB" ? 128 : 64;
}
export function planTrack(p, track, scope, swing = p.swing) {
    const events = [];
    for (let step = 0; step < scopeSteps(scope); step++) {
        const group = Math.floor(step / 64), local = step % 64;
        const section = scope.startsWith("section-")
            ? Number(scope.slice(8))
            : undefined;
        if (section !== undefined &&
            (!Number.isInteger(section) || section < 0 || section >= 8))
            throw Error("Invalid section");
        const slot = section !== undefined
            ? p.sections[section].clips[track]
            : scope === "song"
                ? p.sections[group].clips[track]
                : scope === "AB"
                    ? group === 0
                        ? "A"
                        : "B"
                    : scope;
        if (slot === "off")
            continue;
        const pattern = p.patterns[slot], velocity = pattern.velocities[track][local];
        if (!velocity)
            continue;
        const chord = pattern.harmony[Math.floor(local / 16)];
        events.push({
            frame: stepFrame(step, p.bpm, swing),
            velocity,
            note: p.root + chord.root + pattern.bassIntervals[local],
            chord,
        });
    }
    return events;
}
const TAU = Math.PI * 2;
const hz = (note) => 440 * Math.pow(2, (note - 69) / 12);
const TIMBRE_GAIN = {
    kick: 0.21,
    snare: 0.22,
    hat: 0.1,
    bass: 0.17,
    chords: 0.23,
};
const duration = {
    kick: 0.22,
    snare: 0.15,
    hat: 0.055,
    bass: 0.72,
    chords: 1.55,
};
function voice(data, track, event, next, root, bpm) {
    const length = Math.min(Math.round(duration[track] * RATE), data.length - event.frame, next - event.frame);
    if (length <= 0)
        return;
    let rng = 0x9e3779b9; // local deterministic noise, no external recordings.
    const notes = track === "chords" ? chordNotes(root, event.chord).map(hz) : [];
    const freq = hz(event.note);
    const gain = (TIMBRE_GAIN[track] * event.velocity) / 127;
    const attack = track === "hat" ? 24 : track === "kick" ? 48 : 128;
    const release = Math.min(Math.floor(length / 2), Math.round((track === "bass" || track === "chords" ? 0.018 : 0.004) * RATE));
    for (let i = 0; i < length; i++) {
        const t = i / RATE;
        let value;
        rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
        const noise = rng / 2147483648;
        if (track === "kick")
            value =
                Math.sin(TAU * (48 * t + 1.5 * (1 - Math.exp(-t * 40)))) *
                    Math.exp(-t * 18);
        else if (track === "snare")
            value =
                (0.72 * noise + 0.28 * Math.sin(TAU * 170 * t)) * Math.exp(-t * 20);
        else if (track === "hat")
            value =
                (0.5 * noise + 0.5 * Math.sin(TAU * 6840 * t)) * Math.exp(-t * 60);
        else if (track === "bass") {
            const fundamental = Math.sin(TAU * freq * t), harmonic = Math.sin(TAU * freq * 2 * t);
            value =
                (bpm === 140
                    ? 0.64 * fundamental +
                        0.24 * harmonic +
                        0.12 * Math.sin(TAU * freq * 3 * t)
                    : 0.85 * fundamental + 0.15 * harmonic) * Math.exp(-t * 0.9);
        }
        else {
            value = 0;
            for (const f of notes)
                value +=
                    (0.8 * Math.sin(TAU * f * t) + 0.2 * Math.sin(TAU * 2 * f * t)) / 3;
            value *= Math.exp(-t * 1.8);
        }
        data[event.frame + i] +=
            value *
                gain *
                Math.min(1, i / attack, (length - 1 - i) / Math.max(1, release));
    }
}
export function renderTrack(p, track, scope, swing = p.swing) {
    const data = new Float32Array(stepFrame(scopeSteps(scope), p.bpm));
    const events = planTrack(p, track, scope, swing);
    for (let i = 0; i < events.length; i++)
        voice(data, track, events[i], events[i + 1]?.frame ?? data.length, p.root, p.bpm);
    return data;
}
export function render(p, scope, output = "mix", swing = p.swing) {
    if (output !== "mix")
        return renderTrack(p, output, scope, swing);
    const mix = new Float32Array(stepFrame(scopeSteps(scope), p.bpm));
    // Fixed gains keep independently bounced stems aligned and additive; never normalize each stem.
    for (const track of TRACKS) {
        const stem = renderTrack(p, track, scope, swing);
        for (let i = 0; i < mix.length; i++)
            mix[i] += stem[i];
    }
    return mix;
}
export function renderStudy(notes) {
    const data = new Float32Array(RATE);
    for (let i = 0; i < data.length; i++) {
        const t = i / RATE;
        data[i] =
            ((0.24 * notes.reduce((sum, n) => sum + Math.sin(TAU * hz(n) * t), 0)) /
                Math.max(1, notes.length)) *
                Math.exp(-t * 3) *
                Math.min(1, i / 128, (data.length - 1 - i) / 480);
    }
    return data;
}
