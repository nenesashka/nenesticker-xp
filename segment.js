import * as ort from './vendor/ort.wasm.min.mjs';

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;

const side = 320;
const channels = side * side;
const mean = [0.485, 0.456, 0.406];
const deviation = [0.229, 0.224, 0.225];
let sessionPromise;
let queue = Promise.resolve();

async function segment(pixels, request) {
  sessionPromise ??= ort.InferenceSession.create(new URL('./vendor/u2netp.onnx', import.meta.url).href, {
    executionProviders: ['wasm']
  }).catch(error => {
    sessionPromise = null;
    throw error;
  });
  const session = await sessionPromise;
  const input = new Float32Array(channels * 3);
  let maximum = 1;
  for (let i = 0; i < pixels.length; i++) {
    if (i % 4 !== 3) maximum = Math.max(maximum, pixels[i]);
  }
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < channels; i++) {
      input[channels * c + i] = (pixels[i * 4 + c] / maximum - mean[c]) / deviation[c];
    }
  }
  const tensor = new ort.Tensor('float32', input, [1, 3, side, side]);
  const result = await session.run({ [session.inputNames[0]]: tensor }, [session.outputNames[0]]);
  const values = result[session.outputNames[0]].data;
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const mask = new Uint8ClampedArray(channels);
  if (max - min > 0.0001) {
    for (let i = 0; i < channels; i++) mask[i] = 255 * (values[i] - min) / (max - min);
  }
  Object.values(result).forEach(output => output.dispose());
  self.postMessage({ mask, request }, [mask.buffer]);
}

self.onmessage = ({data}) => {
  queue = queue.then(() => segment(data.pixels, data.request)).catch(error => {
    self.postMessage({ request: data.request, error: error.message });
  });
};
