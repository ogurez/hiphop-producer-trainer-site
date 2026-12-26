import { RATE, MAX_SECONDS, MAX_VOLUME } from "../audio.js";
import { OBSERVATIONS, SAMPLES } from "./content.js";
export const PAD_COUNT = 8;
export const STEPS = 32;
export const TRACKS = 12;
export const MIN_FRAMES = 48;
export const MAX_CHOP_FRAMES = RATE * 4;
export function defaultSlice(start, end) {
    return {
        start,
        end,
        fadeIn: 4,
        fadeOut: 8,
        semitones: 0,
        reverse: false,
        mode: "one-shot",
    };
}
export function builtinSource(id) {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample)
        throw Error("Unknown sample");
    return { kind: "builtin", id, frames: Math.round((RATE * 480) / sample.bpm) };
}
export function starterPattern(bpm) {
    const rows = Array.from({ length: TRACKS }, () => Array(STEPS).fill(false));
    for (const step of bpm === 88
        ? [0, 7, 10, 16, 23, 26]
        : [0, 6, 14, 16, 22, 29])
        rows[8][step] = true;
    for (const step of bpm === 88 ? [4, 12, 20, 28] : [8, 24])
        rows[9][step] = true;
    for (let step = 0; step < STEPS; step += 2)
        rows[10][step] = true;
    for (const step of [0, 10, 16, 26])
        rows[11][step] = true;
    return rows;
}
export function createProject(source = builtinSource("dusty-keys"), bpm = 88) {
    const root = source.kind === "builtin"
        ? SAMPLES.find((s) => s.id === source.id).root
        : 48;
    return {
        version: 1,
        bpm,
        source,
        selection: defaultSlice(0, Math.min(source.frames, Math.round((RATE * 60) / bpm))),
        pads: Array(PAD_COUNT).fill(null),
        pattern: starterPattern(bpm),
        subNote: root - 12,
        outputGain: 0.34,
        observations: [],
        reasonNote: "",
        sourceChecked: false,
    };
}
export function boundSelection(slice, frames) {
    const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));
    const start = clamp(slice.start, 0, frames - MIN_FRAMES);
    return { ...slice, start, end: clamp(slice.end, start + MIN_FRAMES, frames) };
}
export function assignSlice(project, pad) {
    if (!Number.isInteger(pad) || pad < 0 || pad >= PAD_COUNT)
        throw Error("Invalid pad");
    const bounded = boundSelection(project.selection, project.source.frames);
    const end = Math.min(bounded.end, bounded.start + MAX_CHOP_FRAMES);
    return {
        ...project,
        pads: project.pads.map((slice, i) => i === pad ? { ...bounded, end } : slice),
    };
}
export function toggleStep(project, row, step) {
    if (!Number.isInteger(row) ||
        row < 0 ||
        row >= TRACKS ||
        !Number.isInteger(step) ||
        step < 0 ||
        step >= STEPS)
        throw Error("Invalid step");
    if (row < PAD_COUNT && !project.pads[row])
        return project;
    return {
        ...project,
        pattern: project.pattern.map((r, i) => i === row ? r.map((x, j) => (j === step ? !x : x)) : r),
    };
}
const integer = (value, min, max) => typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max;
const object = (value) => !!value && typeof value === "object" && !Array.isArray(value);
function validSlice(value, frames, isPad) {
    return (object(value) &&
        integer(value.start, 0, frames - MIN_FRAMES) &&
        integer(value.end, Number(value.start) + MIN_FRAMES, frames) &&
        (!isPad || Number(value.end) - Number(value.start) <= MAX_CHOP_FRAMES) &&
        integer(value.fadeIn, 0, 250) &&
        integer(value.fadeOut, 0, 250) &&
        integer(value.semitones, -12, 12) &&
        typeof value.reverse === "boolean" &&
        (value.mode === "one-shot" || value.mode === "gate"));
}
function copySlice(slice) {
    const { start, end, fadeIn, fadeOut, semitones, reverse, mode } = slice;
    return { start, end, fadeIn, fadeOut, semitones, reverse, mode };
}
export function validateProject(value) {
    if (!object(value) ||
        value.version !== 1 ||
        (value.bpm !== 88 && value.bpm !== 140) ||
        !object(value.source))
        throw Error("Invalid project");
    const source = value.source;
    if (!integer(source.frames, MIN_FRAMES, RATE * MAX_SECONDS))
        throw Error("Invalid source size");
    const frames = Number(source.frames);
    if (source.kind === "builtin") {
        if (typeof source.id !== "string" ||
            builtinSource(source.id).frames !== frames)
            throw Error("Unknown source");
    }
    else if (source.kind !== "local" ||
        typeof source.name !== "string" ||
        !source.name.length ||
        source.name.length > 240)
        throw Error("Invalid local source");
    if (!validSlice(value.selection, frames, false) ||
        !Array.isArray(value.pads) ||
        value.pads.length !== PAD_COUNT ||
        !value.pads.every((x) => x === null || validSlice(x, frames, true)) ||
        !Array.isArray(value.pattern) ||
        value.pattern.length !== TRACKS ||
        !value.pattern.every((row) => Array.isArray(row) &&
            row.length === STEPS &&
            row.every((x) => typeof x === "boolean")) ||
        !integer(value.subNote, 24, 48) ||
        (value.outputGain !== undefined &&
            (typeof value.outputGain !== "number" ||
                !Number.isFinite(value.outputGain) ||
                value.outputGain < 0 ||
                value.outputGain > MAX_VOLUME)) ||
        !Array.isArray(value.observations) ||
        value.observations.length > OBSERVATIONS.length ||
        !value.observations.every((x) => OBSERVATIONS.some((o) => o.id === x)) ||
        (value.reasonNote !== undefined &&
            (typeof value.reasonNote !== "string" ||
                value.reasonNote.length > 240)) ||
        typeof value.sourceChecked !== "boolean")
        throw Error("Invalid project fields");
    for (let i = 0; i < PAD_COUNT; i++)
        if (value.pads[i] === null && value.pattern[i].some(Boolean))
            throw Error("Unassigned pad event");
    // Select exact validated fields; ignore unknown extensions.
    return {
        version: 1,
        bpm: value.bpm,
        source: source.kind === "builtin"
            ? { kind: "builtin", id: String(source.id), frames }
            : { kind: "local", name: String(source.name), frames },
        selection: copySlice(value.selection),
        pads: value.pads.map((x) => (x === null ? null : copySlice(x))),
        pattern: value.pattern.map((r) => [...r]),
        subNote: Number(value.subNote),
        outputGain: typeof value.outputGain === "number" ? value.outputGain : 0.34,
        observations: [...new Set(value.observations)],
        reasonNote: typeof value.reasonNote === "string" ? value.reasonNote : "",
        sourceChecked: value.sourceChecked,
    };
}
