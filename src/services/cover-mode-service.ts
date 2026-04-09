import type { UserModeRepository } from "../storage/user-mode-repository.js";

interface CoverModeServiceOptions {
  ttlMs: number;
}

export class CoverModeService {
  public constructor(
    private readonly userModeRepository: UserModeRepository,
    private readonly options: CoverModeServiceOptions,
  ) {}

  public activate(userId: number, now: Date): void {
    this.userModeRepository.setMode({
      userId,
      mode: "cover",
      expiresAt: new Date(now.getTime() + this.options.ttlMs).toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    });
  }

  public isActive(userId: number, now: Date): boolean {
    return this.userModeRepository.getActiveMode(userId, now) !== null;
  }

  public consumeIfActive(userId: number, now: Date): boolean {
    const activeMode = this.userModeRepository.getActiveMode(userId, now);
    if (!activeMode) {
      return false;
    }

    this.userModeRepository.clearMode(userId);
    return true;
  }

  public cancel(userId: number): void {
    this.userModeRepository.clearMode(userId);
  }

  public clearExpired(now: Date): void {
    this.userModeRepository.clearExpiredModes(now);
  }
}
