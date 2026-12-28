import { measure, processMaster, encodeWav, decodeExport, } from "./dsp.js";
self.onmessage = (event) => {
    try {
        const { pcm, settings, exportKind } = event.data;
        if (exportKind) {
            const bytes = encodeWav(pcm);
            const metrics = measure(decodeExport(bytes));
            self.postMessage({ bytes, metrics }, { transfer: [bytes] });
        }
        else {
            const r = processMaster(pcm, settings);
            const a = measure(r.premaster), b = measure(r.master);
            self.postMessage({ ...r, a, b }, {
                transfer: [
                    ...r.premaster.map((x) => x.buffer),
                    ...r.master.map((x) => x.buffer),
                ],
            });
        }
    }
    catch (e) {
        self.postMessage({ error: String(e) });
    }
};
