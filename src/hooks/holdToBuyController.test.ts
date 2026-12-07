import test from 'node:test';
import assert from 'node:assert/strict';
import { HoldToBuyController, type HoldTimerDriver } from './holdToBuyController';

class FakeClock implements HoldTimerDriver {
  private nowMs = 0;
  private nextId = 1;
  private tasks = new Map<
    number,
    { id: number; runAt: number; intervalMs: number | null; fn: () => void }
  >();

  setTimeout = (fn: () => void, ms: number): ReturnType<typeof setTimeout> => {
    const id = this.nextId++;
    this.tasks.set(id, { id, runAt: this.nowMs + ms, intervalMs: null, fn });
    return id as unknown as ReturnType<typeof setTimeout>;
  };

  clearTimeout = (id: ReturnType<typeof setTimeout>): void => {
    this.tasks.delete(id as unknown as number);
  };

  setInterval = (fn: () => void, ms: number): ReturnType<typeof setInterval> => {
    const id = this.nextId++;
    this.tasks.set(id, { id, runAt: this.nowMs + ms, intervalMs: ms, fn });
    return id as unknown as ReturnType<typeof setInterval>;
  };

  clearInterval = (id: ReturnType<typeof setInterval>): void => {
    this.tasks.delete(id as unknown as number);
  };

  advanceBy(ms: number): void {
    const target = this.nowMs + ms;
    while (true) {
      let earliest:
        | { id: number; runAt: number; intervalMs: number | null; fn: () => void }
        | null = null;
      for (const task of this.tasks.values()) {
        if (task.runAt <= target && (!earliest || task.runAt < earliest.runAt)) {
          earliest = task;
        }
      }
      if (!earliest) break;

      this.nowMs = earliest.runAt;
      if (earliest.intervalMs !== null) {
        earliest.runAt += earliest.intervalMs;
      } else {
        this.tasks.delete(earliest.id);
      }
      earliest.fn();
    }
    this.nowMs = target;
  }

  activeTaskCount(): number {
    return this.tasks.size;
  }
}

test('quick tap performs exactly 1 purchase and cleans up delay timer on release', () => {
  const clock = new FakeClock();
  let purchases = 0;
  const ctrl = new HoldToBuyController({
    timers: clock,
    onAttemptPurchase: () => {
      purchases += 1;
      return true;
    },
  });

  ctrl.start();
  assert.equal(purchases, 1);
  assert.equal(ctrl.getSnapshot().phase, 'priming');

  clock.advanceBy(150);
  ctrl.stop();
  assert.equal(purchases, 1);
  assert.equal(ctrl.getSnapshot().phase, 'idle');
  assert.equal(clock.activeTaskCount(), 0);

  clock.advanceBy(1000);
  assert.equal(purchases, 1);
});

test('holding repeats purchases after 350ms initial delay at 120ms cadence and stops immediately on release', () => {
  const clock = new FakeClock();
  let purchases = 0;
  const ctrl = new HoldToBuyController({
    timers: clock,
    onAttemptPurchase: () => {
      purchases += 1;
      return true;
    },
  });

  ctrl.start();
  assert.equal(purchases, 1);

  clock.advanceBy(349);
  assert.equal(purchases, 1);

  clock.advanceBy(1); // t = 350ms
  assert.equal(purchases, 2);
  assert.equal(ctrl.getSnapshot().phase, 'repeating');

  clock.advanceBy(360); // t = 710ms -> +3 repeats (470, 590, 710)
  assert.equal(purchases, 5);
  assert.equal(ctrl.getSnapshot().purchaseCount, 5);

  ctrl.stop();
  assert.equal(ctrl.getSnapshot().phase, 'idle');
  assert.equal(clock.activeTaskCount(), 0);

  clock.advanceBy(500);
  assert.equal(purchases, 5);
});

test('stops cleanly when player runs out of cash or hits purchase limit', () => {
  const clock = new FakeClock();
  let cash = 35;
  const unitCost = 10;
  let purchases = 0;

  const ctrl = new HoldToBuyController({
    timers: clock,
    onAttemptPurchase: () => {
      if (cash < unitCost) return false;
      cash -= unitCost;
      purchases += 1;
      return true;
    },
  });

  ctrl.start(); // cash 25
  assert.equal(purchases, 1);

  clock.advanceBy(350); // cash 15
  assert.equal(purchases, 2);

  clock.advanceBy(120); // cash 5
  assert.equal(purchases, 3);
  assert.equal(ctrl.getSnapshot().active, true);

  clock.advanceBy(120); // cannot afford -> stops loop and clears timers
  assert.equal(purchases, 3);
  assert.equal(cash, 5);
  assert.equal(ctrl.getSnapshot().phase, 'idle');
  assert.equal(clock.activeTaskCount(), 0);
});

test('duplicate start calls while active do not spawn parallel loops', () => {
  const clock = new FakeClock();
  let purchases = 0;
  const ctrl = new HoldToBuyController({
    timers: clock,
    onAttemptPurchase: () => {
      purchases += 1;
      return true;
    },
  });

  assert.equal(ctrl.start(), true);
  assert.equal(ctrl.start(), false);
  assert.equal(purchases, 1);

  clock.advanceBy(350);
  assert.equal(purchases, 2);
  ctrl.dispose();
  assert.equal(clock.activeTaskCount(), 0);
});

test('initial press while unaffordable does not start hold timers', () => {
  const clock = new FakeClock();
  let attempts = 0;
  const ctrl = new HoldToBuyController({
    timers: clock,
    onAttemptPurchase: () => {
      attempts += 1;
      return false;
    },
  });

  assert.equal(ctrl.start(), false);
  assert.equal(attempts, 1);
  assert.equal(ctrl.getSnapshot().phase, 'idle');
  assert.equal(clock.activeTaskCount(), 0);
});
