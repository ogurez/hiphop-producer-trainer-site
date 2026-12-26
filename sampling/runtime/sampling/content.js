export const text = (ru, en) => ({ ru, en });
const sample = (id, bpm, root, key, texture, density, title, description) => ({ id, bpm, root, key, texture, density, title, description });
export const SAMPLES = [
    sample("dusty-keys", 88, 50, "D minor", "keys", "space", text("Пыльные клавиши", "Dusty keys"), text("Короткие минорные аккорды, паузы и мягкий хвост: удобно искать отдельные чопы.", "Short minor chords, gaps and soft tails: easy to isolate chops.")),
    sample("wire-pluck", 88, 45, "A minor", "pluck", "space", text("Струна в комнате", "Room pluck"), text("Отдельные щипки и заметная атака; хорошо слышны границы нот.", "Isolated plucks and clear attacks; note boundaries are easy to hear.")),
    sample("low-haze", 88, 48, "C minor", "pad", "dense", text("Низкий туман", "Low haze"), text("Протяжный слой с низкой гармоникой. Сложнее вырезать чистый удар.", "Sustained low harmonic layer. Harder to isolate a clean hit.")),
    sample("glass-bells", 88, 43, "G minor", "bell", "space", text("Стеклянный звон", "Glass bells"), text("Звонкая атака и неравномерные интервалы; попробуй укоротить хвост.", "Bright attacks and uneven spacing; try shortening the tail.")),
    sample("reed-pocket", 88, 52, "E minor", "reed", "space", text("Хриплый духовой", "Weathered reed"), text("Короткий ответный мотив с шероховатостью и паузами.", "Short answering motif with grit and gaps.")),
    sample("busy-room", 88, 48, "C minor", "drums", "dense", text("Перегруженная комната", "Busy room"), text("Короткие удары поверх аккордов; ритм сильный, но трудно отделить мелодию.", "Hits over chords; strong rhythm but harder to separate melody.")),
    sample("cold-keys", 140, 51, "D♯ minor", "keys", "space", text("Холодные клавиши", "Cold keys"), text("Резкие неполные аккорды с паузами для баса.", "Sharp sparse chords leaving room for bass.")),
    sample("metal-wire", 140, 44, "G♯ minor", "pluck", "space", text("Металлическая струна", "Metal wire"), text("Упругий синкопированный щипок; можно переставить атаки.", "Springy syncopated plucks; attacks can be rearranged.")),
    sample("sub-fog", 140, 41, "F minor", "pad", "dense", text("Сабовый туман", "Sub fog"), text("Плотная фактура с низкими гармониками, проверь конфликт с сабом.", "Dense low harmonics; check whether it masks the sub.")),
    sample("alarm-glass", 140, 47, "B minor", "bell", "space", text("Тревожное стекло", "Alarm glass"), text("Короткая металлическая атака, хорошо работает как акцент.", "Short metallic attacks make useful accents.")),
    sample("rough-reed", 140, 50, "D minor", "reed", "space", text("Рваная трость", "Rough reed"), text("Сухие синкопированные ноты, пригодные для ритмической нарезки.", "Dry syncopated notes suited to rhythmic chopping.")),
    sample("dense-rhythm", 140, 45, "A minor", "drums", "dense", text("Плотный ритм", "Dense rhythm"), text("Много ударов и гармоники; проверь, где оставить место новым барабанам.", "Many hits and harmonics; find where to leave space for new drums.")),
];
export const OBSERVATIONS = [
    { id: "gaps", label: text("Паузы между фразами", "Gaps between phrases") },
    { id: "attack", label: text("Чёткие атаки", "Clear attacks") },
    { id: "bass", label: text("Место для нового баса", "Room for new bass") },
    {
        id: "density",
        label: text("Плотность и характер", "Density and character"),
    },
];
