import { renderBeat } from "./dsp.js";
const worker = self;
worker.onmessage = (event) => {
    try {
        const audio = renderBeat(event.data.source, event.data.project);
        worker.postMessage({ audio }, [audio.buffer]);
    }
    catch {
        worker.postMessage({ error: "Render failed" });
    }
};
