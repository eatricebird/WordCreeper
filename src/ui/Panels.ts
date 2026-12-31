export interface TitleScreen {
  hide(): void;
  show(): void;
}

/** 标题页：Logo + "点击开始"。onStart 里做音频解锁/全屏/唤醒锁（见 main.ts） */
export function createTitleScreen(opts: {
  onStart: () => void | Promise<void>;
}): TitleScreen {
  const root = document.getElementById('ui')!;
  const el = document.createElement('div');
  el.className = 'title-screen';
  el.innerHTML = `
    <h1 class="title-logo">单词岛</h1>
    <p class="title-sub">Minecraft 风格背单词冒险</p>
    <button class="mc-btn title-start" type="button">点击开始</button>
    <p class="title-hint">建议横屏 · 添加到主屏幕后可离线游玩</p>
  `;
  root.appendChild(el);

  const btn = el.querySelector<HTMLButtonElement>('.title-start')!;
  btn.addEventListener('click', () => {
    void opts.onStart();
  });

  return {
    hide: () => {
      el.style.display = 'none';
    },
    show: () => {
      el.style.display = '';
    },
  };
}

/** WebGL 上下文丢失遮罩（Android 低端机常见，见 PLAN.md 风险表） */
export function showContextLostOverlay(): void {
  const root = document.getElementById('ui')!;
  let el = root.querySelector<HTMLDivElement>('.ctx-lost');
  if (!el) {
    el = document.createElement('div');
    el.className = 'ctx-lost';
    el.textContent = '图形服务中断，正在恢复…';
    root.appendChild(el);
  }
  el.style.display = '';
}

export function hideContextLostOverlay(): void {
  const el = document.querySelector<HTMLDivElement>('.ctx-lost');
  if (el) el.style.display = 'none';
}
