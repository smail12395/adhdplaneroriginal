const diagLog = (level, message, data) => {
  try { window.adhd?.diag?.log(level, message, data); } catch {}
};

export function installRendererDiagnostics() {
  window.addEventListener('error', (e) => diagLog('error', e.message + ' (at ' + e.filename + ':' + e.lineno + ':' + e.colno + ')', e.error?.stack));
  window.addEventListener('unhandledrejection', (e) => diagLog('error', 'unhandledrejection: ' + (e.reason?.message || e.reason)));
  window.__diagLog = diagLog;
  diagLog('info', 'preload API available');
}
