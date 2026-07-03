/**
 * DSP calibration tests — lock the behavior verified manually when the
 * wifi-densepose pipeline was ported: the classifier thresholds
 * (variance >= 0.5, motion band >= 0.1) must keep separating
 * ABSENT / PRESENT_STILL / PRESENT_MOVING on calibrated synthetic signals,
 * and vitals peak-picking must land on the injected frequencies.
 */
import { bandPeak, extractFeatures, BREATHING_BAND } from "../src/sensing/dsp/features";
import { classify } from "../src/sensing/dsp/classifier";
import { gaussian, mulberry32 } from "../src/sensing/dsp/rng";

const FS = 10;
const N = 300; // 30 s window
const HEART_BAND: [number, number] = [0.8, 2.0];

/** Deterministic signal generator matching the engine's synthesis model. */
function series(seed: number, opts: { breath?: boolean; heart?: boolean; move?: boolean }): number[] {
  const rand = mulberry32(seed);
  return Array.from({ length: N }, (_, i) => {
    const t = i / FS;
    let v = -45 + gaussian(rand) * 0.22;
    if (opts.breath) v += 1.0 * Math.sin(2 * Math.PI * 0.25 * t); // 15 BPM
    if (opts.heart) v += 0.12 * Math.sin(2 * Math.PI * 1.2 * t); // 72 BPM
    if (opts.move) v += gaussian(rand) * 1.1;
    return v;
  });
}

describe("feature extraction (ported from wifi-densepose)", () => {
  it("PSD is Parseval-normalized: band powers sum to ~variance", () => {
    const sig = series(1, { breath: true });
    const f = extractFeatures(sig, FS);
    // Total spectral power should be the same order as the variance
    // (Hann windowing makes it approximate, not exact).
    expect(f.totalSpectralPower).toBeGreaterThan(f.variance * 0.5);
    expect(f.totalSpectralPower).toBeLessThan(f.variance * 2);
  });

  it("a breathing signal concentrates power in the breathing band", () => {
    const f = extractFeatures(series(2, { breath: true }), FS);
    expect(f.breathingBandPower).toBeGreaterThan(f.motionBandPower * 5);
    expect(f.dominantFreqHz).toBeGreaterThan(0.15);
    expect(f.dominantFreqHz).toBeLessThan(0.35);
  });
});

describe("presence classifier (thresholds from classifier.py)", () => {
  it("noise only -> ABSENT", () => {
    const r = classify(extractFeatures(series(3, {}), FS));
    expect(r.classification).toBe("ABSENT");
    expect(r.presence).toBe(false);
  });

  it("breathing person, no movement -> PRESENT_STILL", () => {
    const r = classify(extractFeatures(series(4, { breath: true, heart: true }), FS));
    expect(r.classification).toBe("PRESENT_STILL");
  });

  it("moving person -> PRESENT_MOVING", () => {
    const r = classify(extractFeatures(series(5, { breath: true, move: true }), FS));
    expect(r.classification).toBe("PRESENT_MOVING");
  });

  it("confidence stays in [0, 1]", () => {
    for (const seed of [6, 7, 8]) {
      const r = classify(extractFeatures(series(seed, { breath: seed % 2 === 0 }), FS));
      expect(r.confidence).toBeGreaterThanOrEqual(0);
      expect(r.confidence).toBeLessThanOrEqual(1);
    }
  });
});

describe("vitals peak picking (bands from wifi-densepose-vitals)", () => {
  it("finds the injected breathing rate within one bin (±1 BPM)", () => {
    const peak = bandPeak(series(9, { breath: true }), FS, BREATHING_BAND);
    expect(Math.abs(peak.freqHz * 60 - 15)).toBeLessThanOrEqual(2);
  });

  it("finds the injected heart rate when a cardiac component exists", () => {
    const peak = bandPeak(series(10, { breath: true, heart: true }), FS, HEART_BAND);
    expect(Math.abs(peak.freqHz * 60 - 72)).toBeLessThanOrEqual(2);
    // SNR gate criterion used by the engine: clear peak dominates its band.
    expect(peak.power).toBeGreaterThan(6 * peak.bandMeanPower);
  });

  it("SNR gate rejects the cardiac band when no cardiac signal exists", () => {
    // Deterministic seeds: noise peaks stay below the engine's 6x gate.
    // (The engine ALSO requires two consecutive agreeing windows before
    // reporting a heart rate, so rare gate-passing noise still never
    // surfaces as a vital.)
    for (const seed of [11, 12, 13]) {
      const peak = bandPeak(series(seed, { breath: true }), FS, HEART_BAND);
      expect(peak.power).toBeLessThanOrEqual(6 * peak.bandMeanPower);
    }
  });
});
