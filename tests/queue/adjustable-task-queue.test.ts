import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

import { AdjustableTaskQueue } from "../../src/queue/adjustable-task-queue.js";

test("队列会按并发限制执行任务", async () => {
  const queue = new AdjustableTaskQueue({ concurrency: 2 });
  let active = 0;
  let peak = 0;

  const jobs = Array.from({ length: 5 }, (_, index) =>
    queue.enqueue(async () => {
      active += 1;
      peak = Math.max(peak, active);
      await delay(20);
      active -= 1;
      return index;
    }),
  );

  const results = await Promise.all(jobs);

  assert.deepEqual(results, [0, 1, 2, 3, 4]);
  assert.equal(peak, 2);
});

test("运行中可以调整并发并立刻影响排队任务", async () => {
  const queue = new AdjustableTaskQueue({ concurrency: 1 });
  let active = 0;
  let peak = 0;

  const jobs = Array.from({ length: 4 }, (_, index) =>
    queue.enqueue(async () => {
      active += 1;
      peak = Math.max(peak, active);
      await delay(40);
      active -= 1;
      return index;
    }),
  );

  await delay(10);
  queue.setConcurrency(3);
  const results = await Promise.all(jobs);

  assert.deepEqual(results, [0, 1, 2, 3]);
  assert.equal(peak, 3);
});
