import { Injectable, NotFoundException } from "@nestjs/common";
import type { Antenna, CsiSnapshot, HardwareConfig } from "@wisense/shared";
import { SensingEngineService } from "../sensing/engine.service";

/**
 * Mock hardware state: a 3x3 array (3 TX + 6 RX antennas) with toggleable
 * elements. The real-time CSI amplitude view is fed by the sensing engine's
 * simulated RSSI window (the same signal the DSP pipeline analyzes), scaled
 * by antenna signal quality. In-memory only — resets on API restart.
 */
@Injectable()
export class HardwareService {
  constructor(private readonly engine: SensingEngineService) {}

  private antennas: Antenna[] = [
    { id: "TX1", kind: "tx", active: true },
    { id: "TX2", kind: "tx", active: true },
    { id: "TX3", kind: "tx", active: true },
    { id: "RX1", kind: "rx", active: true },
    { id: "RX2", kind: "rx", active: true },
    { id: "RX3", kind: "rx", active: true },
    { id: "RX4", kind: "rx", active: true },
    { id: "RX5", kind: "rx", active: true },
    { id: "RX6", kind: "rx", active: true },
  ];

  private t = 0;

  getConfig(): HardwareConfig {
    const activeTx = this.antennas.filter((a) => a.kind === "tx" && a.active).length;
    const activeRx = this.antennas.filter((a) => a.kind === "rx" && a.active).length;
    return {
      frequencyMhz: 2437,
      bandwidthMhz: 40,
      subcarriers: 30,
      samplingRateHz: 100,
      totalCostUsd: 30,
      antennas: this.antennas,
      signalQualityPct: Math.round(((activeTx / 3) * 0.5 + (activeRx / 6) * 0.5) * 100),
    };
  }

  toggleAntenna(id: string, active: boolean): Antenna {
    const antenna = this.antennas.find((a) => a.id === id);
    if (!antenna) throw new NotFoundException(`Antenna ${id} not found`);
    antenna.active = active;
    return antenna;
  }

  /** Live CSI view: the engine's signal window scaled by array health. */
  getCsiSnapshot(): CsiSnapshot {
    this.t += 1;
    const scale = this.getConfig().signalQualityPct / 100;
    const amplitudeHistory = this.engine.amplitudeWindow(40).map((a) => a * scale);
    while (amplitudeHistory.length < 40) amplitudeHistory.unshift(0);
    // Phase proxy: unwrap a slow oscillation modulated by the amplitude
    // envelope (a real phase sanitizer arrives with hardware, M5).
    const phaseHistory = amplitudeHistory.map(
      (a, i) => 1.5 + Math.sin((this.t - 40 + i) / 11) * (0.5 + a),
    );
    return {
      ts: new Date().toISOString(),
      amplitude: amplitudeHistory[amplitudeHistory.length - 1] ?? 0,
      phaseRad: phaseHistory[phaseHistory.length - 1] ?? 1.5,
      amplitudeHistory,
      phaseHistory,
    };
  }
}
