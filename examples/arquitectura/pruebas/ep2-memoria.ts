import type { ILocalProgressRepository } from './src/application/ports/ILocalProgressRepository';
import type { LevelProgress } from './src/domain/entities/LevelProgress';
export class MemoryProgressRepository implements ILocalProgressRepository {
  private readonly data = new Map<string, LevelProgress>();
  private readonly pending = new Set<string>();
  async initialize() {}
  async findByLevelId(id: string) { return this.data.get(id) ?? null; }
  async findAll() { return [...this.data.values()]; }
  async save(p: LevelProgress) { this.data.set(p.levelId, p); this.pending.add(p.levelId); }
  async findPendingSync() { return [...this.data.values()].filter((p) => this.pending.has(p.levelId)); }
  async markAsSynced(id: string) { this.pending.delete(id); }
}
