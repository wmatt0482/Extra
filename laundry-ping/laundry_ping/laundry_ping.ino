// Laundry Ping: one ESP32-C3, two MPU6050 accelerometers (one stuck to the
// washer, one to the dryer), and a push notification through ntfy when a
// cycle finishes. Settings are in config.h.

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <ESPmDNS.h>
#include <Wire.h>
#include <math.h>
#include "config.h"
#include "cycle_detector.h"

// The status page is served at http://<STATUS_HOSTNAME>.local on your WiFi.
// Define STATUS_HOSTNAME in config.h to change it.
#ifndef STATUS_HOSTNAME
#define STATUS_HOSTNAME "laundry-ping"
#endif

static const uint32_t SAMPLE_INTERVAL_MS = 10;   // 100 Hz
static const uint16_t SAMPLES_PER_WINDOW = 100;  // one-second windows

struct Machine {
  const char *name;
  uint8_t addr;
  float thresholdMg;
  const char *doneTitle;
  const char *remindTitle;
  const char *tag;  // ntfy emoji shortcode
  CycleDetector detector;
  bool sensorOk;
  double sum;
  double sumSq;
  uint16_t samples;
  float level;           // last one-second shake level, mg
  uint32_t doneAtMs;     // millis() when the last cycle finished
  bool hasFinished;
};

static Machine machines[] = {
  {"Washer", WASHER_ADDR, WASHER_THRESHOLD_MG, WASHER_DONE_TITLE,
   WASHER_REMIND_TITLE, "basket", CycleDetector(WASHER_CYCLE), false, 0, 0, 0, 0, 0, false},
  {"Dryer", DRYER_ADDR, DRYER_THRESHOLD_MG, DRYER_DONE_TITLE,
   DRYER_REMIND_TITLE, "shirt", CycleDetector(DRYER_CYCLE), false, 0, 0, 0, 0, 0, false},
};
static const size_t MACHINE_COUNT = sizeof(machines) / sizeof(machines[0]);

// ---- Outgoing notifications -------------------------------------------
// A small queue so a WiFi hiccup at the end of a cycle doesn't lose the push.
struct Push {
  String title;
  String body;
  String tag;
  String ackKey;  // machine to offer a "Mark unloaded" button for, or empty
  uint8_t attempts;
};
static const size_t QUEUE_SIZE = 6;
static const uint8_t MAX_ATTEMPTS = 20;  // ~10 minutes at 30 s spacing
static Push queue[QUEUE_SIZE];
static size_t queueLen = 0;
static uint32_t nextSendMs = 0;

static void enqueue(const String &title, const String &body, const char *tag,
                    const String &ackKey = "") {
  if (queueLen == QUEUE_SIZE) {  // drop the oldest
    for (size_t i = 1; i < QUEUE_SIZE; i++) queue[i - 1] = queue[i];
    queueLen--;
  }
  queue[queueLen++] = {title, body, String(tag), ackKey, 0};
  nextSendMs = millis();
}

static bool sendPush(const Push &p) {
  if (WiFi.status() != WL_CONNECTED) return false;
  WiFiClientSecure client;
  // The connection is encrypted but the server certificate is not checked.
  // That keeps the sketch free of a pinned certificate that would expire;
  // the cost is that someone on your network could impersonate ntfy and
  // learn the topic name. Acceptable for laundry.
  client.setInsecure();
  HTTPClient http;
  http.setTimeout(8000);
  String url = String("https://") + NTFY_HOST + "/" + NTFY_TOPIC;
  if (!http.begin(client, url)) return false;
  http.addHeader("Title", p.title);
  http.addHeader("Tags", p.tag);
  if (p.ackKey.length()) {
    // A button on the notification itself. The phone calls the board
    // directly, so it only works while the phone is on the home WiFi.
    http.addHeader("Actions", "http, Mark unloaded, http://" + WiFi.localIP().toString() +
                                  "/ack?m=" + p.ackKey + ", method=POST, clear=true");
  }
  int code = http.POST(p.body);
  http.end();
  Serial.printf("[push] \"%s\" -> HTTP %d\n", p.title.c_str(), code);
  return code >= 200 && code < 300;
}

static void serviceQueue() {
  if (queueLen == 0 || (int32_t)(millis() - nextSendMs) < 0) return;
  Push &p = queue[0];
  if (sendPush(p) || ++p.attempts >= MAX_ATTEMPTS) {
    for (size_t i = 1; i < queueLen; i++) queue[i - 1] = queue[i];
    queueLen--;
    nextSendMs = millis() + 500;
  } else {
    nextSendMs = millis() + 30000;
  }
}

// ---- MPU6050 ------------------------------------------------------------
static bool writeReg(uint8_t addr, uint8_t reg, uint8_t value) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}

static bool initSensor(uint8_t addr) {
  // Wake from sleep, then set the low-pass filter to ~44 Hz so one-second
  // windows see drum and motor vibration without high-frequency noise.
  return writeReg(addr, 0x6B, 0x00) && writeReg(addr, 0x1A, 0x03) &&
         writeReg(addr, 0x1C, 0x00);  // +/- 2 g
}

// Returns acceleration magnitude in milli-g, or a negative number on failure.
static float readMagnitudeMg(uint8_t addr) {
  Wire.beginTransmission(addr);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return -1;
  if (Wire.requestFrom((int)addr, 6) != 6) return -1;
  int16_t v[3];
  for (int i = 0; i < 3; i++) {
    int hi = Wire.read();
    int lo = Wire.read();
    v[i] = (int16_t)((hi << 8) | lo);
  }
  const float mgPerCount = 1000.0f / 16384.0f;  // +/- 2 g range
  float x = v[0] * mgPerCount, y = v[1] * mgPerCount, z = v[2] * mgPerCount;
  return sqrtf(x * x + y * y + z * z);
}

// ---- Helpers --------------------------------------------------------------
static String minutesText(uint32_t seconds) {
  uint32_t minutes = (seconds + 30) / 60;
  return String(minutes) + " min";
}

static String keyOf(const Machine &m) {
  String k = m.name;
  k.toLowerCase();
  return k;
}

static void handleEvent(Machine &m, CycleEvent ev) {
  switch (ev) {
    case CycleEvent::Started:
      Serial.printf("[%s] cycle started\n", m.name);
      break;
    case CycleEvent::Done:
      Serial.printf("[%s] cycle done\n", m.name);
      m.doneAtMs = millis();
      m.hasFinished = true;
      enqueue(m.doneTitle,
              "Ran for about " + minutesText(m.detector.lastRunSeconds()) + ".",
              m.tag, m.detector.awaitingUnload() ? keyOf(m) : String(""));
      break;
    case CycleEvent::Reminder:
      Serial.printf("[%s] reminder\n", m.name);
      enqueue(m.remindTitle, "This is the only reminder you'll get.", m.tag);
      break;
    case CycleEvent::None:
      break;
  }
}

static void closeWindow() {
  for (size_t i = 0; i < MACHINE_COUNT; i++) {
    Machine &m = machines[i];
    float level = 0;
    // Need most of a window's samples to trust it; otherwise treat as quiet.
    if (m.samples >= SAMPLES_PER_WINDOW / 2) {
      double mean = m.sum / m.samples;
      double var = m.sumSq / m.samples - mean * mean;
      level = var > 0 ? (float)sqrt(var) : 0;
    } else {
      m.sensorOk = initSensor(m.addr);  // unplugged or glitched: try again
    }
    m.sum = m.sumSq = 0;
    m.samples = 0;

    m.level = level;
    bool active = level > m.thresholdMg;
    handleEvent(m, m.detector.tick(active));

    Serial.printf("%s %5.1f mg %s%s   ", m.name, level,
                  m.detector.running() ? "RUNNING" : "idle",
                  m.sensorOk ? "" : " (no sensor)");
  }
  Serial.println();
}

// ---- Status page ---------------------------------------------------------
static WebServer server(80);
static bool serverStarted = false;

static String statusLine(Machine &m) {
  if (!m.sensorOk) return "Sensor not found";
  if (m.detector.running()) {
    String s = "Running for " + minutesText(m.detector.runningSeconds());
    // Still inside the quiet window: it may be a pause, or it may be done.
    if (m.detector.quietSeconds() >= 60) s += " (quiet now, may be finishing)";
    return s;
  }
  if (m.detector.awaitingUnload()) {
    return "Done " + minutesText((millis() - m.doneAtMs) / 1000) + " ago, waiting to be unloaded";
  }
  if (m.hasFinished) {
    return "Last load finished " + minutesText((millis() - m.doneAtMs) / 1000) + " ago";
  }
  return "Idle";
}

static void handleRoot() {
  String h = F(
      "<!doctype html><html><head><meta charset=utf-8>"
      "<meta name=viewport content='width=device-width,initial-scale=1'>"
      "<meta http-equiv=refresh content=15><title>Laundry Ping</title><style>"
      "body{font:18px system-ui,sans-serif;margin:0;padding:24px;background:#f4f5f7;color:#1c1e21}"
      "h1{font-size:20px;margin:0 0 16px}"
      ".c{background:#fff;border-radius:14px;padding:18px 20px;margin:0 0 14px;"
      "border-left:8px solid #c5c9d0}"
      ".on{border-left-color:#2f9e5b}.n{font-size:14px;color:#6b7280;margin:0 0 4px}"
      ".s{font-size:22px;font-weight:600;margin:0}"
      ".w{border-left-color:#d9822b}"
      "button{font:600 17px system-ui,sans-serif;margin:14px 0 0;padding:12px 18px;border:0;"
      "border-radius:10px;background:#2f6fde;color:#fff;width:100%}"
      "@media(prefers-color-scheme:dark){body{background:#15171a;color:#e8eaed}"
      ".c{background:#22252a}.n{color:#9aa0a6}}"
      "</style></head><body><h1>Laundry Ping</h1>");
  for (size_t i = 0; i < MACHINE_COUNT; i++) {
    Machine &m = machines[i];
    bool waiting = m.detector.awaitingUnload();
    h += m.detector.running() ? F("<div class='c on'>")
                              : waiting ? F("<div class='c w'>") : F("<div class=c>");
    h += "<p class=n>" + String(m.name) + "</p><p class=s>" + statusLine(m) + "</p>";
    if (waiting) {
      h += "<form method=post action='/ack?m=" + keyOf(m) +
           "'><button>Mark unloaded</button></form>";
    }
    h += F("</div>");
  }
  h += F("</body></html>");
  server.send(200, "text/html", h);
}

static void handleJson() {
  String j = "{";
  for (size_t i = 0; i < MACHINE_COUNT; i++) {
    Machine &m = machines[i];
    String key = keyOf(m);
    if (i) j += ",";
    j += "\"" + key + "\":{\"running\":" + (m.detector.running() ? "true" : "false") +
         ",\"running_minutes\":" + String((m.detector.runningSeconds() + 30) / 60) +
         ",\"awaiting_unload\":" + (m.detector.awaitingUnload() ? "true" : "false") +
         ",\"level_mg\":" + String(m.level, 1) +
         ",\"sensor_ok\":" + (m.sensorOk ? "true" : "false") + "}";
  }
  j += "}";
  server.send(200, "application/json", j);
}

// POST /ack?m=washer or /ack?m=dryer: the load has been dealt with, so drop
// the pending reminder. Used by the page's button, the button on the "done"
// notification, and anything else on the home network.
static void handleAck() {
  String want = server.arg("m");
  for (size_t i = 0; i < MACHINE_COUNT; i++) {
    Machine &m = machines[i];
    if (keyOf(m) != want) continue;
    bool wasWaiting = m.detector.acknowledge();
    Serial.printf("[%s] acknowledged%s\n", m.name, wasWaiting ? "" : " (nothing was waiting)");
    // Browsers posting the page's form get sent back to the page.
    if (server.header("Accept").indexOf("text/html") >= 0) {
      server.sendHeader("Location", "/");
      server.send(303, "text/plain", "");
    } else {
      server.send(200, "application/json",
                  String("{\"ok\":true,\"was_waiting\":") + (wasWaiting ? "true" : "false") + "}");
    }
    return;
  }
  server.send(400, "application/json", "{\"ok\":false,\"error\":\"m must be washer or dryer\"}");
}

// Starts the page the first time WiFi is up, and announces where it lives.
static void serviceStatusPage() {
  if (!serverStarted) {
    if (WiFi.status() != WL_CONNECTED) return;
    server.on("/", handleRoot);
    server.on("/status.json", handleJson);
    server.on("/ack", HTTP_POST, handleAck);
    static const char *wanted[] = {"Accept"};
    server.collectHeaders(wanted, 1);
    server.begin();
    MDNS.begin(STATUS_HOSTNAME);
    MDNS.addService("http", "tcp", 80);
    serverStarted = true;
    String ip = WiFi.localIP().toString();
    Serial.printf("Status page: http://%s.local  or  http://%s\n", STATUS_HOSTNAME, ip.c_str());
    if (NOTIFY_ON_BOOT) {
      enqueue("Laundry Ping status page",
              String("http://") + STATUS_HOSTNAME + ".local or http://" + ip, "link");
    }
  }
  server.handleClient();
}

// ---- Arduino entry points -----------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println("\nLaundry Ping starting");

  Wire.begin(PIN_SDA, PIN_SCL);
  Wire.setClock(100000);  // slow and steady for long sensor leads
  Wire.setTimeOut(20);
  for (size_t i = 0; i < MACHINE_COUNT; i++) {
    machines[i].sensorOk = initSensor(machines[i].addr);
    Serial.printf("%s sensor at 0x%02X: %s\n", machines[i].name,
                  machines[i].addr, machines[i].sensorOk ? "found" : "MISSING");
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  if (NOTIFY_ON_BOOT) {
    String body;
    for (size_t i = 0; i < MACHINE_COUNT; i++) {
      body += String(machines[i].name) + " sensor " +
              (machines[i].sensorOk ? "found" : "MISSING") + ". ";
    }
    enqueue("Laundry Ping is online", body, "electric_plug");
  }
}

void loop() {
  static uint32_t nextSampleMs = 0;
  static uint16_t windowSamples = 0;
  static uint32_t lastWifiKickMs = 0;

  uint32_t now = millis();
  if ((int32_t)(now - nextSampleMs) >= 0) {
    nextSampleMs += SAMPLE_INTERVAL_MS;
    // If something blocked for a while (an HTTPS request), don't try to
    // catch up on the samples that were missed.
    if ((int32_t)(now - nextSampleMs) > 200) nextSampleMs = now + SAMPLE_INTERVAL_MS;

    for (size_t i = 0; i < MACHINE_COUNT; i++) {
      Machine &m = machines[i];
      float mg = readMagnitudeMg(m.addr);
      if (mg >= 0) {
        m.sum += mg;
        m.sumSq += (double)mg * mg;
        m.samples++;
      }
    }
    if (++windowSamples >= SAMPLES_PER_WINDOW) {
      windowSamples = 0;
      closeWindow();
    }
  }

  // Belt and braces on top of auto-reconnect.
  if (WiFi.status() != WL_CONNECTED && now - lastWifiKickMs > 30000) {
    lastWifiKickMs = now;
    WiFi.reconnect();
  }

  serviceQueue();
  serviceStatusPage();
}
