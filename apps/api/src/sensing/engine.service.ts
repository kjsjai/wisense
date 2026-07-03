import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import type { SensingLive, VitalSigns, Zone } from "@wisense/shared";
import { env } from "../config/env";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import { extractFeatures, bandPeak, BREATHING_BAND, type SignalFeatures } from "./dsp/features";
import { classify, type ClassifierResult } from "./dsp/classifier";
import { gaussian, mulberry32 } from "./dsp/rng";

/** Heart band from wifi-densepose-vitals/heartrate.rs (0.8–2.0 Hz). */
const HEART_BAND: [number, number] = [0.8, 2.0];
/** Physiological plausibility gate (heartrate.rs HR_PLAUSIBLE_MIN/MAX_BPM). */
const HR_MIN_BPM = 40;
const HR_MAX_BPM = 180;

const SAMPLE_RATE_HZ = 10; // simulated RSSI sampling rate
const WINDOW_SECS = 30; // analysis window (feature_extractor.py default)
const VITALS_MIN_SECS = 10; // breathing.rs: "need at least 10 seconds"

interface ZoneState {
  zone: Zone;
  /** simulated occupants (0..n) */
  personCount: number;
  moving: boolean;
  /** person position in the zone, 0..1 */
  px: number;
  py: number;
  /** breathing/heart phase accumulators */
  breathPhase: number;
  heartPhase: number;
  breathRateHz: number;
  heartRateHz: number;
  /** rolling RSSI window (SAMPLE_RATE_HZ * WINDOW_SECS samples) */
  samples: number[];
  /**
   * While real node samples are arriving (POST /ingest/rssi) the simulator
   * stops synthesizing for this zone; expires LIVE_HOLD_MS after the last
   * batch so the demo resumes if the device goes quiet.
   */
  liveUntil: number;
}

const LIVE_HOLD_MS = 15_000;

export interface ZoneReading {
  zoneId: string;
  zoneName: string;
  features: SignalFeatures;
  result: ClassifierResult;
  personCount: number;
  px: number;
  py: number;
  rssiDbm: number;
}

/**
 * The sensing engine: a deterministic physical simulator feeding the DSP
 * pipeline ported from wifi-densepose.
 *
 * Simulation (per zone, 10 Hz): RSSI = carrier(-45 dBm)
 *   + breathing sinusoid (~0.25 Hz, chest displacement — dominant when still)
 *   + cardiac ripple (~1.1 Hz, ~10x weaker, per heartrate.rs)
 *   + motion disturbance (random-walk bursts while occupants move)
 *   + gaussian channel noise.
 * Occupancy follows a time-of-day curve with per-zone weights.
 *
 * Analysis: extractFeatures() -> classify() are the REAL algorithms — when
 * hardware lands (M5), only this sample source is swapped for live CSI.
 */
@Injectable()
export class SensingEngineService implements OnModuleInit, OnModuleDestroy {
  private zones = new Map<string, ZoneState>();
  private rand = mulberry32(env.SENSOR_SIM_SEED);
  private timer?: ReturnType<typeof setInterval>;
  private featureCache = new Map<string, { at: number; reading: ZoneReading }>();
  /** Heart-rate consistency tracker: only report after 2 agreeing windows. */
  private pendingHeart = new Map<string, { bpm: number; confirmed: boolean }>();

  constructor(@Inject(DATA_STORE) private readonly store: DataStore) {}

  async onModuleInit(): Promise<void> {
    const zones = await this.store.listZones();
    for (const zone of zones) {
      this.zones.set(zone.id, {
        zone,
        personCount: 0,
        moving: false,
        px: 0.5,
        py: 0.5,
        breathPhase: this.rand() * Math.PI * 2,
        heartPhase: this.rand() * Math.PI * 2,
        breathRateHz: 0.2 + this.rand() * 0.13, // 12–20 breaths/min
        heartRateHz: 1.0 + this.rand() * 0.35, // 60–81 BPM
        samples: [],
        liveUntil: 0,
      });
    }
    if (env.SENSOR_SIM === "on") {
      this.timer = setInterval(() => this.tick(), 1000 / SAMPLE_RATE_HZ);
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Expected occupancy 0..1 for a zone at a given hour (time-of-day curve). */
  occupancyCurve(hour: number, zoneId: string): number {
    // Base office curve: near-zero overnight, peaks 09–11 and 14–16.
    let p: number;
    if (hour < 6) p = 0.03;
    else if (hour < 8) p = 0.15;
    else if (hour < 9) p = 0.45;
    else if (hour < 11) p = 0.85;
    else if (hour < 13) p = 0.55; // lunch dip
    else if (hour < 16) p = 0.8;
    else if (hour < 18) p = 0.5;
    else if (hour < 21) p = 0.2;
    else p = 0.06;
    const weight: Record<string, number> = {
      z_lobby: 1.0,
      z_open_office: 0.95,
      z_meeting_a: 0.55,
      z_cafeteria: 0.7,
      z_server_room: 0.08,
    };
    return p * (weight[zoneId] ?? 0.6);
  }

  /** One 10 Hz simulation step across all zones. */
  private tick(): void {
    const hour = new Date().getHours() + new Date().getMinutes() / 60;
    const dt = 1 / SAMPLE_RATE_HZ;
    const now = Date.now();
    for (const s of this.zones.values()) {
      // A real node is streaming this zone — do not synthesize on top of it.
      if (now < s.liveUntil) continue;
      const target = this.occupancyCurve(hour, s.zone.id);
      // Occupancy: slow birth/death process toward the curve.
      if (this.rand() < 0.004) {
        const want = this.rand() < target ? Math.ceil(target * 3 * this.rand() + 0.5) : 0;
        s.personCount = Math.max(0, Math.min(6, want));
      }
      // Movement bouts: toggle a few times a minute while occupied.
      if (s.personCount > 0 && this.rand() < 0.008) s.moving = !s.moving;
      if (s.personCount === 0) s.moving = false;

      // Person position random walk (drives the heatmap blob).
      if (s.moving) {
        s.px = clamp01(s.px + gaussian(this.rand) * 0.02);
        s.py = clamp01(s.py + gaussian(this.rand) * 0.02);
      }

      // ---- RSSI sample synthesis ----
      // Amplitudes calibrated against the ported classifier thresholds
      // (presence: variance >= 0.5 dBm^2; active: motion band >= 0.1):
      // still person -> breathing dominates (var ~0.55, motion band low);
      // moving person -> wideband disturbance (var >> 0.5, motion band high).
      s.breathPhase += 2 * Math.PI * s.breathRateHz * dt;
      s.heartPhase += 2 * Math.PI * s.heartRateHz * dt;
      let rssi = -45 + gaussian(this.rand) * 0.22; // carrier + channel noise
      if (s.personCount > 0) {
        // chest displacement modulates the multipath (~1 dB swing)
        rssi += 1.0 * Math.sin(s.breathPhase);
        // cardiac ripple ~10x weaker than respiration (heartrate.rs)
        rssi += 0.08 * Math.sin(s.heartPhase);
        if (s.moving) {
          // body movement: strong wideband disturbance
          rssi += gaussian(this.rand) * (0.9 + 0.4 * s.personCount);
        }
      }
      s.samples.push(rssi);
      const maxLen = SAMPLE_RATE_HZ * WINDOW_SECS;
      if (s.samples.length > maxLen) s.samples.splice(0, s.samples.length - maxLen);
    }
  }

  /**
   * Ingest a batch of REAL RSSI samples from a hardware node
   * (Arduino Nano ESP32 firmware -> POST /ingest/rssi). Switches the zone
   * to live mode: the same DSP/classifier/vitals now run on real data.
   */
  ingestRssi(zoneId: string, samples: number[]): boolean {
    const s = this.zones.get(zoneId);
    if (!s) return false;
    if (Date.now() >= s.liveUntil) {
      // First live batch after simulation: clear the synthetic window so
      // features aren't computed across a sim/real boundary.
      s.samples = [];
    }
    s.samples.push(...samples);
    const maxLen = SAMPLE_RATE_HZ * WINDOW_SECS;
    if (s.samples.length > maxLen) s.samples.splice(0, s.samples.length - maxLen);
    s.liveUntil = Date.now() + LIVE_HOLD_MS;
    this.featureCache.delete(zoneId);
    // Occupant-count is a simulator concept; in live mode estimate from the
    // classifier (presence -> at least 1) when events are recorded.
    const reading = this.reading(zoneId);
    if (reading) s.personCount = reading.result.presence ? Math.max(1, s.personCount) : 0;
    return true;
  }

  /** True while a zone is being fed by a real node. */
  isLive(zoneId: string): boolean {
    const s = this.zones.get(zoneId);
    return !!s && Date.now() < s.liveUntil;
  }

  /** Feature+classification for one zone (cached 500 ms — DFT is O(n^2)). */
  reading(zoneId: string): ZoneReading | null {
    const s = this.zones.get(zoneId);
    if (!s) return null;
    const cached = this.featureCache.get(zoneId);
    if (cached && Date.now() - cached.at < 500) return cached.reading;

    const features = extractFeatures(s.samples, SAMPLE_RATE_HZ);
    const result = classify(features);
    const reading: ZoneReading = {
      zoneId,
      zoneName: s.zone.name,
      features,
      result,
      personCount: s.personCount,
      px: s.px,
      py: s.py,
      rssiDbm: s.samples.length ? s.samples[s.samples.length - 1] : -45,
    };
    this.featureCache.set(zoneId, { at: Date.now(), reading });
    return reading;
  }

  allReadings(): ZoneReading[] {
    return [...this.zones.keys()]
      .map((id) => this.reading(id))
      .filter((r): r is ZoneReading => r !== null);
  }

  /** The most active zone — what the single-feed Sensing page focuses on. */
  focusReading(): ZoneReading | null {
    const all = this.allReadings();
    if (all.length === 0) return null;
    return all.reduce((a, b) => (b.features.variance > a.features.variance ? b : a));
  }

  /** SensingLive DTO for /sensing/live. */
  live(): SensingLive {
    const focus = this.focusReading();
    const rows = 16;
    const cols = 16;
    const heatmap = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => {
        if (!focus || !focus.result.presence) return 0.02 + 0.04 * this.rand();
        const dx = c / (cols - 1) - focus.px;
        const dy = r / (rows - 1) - focus.py;
        const intensity = Math.exp(-(dx * dx + dy * dy) * 22);
        const heat = intensity * (0.55 + Math.min(0.45, focus.features.motionBandPower));
        return Math.max(0, Math.min(1, heat + 0.03 * this.rand()));
      }),
    );
    return {
      ts: new Date().toISOString(),
      connection: focus && this.isLive(focus.zoneId) ? "live" : "simulated",
      rssiDbm: round1(focus?.rssiDbm ?? -45),
      features: {
        variance: round3(focus?.features.variance ?? 0),
        motionBand: round3(focus?.features.motionBandPower ?? 0),
        breathingBand: round3(focus?.features.breathingBandPower ?? 0),
        spectralPower: round3(focus?.features.totalSpectralPower ?? 0),
      },
      classification: focus?.result.classification ?? "ABSENT",
      confidencePct: Math.round((focus?.result.confidence ?? 0) * 100),
      heatmap,
      nodeCount: this.zones.size,
    };
  }

  /**
   * VitalSigns DTO for /sensing/vitals — spectral peak picking in the
   * breathing (0.1–0.5 Hz) and cardiac (0.8–2.0 Hz) bands with the
   * plausibility gates from wifi-densepose-vitals.
   */
  vitals(): VitalSigns {
    const focus = this.focusReading();
    const s = focus ? this.zones.get(focus.zoneId) : null;
    const enough = (s?.samples.length ?? 0) >= SAMPLE_RATE_HZ * VITALS_MIN_SECS;

    if (!focus || !s || !focus.result.presence || !enough) {
      return {
        heartRateBpm: null,
        respirationBpm: null,
        confidencePct: focus ? Math.round(focus.result.confidence * 100) : 0,
        presence: focus?.result.presence ? "PRESENT" : "ABSENT",
      };
    }

    const breath = bandPeak(s.samples, SAMPLE_RATE_HZ, BREATHING_BAND);
    const heart = bandPeak(s.samples, SAMPLE_RATE_HZ, HEART_BAND);

    // Movement swamps the vital bands — report presence without vitals
    // (matches VitalStatus::MotionInterference behavior in the vitals crate).
    const stillEnough = focus.result.classification === "PRESENT_STILL";

    // SNR gates: the peak must clearly dominate its band, otherwise it is
    // noise — report nothing rather than a confident wrong vital (mirrors
    // the reference firmware's harmonic/false-low guards). The cardiac band
    // additionally requires TWO consecutive windows to agree (±3 BPM):
    // noise peaks wander between windows, a real heartbeat does not.
    const breathOk = stillEnough && breath.freqHz > 0 && breath.power > 3 * breath.bandMeanPower;
    const heartGate = stillEnough && heart.freqHz > 0 && heart.power > 6 * heart.bandMeanPower;

    const respirationBpm = breathOk ? Math.round(breath.freqHz * 60) : null;
    let heartRateBpm: number | null = null;
    if (heartGate) {
      const bpm = Math.round(heart.freqHz * 60);
      if (bpm >= HR_MIN_BPM && bpm <= HR_MAX_BPM) {
        const pending = this.pendingHeart.get(focus.zoneId);
        if (pending && Math.abs(pending.bpm - bpm) <= 3) {
          this.pendingHeart.set(focus.zoneId, { bpm, confirmed: true });
          heartRateBpm = bpm;
        } else {
          // First sighting (or the peak moved): remember, don't report yet.
          this.pendingHeart.set(focus.zoneId, { bpm, confirmed: false });
        }
      }
    } else {
      this.pendingHeart.delete(focus.zoneId);
    }

    const bandShare = breath.totalPower > 0 ? breath.power / breath.totalPower : 0;
    const confidence = 0.5 * focus.result.confidence + 0.5 * Math.min(1, bandShare * 4);

    return {
      heartRateBpm,
      respirationBpm,
      confidencePct: Math.round(confidence * 100),
      presence: "PRESENT",
    };
  }

  /** Latest window (for the hardware CSI view), normalized 0..1 amplitudes. */
  amplitudeWindow(n: number): number[] {
    const focus = this.focusReading();
    const s = focus ? this.zones.get(focus.zoneId) : null;
    const raw = s ? s.samples.slice(-n) : [];
    return raw.map((v) => Math.max(0, Math.min(1, (v + 50) / 10)));
  }

  totalPersons(): number {
    return [...this.zones.values()].reduce((a, s) => a + s.personCount, 0);
  }
}

function clamp01(v: number): number {
  return Math.max(0.05, Math.min(0.95, v));
}
function round1(v: number): number {
  return Math.round(v * 10) / 10;
}
function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
