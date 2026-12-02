// Everything you'd want to change lives here.
#pragma once
#include "cycle_detector.h"

// ---- WiFi (2.4 GHz only; the ESP32-C3 has no 5 GHz radio) ----
#define WIFI_SSID     "your-wifi-name"
#define WIFI_PASSWORD "your-wifi-password"

// ---- ntfy ----
// Anyone who knows the topic name can read and post to it, so make it long
// and random. Subscribe both phones to this same topic in the ntfy app.
#define NTFY_HOST  "ntfy.sh"
#define NTFY_TOPIC "laundry-CHANGE-ME-to-something-random"

// Send a "Laundry Ping is online" push at boot. Handy during setup.
#define NOTIFY_ON_BOOT true

// ---- Wiring ----
// GPIO 8 and 9 are the usual I2C defaults on the C3, but on the SuperMini
// they are also the onboard LED and the BOOT button, so we use 6 and 7.
#define PIN_SDA 6
#define PIN_SCL 7

// MPU6050 address is set by its AD0 pin: floating/GND = 0x68, 3.3V = 0x69.
#define WASHER_ADDR 0x68
#define DRYER_ADDR  0x69

// ---- Sensitivity ----
// Shake level is the spread of acceleration over one second, in milli-g.
// A still sensor reads roughly 2-5. Watch the serial monitor while each
// machine runs and set the threshold about halfway between "off" and the
// gentlest part of the cycle.
#define WASHER_THRESHOLD_MG 12.0f
#define DRYER_THRESHOLD_MG  12.0f

// ---- Timing ----
//                                    start  quiet  minRun  reminder  (seconds)
const CycleConfig WASHER_CYCLE = {      60,   300,    600,     2700 };
const CycleConfig DRYER_CYCLE  = {      60,   180,    600,     2700 };
// Set the last number to 0 to turn the single reminder off.

// ---- Messages ----
#define WASHER_DONE_TITLE   "Washer's done"
#define WASHER_REMIND_TITLE "Wet clothes are still in the washer"
#define DRYER_DONE_TITLE    "Dryer's done"
#define DRYER_REMIND_TITLE  "Dryer's still waiting on you"
