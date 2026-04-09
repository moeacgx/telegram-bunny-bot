export interface ProgressSnapshot {
  stage: string;
  progress: number;
  notifiedAt: number;
}

export interface ProgressPolicyInput {
  nextStage: string;
  nextProgress: number;
  previous: ProgressSnapshot | null;
  now: number;
}

const MIN_PROGRESS_DELTA = 5;
const MIN_NOTIFY_INTERVAL_MS = 3_000;

export function shouldNotifyProgress(input: ProgressPolicyInput): boolean {
  if (!input.previous) {
    return true;
  }

  if (input.previous.stage !== input.nextStage) {
    return true;
  }

  if (Math.abs(input.nextProgress - input.previous.progress) >= MIN_PROGRESS_DELTA) {
    return true;
  }

  return input.now - input.previous.notifiedAt >= MIN_NOTIFY_INTERVAL_MS;
}
