/*
 * WiSense sensing node — Arduino Nano ESP32 (ESP32-S3)
 * ----------------------------------------------------
 * Joins the Wi-Fi network configured in config.h, samples the link RSSI at
 * SAMPLE_RATE_HZ, and POSTs raw batches to the WiSense API:
 *
 *   POST {API_BASE}/api/v1/ingest/rssi   (header: x-api-key)
 *   { "sensorId": "...", "sampleRateHz": 10, "samples": [-47.0, ...] }
 *
 * ALL signal analysis (feature extraction, presence classification, vitals)
 * runs server-side — the node is deliberately dumb and cheap.
 *
 * Setup (Arduino IDE):
 *   1. Boards Manager -> install "Arduino ESP32 Boards", select
 *      "Arduino Nano ESP32".
 *   2. Copy config.example.h to config.h and fill in your values
 *      (same SSID/password you saved in WiSense Settings -> Wi-Fi
 *      Provisioning; API key = INGEST_API_KEY from the server .env,
 *      "dev-ingest-key" for local dev).
 *   3. Flash. The built-in LED blinks while connecting, stays on while
 *      streaming, and double-blinks on upload errors.
 *
 * NOTE: RSSI gives coarse presence/motion sensing. Per-subcarrier CSI
 * (finer, needed for strong vitals) requires ESP-IDF firmware — that is the
 * planned follow-up once RSSI streaming is proven end to end.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include "config.h"

static const int   BATCH_SIZE   = SAMPLE_RATE_HZ * BATCH_SECONDS;
static const int   LED          = LED_BUILTIN;
static float       batch[SAMPLE_RATE_HZ * BATCH_SECONDS];
static int         batchCount   = 0;
static unsigned long lastSample = 0;

void connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.printf("[wisense] connecting to \"%s\"", WIFI_SSID);
  while (WiFi.status() != WL_CONNECTED) {
    digitalWrite(LED, !digitalRead(LED)); // blink while connecting
    delay(250);
    Serial.print(".");
  }
  digitalWrite(LED, HIGH);
  Serial.printf("\n[wisense] connected, ip=%s rssi=%d dBm\n",
                WiFi.localIP().toString().c_str(), WiFi.RSSI());
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  connectWifi();
}

bool uploadBatch() {
  // Build JSON by hand — payload is trivial, no library needed.
  String json = "{\"sensorId\":\"" SENSOR_ID "\",\"sampleRateHz\":";
  json += SAMPLE_RATE_HZ;
  json += ",\"samples\":[";
  for (int i = 0; i < batchCount; i++) {
    if (i) json += ",";
    json += String(batch[i], 1);
  }
  json += "]}";

  HTTPClient http;
  http.begin(String(API_BASE) + "/api/v1/ingest/rssi");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", INGEST_API_KEY);
  http.setTimeout(4000);
  int code = http.POST(json);
  http.end();

  if (code == 200 || code == 201) {
    Serial.printf("[wisense] uploaded %d samples (rssi=%d dBm)\n",
                  batchCount, WiFi.RSSI());
    return true;
  }
  Serial.printf("[wisense] upload failed: HTTP %d\n", code);
  // double-blink = upload error
  for (int i = 0; i < 2; i++) {
    digitalWrite(LED, LOW); delay(80);
    digitalWrite(LED, HIGH); delay(80);
  }
  return false;
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWifi();
    batchCount = 0; // stale batch after a reconnect gap is worthless
    return;
  }

  unsigned long now = millis();
  if (now - lastSample >= (1000UL / SAMPLE_RATE_HZ)) {
    lastSample = now;
    // RSSI of the AP link. Human motion between node and AP modulates this.
    batch[batchCount++] = (float)WiFi.RSSI();
    if (batchCount >= BATCH_SIZE) {
      uploadBatch();
      batchCount = 0;
    }
  }
}
