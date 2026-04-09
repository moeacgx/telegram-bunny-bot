interface QueueOptions {
  concurrency: number;
}

interface QueueTask<T> {
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}

export class AdjustableTaskQueue {
  private concurrency: number;
  private activeCount = 0;
  private readonly pending: QueueTask<any>[] = [];

  public constructor(options: QueueOptions) {
    this.concurrency = normalizeConcurrency(options.concurrency);
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public getPendingCount(): number {
    return this.pending.length;
  }

  public getConcurrency(): number {
    return this.concurrency;
  }

  public setConcurrency(nextConcurrency: number): void {
    this.concurrency = normalizeConcurrency(nextConcurrency);
    this.schedule();
  }

  public enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.pending.push({
        run: task,
        resolve,
        reject
      });
      this.schedule();
    });
  }

  private schedule(): void {
    while (this.activeCount < this.concurrency && this.pending.length > 0) {
      const nextTask = this.pending.shift();
      if (!nextTask) {
        return;
      }

      this.activeCount += 1;
      void nextTask
        .run()
        .then((result) => {
          nextTask.resolve(result);
        })
        .catch((error: unknown) => {
          nextTask.reject(error);
        })
        .finally(() => {
          this.activeCount -= 1;
          this.schedule();
        });
    }
  }
}

function normalizeConcurrency(value: number): number {
  if (!Number.isFinite(value) || value < 1) {
    return 1;
  }

  return Math.floor(value);
}
