/* Inlined into index.html right after the loading screen, so it runs before the app is downloaded */
(function () {
  var shell = document.getElementById('boot-shell');

  /* Same time of day and motion setting as the title screen (see dutyDayPalettes.ts) */
  try {
    var saved = JSON.parse(localStorage.getItem('sepur_game_settings_v1') || '{}');
    var hour = new Date().getHours();
    var theme = saved.defaultDioramaTheme;
    if (!/^(morning|dusk|night)$/.test(theme)) {
      theme = hour >= 5 && hour < 15 ? 'morning' : hour >= 15 && hour < 19 ? 'dusk' : 'night';
    }
    shell.dataset.theme = theme;
    if (saved.reduceMotion) shell.classList.add('is-still');
  } catch (e) {
    shell.dataset.theme = 'dusk';
  }

  /* Handlers are attached here because the Content-Security-Policy blocks inline attributes */
  shell.querySelector('.jl-retry').addEventListener('click', function () {
    location.reload();
  });
  var fonts = document.querySelector('link[data-late-font]');
  if (fonts) {
    if (fonts.sheet) fonts.media = 'all';
    else fonts.addEventListener('load', function () { fonts.media = 'all'; });
  }

  /* A script that cannot be downloaded would otherwise leave the player waiting forever */
  window.addEventListener(
    'error',
    function (e) {
      if (!e.target || e.target.tagName !== 'SCRIPT' || e.target.type !== 'module') return;
      if (!document.getElementById('boot-shell')) return;
      shell.classList.add('is-failed', 'is-still');
      shell.querySelector('.jl-label').textContent =
        'Permainan gagal dimuat. Periksa koneksi, lalu coba lagi.';
    },
    true
  );
})();
