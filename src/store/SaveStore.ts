/**
 * 存档（PLAN.md 第 6 节，提前到单词系统之前实现）。Dexie/IndexedDB，单存档槽 'main'。
 * 所有方法错误只 console.warn 不抛——存档失败绝不能打断游戏循环
 * （iPad 7 天清库 / 隐私模式 / 配额超限都表现为"没有存档"）。
 * 扩展路径：背包/收集物 → player 加字段升 version:2；单词进度/设置/自定义词库 → version(2) 加表。
 */
import Dexie, { type EntityTable } from 'dexie';
import type { SavedWorld } from './Rle';

/** 存档数据（version 供将来按版本分派迁移） */
export interface SaveData {
  version: 1;
  /** 世界种子（恢复靠 RLE 快照，种子仅元数据/debug 展示） */
  seed: number;
  /** Date.now() */
  savedAt: number;
  world: SavedWorld;
  /** 玩家恢复数据（速度不存，载入归零） */
  player: { x: number; y: number; z: number; yaw: number; pitch: number; hotbar: number };
}

interface SaveRecord extends SaveData {
  /** 主键，恒为 'main' */
  id: string;
}

class GameDB extends Dexie {
  saves!: EntityTable<SaveRecord, 'id'>;

  constructor() {
    super('mc-word-island');
    this.version(1).stores({ saves: 'id' });
  }
}

export class SaveStore {
  private readonly db = new GameDB();

  /** 读存档；没有 / 损坏 / IndexedDB 不可用 → undefined */
  async load(): Promise<SaveData | undefined> {
    try {
      const rec = await this.db.saves.get('main');
      if (!rec) return undefined;
      return {
        version: rec.version,
        seed: rec.seed,
        savedAt: rec.savedAt,
        world: rec.world,
        player: rec.player,
      };
    } catch (err) {
      console.warn('[save] 读取存档失败', err);
      return undefined;
    }
  }

  /** 写存档（覆盖单槽） */
  async save(data: SaveData): Promise<void> {
    try {
      await this.db.saves.put({ ...data, id: 'main' });
    } catch (err) {
      console.warn('[save] 写入存档失败', err);
    }
  }

  /** 删存档（新游戏用） */
  async clear(): Promise<void> {
    try {
      await this.db.saves.delete('main');
    } catch (err) {
      console.warn('[save] 清除存档失败', err);
    }
  }
}
