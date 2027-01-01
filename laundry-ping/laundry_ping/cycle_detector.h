// Cycle detector for one machine. Plain C++ with no Arduino dependencies,
// so the same file runs on the ESP32 and in the desktop test (../test).
//
// Feed it one "was the machine shaking this second?" sample per second.
// It answers with an event when a cycle starts, finishes, or has sat
// unloaded long enough to earn a single reminder.
#pragma once
#include <stdint.h>

struct CycleConfig {
  // Seconds of mostly-continuous shaking before we call it a real cycle.
  // Filters out door slams, loading, and someone leaning on the machine.
  uint16_t startSeconds;
  // Seconds of continuous quiet before we call the cycle finished.
  // Must be longer than the machine's longest mid-cycle pause (fill/soak).
  uint16_t quietSeconds;
  // Cycles shorter than this are dropped without a notification.
  uint16_t minRunSeconds;
  // Seconds after "done" before the one reminder. 0 turns the reminder off.
  uint16_t reminderSeconds;
};

enum class CycleEvent : uint8_t { None, Started, Done, Reminder };

class CycleDetector {
 public:
  explicit CycleDetector(const CycleConfig &cfg) : cfg_(cfg) {}

  // Call exactly once per second.
  CycleEvent tick(bool active) {
    streak_ = active ? (uint16_t)(streak_ + 1) : 0;
    if (streak_ > 1000) streak_ = 1000;

    switch (state_) {
      case State::Idle:
        // Leaky counter: brief gaps in the shaking don't reset progress,
        // but isolated bumps drain away before they add up to a start.
        if (active) {
          if (score_ < cfg_.startSeconds) score_++;
        } else if (score_ > 0) {
          score_--;
        }
        if (score_ >= cfg_.startSeconds) {
          state_ = State::Running;
          runSeconds_ = cfg_.startSeconds;
          quiet_ = 0;
          score_ = 0;
          return CycleEvent::Started;
        }
        return CycleEvent::None;

      case State::Running:
        runSeconds_++;
        // Three shaking seconds in a row count as "still going". A single
        // blip (a bump, the neighbor machine thumping) doesn't restart the
        // quiet timer.
        if (streak_ >= kStillRunningStreak) {
          quiet_ = 0;
        } else {
          quiet_++;
        }
        if (quiet_ >= cfg_.quietSeconds) {
          lastRunSeconds_ = runSeconds_ - quiet_;
          bool realCycle = lastRunSeconds_ >= cfg_.minRunSeconds;
          if (realCycle && cfg_.reminderSeconds > 0) {
            state_ = State::AwaitUnload;
            waited_ = 0;
          } else {
            state_ = State::Idle;
          }
          return realCycle ? CycleEvent::Done : CycleEvent::None;
        }
        return CycleEvent::None;

      case State::AwaitUnload:
        waited_++;
        // Any jolt after the cycle ends is read as the door opening, which
        // cancels the reminder. If we guess wrong we stay silent, which is
        // the right way to be wrong for a device meant to not nag.
        if (streak_ >= kUnloadStreak) {
          state_ = State::Idle;
          score_ = streak_;
          return CycleEvent::None;
        }
        if (waited_ >= cfg_.reminderSeconds) {
          state_ = State::Idle;
          return CycleEvent::Reminder;
        }
        return CycleEvent::None;
    }
    return CycleEvent::None;
  }

  bool running() const { return state_ == State::Running; }
  // True from "done" until the door is opened, the load is acknowledged,
  // or the reminder has been sent.
  bool awaitingUnload() const { return state_ == State::AwaitUnload; }
  // Someone says the load has been dealt with: cancel the pending reminder.
  // Returns false if there was nothing waiting.
  bool acknowledge() {
    if (state_ != State::AwaitUnload) return false;
    state_ = State::Idle;
    score_ = 0;
    return true;
  }
  // Seconds since the current cycle began (0 when not running). Counts
  // straight through mid-cycle pauses.
  uint32_t runningSeconds() const { return running() ? runSeconds_ : 0; }
  // Seconds the machine has been still within the current cycle.
  uint16_t quietSeconds() const { return running() ? quiet_ : 0; }
  // Length of the cycle that most recently finished, excluding the quiet tail.
  uint32_t lastRunSeconds() const { return lastRunSeconds_; }

 private:
  enum class State : uint8_t { Idle, Running, AwaitUnload };
  static const uint16_t kStillRunningStreak = 3;
  static const uint16_t kUnloadStreak = 2;

  CycleConfig cfg_;
  State state_ = State::Idle;
  uint16_t streak_ = 0;
  uint16_t score_ = 0;
  uint16_t quiet_ = 0;
  uint16_t waited_ = 0;
  uint32_t runSeconds_ = 0;
  uint32_t lastRunSeconds_ = 0;
};
