import { CLIPTokenizer } from 'https://esm.sh/@huggingface/transformers@4.2.0';
import { env, InferenceSession, Tensor } from 'https://esm.sh/onnxruntime-web@1.29.0/webgpu';

const MODEL_ROOT = 'https://huggingface.co/utkucoban/NanoDiffuser/resolve/14cff72356365c3586ee38a2237332525889b69c/';
const CACHE_NAME = 'lernkompass-nanodiffuser-v1';
const EXPECTED = {
  'manifest.json': 679,
  'tokenizer/tokenizer.json': 3642073,
  'tokenizer/tokenizer_config.json': 391,
  'text_encoder_q4.onnx': 165192,
  'text_encoder_q4.onnx.data': 66276792,
  'unet_mixed_q4q8.onnx': 58597136,
  'unet_mixed_q4q8.onnx.data': 269300480,
  'vae_decoder_fp16.onnx': 29879,
  'vae_decoder_fp16.onnx.data': 2441088
};
const TOTAL_BYTES = Object.values(EXPECTED).reduce((a, b) => a + b, 0);
const LATENT_SHAPE = [1, 4, 64, 64];
const EMBEDDING_SHAPE = [1, 77, 768];
const IMAGE_SIZE = 512;
let assetsPromise = null;
let generating = false;

function progress(message, percent, phase) {
  self.postMessage({ type: 'progress', message: message, percent: percent, phase: phase || 'prepare' });
}

async function downloadBlob(url, expectedSize, report) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Modelldatei konnte nicht geladen werden: ' + response.status);
  const reader = response.body && response.body.getReader ? response.body.getReader() : null;
  if (!reader) {
    const blob = await response.blob();
    if (blob.size !== expectedSize) throw new Error('Unvollständiger Download. Bitte erneut versuchen.');
    report(blob.size);
    return blob;
  }
  const chunks = [];
  let received = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      received += part.value.byteLength;
      if (received > expectedSize) throw new Error('Unerwartete Dateigröße beim Modelldownload.');
      chunks.push(part.value);
      report(received);
    }
  } finally {
    try { await reader.cancel(); } catch {}
  }
  const blob = new Blob(chunks);
  if (blob.size !== expectedSize) throw new Error('Der Modelldownload war nicht vollständig. Bitte erneut versuchen.');
  return blob;
}

async function loadAssets() {
  let cache = null;
  try { cache = await caches.open(CACHE_NAME); } catch {}
  const files = new Map();
  let completedBytes = 0;
  let lastPercent = -1;
  for (const [path, expectedSize] of Object.entries(EXPECTED)) {
    const url = new URL(path, MODEL_ROOT).href;
    let blob = null;
    try {
      const cachedResponse = await cache?.match(url);
      if (cachedResponse) {
        const candidate = await cachedResponse.blob();
        if (candidate.size === expectedSize) blob = candidate;
        else await cache.delete(url);
      }
    } catch {}
    if (!blob) {
      blob = await downloadBlob(url, expectedSize, (currentBytes) => {
        const pct = Math.min(65, Math.floor((completedBytes + currentBytes) / TOTAL_BYTES * 65));
        if (pct !== lastPercent) {
          progress('Lade Bildmodell: ' + Math.round((completedBytes + currentBytes) / 1048576) + ' von etwa ' + Math.round(TOTAL_BYTES / 1048576) + ' MB', pct, 'download');
          lastPercent = pct;
        }
      });
      try { await cache?.put(url, new Response(blob, { headers: { 'Content-Type': 'application/octet-stream' } })); } catch {}
    }
    completedBytes += blob.size;
    files.set(path, blob);
    const pct = Math.floor(completedBytes / TOTAL_BYTES * 65);
    if (pct !== lastPercent) {
      progress('Modell-Dateien bereit: ' + Math.round(completedBytes / 1048576) + ' MB', pct, 'download');
      lastPercent = pct;
    }
  }
  const readJson = async (path) => JSON.parse(await files.get(path).text());
  const manifest = await readJson('manifest.json');
  const tokenizer = new CLIPTokenizer(
    await readJson('tokenizer/tokenizer.json'),
    await readJson('tokenizer/tokenizer_config.json')
  );
  return { files, manifest, tokenizer };
}

async function runModel(files, modelPath, inputs, outputName, expectedShape) {
  let session = null;
  let outputs = null;
  try {
    const graph = new Uint8Array(await files.get(modelPath).arrayBuffer());
    session = await InferenceSession.create(graph, {
      executionProviders: [{ name: 'webgpu', preferredLayout: 'NCHW' }],
      graphOptimizationLevel: 'all',
      externalData: [{ path: modelPath + '.data', data: files.get(modelPath + '.data') }]
    });
    const inputNames = session.inputNames || Object.keys(inputs);
    const feedNames = Object.keys(inputs);
    const feeds = {};
    for (const name of feedNames) {
      if (inputNames.includes(name)) feeds[name] = inputs[name];
    }
    if (Object.keys(feeds).length !== inputNames.length) {
      if (inputNames.length === 1 && feedNames.length === 1) {
        feeds[inputNames[0]] = inputs[feedNames[0]];
      } else {
        throw new Error('Die Eingaben des Bildmodells passen nicht. Erwartet: ' + inputNames.join(', ') + '.');
      }
    }
    outputs = await session.run(feeds);
    const resolvedOutputName = Object.prototype.hasOwnProperty.call(outputs, outputName)
      ? outputName
      : session.outputNames && session.outputNames.length === 1
        ? session.outputNames[0]
        : outputName;
    const output = outputs[resolvedOutputName];
    if (!output || output.dims.join(',') !== expectedShape.join(',')) {
      throw new Error('Das Bildmodell lieferte nicht das erwartete Format. Ausgabe: ' +
        (output ? output.dims.join('×') : (session.outputNames || []).join(', ')) + '.');
    }
    const data = await output.getData();
    const floatValues = output.type === 'float16' && data instanceof Uint16Array
      ? new Float16Array(data.buffer, data.byteOffset, data.length)
      : data;
    return Float32Array.from(floatValues);
  } finally {
    for (const tensor of Object.values(inputs)) {
      try { tensor.dispose(); } catch {}
    }
    for (const tensor of Object.values(outputs || {})) {
      try { tensor.dispose(); } catch {}
    }
    try { await session?.release(); } catch {}
  }
}

function gaussianNoise(length) {
  const random = crypto.getRandomValues(new Uint32Array(length));
  const noise = new Float32Array(length);
  for (let i = 0; i < length; i += 2) {
    const radius = Math.sqrt(-2 * Math.log((random[i] + 1) / 4294967296));
    const angle = 2 * Math.PI * random[i + 1] / 4294967296;
    noise[i] = radius * Math.cos(angle);
    noise[i + 1] = radius * Math.sin(angle);
  }
  return noise;
}

function halfTensor(values, shape) {
  return new Tensor('float16', Float16Array.from(values), shape);
}

async function createPixels(prompt) {
  if (typeof Float16Array !== 'function') throw new Error('Dieser Browser unterstützt die benötigte 16-Bit-GPU-Rechnung nicht.');
  if (!navigator.gpu) throw new Error('WebGPU ist in diesem Browser nicht verfügbar.');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('Es wurde kein nutzbarer GPU-Adapter gefunden.');
  if (!adapter.features.has('shader-f16')) throw new Error('Die Geräte-GPU unterstützt die benötigte Funktion shader-f16 nicht.');

  env.wasm.numThreads = 1;
  env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.29.0/dist/';
  env.webgpu.powerPreference = 'high-performance';

  if (!assetsPromise) {
    assetsPromise = loadAssets().catch((error) => {
      assetsPromise = null;
      throw error;
    });
  }
  const loaded = await assetsPromise;
  const files = loaded.files;
  const models = loaded.manifest.models;
  const scheduler = loaded.manifest.scheduler;

  progress('Verarbeite deine Bildbeschreibung', 72, 'generate');
  const tokenized = loaded.tokenizer([prompt], {
    padding: 'max_length',
    truncation: true,
    max_length: 77
  });
  const inputIds = Int32Array.from(tokenized.input_ids.data, Number);
  const embeddings = await runModel(files, models.textEncoder, {
    input_ids: new Tensor('int32', inputIds, [1, 77])
  }, 'encoder_hidden_states', EMBEDDING_SHAPE);

  progress('Erzeuge das Bild auf deiner GPU', 84, 'generate');
  const initial = gaussianNoise(4 * 64 * 64).map((value) => value * scheduler.initNoiseSigma);
  const prediction = await runModel(files, models.unet, {
    sample: halfTensor(initial.map((value) => value * scheduler.modelInputScale), LATENT_SHAPE),
    timestep: new Tensor('float32', Float32Array.of(scheduler.timestep), [1]),
    encoder_hidden_states: halfTensor(embeddings, EMBEDDING_SHAPE)
  }, 'noise_pred', LATENT_SHAPE);
  const latent = initial.map((value, index) =>
    scheduler.sampleCoefficient * value + scheduler.outputCoefficient * prediction[index]
  );

  progress('Wandle das Bild in Pixel um', 94, 'decode');
  const decoded = await runModel(files, models.decoder, {
    latent: halfTensor(latent, LATENT_SHAPE)
  }, 'image', [1, 3, IMAGE_SIZE, IMAGE_SIZE]);

  const pixelCount = IMAGE_SIZE * IMAGE_SIZE;
  const rgba = new Uint8ClampedArray(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    rgba[i * 4] = decoded[i] * 255;
    rgba[i * 4 + 1] = decoded[i + pixelCount] * 255;
    rgba[i * 4 + 2] = decoded[i + pixelCount * 2] * 255;
    rgba[i * 4 + 3] = 255;
  }
  progress('Bild fertig', 100, 'complete');
  return rgba;
}

self.addEventListener('message', async (event) => {
  const data = event.data || {};
  if (data.type !== 'generate' || generating) return;
  generating = true;
  try {
    const prompt = String(data.prompt || '').trim().slice(0, 900);
    if (!prompt) throw new Error('Bitte gib eine Bildbeschreibung ein.');
    const pixels = await createPixels(prompt);
    self.postMessage({ type: 'result', width: IMAGE_SIZE, height: IMAGE_SIZE, pixels: pixels.buffer }, [pixels.buffer]);
  } catch (error) {
    self.postMessage({ type: 'error', message: error && error.message ? error.message : 'Die Bildgenerierung ist fehlgeschlagen.' });
  } finally {
    generating = false;
  }
});
