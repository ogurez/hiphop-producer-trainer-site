import {} from "../audio.js";
export const TRACKS = ["kick", "snare", "hat", "bass", "chords"];
export const CLIPS = ["A", "B"];
export const SECTIONS = [
    "intro",
    "verse",
    "verse",
    "hook",
    "verse",
    "break",
    "hook",
    "outro",
];
export const STEPS_PER_BAR = 16;
export const CLIP_STEPS = 64;
export const INTERVALS = [0, 2, 3, 4, 5, 7, 8, 10, 12];
export const CHORD_ROOTS = [0, 3, 5, 7, 8, 10];
export const QUALITIES = ["minor", "major", "sus2"];
export const NOTE_NAMES = [
    "C",
    "C♯",
    "D",
    "D♯",
    "E",
    "F",
    "F♯",
    "G",
    "G♯",
    "A",
    "A♯",
    "B",
];
export function noteName(note) {
    return `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
}
export function chordNotes(root, chord) {
    const start = root + 12 + chord.root;
    const notes = [
        start,
        start + (chord.quality === "minor" ? 3 : chord.quality === "major" ? 4 : 2),
        start + 7,
    ];
    for (let i = 0; i < chord.inversion; i++)
        notes.push(notes.shift() + 12);
    return notes;
}
function pattern(bpm, variant) {
    const velocities = Object.fromEntries(TRACKS.map((t) => [t, Array(CLIP_STEPS).fill(0)]));
    const bassIntervals = Array(CLIP_STEPS).fill(0);
    for (let bar = 0; bar < 4; bar++) {
        const offset = bar * 16;
        const kick = bpm === 88 ? [0, 6, 10] : [0, 3, 11];
        const snare = bpm === 88 ? [4, 12] : [8];
        for (const step of kick)
            velocities.kick[offset + step] = step === 0 ? 105 : 82;
        for (const step of snare)
            velocities.snare[offset + step] = 100;
        for (let step = 0; step < 16; step += 2)
            velocities.hat[offset + step] = step % 4 === 0 ? 72 : 47;
        for (const step of [0, 6, 10]) {
            velocities.bass[offset + step] = 86;
            bassIntervals[offset + step] = step === 6 ? 7 : 0;
        }
        velocities.chords[offset] = 70;
        if (variant === "B") {
            velocities.kick[offset + 14] = 69;
            velocities.hat[offset + 15] = 45;
            velocities.snare[offset + 15] = 32;
            velocities.chords[offset + 8] = 50;
            velocities.bass[offset + 14] = 72;
            bassIntervals[offset + 14] = 7;
            if (bar === 3)
                velocities.kick[offset + 10] = 0;
        }
    }
    const harmony = [
        { root: 0, quality: "minor", inversion: 0 },
        { root: 8, quality: "major", inversion: 1 },
        { root: 5, quality: "minor", inversion: 0 },
        { root: 7, quality: "minor", inversion: 1 },
    ];
    return { velocities, bassIntervals, harmony };
}
function tracks(kick, snare, hat, bass, chords) {
    return { kick, snare, hat, bass, chords };
}
export function arrangement(contrast = false) {
    const slots = contrast
        ? [
            tracks("off", "off", "A", "off", "A"),
            tracks("A", "A", "A", "A", "off"),
            tracks("A", "A", "A", "A", "A"),
            tracks("B", "B", "B", "B", "B"),
            tracks("A", "A", "off", "A", "off"),
            tracks("off", "off", "off", "off", "B"),
            tracks("B", "B", "B", "B", "A"),
            tracks("off", "off", "A", "off", "off"),
        ]
        : [
            tracks("off", "off", "off", "off", "A"),
            tracks("A", "A", "A", "A", "A"),
            tracks("A", "A", "A", "A", "A"),
            tracks("B", "B", "B", "B", "B"),
            tracks("A", "A", "A", "A", "A"),
            tracks("off", "off", "A", "off", "B"),
            tracks("B", "B", "B", "B", "B"),
            tracks("off", "off", "A", "off", "A"),
        ];
    return SECTIONS.map((kind, i) => ({ kind, clips: slots[i] }));
}
export function createProject(bpm = 88) {
    return {
        version: 1,
        bpm,
        root: bpm === 88 ? 38 : 36,
        swing: bpm === 88 ? 58 : 50,
        patterns: { A: pattern(bpm, "A"), B: pattern(bpm, "B") },
        sections: arrangement(),
        journal: "",
    };
}
export function changeVelocity(p, clip, track, step, value) {
    if (!Number.isInteger(step) ||
        step < 0 ||
        step >= CLIP_STEPS ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 127)
        throw Error("Invalid event");
    const velocities = p.patterns[clip].velocities;
    return {
        ...p,
        patterns: {
            ...p.patterns,
            [clip]: {
                ...p.patterns[clip],
                velocities: {
                    ...velocities,
                    [track]: velocities[track].map((v, i) => (i === step ? value : v)),
                },
            },
        },
    };
}
export function setSlot(p, section, track, clip) {
    if (!Number.isInteger(section) ||
        section < 0 ||
        section >= 8 ||
        !["A", "B", "off"].includes(clip))
        throw Error("Invalid clip");
    return {
        ...p,
        sections: p.sections.map((s, i) => i === section ? { ...s, clips: { ...s.clips, [track]: clip } } : s),
    };
}
export function history(p) {
    return { past: [], present: p, future: [] };
}
export function edit(h, p) {
    return { past: [...h.past.slice(-63), h.present], present: p, future: [] };
}
export function undo(h) {
    return h.past.length
        ? {
            past: h.past.slice(0, -1),
            present: h.past.at(-1),
            future: [h.present, ...h.future],
        }
        : h;
}
export function redo(h) {
    return h.future.length
        ? {
            past: [...h.past, h.present],
            present: h.future[0],
            future: h.future.slice(1),
        }
        : h;
}
const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const int = (x, min, max) => typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;
function array(x, n, predicate) {
    return Array.isArray(x) && x.length === n && Array.from(x).every(predicate);
}
export function validateProject(x) {
    if (!obj(x) ||
        x.version !== 1 ||
        (x.bpm !== 88 && x.bpm !== 140) ||
        !int(x.root, 36, 47) ||
        !int(x.swing, 50, 66) ||
        typeof x.journal !== "string" ||
        x.journal.length > 500 ||
        !obj(x.patterns) ||
        !array(x.sections, 8, (s) => obj(s) &&
            SECTIONS.includes(s.kind) &&
            obj(s.clips) &&
            TRACKS.every((t) => ["off", "A", "B"].includes(s.clips[t]))))
        throw Error("Invalid arrangement project");
    const patterns = x.patterns;
    for (const clip of CLIPS) {
        const p = patterns[clip];
        if (!obj(p) ||
            !obj(p.velocities) ||
            !TRACKS.every((t) => array(p.velocities[t], 64, (v) => int(v, 0, 127))) ||
            !array(p.bassIntervals, 64, (v) => INTERVALS.includes(v)) ||
            !array(p.harmony, 4, (h) => obj(h) &&
                CHORD_ROOTS.includes(h.root) &&
                QUALITIES.includes(h.quality) &&
                int(h.inversion, 0, 2)))
            throw Error("Invalid pattern");
    }
    // Reconstruct only fields that the schema knows; reject malformed data before rendering.
    const p = x;
    return {
        version: 1,
        bpm: p.bpm,
        root: p.root,
        swing: p.swing,
        patterns: Object.fromEntries(CLIPS.map((c) => [
            c,
            {
                velocities: Object.fromEntries(TRACKS.map((t) => [t, [...p.patterns[c].velocities[t]]])),
                bassIntervals: [...p.patterns[c].bassIntervals],
                harmony: p.patterns[c].harmony.map(({ root, quality, inversion }) => ({ root, quality, inversion })),
            },
        ])),
        sections: p.sections.map((s) => ({
            kind: s.kind,
            clips: Object.fromEntries(TRACKS.map((t) => [t, s.clips[t]])),
        })),
        journal: p.journal,
    };
}
