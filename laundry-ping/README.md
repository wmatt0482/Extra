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

## Phones

Install the ntfy app on each phone and subscribe to the same topic name you put in `config.h`. A "Laundry Ping is online" push arrives when the board boots and joins WiFi, and it says whether each sensor was found.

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
