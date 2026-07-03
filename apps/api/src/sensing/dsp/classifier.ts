/**
 * Rule-based presence/motion classifier — port of wifi-densepose
 * archive/v1/src/sensing/classifier.py (PresenceClassifier), thresholds and
 * confidence model preserved:
 *
 *   presence      <- variance >= 0.5 (dBm^2)
 *   ACTIVE        <- presence AND motion band power >= 0.1
 *   PRESENT_STILL <- presence with low motion energy
 *   confidence    =  0.6*base + 0.2*spectral + 0.2*agreement
 */
import type { SensingClassification } from "@wisense/shared";
import type { SignalFeatures } from "./features";

export interface ClassifierResult {
  classification: SensingClassification;
  presence: boolean;
  confidence: number; // 0..1
  detail: string;
}

const PRESENCE_VARIANCE_THRESHOLD = 0.5;
const MOTION_ENERGY_THRESHOLD = 0.1;

export function classify(features: SignalFeatures): ClassifierResult {
  const { variance, motionBandPower, breathingBandPower } = features;

  const presence = variance >= PRESENCE_VARIANCE_THRESHOLD;
  const classification: SensingClassification = !presence
    ? "ABSENT"
    : motionBandPower >= MOTION_ENERGY_THRESHOLD
      ? "PRESENT_MOVING"
      : "PRESENT_STILL";

  // -- base confidence (60%) --
  let base: number;
  if (!presence) {
    base = Math.max(0, 1 - variance / PRESENCE_VARIANCE_THRESHOLD);
  } else {
    base = Math.min(1, variance / PRESENCE_VARIANCE_THRESHOLD);
  }

  // -- spectral confidence (20%) --
  let spectral: number;
  if (classification === "PRESENT_MOVING") {
    spectral = Math.min(1, motionBandPower / MOTION_ENERGY_THRESHOLD);
  } else if (classification === "PRESENT_STILL") {
    spectral = Math.min(1, breathingBandPower / MOTION_ENERGY_THRESHOLD);
  } else {
    spectral = 1;
  }

  // -- agreement (20%): single receiver in v1 -> 1.0 --
  const agreement = 1;

  const confidence = Math.max(0, Math.min(1, 0.6 * base + 0.2 * spectral + 0.2 * agreement));
  const detail =
    `var=${variance.toFixed(3)} (thresh=${PRESENCE_VARIANCE_THRESHOLD}), ` +
    `motion=${motionBandPower.toFixed(3)} (thresh=${MOTION_ENERGY_THRESHOLD}), ` +
    `breathing=${breathingBandPower.toFixed(3)}`;

  return { classification, presence, confidence, detail };
}
