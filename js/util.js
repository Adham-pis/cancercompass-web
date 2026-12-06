/* CancerCompass — small shared helpers (no dependencies). */
window.CC = window.CC || {};

CC.util = (() => {
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

  const uid = (prefix) =>
    `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

  /** Count of non-whitespace characters (code points, so Arabic and emoji count correctly). */
  const visibleLength = (text) => [...String(text || '').replace(/\s/g, '')].length;

  /** First ~n characters of a text, cut at a word boundary, whitespace collapsed. */
  function excerpt(text, n = 80) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    const chars = [...clean];
    if (chars.length <= n) return clean;
    let cut = chars.slice(0, n).join('');
    const lastSpace = cut.lastIndexOf(' ');
    if (lastSpace > n * 0.6) cut = cut.slice(0, lastSpace);
    return `${cut.trimEnd()}…`;
  }

  const fmtDate = (iso) =>
    new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const fmtTime = (iso) =>
    new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const fmtDateTime = (iso) => `${fmtDate(iso)} · ${fmtTime(iso)}`;

  function relTime(iso, now = Date.now()) {
    const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
    if (s < 45) return 'just now';
    if (s < 90) return '1 min ago';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return h === 1 ? '1 hr ago' : `${h} hr ago`;
    const d = Math.floor(h / 24);
    if (d === 1) return 'yesterday';
    if (d < 7) return `${d} days ago`;
    return fmtDate(iso);
  }

  function greeting(date = new Date()) {
    const h = date.getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }

  return { esc, uid, visibleLength, excerpt, fmtDate, fmtTime, fmtDateTime, relTime, greeting };
})();
