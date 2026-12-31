/**
 * 官方音效播放（PLAN.md 5.2）。
 * - 格式探测：Android/Chrome 用 .ogg（官方原文件），Safari 回退 .m4a
 * - 音频上下文必须在用户手势后创建/恢复（main.ts 的"点击开始"）
 * - 解码失败 → 静音降级，绝不阻塞游戏
 */
export interface SoundEntry {
  volume: number;
  pitch: number;
  ogg: string[];
  m4a: string[];
}

type Manifest = Record<string, SoundEntry>;

export class Sfx {
  private readonly buffers = new Map<string, AudioBuffer[]>();
  private readonly entries = new Map<string, SoundEntry>();
  enabled = true;

  private constructor(private readonly ctx: AudioContext) {}

  static async create(ctx: AudioContext, base = '/assets/mc/sounds/'): Promise<Sfx> {
    const sfx = new Sfx(ctx);
    try {
      const res = await fetch(`${base}../sounds.json`);
      if (!res.ok) {
        sfx.enabled = false;
        return sfx;
      }
      const manifest = (await res.json()) as Manifest;
      const canOgg =
        typeof Audio !== 'undefined' &&
        new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
      const ext = canOgg ? 'ogg' : 'm4a';

      const jobs: Promise<void>[] = [];
      for (const [event, entry] of Object.entries(manifest)) {
        const files = entry[ext];
        if (!files || files.length === 0) continue;
        sfx.entries.set(event, entry);
        jobs.push(
          (async () => {
            const bufs: AudioBuffer[] = [];
            for (const f of files) {
              try {
                const ab = await (await fetch(`${base}${f}`)).arrayBuffer();
                bufs.push(await ctx.decodeAudioData(ab));
              } catch {
                /* 单个文件解码失败跳过 */
              }
            }
            if (bufs.length > 0) sfx.buffers.set(event, bufs);
          })(),
        );
      }
      await Promise.allSettled(jobs);
      if (sfx.buffers.size === 0) sfx.enabled = false;
    } catch {
      sfx.enabled = false;
    }
    return sfx;
  }

  /** 播放音效事件（MC 风格随机音高 ±6%）；未解码/静音时静默忽略 */
  play(event: string, opts?: { volume?: number; pitch?: number }): void {
    if (!this.enabled) return;
    const bufs = this.buffers.get(event);
    if (!bufs || bufs.length === 0) return;
    const entry = this.entries.get(event);
    const buf = bufs[Math.floor(Math.random() * bufs.length)];
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = opts?.pitch ?? (entry?.pitch ?? 1) * (0.94 + Math.random() * 0.12);
      const gain = this.ctx.createGain();
      gain.gain.value = opts?.volume ?? (entry?.volume ?? 1) * 0.5;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch {
      /* 忽略 */
    }
  }

  /** 按方块音效组播放：组 = stone/grass/gravel/sand/wood/glass… */
  playGroup(kind: 'hit' | 'break' | 'place' | 'step', group: string): void {
    if (!group || group === 'water') return;
    this.play(`block.${group}.${kind}`);
  }
}
