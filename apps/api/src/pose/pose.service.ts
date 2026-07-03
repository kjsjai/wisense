import { Injectable } from "@nestjs/common";
import {
  COCO_KEYPOINTS,
  type FusionStatus,
  type PerformanceReport,
  type PoseFrame,
  type PosePerson,
} from "@wisense/shared";

/**
 * Mock pose engine: generates an animated 17-keypoint walking figure so the
 * Live Demo canvas and Pose Fusion panels have believable moving data.
 */
@Injectable()
export class PoseService {
  private running = false;
  private t = 0;

  start(): void {
    this.running = true;
  }

  stop(): void {
    this.running = false;
  }

  liveFrame(): PoseFrame {
    this.t += 1;
    return {
      ts: new Date().toISOString(),
      fps: this.running ? 12 : 0,
      running: this.running,
      persons: this.running ? [this.walker(this.t)] : [],
    };
  }

  /** Simple parametric walker centered in the frame. */
  private walker(t: number): PosePerson {
    const cx = 0.5 + 0.18 * Math.sin(t / 18); // drift left-right
    const sway = 0.02 * Math.sin(t / 3);
    const step = Math.sin(t / 3); // leg/arm phase
    const kp = (name: string, x: number, y: number) => ({
      name,
      x: Math.max(0.02, Math.min(0.98, x)),
      y: Math.max(0.02, Math.min(0.98, y)),
      confidence: 0.6 + Math.random() * 0.35,
    });
    return {
      id: "p1",
      keypoints: [
        kp("nose", cx + sway, 0.18),
        kp("left_eye", cx - 0.015 + sway, 0.165),
        kp("right_eye", cx + 0.015 + sway, 0.165),
        kp("left_ear", cx - 0.03 + sway, 0.175),
        kp("right_ear", cx + 0.03 + sway, 0.175),
        kp("left_shoulder", cx - 0.07, 0.3),
        kp("right_shoulder", cx + 0.07, 0.3),
        kp("left_elbow", cx - 0.1, 0.42 + 0.03 * step),
        kp("right_elbow", cx + 0.1, 0.42 - 0.03 * step),
        kp("left_wrist", cx - 0.11, 0.53 + 0.06 * step),
        kp("right_wrist", cx + 0.11, 0.53 - 0.06 * step),
        kp("left_hip", cx - 0.045, 0.55),
        kp("right_hip", cx + 0.045, 0.55),
        kp("left_knee", cx - 0.05 + 0.03 * step, 0.72),
        kp("right_knee", cx + 0.05 - 0.03 * step, 0.72),
        kp("left_ankle", cx - 0.05 + 0.06 * step, 0.9),
        kp("right_ankle", cx + 0.05 - 0.06 * step, 0.9),
      ],
    };
  }

  /** Published WiFi-DensePose comparison numbers (CMU paper, static). */
  performance(): PerformanceReport {
    return {
      rows: [
        { metric: "AP", wifiSameLayout: 43.5, imageReference: 84.7, wifiDifferentLayout: 27.3 },
        { metric: "AP@50", wifiSameLayout: 87.2, imageReference: 94.4, wifiDifferentLayout: 51.8 },
        { metric: "AP@75", wifiSameLayout: 44.6, imageReference: 77.1, wifiDifferentLayout: 24.2 },
        { metric: "AP-m", wifiSameLayout: 38.1, imageReference: 70.3, wifiDifferentLayout: 22.1 },
        { metric: "AP-l", wifiSameLayout: 46.4, imageReference: 83.8, wifiDifferentLayout: 28.9 },
      ],
      notes:
        "WiFi-based pose estimation approaches image-based accuracy in the same " +
        "layout it was trained in; accuracy drops in unseen layouts (domain gap).",
    };
  }

  fusion(mode: "dual" | "csi-only"): FusionStatus {
    this.t += 1;
    const strip = Array.from({ length: 12 }, (_, r) =>
      Array.from({ length: 30 }, (_, c) =>
        Math.max(0, Math.min(1, 0.5 + 0.4 * Math.sin((this.t + c) / 6 + r / 3) + (Math.random() - 0.5) * 0.15)),
      ),
    );
    const csi = 70 + Math.random() * 30;
    const video = mode === "dual" ? 40 + Math.random() * 50 : 0;
    return {
      ts: new Date().toISOString(),
      mode,
      videoConfidencePct: Math.round(video),
      csiConfidencePct: Math.round(csi),
      fusedConfidencePct: Math.round(Math.max(csi, video) * 0.9 + Math.min(csi, video) * 0.1),
      crossModalScore: mode === "dual" ? Math.round(Math.random() * 100) / 100 : 0,
      fps: this.running ? 12 : 1,
      csiAmplitudeStrip: strip,
      rssiDbm: -40 - Math.random() * 15,
    };
  }

  // COCO_KEYPOINTS re-exported for consumers that need ordering.
  readonly keypointNames = COCO_KEYPOINTS;
}
