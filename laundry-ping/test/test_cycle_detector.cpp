// Desktop test for the cycle logic. Run from laundry-ping/:
//   g++ -std=c++17 -Wall -Wextra -o /tmp/lp_test test/test_cycle_detector.cpp && /tmp/lp_test
#include <cstdio>
#include <cstdlib>
#include <vector>
#include "../laundry_ping/config.h"

static int failures = 0;
#define CHECK(cond)                                                   \
  do {                                                                \
    if (!(cond)) {                                                    \
      printf("  FAIL line %d: %s\n", __LINE__, #cond);                \
      failures++;                                                     \
    }                                                                 \
  } while (0)

struct Trace {
  CycleDetector d;
  std::vector<std::pair<long, CycleEvent>> events;
  long t = 0;
  explicit Trace(const CycleConfig &c) : d(c) {}
  void run(long seconds, bool active) {
    for (long i = 0; i < seconds; i++, t++) {
      CycleEvent e = d.tick(active);
      if (e != CycleEvent::None) events.push_back({t, e});
    }
  }
  // Shaking with dropouts: `on` seconds active, `off` seconds quiet, repeated.
  void runChoppy(long seconds, long on, long off) {
    for (long i = 0; i < seconds; i++, t++) {
      CycleEvent e = d.tick((i % (on + off)) < on);
      if (e != CycleEvent::None) events.push_back({t, e});
    }
  }
  int count(CycleEvent e) const {
    int n = 0;
    for (auto &p : events) n += p.second == e;
    return n;
  }
};

int main() {
  const long MIN = 60;

  printf("washer: soak pauses shorter than the quiet window don't end the cycle\n");
  {
    Trace w(WASHER_CYCLE);
    w.run(5 * MIN, false);
    w.run(8 * MIN, true);    // fill + agitate
    w.run(4 * MIN, false);   // soak
    w.run(10 * MIN, true);   // agitate
    w.run(4 * MIN, false);   // drain / fill
    w.run(12 * MIN, true);   // rinse + spin
    CHECK(w.count(CycleEvent::Started) == 1);
    CHECK(w.count(CycleEvent::Done) == 0);
    w.run(WASHER_CYCLE.quietSeconds - 1, false);
    CHECK(w.count(CycleEvent::Done) == 0);
    w.run(1, false);
    CHECK(w.count(CycleEvent::Done) == 1);
    CHECK(w.d.lastRunSeconds() >= 37 * MIN && w.d.lastRunSeconds() <= 39 * MIN);
    // Nobody unloads: exactly one reminder, then silence.
    w.run(WASHER_CYCLE.reminderSeconds + 3600, false);
    CHECK(w.count(CycleEvent::Reminder) == 1);
    CHECK(w.count(CycleEvent::Done) == 1);
    CHECK(w.events.size() == 3);
  }

  printf("dryer: steady run, door opened afterward cancels the reminder\n");
  {
    Trace d(DRYER_CYCLE);
    d.run(50 * MIN, true);
    d.run(DRYER_CYCLE.quietSeconds, false);
    CHECK(d.count(CycleEvent::Done) == 1);
    d.run(10 * MIN, false);
    d.run(3, true);  // door yanked open
    d.run(2 * 3600, false);
    CHECK(d.count(CycleEvent::Reminder) == 0);
    CHECK(d.events.size() == 2);
  }

  printf("bumps and door slams never start a cycle\n");
  {
    Trace w(WASHER_CYCLE);
    for (int i = 0; i < 200; i++) {
      w.run(4, true);
      w.run(20, false);
    }
    CHECK(w.events.empty());
  }

  printf("choppy shaking (drops under threshold now and then) still starts and holds\n");
  {
    Trace d(DRYER_CYCLE);
    d.runChoppy(40 * MIN, 5, 2);
    CHECK(d.count(CycleEvent::Started) == 1);
    CHECK(d.count(CycleEvent::Done) == 0);
    d.run(DRYER_CYCLE.quietSeconds, false);
    CHECK(d.count(CycleEvent::Done) == 1);
  }

  printf("single-second blips during the quiet tail don't delay 'done'\n");
  {
    Trace w(WASHER_CYCLE);
    w.run(30 * MIN, true);
    long quietStart = w.t;
    for (int i = 0; i < 40; i++) {
      w.run(29, false);
      w.run(1, true);
    }
    CHECK(w.count(CycleEvent::Done) == 1);
    CHECK(w.events.back().first - quietStart < WASHER_CYCLE.quietSeconds + 5);
  }

  printf("a run shorter than minRun is dropped silently\n");
  {
    Trace w(WASHER_CYCLE);
    w.run(4 * MIN, true);
    w.run(2 * 3600, false);
    CHECK(w.count(CycleEvent::Started) == 1);
    CHECK(w.count(CycleEvent::Done) == 0);
    CHECK(w.count(CycleEvent::Reminder) == 0);
  }

  printf("back-to-back loads each get their own notification\n");
  {
    Trace w(WASHER_CYCLE);
    for (int load = 0; load < 3; load++) {
      w.run(35 * MIN, true);
      w.run(WASHER_CYCLE.quietSeconds + 2 * MIN, false);
      w.run(5, true);  // unload + reload
      w.run(MIN, false);
    }
    CHECK(w.count(CycleEvent::Started) == 3);
    CHECK(w.count(CycleEvent::Done) == 3);
    CHECK(w.count(CycleEvent::Reminder) == 0);
  }

  printf("reminder disabled: done fires, nothing after\n");
  {
    CycleConfig c = DRYER_CYCLE;
    c.reminderSeconds = 0;
    Trace d(c);
    d.run(45 * MIN, true);
    d.run(6 * 3600, false);
    CHECK(d.count(CycleEvent::Done) == 1);
    CHECK(d.events.size() == 2);
  }

  printf("dryer wrinkle release (5 min tumble / 5 min rest for 45 min): one 'done', no repeats\n");
  for (int tumbleFirst = 0; tumbleFirst < 2; tumbleFirst++) {
    Trace d(DRYER_CYCLE);
    d.run(50 * MIN, true);                  // drying + cool down
    for (int i = 0; i < 9; i++)             // 9 x 5 min = 45 min
      d.run(5 * MIN, (i % 2 == 0) == (tumbleFirst == 1));
    d.run(3 * 3600, false);
    CHECK(d.count(CycleEvent::Done) == 1);
    CHECK(d.count(CycleEvent::Reminder) <= 1);
    printf("  %s: done at minute %ld, reminders %d\n",
           tumbleFirst ? "tumble first" : "rest first",
           [&] { for (auto &e : d.events) if (e.second == CycleEvent::Done) return e.first / 60; return -1L; }(),
           d.count(CycleEvent::Reminder));
  }

  printf("running time counts from the start of the cycle, through pauses\n");
  {
    Trace w(WASHER_CYCLE);
    CHECK(w.d.runningSeconds() == 0);
    w.run(20 * MIN, true);
    CHECK(w.d.running() && w.d.runningSeconds() == 20 * MIN);
    w.run(3 * MIN, false);  // soak
    CHECK(w.d.runningSeconds() == 23 * MIN && w.d.quietSeconds() == 3 * MIN);
    w.run(10 * MIN, true);
    CHECK(w.d.runningSeconds() == 33 * MIN && w.d.quietSeconds() == 0);
    w.run(WASHER_CYCLE.quietSeconds, false);
    CHECK(!w.d.running() && w.d.runningSeconds() == 0);
  }

  printf("acknowledging a finished load cancels the reminder\n");
  {
    Trace d(DRYER_CYCLE);
    CHECK(!d.d.acknowledge());            // nothing to acknowledge while idle
    d.run(45 * MIN, true);
    CHECK(!d.d.acknowledge());            // nor while running
    CHECK(d.d.running());
    d.run(DRYER_CYCLE.quietSeconds, false);
    CHECK(d.d.awaitingUnload());
    d.run(10 * MIN, false);
    CHECK(d.d.acknowledge());
    CHECK(!d.d.awaitingUnload());
    CHECK(!d.d.acknowledge());            // second tap does nothing
    d.run(3 * 3600, false);
    CHECK(d.count(CycleEvent::Reminder) == 0);
    d.run(45 * MIN, true);                // and the next load works as usual
    d.run(DRYER_CYCLE.quietSeconds, false);
    CHECK(d.count(CycleEvent::Done) == 2);
  }

  printf(failures ? "\n%d check(s) FAILED\n" : "\nall checks passed\n", failures);
  return failures ? EXIT_FAILURE : EXIT_SUCCESS;
}
