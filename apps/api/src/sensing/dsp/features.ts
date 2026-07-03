/**
 * RSSI/CSI feature extraction — TypeScript port of the reference
 * implementation in wifi-densepose (archive/v1/src/sensing/feature_extractor.py):
 * time-domain statistics, Hann-windowed one-sided PSD, band powers
 * (breathing 0.1–0.5 Hz, motion 0.5–3.0 Hz), and CUSUM change-point
 * detection. Same math, same defaults.
 */

export interface SignalFeatures {
  mean: number;
  variance: number; // sample variance (ddof=1)
  std: number;
  range: number;
  dominantFreqHz: number;
  breathingBandPower: number; // 0.1 - 0.5 Hz
  motionBandPower: number; // 0.5 - 3.0 Hz
  totalSpectralPower: number;
  nChangePoints: number;
  nSamples: number;
  sampleRateHz: number;
}

export const BREATHING_BAND: [number, number] = [0.1, 0.5];
export const MOTION_BAND: [number, number] = [0.5, 3.0];

export function extractFeatures(
  signal: number[],
  sampleRateHz: number,
  cusumThreshold = 3.0,
  cusumDrift = 0.5,
): SignalFeatures {
  const n = signal.length;
  const empty: SignalFeatures = {
    mean: 0, variance: 0, std: 0, range: 0,
    dominantFreqHz: 0, breathingBandPower: 0, motionBandPower: 0,
    totalSpectralPower: 0, nChangePoints: 0, nSamples: n, sampleRateHz,
  };
  if (n < 4) return empty;

  // ---- time domain ----
  const mean = signal.reduce((a, b) => a + b, 0) / n;
  const variance = signal.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  const std = Math.sqrt(variance);
  const range = Math.max(...signal) - Math.min(...signal);

  // ---- frequency domain: Hann window + one-sided periodogram ----
  // Normalized so that sum(psd) ~= signal variance (Parseval, window power
  // corrected). This keeps band powers in the same variance-units the
  // reference classifier thresholds (0.5 / 0.1) were calibrated for.
  const centered: number[] = new Array(n);
  let sumW2 = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1))); // Hann
    centered[i] = (signal[i] - mean) * w;
    sumW2 += w * w;
  }
  const norm = 2 / (n * sumW2); // Parseval: sum(psd) ~= windowed variance // one-sided + window power correction
  const nBins = Math.floor(n / 2) + 1;
  let total = 0;
  let dominantFreqHz = 0;
  let peakPsd = 0;
  let breathingBandPower = 0;
  let motionBandPower = 0;
  // Direct DFT over rFFT bins — n is ~300 at our window sizes, so O(n^2)
  // is a few 10k mults per extraction; well within budget at poll cadence.
  for (let k = 1; k < nBins; k++) {
    let re = 0;
    let im = 0;
    const w0 = (2 * Math.PI * k) / n;
    for (let i = 0; i < n; i++) {
      re += centered[i] * Math.cos(w0 * i);
      im -= centered[i] * Math.sin(w0 * i);
    }
    const psd = (re * re + im * im) * norm;
    const freq = (k * sampleRateHz) / n;
    total += psd;
    if (psd > peakPsd) {
      peakPsd = psd;
      dominantFreqHz = freq;
    }
    if (freq >= BREATHING_BAND[0] && freq <= BREATHING_BAND[1]) breathingBandPower += psd;
    if (freq >= MOTION_BAND[0] && freq <= MOTION_BAND[1]) motionBandPower += psd;
  }

  // ---- CUSUM change points (threshold/drift in units of sigma) ----
  let nChangePoints = 0;
  if (std > 1e-12) {
    const threshold = cusumThreshold * std;
    const drift = cusumDrift * std;
    let sPos = 0;
    let sNeg = 0;
    for (const v of signal) {
      const dev = v - mean;
      sPos = Math.max(0, sPos + dev - drift);
      sNeg = Math.max(0, sNeg - dev - drift);
      if (sPos > threshold || sNeg > threshold) {
        nChangePoints++;
        sPos = 0;
        sNeg = 0;
      }
    }
  }

  return {
    mean, variance, std, range,
    dominantFreqHz, breathingBandPower, motionBandPower,
    totalSpectralPower: total, nChangePoints, nSamples: n, sampleRateHz,
  };
}

/**
 * Dominant frequency restricted to a band, with its share of total power —
 * used by the vitals extractors (breathing / heart peak picking).
 */
export function bandPeak(
  signal: number[],
  sampleRateHz: number,
  band: [number, number],
): { freqHz: number; power: number; totalPower: number; bandMeanPower: number } {
  const n = signal.length;
  if (n < 4) return { freqHz: 0, power: 0, totalPower: 0, bandMeanPower: 0 };
  const mean = signal.reduce((a, b) => a + b, 0) / n;
  const centered: number[] = new Array(n);
  let sumW2 = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    centered[i] = (signal[i] - mean) * w;
    sumW2 += w * w;
  }
  const norm = 2 / (n * sumW2); // Parseval: sum(psd) ~= windowed variance
  const nBins = Math.floor(n / 2) + 1;
  let peakFreq = 0;
  let peakPsd = 0;
  let totalPower = 0;
  let bandPower = 0;
  let bandBins = 0;
  for (let k = 1; k < nBins; k++) {
    const freq = (k * sampleRateHz) / n;
    let re = 0;
    let im = 0;
    const w0 = (2 * Math.PI * k) / n;
    for (let i = 0; i < n; i++) {
      re += centered[i] * Math.cos(w0 * i);
      im -= centered[i] * Math.sin(w0 * i);
    }
    const psd = (re * re + im * im) * norm;
    totalPower += psd;
    if (freq >= band[0] && freq <= band[1]) {
      bandPower += psd;
      bandBins += 1;
      if (psd > peakPsd) {
        peakPsd = psd;
        peakFreq = freq;
      }
    }
  }
  return {
    freqHz: peakFreq,
    power: peakPsd,
    totalPower,
    bandMeanPower: bandBins > 0 ? bandPower / bandBins : 0,
  };
}
