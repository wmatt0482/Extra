# Laundry Ping: handoff for a local session

Written 2026-12-08 by a cloud session that had no access to the hardware. Pick up from "Next steps".

## What this is

A gift build: one ESP32-C3 SuperMini with two GY-521 (MPU6050) accelerometers, one stuck to the washer and one to the dryer. When a machine has shaken for a while and then gone quiet, the ESP posts to ntfy.sh, which pushes "Washer's done" or "Dryer's done" to two phones. Background and tuning notes are in `README.md`.

## Current state

- The boards have arrived. The ESP32-C3 SuperMini is plugged into Matt's computer over USB.
- Nothing has been flashed. No sensors are wired yet, as far as the cloud session knows.
- The enclosure has not been printed. The boards have not been measured against the enclosure dimensions.

## What has been verified, and what has not

| Item | Status |
|---|---|
| Cycle logic (`laundry_ping/cycle_detector.h`) | Desktop test passes, 8 scenarios |
| Firmware compiles for ESP32-C3 | Yes, with PlatformIO using `platformio.ini` in this folder |
| Firmware compiles in the Arduino IDE | Not tried |
| Firmware on real hardware (I2C, WiFi, ntfy push) | Never run |
| Vibration thresholds and quiet windows in `config.h` | Guesses; need tuning on the real machines |
| Enclosure meshes | Watertight, parts fit each other in the model |
| Enclosure fit against real boards and magnets | Not checked |
| `enclosure/laundry_ping_enclosure_bambu.3mf` opens in Bambu Studio | Not checked; the format was written by hand |

## Next steps

1. **Fill in `laundry_ping/config.h`.** Ask Matt for the WiFi name and password (2.4 GHz network) and set `NTFY_TOPIC` to a long random string. Do not commit this file once it holds real credentials.
2. **Flash.** With PlatformIO, from this folder:
   ```
   pio run -t upload
   pio device monitor
   ```
   If the upload can't find or sync with the board, hold the BOOT button, tap RESET, release BOOT, and upload again. With the Arduino IDE instead: board "ESP32C3 Dev Module", "USB CDC On Boot" Enabled, open `laundry_ping/laundry_ping.ino`.
3. **Check the bare board.** With no sensors attached, the serial monitor should report both sensors MISSING, print one status line per second, and send a "Laundry Ping is online" push once WiFi connects. Have Matt install the ntfy app and subscribe to the topic to see it. This proves WiFi and ntfy before any soldering.
4. **Wire the sensors** per the table in `README.md`: 3V3, GND, GPIO 6 (SDA), GPIO 7 (SCL), shared by both sensors. On the dryer's sensor only, jumper AD0 to VCC on the sensor board. Power the sensors from 3V3, not 5V. Reboot; both sensors should report found.
5. **Tune on the machines.** Follow "Tuning" in `README.md`: watch the per-second shake level in the serial monitor with each machine running, then set the thresholds and quiet windows in `config.h`.
6. **Enclosure.** Measure the SuperMini and a GY-521 with calipers and compare with the numbers at the top of `enclosure/make_enclosure.py` (22.6 x 18 mm and 21 x 16 mm, 0.5 mm clearance per side). Adjust and regenerate if needed, then print one sensor pod first to check the lid grip. Magnets are 10 x 3 mm discs, six in total.

## Things that may bite

- **Pins:** the firmware uses GPIO 6 and 7 for I2C because GPIO 8 and 9 are the LED and BOOT button on the SuperMini. Confirm against the silkscreen on the actual board.
- **Serial output:** nothing appears on the serial monitor unless USB CDC on boot is enabled. `platformio.ini` sets it; in the Arduino IDE it is a Tools menu option.
- **Washer shaking the dryer:** the machines sit side by side, so the washer's spin may register on the dryer's sensor. The README covers how to check and what to change.
- **Dryer wrinkle-guard tumbles** after a cycle will probably cancel the 45-minute reminder. They should not cause a false "done".
- **ntfy certificate:** the push is encrypted but the server certificate is not verified (`setInsecure()` in the sketch). This was a deliberate choice to avoid pinning a certificate that expires.
- **WiFi range:** the ESP case mounts by magnet against sheet metal, which will cost some range. Check it connects from its mounted spot.

## Layout

```
laundry-ping/
  HANDOFF.md              this file
  README.md               parts, wiring, flashing, tuning, print notes
  platformio.ini          PlatformIO build for the SuperMini
  laundry_ping/           the sketch (Arduino IDE compatible)
    laundry_ping.ino      sensors, WiFi, ntfy
    cycle_detector.h      start / done / reminder state machine
    config.h              WiFi, topic, pins, thresholds, timing, message text
  test/                   desktop test for the state machine
  enclosure/              make_enclosure.py and the generated .3mf plates
```

Run the logic test from this folder:

```
g++ -std=c++17 -Wall -Wextra -o lp_test test/test_cycle_detector.cpp && ./lp_test
```

Regenerate the enclosure (needs `pip install manifold3d trimesh lxml networkx numpy`):

```
python enclosure/make_enclosure.py
```

## Where the code lives

Repository `wmatt0482/Extra`, branch `claude/relaxed-dijkstra-l2e7q9`, folder `laundry-ping/`. This zip is a copy of that folder.
