import { render } from "./dsp.js";
import { validateProject } from "./project.js";
import { wav } from "../audio.js";
const worker = self;
worker.onmessage = (event) => {
    try {
        const { project, scope, output, swing, format } = event.data;
        const pcm = render(validateProject(project), scope, output, swing);
        if (format === "wav") {
            const data = wav(pcm);
            worker.postMessage({ data }, [data]);
        }
        else
            worker.postMessage({ data: pcm }, [pcm.buffer]);
    }
    catch {
        worker.postMessage({ error: "Render failed" });
    }
};
