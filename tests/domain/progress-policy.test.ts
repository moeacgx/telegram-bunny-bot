import test from "node:test";
import assert from "node:assert/strict";

import { shouldNotifyProgress } from "../../src/domain/progress-policy.js";

test("阶段变化时应立即通知", () => {
  const shouldNotify = shouldNotifyProgress({
    nextStage: "uploading",
    nextProgress: 1,
    previous: {
      stage: "queued",
      progress: 0,
      notifiedAt: 1000
    },
    now: 1001
  });

  assert.equal(shouldNotify, true);
});

test("同阶段下进度变化不足且时间太短时不通知", () => {
  const shouldNotify = shouldNotifyProgress({
    nextStage: "uploading",
    nextProgress: 2,
    previous: {
      stage: "uploading",
      progress: 0,
      notifiedAt: 1000
    },
    now: 2000
  });

  assert.equal(shouldNotify, false);
});

test("同阶段下进度变化达到阈值时通知", () => {
  const shouldNotify = shouldNotifyProgress({
    nextStage: "uploading",
    nextProgress: 5,
    previous: {
      stage: "uploading",
      progress: 0,
      notifiedAt: 1000
    },
    now: 2000
  });

  assert.equal(shouldNotify, true);
});

test("同阶段下超过最小通知时间时通知", () => {
  const shouldNotify = shouldNotifyProgress({
    nextStage: "uploading",
    nextProgress: 1,
    previous: {
      stage: "uploading",
      progress: 0,
      notifiedAt: 1000
    },
    now: 4500
  });

  assert.equal(shouldNotify, true);
});
