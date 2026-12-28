/** Removes the static loading screen that index.html shows before the app has started */
export function dismissBootShell(): void {
  if (typeof document === 'undefined') return;
  const shell = document.getElementById('boot-shell');
  if (!shell || shell.classList.contains('is-leaving')) return;
  shell.classList.add('is-leaving');
  window.setTimeout(() => shell.remove(), 360);
}
