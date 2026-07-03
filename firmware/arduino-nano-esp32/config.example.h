// WiSense node configuration — copy to config.h and edit.
// config.h is git-ignored: never commit real credentials.
#pragma once

// Router credentials — the same values you saved in
// WiSense -> Settings -> Wi-Fi Provisioning.
#define WIFI_SSID       "MyHomeWiFi"
#define WIFI_PASSWORD   "SuperSecret1"

// WiSense API. For local dev use your PC's LAN IP (NOT localhost — that
// would be the ESP32 itself), e.g. "http://192.168.1.50:3000".
#define API_BASE        "http://192.168.1.50:3000"

// Must match INGEST_API_KEY on the server (.env). Local default:
#define INGEST_API_KEY  "dev-ingest-key"

// Which sensor this node reports as — must exist in mocks/sensors.json
// (sn_001 = "Lobby North").
#define SENSOR_ID       "sn_001"

// Sampling: 10 Hz, upload every 5 s (50 samples/batch).
#define SAMPLE_RATE_HZ  10
#define BATCH_SECONDS   5
