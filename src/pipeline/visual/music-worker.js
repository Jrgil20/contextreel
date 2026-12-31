import fs from "node:fs";
import { parentPort, workerData } from "node:worker_threads";
import { encodeWav, renderSoundtrack } from "./music.js";

fs.writeFileSync(workerData.output, encodeWav(renderSoundtrack(workerData.options)));
parentPort.postMessage("ok");
