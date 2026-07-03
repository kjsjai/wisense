# WiSense Node Firmware — Arduino Nano ESP32

Streams raw Wi-Fi RSSI samples to the WiSense API, where the full DSP
pipeline (feature extraction, presence classification, vitals) runs
server-side. The node itself is deliberately minimal.

## Flashing (when the board is connected)

1. Arduino IDE → Boards Manager → install **Arduino ESP32 Boards** → select
   **Arduino Nano ESP32**.
2. Copy `config.example.h` → `config.h`, fill in:
   - `WIFI_SSID` / `WIFI_PASSWORD` — same values saved in WiSense Settings →
     Wi-Fi Provisioning.
   - `API_BASE` — your PC's LAN IP with port 3000 (e.g. `http://192.168.1.50:3000`).
     Find it with `ipconfig` (IPv4 address). Not `localhost`.
   - `INGEST_API_KEY` — `dev-ingest-key` for local dev, or the value from the
     server `.env` in production.
   - `SENSOR_ID` — which sensor this node is (`sn_001` = Lobby North).
3. Upload. LED blinks while connecting, stays on while streaming,
   double-blinks on upload errors. Serial monitor at 115200 baud shows status.

Once samples flow, the zone switches to **live mode** automatically: the
Sensing page banner changes from SIMULATED to LIVE, the simulator stops
synthesizing for that zone, and everything you see is your real room.

## Testing WITHOUT the board

The endpoint is plain HTTP — simulate a node from PowerShell:

```powershell
$samples = @(); 0..49 | ForEach-Object { $samples += -47 + (Get-Random -Minimum -10 -Maximum 10) / 10.0 }
$body = @{ sensorId = "sn_001"; sampleRateHz = 10; samples = $samples } | ConvertTo-Json -Compress
Invoke-RestMethod -Uri "http://localhost:3000/api/v1/ingest/rssi" -Method Post `
  -ContentType "application/json" -Headers @{ "x-api-key" = "dev-ingest-key" } -Body $body
```

Repeat every ~5 s to hold the zone in live mode (it falls back to the
simulator 15 s after the last batch).

## Roadmap

RSSI gives coarse presence/motion. Per-subcarrier **CSI** (needed for robust
breathing/heart-rate at range) requires ESP-IDF-level firmware — planned as
the follow-up once RSSI streaming is proven end to end.
