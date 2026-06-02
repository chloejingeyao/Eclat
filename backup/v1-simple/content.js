(function () {
  'use strict';

  // ── Helpers ───────────────────────────────────────────────────────────────
  function localDateStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }
  function nDaysAgo(n) {
    const d = new Date(); d.setDate(d.getDate() - n); return localDateStr(d);
  }
  function fmtDate(str) {
    if (!str) return '';
    const d = new Date(str + 'T12:00:00');
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  function fmtSender(raw) {
    if (!raw) return '';
    const m = raw.match(/^"?([^"<]+)"?\s*</);
    return m ? m[1].trim() : raw.split('@')[0];
  }
  function debounce(fn, ms) {
    let t; return function() { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(null, a), ms); };
  }
  function gmailUrl(threadId) {
    return 'https://mail.google.com/mail/u/0/#all/' + threadId;
  }

  // ── State ─────────────────────────────────────────────────────────────────
  let panelOpen = false;
  let widgetRoot = null;
  let shadow = null;
  let triggerBtn = null;
  let scanning = false;
  let startDate = nDaysAgo(7);
  let endDate   = localDateStr();

  // ── Tab / history state ───────────────────────────────────────────────────
  let activeTab = 'scan';

  function fmtTs(isoStr) {
    const d = new Date(isoStr);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) +
      ' at ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  function fmtHistRange(dateRange) {
    if (!dateRange) return 'All emails';
    const s = fmtDate(dateRange.start);
    const e = fmtDate(dateRange.end);
    if (!s && !e) return 'All emails';
    if (s === e) return s || 'All emails';
    return `${s} \u2192 ${e}`;
  }

  // ── Calendar state ────────────────────────────────────────────────────────
  const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAY_NAMES   = ['Su','Mo','Tu','We','Th','Fr','Sa'];
  let calOpen    = false;
  let calYear    = new Date().getFullYear();
  let calMonth   = new Date().getMonth();
  let calPicking = null;
  let calHovered = null;

  function toISO(y, m, d) {
    return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  function fmtPill(str) {
    if (!str) return '\u2014';
    const d = new Date(str + 'T12:00:00');
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  function updatePill() {
    const pill = shadow && shadow.getElementById('date-pill');
    if (pill) pill.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="flex-shrink:0;color:#9CA3AF">
        <rect x="1" y="2" width="10" height="9" rx="1.5" stroke="currentColor" stroke-width="1.2"/>
        <path d="M1 5h10" stroke="currentColor" stroke-width="1.2"/>
        <path d="M4 1v2M8 1v2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      </svg>
      ${fmtPill(startDate)} \u2192 ${fmtPill(endDate)}`;
  }
  function openCal() {
    calOpen = true;
    calPicking = null;
    const calEl = shadow.getElementById('cal-panel');
    const pill  = shadow.getElementById('date-pill');
    const ctrl  = shadow.querySelector('.controls');
    const box   = shadow.getElementById('date-box');
    renderCalendar();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (calEl) calEl.classList.add('cal-visible');
      if (box)   box.classList.add('box-open');
    }));
    if (pill) pill.classList.add('pill-expanded');
    if (ctrl) ctrl.classList.add('cal-open');
  }
  function closeCal() {
    calOpen = false;
    calPicking = null;
    calHovered = null;
    const calEl = shadow.getElementById('cal-panel');
    const pill  = shadow.getElementById('date-pill');
    const ctrl  = shadow.querySelector('.controls');
    const box   = shadow.getElementById('date-box');
    if (calEl) calEl.classList.remove('cal-visible');
    if (box)   box.classList.remove('box-open');
    if (pill)  pill.classList.remove('pill-expanded');
    if (ctrl)  ctrl.classList.remove('cal-open');
  }
  function renderCalendar() {
    const calEl = shadow && shadow.getElementById('cal-inner-wrap');
    if (!calEl) return;
    const year = calYear, month = calMonth;
    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const effectiveStart = calPicking || startDate;
    const effectiveEnd   = calPicking ? null : endDate;
    const lo = effectiveStart && effectiveEnd ? (effectiveStart < effectiveEnd ? effectiveStart : effectiveEnd) : null;
    const hi = effectiveStart && effectiveEnd ? (effectiveStart < effectiveEnd ? effectiveEnd : effectiveStart) : null;
    const hLo = calPicking && calHovered ? (calPicking < calHovered ? calPicking : calHovered) : null;
    const hHi = calPicking && calHovered ? (calPicking < calHovered ? calHovered : calPicking) : null;

    let dnames = DAY_NAMES.map(n => `<div class="cal-dname">${n}</div>`).join('');
    let empty  = Array(firstDay).fill('<div></div>').join('');
    let days   = '';
    for (let d = 1; d <= totalDays; d++) {
      const iso   = toISO(year, month, d);
      const isSt  = iso === effectiveStart;
      const isEn  = iso === effectiveEnd;
      const inR   = lo && hi && iso > lo && iso < hi;
      const inHov = hLo && hHi && iso > hLo && iso < hHi;
      const inPickingMode = !!calPicking;
      const edgeCls = inPickingMode && isSt ? 'cal-picking-start'
                    : isSt ? 'cal-edge cal-edge-start'
                    : isEn ? 'cal-edge cal-edge-end' : '';
      const cls = ['cal-day', edgeCls, (inR || inHov) ? 'cal-inrange' : ''].filter(Boolean).join(' ');
      days += `<div class="${cls}" data-iso="${iso}"><div class="cal-inner">${d}</div></div>`;
    }

    calEl.innerHTML = `
      <div class="cal-nav">
        <button class="cal-nav-btn" id="cal-prev">&#8249;</button>
        <span class="cal-month-label">${MONTH_NAMES[month]} ${year}</span>
        <button class="cal-nav-btn" id="cal-next">&#8250;</button>
      </div>
      <div class="cal-grid">${dnames}${empty}${days}</div>`;

    shadow.getElementById('cal-prev').addEventListener('click', e => {
      e.stopPropagation();
      calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; }
      renderCalendar();
    });
    shadow.getElementById('cal-next').addEventListener('click', e => {
      e.stopPropagation();
      calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; }
      renderCalendar();
    });
    calEl.querySelectorAll('.cal-day').forEach(el => {
      const iso = el.dataset.iso;
      el.addEventListener('click', e => {
        e.stopPropagation();
        if (!calPicking) {
          calPicking = iso;
          startDate = iso;
          endDate = iso;
          updatePill();
          renderCalendar();
        } else {
          const picked = calPicking;
          calPicking = null;
          startDate = picked < iso ? picked : iso;
          endDate   = picked < iso ? iso : picked;
          updatePill();
          renderCalendar();
        }
      });
      el.addEventListener('mouseenter', () => { calHovered = iso; });
      el.addEventListener('mouseleave', () => { calHovered = null; });
    });
  }

  const CATEGORIES = [
    { key: 'Merchant Promotions',              label: 'Merchant',     chipClass: 'chip-merchant', dot: '#F59E0B' },
    { key: 'Financial Rewards & Perks',        label: 'Rewards',      chipClass: 'chip-rewards',  dot: '#8B5CF6' },
    { key: 'Credit Card Rewards',              label: 'Rewards',      chipClass: 'chip-rewards',  dot: '#8B5CF6' },
    { key: 'Subscription & Status Management', label: 'Subscription', chipClass: 'chip-sub',      dot: '#EF4444' },
    { key: 'Subscription Management',         label: 'Subscription', chipClass: 'chip-sub',      dot: '#EF4444' },
  ];

  // ── Shadow DOM Setup ──────────────────────────────────────────────────────
  function buildWidget() {
    widgetRoot = document.createElement('div');
    widgetRoot.id = 'eclat-widget-root';
    widgetRoot.style.cssText = 'position:fixed;z-index:9999999;top:0;right:0;pointer-events:none;';
    document.body.appendChild(widgetRoot);
    shadow = widgetRoot.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600&display=swap');
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      :host { font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif; }

      #panel {
        pointer-events: all;
        position: fixed; top: 52px; right: 14px;
        width: 384px;
        background: #FAFAF9;
        border: 1px solid rgba(0,0,0,0.09);
        border-radius: 18px;
        box-shadow: 0 16px 48px rgba(0,0,0,0.15), 0 2px 8px rgba(0,0,0,0.06);
        display: none; flex-direction: column;
        max-height: 580px; overflow-y: auto;
        animation: fadeIn 0.2s cubic-bezier(0.16,1,0.3,1);
        scroll-behavior: smooth;
      }
      #panel.open { display: flex; }
      #panel::-webkit-scrollbar { width: 3px; }
      #panel::-webkit-scrollbar-thumb { background: #E5E7EB; border-radius: 4px; }
      @keyframes fadeIn { from { opacity:0; transform:translateY(-10px) scale(0.97); } to { opacity:1; transform:translateY(0) scale(1); } }

      .hdr {
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 16px; border-bottom: 1px solid rgba(0,0,0,0.06);
        flex-shrink: 0; background: #fff; border-radius: 18px 18px 0 0;
      }
      .brand { display: flex; align-items: center; gap: 9px; }
      .brand-icon {
        width: 26px; height: 26px; border-radius: 7px; background: #111827;
        display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .brand-name { font-size: 15px; font-weight: 600; color: #111827; letter-spacing: -0.02em; }
      .close-btn {
        background: none; border: none; cursor: pointer; color: #9CA3AF;
        width: 28px; height: 28px; border-radius: 7px;
        display: flex; align-items: center; justify-content: center;
        transition: color 0.12s, background 0.12s;
      }
      .close-btn:hover { color: #374151; background: #F3F4F6; }

      .controls {
        padding: 12px 14px;
        flex-shrink: 0; background: #fff;
        border-bottom: 1px solid rgba(0,0,0,0.06);
        transition: border-bottom-color 0.2s, padding-bottom 0.2s;
      }
      .controls.cal-open { border-bottom-color: transparent; padding-bottom: 0; }

      /* Unified box that wraps pill + calendar when open */
      .date-box {
        border: 1px solid #E5E7EB; border-radius: 11px;
        overflow: hidden;
        transition: border-color 0.2s, box-shadow 0.2s;
      }
      .date-box.box-open { border-color: #D1D5DB; box-shadow: 0 2px 10px rgba(0,0,0,0.06); }

      .date-pill {
        width: 100%; padding: 9px 12px; border-radius: 0;
        border: none; background: transparent;
        font-size: 12.5px; font-weight: 500; color: #374151;
        cursor: pointer; font-family: inherit; letter-spacing: 0.01em;
        transition: background 0.15s;
        display: flex; align-items: center; justify-content: center; gap: 7px;
      }
      .date-pill:hover:not(.pill-expanded) { background: #F5F4F1; }
      .date-pill.pill-expanded { cursor: default; pointer-events: none; }

      .cal-panel {
        background: #fff; padding: 0 10px;
        overflow: hidden;
        max-height: 0; opacity: 0;
        transition: max-height 0.32s cubic-bezier(0.16,1,0.3,1), opacity 0.22s ease;
        border-top: 0px solid #F0EFEB;
        transition: max-height 0.32s cubic-bezier(0.16,1,0.3,1), opacity 0.22s ease, border-top-width 0.1s;
      }
      .cal-panel.cal-visible {
        max-height: 340px; opacity: 1;
        border-top-width: 1px;
      }
      .cal-nav { display: flex; align-items: center; justify-content: space-between; padding: 10px 0 4px; width: 224px; margin: 0 auto; }
      .cal-nav-btn {
        background: none; border: none; cursor: pointer; color: #6B7280;
        width: 28px; height: 28px; border-radius: 7px; font-size: 18px;
        display: flex; align-items: center; justify-content: center;
        font-family: inherit; transition: background 0.12s, color 0.12s;
      }
      .cal-nav-btn:hover { background: #EBEBEA; color: #111827; }
      .cal-month-label { font-size: 13px; font-weight: 600; color: #111827; letter-spacing: -0.01em; }
      .cal-grid { display: grid; grid-template-columns: repeat(7, 32px); justify-content: center; padding-bottom: 4px; }
      .cal-dname { width: 32px; text-align: center; font-size: 10px; font-weight: 600; color: #9CA3AF; padding: 2px 0 7px; letter-spacing: 0.04em; }
      .cal-day { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
      .cal-day.cal-inrange { background: #F3F2EF; }
      .cal-day.cal-edge    { background: #F3F2EF; }
      .cal-day.cal-edge-start { border-radius: 50% 0 0 50%; }
      .cal-day.cal-edge-end   { border-radius: 0 50% 50% 0; }
      .cal-inner { width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 13px; color: #111827; transition: background 0.1s; }
      .cal-day.cal-edge .cal-inner { background: #111827; color: #fff; font-weight: 600; }
      .cal-day.cal-picking-start .cal-inner { background: #111827; color: #fff; font-weight: 600; }
      .cal-day:not(.cal-edge):not(.cal-picking-start):hover .cal-inner { background: #DDDCDA; }

      /* Cancel / Confirm footer */
      .cal-actions {
        display: flex; gap: 8px; padding: 10px 0 12px;
        border-top: 1px solid #F0EFEB; margin-top: 4px;
      }
      .cal-cancel {
        flex: 1; padding: 7px 0; border-radius: 8px;
        border: 1px solid #E5E7EB; background: transparent;
        font-size: 12.5px; font-weight: 500; color: #6B7280;
        cursor: pointer; font-family: inherit;
        transition: background 0.12s, border-color 0.12s;
      }
      .cal-cancel:hover { background: #EBEBEA; border-color: #D1D5DB; }
      .cal-confirm {
        flex: 1; padding: 7px 0; border-radius: 8px;
        border: none; background: #111827;
        font-size: 12.5px; font-weight: 500; color: #fff;
        cursor: pointer; font-family: inherit;
        transition: background 0.12s;
      }
      .cal-confirm:hover { background: #1F2937; }

      .scan-btn {
        width: 100%; padding: 10px 0; border-radius: 9px; border: none;
        background: #111827; color: #fff; font-size: 13.5px; font-weight: 500;
        cursor: pointer; font-family: inherit; letter-spacing: 0.01em;
        box-shadow: 0 1px 4px rgba(0,0,0,0.2);
        transition: background 0.15s, box-shadow 0.15s;
        display: flex; align-items: center; justify-content: center; gap: 8px;
      }
      .scan-btn:hover:not(:disabled) { background: #1F2937; box-shadow: 0 2px 8px rgba(0,0,0,0.25); }
      .scan-btn:disabled { opacity: 0.5; cursor: not-allowed; box-shadow: none; }

      .spinner {
        width: 13px; height: 13px; border-radius: 50%;
        border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff;
        animation: spin 0.7s linear infinite; flex-shrink: 0;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
      @keyframes shimmer { 0%{background-position:-300px 0} 100%{background-position:300px 0} }
      @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }

      .results { padding: 13px 14px; }
      .scan-footer { padding: 0 14px 18px; }

      .scan-meta { font-size: 11.5px; color: #9CA3AF; margin-bottom: 13px; letter-spacing: 0.01em; }
      .scan-meta b { color: #374151; font-weight: 600; }

      .cat-section { margin-bottom: 16px; }
      .cat-header { display: flex; align-items: center; gap: 6px; margin-bottom: 7px; padding-bottom: 6px; border-bottom: 1px solid #F0F0EE; }
      .cat-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
      .cat-name { font-size: 10px; font-weight: 700; color: #9CA3AF; text-transform: uppercase; letter-spacing: 0.08em; flex: 1; }
      .cat-count { font-size: 10.5px; font-weight: 600; padding: 1px 6px; border-radius: 8px; background: #F3F4F6; color: #6B7280; }

      .email-card {
        padding: 10px 11px 9px; border: 1px solid #EBEBEB; border-radius: 11px;
        margin-bottom: 5px; background: #fff;
        display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
        transition: box-shadow 0.15s, border-color 0.15s, transform 0.15s;
      }
      .email-card:last-child { margin-bottom: 0; }
      .email-card:hover { border-color: #D1D5DB; box-shadow: 0 3px 12px rgba(0,0,0,0.07); transform: translateY(-1px); }
      .email-info { flex: 1; min-width: 0; }

      .email-chip {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 2px 7px 2px 5px; border-radius: 20px; margin-bottom: 5px;
        font-size: 9.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
      }
      .email-chip-dot { width: 4px; height: 4px; border-radius: 50%; flex-shrink: 0; }
      .chip-merchant { background: #FFFBEB; color: #92400E; border: 1px solid #FDE68A; }
      .chip-merchant .email-chip-dot { background: #F59E0B; }
      .chip-rewards  { background: #F5F3FF; color: #5B21B6; border: 1px solid #DDD6FE; }
      .chip-rewards  .email-chip-dot { background: #8B5CF6; }
      .chip-sub      { background: #FEF2F2; color: #991B1B; border: 1px solid #FECACA; }
      .chip-sub      .email-chip-dot { background: #EF4444; }

      .email-perk { font-size: 12.5px; font-weight: 600; color: #111827; margin-bottom: 3px; line-height: 1.35; letter-spacing: -0.015em; }
      .email-meta { font-size: 11px; color: #9CA3AF; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .email-meta b { color: #6B7280; font-weight: 500; }
      .email-due { color: #D97706; font-weight: 500; }
      .open-link { font-size: 12px; color: #C4C9D4; text-decoration: none; flex-shrink: 0; transition: color 0.12s; padding-top: 2px; }
      .open-link:hover { color: #111827; }

      .state-idle { padding: 36px 8px 16px; text-align: center; }
      .state-idle-icon { margin-bottom: 13px; }
      .state-idle-title { font-size: 13.5px; font-weight: 500; color: #374151; margin-bottom: 5px; letter-spacing: -0.01em; }
      .state-idle-sub { font-size: 12px; color: #9CA3AF; line-height: 1.6; }

      .state-error { padding: 12px 13px; border-radius: 9px; background: #FEF2F2; border: 1px solid #FECACA; color: #B91C1C; font-size: 12px; line-height: 1.55; }
      .state-model-warn { padding: 10px 12px; border-radius: 9px; background: #FFFBEB; border: 1px solid #FDE68A; color: #92400E; font-size: 11.5px; line-height: 1.55; margin-top: 8px; }
      .no-signals { text-align: center; padding: 24px 0; color: #9CA3AF; font-size: 13px; }

      .progress-wrap { padding: 32px 4px 20px; }
      .progress-label { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #6B7280; margin-bottom: 10px; }
      .progress-dot { width: 6px; height: 6px; border-radius: 50%; background: #111827; display: inline-block; margin-right: 6px; animation: pulse 1.2s ease-in-out infinite; }
      .progress-track { height: 2px; background: #F0F0EE; border-radius: 2px; overflow: hidden; }
      .progress-fill {
        height: 100%;
        background: linear-gradient(90deg, #111827 0%, #6B7280 50%, #111827 100%);
        background-size: 300px 100%;
        border-radius: 2px; transition: width 0.6s ease;
        animation: shimmer 1.8s linear infinite;
      }

      /* ── Tabs ── */
      .tab-bar {
        display: flex; padding: 0 14px; flex-shrink: 0;
        background: #fff; border-bottom: 1px solid rgba(0,0,0,0.06);
      }
      .tab-btn {
        padding: 10px 12px 9px; border: none; background: none;
        font-size: 13px; font-weight: 500; color: #9CA3AF;
        cursor: pointer; font-family: inherit; letter-spacing: -0.01em;
        border-bottom: 2px solid transparent; margin-bottom: -1px;
        transition: color 0.12s, border-color 0.12s;
      }
      .tab-btn.active { color: #111827; border-bottom-color: #111827; }
      .tab-btn:hover:not(.active) { color: #374151; }

      /* ── History list ── */
      .history-view { padding: 10px 14px 18px; }
      .history-empty { text-align: center; padding: 36px 8px; color: #9CA3AF; font-size: 13px; }
      .hist-item {
        padding: 10px 12px; border: 1px solid #EBEBEB; border-radius: 11px;
        margin-bottom: 6px; background: #fff; cursor: pointer;
        display: flex; align-items: center; gap: 10px;
        transition: border-color 0.12s, box-shadow 0.12s, transform 0.12s;
      }
      .hist-item:last-child { margin-bottom: 0; }
      .hist-item:hover { border-color: #D1D5DB; box-shadow: 0 3px 10px rgba(0,0,0,0.06); transform: translateY(-1px); }
      .hist-item-main { flex: 1; min-width: 0; }
      .hist-dr { font-size: 12.5px; font-weight: 600; color: #111827; margin-bottom: 2px; letter-spacing: -0.01em; }
      .hist-meta { font-size: 11px; color: #9CA3AF; }
      .hist-badge {
        font-size: 10.5px; font-weight: 600; padding: 2px 8px; border-radius: 20px;
        background: #F3F4F6; color: #374151; white-space: nowrap; flex-shrink: 0;
      }
      .hist-chevron { flex-shrink: 0; color: #D1D5DB; }

      /* ── History detail back button ── */
      .hist-back {
        display: flex; align-items: center; gap: 5px; margin-bottom: 12px;
        background: none; border: none; cursor: pointer; padding: 0;
        font-size: 12px; font-weight: 500; color: #6B7280;
        font-family: inherit; transition: color 0.12s;
      }
      .hist-back:hover { color: #111827; }
    `;
    shadow.appendChild(style);

    const panel = document.createElement('div');
    panel.id = 'panel';
    panel.innerHTML = `
      <div class="hdr">
        <div class="brand">
          <div class="brand-icon">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <rect x="1" y="4" width="14" height="10" rx="1.5" stroke="#fff" stroke-width="1.4"/>
              <path d="M1 7h14" stroke="#fff" stroke-width="1.4"/>
              <path d="M11 10.5h1" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>
              <path d="M4 1.5h8" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>
            </svg>
          </div>
          <span class="brand-name">Eclat</span>
        </div>
        <button class="close-btn" id="close-btn">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </button>
      </div>

      <div class="tab-bar">
        <button class="tab-btn active" id="tab-scan">Scan</button>
        <button class="tab-btn" id="tab-history">History</button>
      </div>

      <div id="scan-pane">
        <div class="controls">
          <div class="date-box" id="date-box">
            <button class="date-pill" id="date-pill"></button>
            <div class="cal-panel" id="cal-panel">
              <div id="cal-inner-wrap"></div>
              <div class="cal-actions">
                <button class="cal-cancel" id="cal-cancel">Cancel</button>
                <button class="cal-confirm" id="cal-confirm">Confirm</button>
              </div>
            </div>
          </div>
        </div>

        <div class="results" id="results">
          <div class="state-idle">
            <div class="state-idle-icon">
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                <rect x="4" y="9" width="32" height="24" rx="3" stroke="#E5E7EB" stroke-width="1.5"/>
                <path d="M4 15h32" stroke="#E5E7EB" stroke-width="1.5"/>
                <path d="M28 22.5h3" stroke="#D1D5DB" stroke-width="1.5" stroke-linecap="round"/>
                <path d="M10 4h20" stroke="#E5E7EB" stroke-width="1.5" stroke-linecap="round"/>
                <circle cx="18" cy="26" r="5" stroke="#9CA3AF" stroke-width="1.3"/>
                <path d="M18 24v2.5l1.5 1.5" stroke="#9CA3AF" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </div>
            <div class="state-idle-title">Ready to scan</div>
            <div class="state-idle-sub">Pick a date range and scan your<br>inbox for financial signals</div>
          </div>
        </div>
        <div class="scan-footer">
          <button class="scan-btn" id="scan-btn">Scan inbox</button>
        </div>
      </div>

      <div id="history-pane" style="display:none"></div>
    `;
    shadow.appendChild(panel);

    updatePill();

    shadow.getElementById('date-pill').addEventListener('click', e => {
      e.stopPropagation();
      calOpen ? closeCal() : openCal();
    });

    shadow.getElementById('scan-btn').addEventListener('click', doScan);
    shadow.getElementById('close-btn').addEventListener('click', closePanel);
    shadow.getElementById('cal-cancel').addEventListener('click', e => { e.stopPropagation(); closeCal(); updatePill(); });
    shadow.getElementById('cal-confirm').addEventListener('click', e => { e.stopPropagation(); closeCal(); });
    shadow.getElementById('tab-scan').addEventListener('click', () => switchTab('scan'));
    shadow.getElementById('tab-history').addEventListener('click', () => switchTab('history'));
  }

  // ── Scan ──────────────────────────────────────────────────────────────────
  function setScanBtnLoading(on) {
    scanning = on;
    const btn = shadow.getElementById('scan-btn');
    if (!btn) return;
    btn.disabled = on;
    btn.innerHTML = on
      ? '<div class="spinner"></div> Scanning\u2026'
      : 'Scan inbox';
  }

  function renderProgress(done, total, emailCount, hitCap) {
    const results = shadow && shadow.getElementById('results');
    if (!results || !scanning) return;
    const pct = (total > 0) ? Math.round((done / total) * 100) : 0;
    const isFetched = done === 0 && emailCount > 0;
    const label = isFetched
      ? (hitCap
          ? `Found 100+ emails \u00b7 Scanning first 100\u2026`
          : `Found ${emailCount} email${emailCount !== 1 ? 's' : ''} \u00b7 Starting analysis\u2026`)
      : `Batch ${done} of ${total > 0 ? total : '\u2014'}`;
    results.innerHTML = `
      <div class="progress-wrap">
        <div class="progress-label">
          <span><span class="progress-dot"></span>${label}</span>
          <span style="font-weight:500;font-variant-numeric:tabular-nums">${isFetched ? '' : pct + '%'}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>`;
  }

  function renderResults(data) {
    const results = shadow.getElementById('results');
    const dr = (startDate && endDate) ? fmtDate(startDate) + '\u2013' + fmtDate(endDate) : '';
    results.innerHTML = buildResultsHTML(data, dr);
  }

  // ── History ───────────────────────────────────────────────────────────────
  function switchTab(tab) {
    activeTab = tab;
    const scanPane = shadow.getElementById('scan-pane');
    const histPane = shadow.getElementById('history-pane');
    const tabScan  = shadow.getElementById('tab-scan');
    const tabHist  = shadow.getElementById('tab-history');
    if (tab === 'scan') {
      scanPane.style.display = '';
      histPane.style.display = 'none';
      tabScan.classList.add('active');
      tabHist.classList.remove('active');
    } else {
      scanPane.style.display = 'none';
      histPane.style.display = '';
      tabScan.classList.remove('active');
      tabHist.classList.add('active');
      renderHistoryList();
    }
  }

  function buildResultsHTML(data, dateRangeLabel) {
    const scanResults = data.scan_results || [];
    const classified  = scanResults.filter(e => e.classified);
    const total       = data.total_scanned || scanResults.length;
    const ORDER = ['Merchant Promotions', 'Financial Rewards & Perks', 'Subscription & Status Management'];
    const ALIAS = { 'Credit Card Rewards': 'Financial Rewards & Perks', 'Subscription Management': 'Subscription & Status Management' };
    const groups = {};
    for (const email of classified) {
      const cat = ALIAS[email.emergent_category] || email.emergent_category;
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(email);
    }
    let html = '';
    if (classified.length === 0) {
      html += `<div class="scan-meta">Scanned <b>${total}</b> emails${dateRangeLabel ? ' \u00b7 ' + dateRangeLabel : ''}</div>
               <div class="no-signals">No financial signals found</div>`;
    } else {
      html += `<div class="scan-meta"><b>${classified.length}</b> signal${classified.length !== 1 ? 's' : ''} from <b>${total}</b> emails${dateRangeLabel ? ' \u00b7 ' + dateRangeLabel : ''}</div>`;
      for (const catKey of ORDER) {
        const emails = groups[catKey];
        if (!emails || emails.length === 0) continue;
        const catInfo   = CATEGORIES.find(c => c.key === catKey);
        const label     = catInfo ? catInfo.label.toUpperCase() : catKey.toUpperCase();
        const dot       = catInfo ? catInfo.dot : '#9CA3AF';
        const chipClass = catInfo ? catInfo.chipClass : '';
        const chipLabel = catInfo ? catInfo.label : catKey;
        html += `<div class="cat-section">
          <div class="cat-header">
            <span class="cat-dot" style="background:${dot}"></span>
            <span class="cat-name">${label}</span>
            <span class="cat-count">${emails.length}</span>
          </div>`;
        for (const e of emails) {
          const perk   = e.perk_value || e.financial_signal || '\u2014';
          const sender = fmtSender(e.sender);
          const date   = fmtDate(e.date);
          const due    = e.deadline ? ` \u00b7 <span class="email-due">Due ${fmtDate(e.deadline)}</span>` : '';
          const url    = gmailUrl(e.threadId);
          html += `<div class="email-card">
            <div class="email-info">
              <div class="email-chip ${chipClass}"><span class="email-chip-dot"></span>${chipLabel}</div>
              <div class="email-perk">${perk}</div>
              <div class="email-meta"><b>${sender}</b> \u00b7 ${date}${due}</div>
            </div>
            <a class="open-link" href="${url}" target="_blank" rel="noopener noreferrer">&#8599;</a>
          </div>`;
        }
        html += `</div>`;
      }
    }
    if (data.batch_errors > 0) {
      html += `<div class="state-model-warn">&#9888; The AI model had trouble processing ${data.batch_errors} emails \u2014 results may be incomplete.</div>`;
    }
    return html;
  }

  async function renderHistoryList() {
    const pane = shadow.getElementById('history-pane');
    pane.innerHTML = `<div class="history-view"><div class="scan-meta" style="margin-bottom:0">Loading\u2026</div></div>`;
    try {
      const res = await fetch('http://localhost:3001/api/history');
      if (!res.ok) throw new Error('Failed to load history');
      const history = await res.json();

      if (history.length === 0) {
        pane.innerHTML = `<div class="history-view"><div class="history-empty">No scans yet.<br>Run your first scan to see results here.</div></div>`;
        return;
      }

      let html = '<div class="history-view">';
      for (const entry of history) {
        const dr      = fmtHistRange(entry.date_range);
        const ts      = fmtTs(entry.timestamp);
        const signals = entry.total_flagged ?? 0;
        const total   = entry.total_scanned ?? 0;
        const warn    = entry.batch_errors > 0 ? ' \u26A0' : '';
        html += `<div class="hist-item" data-ts="${entry.timestamp}">
          <div class="hist-item-main">
            <div class="hist-dr">${dr}</div>
            <div class="hist-meta">${total} scanned \u00b7 ${ts}${warn}</div>
          </div>
          <div class="hist-badge">${signals} signal${signals !== 1 ? 's' : ''}</div>
          <svg class="hist-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M4.5 2.5L8.5 6L4.5 9.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>`;
      }
      html += '</div>';
      pane.innerHTML = html;

      pane.querySelectorAll('.hist-item').forEach(el => {
        el.addEventListener('click', () => loadHistoryDetail(el.dataset.ts));
      });
    } catch (e) {
      pane.innerHTML = `<div class="history-view"><div class="state-error">&#9888; ${e.message}</div></div>`;
    }
  }

  async function loadHistoryDetail(timestamp) {
    const pane = shadow.getElementById('history-pane');
    pane.innerHTML = `<div class="history-view"><div class="scan-meta" style="margin-bottom:0">Loading\u2026</div></div>`;
    try {
      const res = await fetch(`http://localhost:3001/api/history/${encodeURIComponent(timestamp)}`);
      if (!res.ok) throw new Error('Scan not found');
      const entry = await res.json();
      const dr = fmtHistRange(entry.date_range);

      let html = `<div class="history-view">
        <button class="hist-back" id="hist-back">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M9 2L4.5 7L9 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          All scans
        </button>`;
      html += buildResultsHTML(entry, dr);
      html += '</div>';
      pane.innerHTML = html;
      pane.querySelector('#hist-back').addEventListener('click', () => renderHistoryList());
    } catch (e) {
      pane.innerHTML = `<div class="history-view">
        <button class="hist-back" id="hist-back">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M9 2L4.5 7L9 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          All scans
        </button>
        <div class="state-error">&#9888; ${e.message}</div>
      </div>`;
      pane.querySelector('#hist-back').addEventListener('click', () => renderHistoryList());
    }
  }

  async function doScan() {
    if (scanning) return;
    setScanBtnLoading(true);
    renderProgress(0, 0, 0);

    try {
      const data = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ action: 'SCAN', startDate, endDate }, result => {
          if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
          if (result && result.error) return reject(new Error(result.error));
          resolve(result);
        });
      });
      renderResults(data);
    } catch (e) {
      shadow.getElementById('results').innerHTML =
        `<div class="state-error">&#9888; Scan failed \u2014 ${e.message}</div>`;
    } finally {
      setScanBtnLoading(false);
    }
  }

  // ── Trigger injection ─────────────────────────────────────────────────────
  function injectTrigger() {
    if (document.getElementById('eclat-trigger')) return;
    const anchor = document.querySelector('[data-tooltip="Settings"], [aria-label*="Settings"], [gh="sm"]');
    if (!anchor) return;

    triggerBtn = document.createElement('div');
    triggerBtn.id = 'eclat-trigger';
    triggerBtn.title = 'Eclat';
    triggerBtn.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;' +
      'width:40px;height:40px;border-radius:50%;cursor:pointer;transition:background 0.1s;';
    triggerBtn.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <rect x="2" y="5.5" width="16" height="11" rx="2" stroke="#444746" stroke-width="1.5"/>
        <path d="M2 8.5h16" stroke="#444746" stroke-width="1.5"/>
        <path d="M13.5 12.5H15" stroke="#444746" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M5.5 2.5h9" stroke="#444746" stroke-width="1.5" stroke-linecap="round"/>
      </svg>`;
    triggerBtn.addEventListener('mouseenter', () => triggerBtn.style.background = '#f1f3f4');
    triggerBtn.addEventListener('mouseleave', () => triggerBtn.style.background = '');
    triggerBtn.addEventListener('click', e => { e.stopPropagation(); togglePanel(); });
    anchor.parentNode.insertBefore(triggerBtn, anchor);
  }

  // ── Panel open/close ──────────────────────────────────────────────────────
  function openPanel() {
    panelOpen = true;
    shadow.getElementById('panel').classList.add('open');
    setTimeout(() => document.addEventListener('click', onClickAway), 50);
  }
  function closePanel() {
    panelOpen = false;
    shadow.getElementById('panel').classList.remove('open');
    document.removeEventListener('click', onClickAway);
  }
  function togglePanel() { panelOpen ? closePanel() : openPanel(); }
  function onClickAway(e) {
    if (!widgetRoot.contains(e.target) && e.target !== triggerBtn && !triggerBtn.contains(e.target))
      closePanel();
  }

  // ── MutationObserver — re-inject if Gmail re-renders ─────────────────────
  const observer = new MutationObserver(debounce(injectTrigger, 600));

  // ── Progress relay from background ───────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === 'SCAN_PROGRESS') {
      renderProgress(msg.done, msg.total, msg.emailCount, msg.hitCap);
    }
  });

  // ── Init ──────────────────────────────────────────────────────────────────
  function init() {
    buildWidget();
    injectTrigger();
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
