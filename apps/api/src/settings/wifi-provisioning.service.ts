import { BadRequestException, Injectable } from "@nestjs/common";
import * as fs from "node:fs";
import * as path from "node:path";
import type { WifiProvisioning, WifiProvisioningState } from "@wisense/shared";

interface StoredProvisioning {
  ssid: string | null;
  password: string | null;
}

/**
 * Wi-Fi provisioning for the sensing node (Arduino Nano ESP32, ESP32-S3).
 *
 * The operator enters the router's SSID + password in Settings; the node
 * then joins that network and starts streaming CSI to the API.
 *
 * LOCAL (mock) behavior: the connect sequence is simulated
 * (scanning → connecting → connected with a plausible RSSI/IP) so the whole
 * UI flow works with no hardware attached.
 *
 * REAL DEVICE (roadmap M5): the same endpoints drive actual provisioning —
 * the ESP32 boots as an access point ("WiSense-Setup"), the API (or a small
 * provisioning script) pushes these credentials to it over serial/HTTP, and
 * the node reboots onto the router. This service is the single seam.
 *
 * Credentials are device-provisioning state, not domain data — kept out of
 * the DataStore on purpose and persisted to .data/wifi-provisioning.json
 * (git-ignored). The password is never returned by any endpoint.
 */
@Injectable()
export class WifiProvisioningService {
  private readonly file = path.resolve(
    __dirname,
    "../../../../..",
    ".data",
    "wifi-provisioning.json",
  );

  private creds: StoredProvisioning = { ssid: null, password: null };
  private state: WifiProvisioningState = "unconfigured";
  private rssiDbm?: number;
  private ip?: string;
  private detail?: string;
  private updatedAt = new Date().toISOString();

  constructor() {
    try {
      if (fs.existsSync(this.file)) {
        this.creds = JSON.parse(fs.readFileSync(this.file, "utf-8"));
        if (this.creds.ssid) this.state = "idle";
      }
    } catch {
      // corrupt file -> start unconfigured
    }
  }

  status(): WifiProvisioning {
    return {
      deviceModel: "Arduino Nano ESP32",
      ssid: this.creds.ssid,
      passwordSet: !!this.creds.password,
      state: this.state,
      rssiDbm: this.rssiDbm,
      ip: this.ip,
      detail: this.detail,
      updatedAt: this.updatedAt,
    };
  }

  saveCredentials(ssid: string, password: string): WifiProvisioning {
    this.creds = { ssid, password };
    this.setState("idle", "credentials saved — not yet connected");
    this.rssiDbm = undefined;
    this.ip = undefined;
    this.persist();
    return this.status();
  }

  /** Simulated ESP32 join sequence: scanning → connecting → connected. */
  connect(): WifiProvisioning {
    if (!this.creds.ssid || !this.creds.password) {
      throw new BadRequestException({
        error: { code: "VALIDATION", message: "Save an SSID and password first" },
      });
    }
    if (this.state === "scanning" || this.state === "connecting") {
      return this.status(); // already in progress
    }
    this.setState("scanning", `scanning for "${this.creds.ssid}"…`);
    setTimeout(() => {
      if (this.state !== "scanning") return;
      this.setState("connecting", "network found — authenticating…");
      setTimeout(() => {
        if (this.state !== "connecting") return;
        // ~10% simulated failure keeps the failed-state UI honest.
        if (Math.random() < 0.1) {
          this.setState("failed", "authentication timeout — check password");
        } else {
          this.rssiDbm = -(38 + Math.round(Math.random() * 20));
          this.ip = `192.168.1.${20 + Math.floor(Math.random() * 200)}`;
          this.setState("connected", "CSI streaming ready");
        }
      }, 2500);
    }, 1500);
    return this.status();
  }

  disconnect(): WifiProvisioning {
    if (this.creds.ssid) this.setState("idle", "disconnected by operator");
    this.rssiDbm = undefined;
    this.ip = undefined;
    return this.status();
  }

  private setState(state: WifiProvisioningState, detail?: string) {
    this.state = state;
    this.detail = detail;
    this.updatedAt = new Date().toISOString();
  }

  private persist() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.creds));
    } catch {
      // persistence is best-effort in mock mode
    }
  }
}
