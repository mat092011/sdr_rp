export interface SilenceTrimOptions {
  thresholdDb: number;
  prePaddingMs: number;
  postPaddingMs: number;
  frameSizeMs: number;
}

const DEFAULTS: SilenceTrimOptions = {
  thresholdDb: -40,
  prePaddingMs: 100,
  postPaddingMs: 200,
  frameSizeMs: 20,
};

function detectSpeechBoundaries(
  audioBuffer: AudioBuffer,
  opts: SilenceTrimOptions,
): { startSample: number; endSample: number } | null {
  const sampleRate = audioBuffer.sampleRate;
  const frameSize = Math.round((opts.frameSizeMs / 1000) * sampleRate);
  const threshold = Math.pow(10, opts.thresholdDb / 20);
  const totalSamples = audioBuffer.length;

  // Merge channels by taking max absolute value per sample
  const merged = new Float32Array(totalSamples);
  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
    const channelData = audioBuffer.getChannelData(ch);
    for (let i = 0; i < totalSamples; i++) {
      const abs = Math.abs(channelData[i]);
      if (abs > merged[i]) merged[i] = abs;
    }
  }

  let startSample = -1;
  let endSample = -1;

  for (let i = 0; i < totalSamples; i += frameSize) {
    const end = Math.min(i + frameSize, totalSamples);
    let maxAmp = 0;
    for (let j = i; j < end; j++) {
      if (merged[j] > maxAmp) maxAmp = merged[j];
    }
    if (maxAmp > threshold) {
      if (startSample === -1) startSample = i;
      endSample = end;
    }
  }

  if (startSample === -1) return null;

  const prePad = Math.round((opts.prePaddingMs / 1000) * sampleRate);
  const postPad = Math.round((opts.postPaddingMs / 1000) * sampleRate);
  startSample = Math.max(0, startSample - prePad);
  endSample = Math.min(totalSamples, endSample + postPad);

  return { startSample, endSample };
}

function encodeAudioBuffer(audioBuffer: AudioBuffer, mimeType: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const ctx = new AudioContext({ sampleRate: audioBuffer.sampleRate });
    const dest = ctx.createMediaStreamDestination();
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(dest);

    const recorderOptions = mimeType ? { mimeType } : undefined;
    const recorder = new MediaRecorder(dest.stream, recorderOptions);
    const chunks: Blob[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      ctx.close().catch(() => {});
      resolve(new Blob(chunks, { type: mimeType || 'audio/webm' }));
    };
    recorder.onerror = () => {
      ctx.close().catch(() => {});
      reject(new Error('Re-encoding failed'));
    };

    recorder.start(100);
    source.start(0);
    source.onended = () => recorder.stop();
  });
}

export async function trimSilence(
  blob: Blob,
  options?: Partial<SilenceTrimOptions>,
): Promise<Blob> {
  const opts = { ...DEFAULTS, ...options };
  const mimeType = blob.type || 'audio/webm';

  const arrayBuffer = await blob.arrayBuffer();
  const decodeCtx = new AudioContext();
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer);
  } finally {
    await decodeCtx.close();
  }

  const boundaries = detectSpeechBoundaries(audioBuffer, opts);
  if (!boundaries) return blob;

  const { startSample, endSample } = boundaries;
  const length = endSample - startSample;

  const trimmedBuffer = new AudioBuffer({
    numberOfChannels: audioBuffer.numberOfChannels,
    length,
    sampleRate: audioBuffer.sampleRate,
  });

  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
    trimmedBuffer.copyToChannel(
      audioBuffer.getChannelData(ch).subarray(startSample, endSample),
      ch,
    );
  }

  return encodeAudioBuffer(trimmedBuffer, mimeType);
}
