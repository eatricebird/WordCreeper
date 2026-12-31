/**
 * 禁用浏览器默认手势：双指缩放 / 下拉刷新 / 双击缩放 / 长按菜单。
 * 缺任何一项都会毁掉触屏手感（见 PLAN.md 5 节）。
 */
export function installGestureBlock(): void {
  const block = (e: Event): void => e.preventDefault();

  document.addEventListener('touchmove', block, { passive: false });
  document.addEventListener('dblclick', block);
  document.addEventListener('contextmenu', block);
  // Safari 专属手势事件（TS DOM 类型没有，走宽松绑定）
  document.addEventListener('gesturestart' as keyof DocumentEventMap, block);
  document.addEventListener('gesturechange' as keyof DocumentEventMap, block);
}

/**
 * Android 系统返回手势/返回键 → 不退出页面，改为派发"暂停请求"事件。
 */
export function installBackButtonGuard(): void {
  history.replaceState({ guard: true }, '');
  window.addEventListener('popstate', () => {
    // 重新压栈，把用户留在页面里
    history.pushState({ guard: true }, '');
    document.dispatchEvent(new CustomEvent('game:pause-request'));
  });
}

/** 触屏检测：只信 maxTouchPoints，不信任 UA（iPad Safari 会伪装成 Mac） */
export function isTouchDevice(): boolean {
  return navigator.maxTouchPoints > 0;
}
