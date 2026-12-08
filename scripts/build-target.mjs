#!/usr/bin/env node
/**
 * Cross-platform build launcher for Windows (cmd.exe / PowerShell), macOS, and Linux.
 * Eliminates Unix-only inline `VAR=value command` syntax from package.json so Tauri 2
 * `beforeBuildCommand` works identically on Windows, macOS, and Linux.
 */
import { spawnSync } from 'node:child_process';

const target = process.argv[2] ?? 'desktop';

const TARGET_ENV = {
  desktop: { VITE_TARGET: 'desktop', VITE_BASE_PATH: '/' },
  android: { VITE_TARGET: 'android', VITE_BASE_PATH: '/' },
  'android-godot': { VITE_TARGET: 'android', VITE_BASE_PATH: '/' },
  pwa: { VITE_BASE_PATH: process.env.VITE_BASE_PATH || '/' },
};

const extraEnv = TARGET_ENV[target];
if (!extraEnv) {
  console.error(`Unknown build target "${target}". Expected one of: desktop, android, android-godot, pwa.`);
  process.exit(1);
}

const env = { ...process.env, ...extraEnv };

function runStep(cmd, cwd) {
  const res = spawnSync(cmd, {
    stdio: 'inherit',
    cwd,
    shell: true,
    env,
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

runStep('pnpm exec tsc --noEmit');
runStep('pnpm exec vite build');

if (target === 'android' || target === 'android-godot') {
  runStep('pnpm exec cap sync android');
}

if (target === 'android-godot') {
  const gradle = process.platform === 'win32' ? 'gradlew.bat' : 'sh ./gradlew';
  runStep(`${gradle} :app:assembleDebug -PsepurGodot=true`, 'android');
}
