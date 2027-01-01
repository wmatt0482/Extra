# Laundry Ping

A small box behind the washer and dryer that sends one push notification to both phones when a load finishes. No buzzer.

One ESP32-C3 reads two accelerometers, one stuck to each machine. When a machine has shaken for a while and then gone quiet for a few minutes, it posts to [ntfy](https://ntfy.sh), which delivers the push.

## Parts

| Part | Qty | Notes |
|---|---|---|
| ESP32-C3 SuperMini | 1 | Any ESP32-C3 board works |
| GY-521 (MPU6050) breakout | 2 | One per machine |
| 4-conductor wire | 2 runs | Keep each run under about 1 m |
| Small magnets or VHB tape | 2 | To mount the sensors |
| USB-C cable and wall adapter | 1 | |

## Wiring

Both sensors share the same four wires at the ESP32.

| ESP32-C3 | Washer sensor | Dryer sensor |
|---|---|---|
| 3V3 | VCC | VCC |
| GND | GND | GND |
| GPIO 6 | SDA | SDA |
| GPIO 7 | SCL | SCL |
| 3V3 | | AD0 |

The AD0 jumper on the dryer sensor is what tells the two apart. Leave AD0 unconnected on the washer sensor.

Mount each sensor flat against the side or top panel of its machine, rigidly. A sensor dangling on its wire or on thick foam tape will read almost nothing.

## Flashing

1. Install the Arduino IDE and add the **esp32** board package (Boards Manager, by Espressif).
2. Open `laundry_ping/laundry_ping.ino`.
3. Edit `config.h`: WiFi name and password, and a long random `NTFY_TOPIC`.
4. Tools menu: Board **ESP32C3 Dev Module**, USB CDC On Boot **Enabled** (needed to see serial output on the SuperMini).
5. Upload.

Or with PlatformIO, from this folder: `pio run -t upload && pio device monitor` (settings are in `platformio.ini`).

## Phones

Install the ntfy app on each phone and subscribe to the same topic name you put in `config.h`. A "Laundry Ping is online" push arrives when the board boots and joins WiFi, and it says whether each sensor was found.

## Status page

While it is on your WiFi, the board serves a small page at `http://laundry-ping.local` showing each machine: "Running for 23 min", "Finished 12 min ago, ran 52 min", or "Idle". It refreshes every 15 seconds. Add it to each phone's home screen for one-tap access.

- The address is also printed on the serial monitor and sent as a push at boot, with the board's IP address in case `.local` names don't resolve on a device.
- The page only works on the home network.
- Running time counts from the start of the cycle and straight through pauses. After a machine stops, the page keeps saying "Running" (with "quiet now, may be finishing") until the quiet window confirms the cycle is over.
- `http://laundry-ping.local/status.json` gives the same data plus the live shake level, which is handy while tuning.

## Marking a load as unloaded

The board reads a jolt after the cycle as the door opening. When it misses that, you can tell it yourself, which cancels the pending reminder:

- **On the notification:** the "done" push has a "Mark unloaded" button.
- **On the status page:** a finished machine shows "Done 12 min ago, waiting to be unloaded" with a "Mark unloaded" button.
- **From anything else on the home network:** `POST http://laundry-ping.local/ack?m=washer` (or `m=dryer`). It answers `{"ok":true,"was_waiting":true}`. `status.json` reports `awaiting_unload` per machine.

All three talk to the board directly, so they only work while the phone is on the home WiFi.

## Tuning

Open the serial monitor at 115200. Once a second it prints a shake level for each machine:

```
Washer   3.1 mg idle   Dryer  41.7 mg RUNNING
```

Run a load in each machine and watch the numbers.

- **Threshold** (`WASHER_THRESHOLD_MG`, `DRYER_THRESHOLD_MG`): set it about halfway between the "off" reading and the gentlest part of the cycle.
- **Neighbor shake:** run only the washer through a spin and watch the dryer's number. If it climbs above the dryer threshold, raise the dryer threshold, or move the dryer sensor to the side farthest from the washer.
- **Quiet window** (second number in `WASHER_CYCLE` / `DRYER_CYCLE`): if a "done" push arrives mid-cycle, the machine has a pause longer than the window. Time the longest pause and set the window a minute longer.

## How it decides

- **Start:** about 60 seconds of mostly continuous shaking. Door slams and loading don't count.
- **Done:** 5 minutes of quiet for the washer, 3 for the dryer. The push arrives that long after the machine stops.
- **Reminder:** one more push 45 minutes later if nothing has touched the machine. Opening the door registers as a jolt and cancels it. Set the reminder to 0 in `config.h` to turn it off.
- Runs shorter than 10 minutes are ignored.

## Testing the logic

The cycle logic is plain C++ and has a desktop test:

```
g++ -std=c++17 -Wall -Wextra -o /tmp/lp_test test/test_cycle_detector.cpp && /tmp/lp_test
```

## Printed parts

`enclosure/laundry_ping_enclosure_bambu.3mf` is a Bambu Studio project (it carries no printer or filament settings, so it uses whatever you have selected). `enclosure/laundry_ping_enclosure.3mf` is the same plate as a plain 3MF for any slicer. Each is one plate with six parts: a case for the ESP32 (base and lid) and a pod for each sensor (base and lid, lids marked W and D).

- Print as laid out, no supports. PLA or PETG, 0.2 mm layers. The parts are already oriented: bases open side up, lids flat side down.
- **Sensor pods:** glue two 10 x 3 mm disc magnets into the pockets on the underside so they sit flush and touch the machine. Solder the cable to the sensor, then glue the board to the pod floor with CA or hot glue, header row over the trench. The glue matters: the board has to move with the machine. Skip the magnets and use VHB on the flat bottom if you prefer.
- **ESP case:** two more 10 x 3 mm magnets glue into the underside, same as the pods (six magnets in total). The board rests on four corner ledges with the USB-C port in the wide opening. One sensor cable leaves through each side slot. A zip tie around each cable just inside the wall works as strain relief.
- Lids are a push fit: the lip has 0.2 mm clearance per side and small tapered crush ribs that grip as the lid seats. If a lid is loose, raise `RIB`; if it won't go on, lower `RIB` or shave the ribs with a knife.
- Clearances: 0.5 mm per side around each board, 0.4 mm on the magnet pocket diameter.

The plate is generated by `enclosure/make_enclosure.py`. Board, magnet and clearance dimensions are at the top of that file; change them and re-run if your parts measure differently.
