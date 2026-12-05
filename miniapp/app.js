@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Rajdhani:wght@500;600;700&display=swap');

:root {
    --bg-base: #050810;
    --bg-surface: #0d1425;
    --bg-glass: rgba(13, 20, 37, 0.7);
    --border-light: rgba(255, 255, 255, 0.08);
    --border-focus: rgba(59, 130, 246, 0.5);
    
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --text-dark: #64748b;
    
    --primary: #3b82f6;
    --primary-glow: rgba(59, 130, 246, 0.4);
    --success: #10b981;
    --danger: #ef4444;
    --warning: #f59e0b;
    --cyan: #06b6d4;
    
    --radius-lg: 20px;
    --radius-md: 14px;
    --radius-sm: 10px;
}

* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; font-family: 'Inter', sans-serif; }
body {
    margin: 0; padding: 0;
    background-color: var(--bg-base); color: var(--text-main);
    padding-bottom: 90px; min-height: 100vh;
    overflow-x: hidden;
}

/* ==== BACKGROUND EFFECTS ==== */
.bg-glow {
    position: fixed; border-radius: 50%; filter: blur(100px); z-index: -1; opacity: 0.4; pointer-events: none;
}
.bg-glow-1 { top: -10%; right: -20%; width: 300px; height: 300px; background: var(--primary); }
.bg-glow-2 { bottom: -10%; left: -20%; width: 250px; height: 250px; background: var(--cyan); opacity: 0.2; }

.hidden { display: none !important; }
.muted { color: var(--text-muted); font-size: 13px; }
.material-symbols-rounded { font-variation-settings: 'FILL' 1, 'wght' 400, 'GRAD' 0, 'opsz' 24; font-size: 24px; }

/* ==== HEADER ==== */
.app-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 24px 20px 16px; position: relative; z-index: 10;
}
.header-left { display: flex; align-items: center; gap: 14px; }
.logo-box {
    width: 42px; height: 42px; border-radius: 12px;
    background: linear-gradient(135deg, var(--primary), var(--cyan));
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 0 15px var(--primary-glow);
}
.logo-box span { color: white; font-size: 26px; }
.header-title h1 { margin: 0; font-family: 'Rajdhani', sans-serif; font-size: 22px; font-weight: 700; letter-spacing: 1px; }
.header-title p { margin: 0; font-size: 10px; font-weight: 600; color: var(--cyan); letter-spacing: 2px; }

.icon-btn {
    background: var(--bg-glass); border: 1px solid var(--border-light);
    border-radius: 12px; width: 42px; height: 42px;
    color: var(--text-main); display: flex; align-items: center; justify-content: center;
    cursor: pointer; backdrop-filter: blur(10px); transition: 0.2s;
}
.icon-btn:active { transform: scale(0.9); }

/* ==== MAIN CONTENT ==== */
.app-content { padding: 0 20px; max-width: 600px; margin: 0 auto; position: relative; z-index: 10; }
.tab-panel { display: none; animation: fadeIn 0.3s ease; }
.tab-panel.active { display: block; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }

/* ==== OVERVIEW CARD ==== */
.overview-card {
    background: var(--bg-glass); border: 1px solid var(--border-light);
    border-radius: var(--radius-lg); padding: 20px; margin-bottom: 24px;
    backdrop-filter: blur(12px); position: relative; overflow: hidden;
}
.overview-card::before {
    content: ''; position: absolute; top: 0; left: 0; width: 4px; height: 100%;
    background: var(--primary); border-radius: 4px 0 0 4px;
}
.ov-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.ov-label { font-size: 11px; font-weight: 700; color: var(--text-muted); letter-spacing: 1px; }
.ov-dot { width: 8px; height: 8px; border-radius: 50%; }
.ov-dot.online { background: var(--success); box-shadow: 0 0 8px var(--success); }
.ov-title { font-size: 18px; font-weight: 600; margin-bottom: 16px; }
.ov-stats { display: flex; align-items: center; background: rgba(0,0,0,0.2); border-radius: var(--radius-md); padding: 12px; }
.ov-stat { flex: 1; display: flex; flex-direction: column; align-items: center; }
.os-val { font-family: 'Rajdhani', sans-serif; font-size: 24px; font-weight: 700; line-height: 1; margin-bottom: 4px; }
.os-label { font-size: 10px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; }
.ov-divider { width: 1px; height: 30px; background: var(--border-light); }
.text-green { color: var(--success); }
.text-red { color: var(--danger); }
.text-primary { color: var(--primary); }
.text-warning { color: var(--warning); }

/* ==== SECTION HEADER ==== */
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.section-header h2 { margin: 0; font-size: 16px; font-weight: 600; }
.last-update { font-size: 11px; color: var(--text-muted); font-weight: 500; }

/* ==== DEVICE CARDS ==== */
.device-grid { display: flex; flex-direction: column; gap: 12px; margin-bottom: 24px; }
.device-card {
    background: var(--bg-surface); border: 1px solid var(--border-light);
    border-radius: var(--radius-lg); padding: 16px;
    display: flex; align-items: center; gap: 16px;
    transition: 0.2s; cursor: pointer;
}
.device-card:active { transform: scale(0.98); border-color: var(--primary); background: rgba(13, 20, 37, 0.9); }
.device-avatar {
    width: 50px; height: 50px; border-radius: 14px;
    background: linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(6, 182, 212, 0.2));
    border: 1px solid var(--border-light); color: var(--cyan);
    font-size: 22px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.device-info { flex: 1; min-width: 0; }
.device-info h3 { margin: 0 0 4px; font-size: 15px; font-weight: 600; }
.device-meta { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-muted); }
.status-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.status-dot.online { background: var(--success); box-shadow: 0 0 6px var(--success); }
.status-dot.offline { background: var(--danger); }
.card-actions { display: flex; gap: 8px; }
.btn-icon {
    width: 38px; height: 38px; border-radius: 10px; border: none;
    display: flex; align-items: center; justify-content: center; cursor: pointer; transition: 0.2s;
}
.btn-icon.primary { background: var(--primary); color: white; box-shadow: 0 4px 10px var(--primary-glow); }
.btn-icon.danger { background: rgba(239, 68, 68, 0.1); color: var(--danger); border: 1px solid rgba(239, 68, 68, 0.2); }

/* ==== PAIRING BUTTON ==== */
.btn-pair {
    width: 100%; padding: 16px; border-radius: var(--radius-md);
    background: transparent; border: 1px dashed var(--text-muted);
    color: var(--text-muted); font-size: 14px; font-weight: 600;
    display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; transition: 0.2s;
}
.btn-pair:active { background: rgba(255,255,255,0.05); color: var(--text-main); border-color: var(--text-main); }

/* ==== BOTTOM NAV ==== */
.bottom-nav {
    position: fixed; bottom: 0; left: 0; right: 0;
    background: rgba(5, 8, 16, 0.85); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
    border-top: 1px solid var(--border-light); z-index: 50;
    padding-bottom: env(safe-area-inset-bottom, 0px);
}
.nav-container { display: flex; justify-content: space-around; padding: 10px 0; max-width: 600px; margin: 0 auto; }
.nav-item {
    background: none; border: none; color: var(--text-muted);
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    font-size: 10px; font-weight: 600; cursor: pointer; transition: 0.3s; width: 100px;
}
.nav-item.active { color: var(--primary); }
.nav-item .material-symbols-rounded { font-size: 26px; margin-bottom: 2px; }

/* ==== ACTIVITY LOGS ==== */
.activity-list { display: flex; flex-direction: column; gap: 12px; }
.activity-item {
    background: var(--bg-surface); border: 1px solid var(--border-light);
    border-radius: var(--radius-md); padding: 16px; display: flex; gap: 14px; align-items: flex-start;
    animation: slideIn 0.3s ease;
}
@keyframes slideIn { from { opacity: 0; transform: translateX(-10px); } to { opacity: 1; transform: none; } }
.act-icon { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.act-icon.success { background: rgba(16, 185, 129, 0.1); color: var(--success); }
.act-icon.primary { background: rgba(59, 130, 246, 0.1); color: var(--primary); }
.act-icon.warning { background: rgba(245, 158, 11, 0.1); color: var(--warning); }
.act-icon.danger { background: rgba(239, 68, 68, 0.1); color: var(--danger); }
.act-info { flex: 1; }
.act-info h4 { margin: 0 0 4px; font-size: 14px; font-weight: 600; }
.act-info p { margin: 0; font-size: 12px; color: var(--text-muted); line-height: 1.4; word-break: break-all; }
.act-time { font-size: 11px; color: var(--text-dark); font-weight: 500; }
.empty-state { text-align: center; padding: 40px 0; color: var(--text-muted); }
.empty-state span { font-size: 48px; opacity: 0.3; margin-bottom: 10px; display: block; }

/* ========================================================= */
/* ==== BOTTOM SHEET & DETAILS ==== */
/* ========================================================= */
.sheet-backdrop {
    position: fixed; inset: 0; z-index: 300;
    background: rgba(0,0,0,0.8); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px);
    display: flex; align-items: flex-end; animation: fadeIn 0.2s;
}
.sheet-content {
    width: 100%; background: var(--bg-surface);
    border-radius: 28px 28px 0 0; padding: 10px 20px calc(24px + env(safe-area-inset-bottom, 0px));
    animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    border-top: 1px solid var(--border-light);
    max-height: 92vh; overflow-y: auto;
}
@keyframes slideUp { from { transform: translateY(100%); } to { transform: none; } }
.drag-handle { width: 40px; height: 4px; background: rgba(255,255,255,0.15); border-radius: 2px; margin: 0 auto 20px; }
.detail-header { display: flex; align-items: center; gap: 16px; margin-bottom: 24px; position: relative; }
.detail-title h2 { margin: 0 0 6px; font-size: 22px; font-family: 'Rajdhani', sans-serif; letter-spacing: 0.5px; }
.badge-status { background: rgba(16, 185, 129, 0.15); color: var(--success); font-size: 10px; font-weight: 700; padding: 4px 10px; border-radius: 20px; display: inline-flex; align-items: center; gap: 6px; }
.badge-status .dot { width: 6px; height: 6px; background: var(--success); border-radius: 50%; box-shadow: 0 0 6px var(--success); }
.close-sheet { position: absolute; right: 0; top: 0; }
.close-terminal { position: absolute; right: 0; top: 0; }

/* ==== TELEMETRY WIDGETS ==== */
.telemetry-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
.telemetry-box {
    background: rgba(0,0,0,0.2); border: 1px solid var(--border-light);
    border-radius: var(--radius-md); padding: 14px;
    display: flex; flex-direction: column; gap: 10px;
}
.tb-header { display: flex; align-items: center; gap: 6px; }
.t-icon { font-size: 18px; }
.tb-title { font-size: 10px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; }
.tb-value { font-family: 'Rajdhani', sans-serif; font-size: 20px; font-weight: 700; }

/* ==== QUICK APPS ==== */
.section-subtitle { font-size: 12px; font-weight: 700; color: var(--text-dark); text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px; }
.quick-apps-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
.qa-btn {
    background: rgba(255,255,255,0.02); border: 1px solid var(--border-light);
    border-radius: var(--radius-md); padding: 12px 6px;
    display: flex; flex-direction: column; align-items: center; gap: 8px;
    cursor: pointer; transition: 0.2s;
}
.qa-btn:active { transform: scale(0.95); background: rgba(255,255,255,0.05); }
.qa-icon { width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
.qa-icon span { font-size: 20px; color: white; }
.bg-wa { background: #25D366; }
.bg-tg { background: #0088cc; }
.bg-yt { background: #FF0000; }
.bg-sys { background: #64748b; }
.qa-btn span { font-size: 10px; font-weight: 600; color: var(--text-main); }

/* ==== SYSTEM CONTROLS ==== */
.sys-controls { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
.sys-btn {
    background: rgba(255,255,255,0.02); border: 1px solid var(--border-light);
    border-radius: var(--radius-md); padding: 12px 6px;
    display: flex; flex-direction: column; align-items: center; gap: 6px;
    color: var(--text-main); cursor: pointer; transition: 0.2s;
}
.sys-btn:active { transform: scale(0.9); background: var(--primary); border-color: var(--primary); }
.sys-btn span:first-child { font-size: 22px; }
.sys-btn span:last-child { font-size: 10px; font-weight: 600; color: var(--text-muted); }
.sys-btn:active span:last-child { color: white; }

/* ==== ACTION GRID ==== */
.action-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.action-btn {
    padding: 16px; border-radius: var(--radius-md); border: 1px solid transparent;
    font-size: 14px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px;
    cursor: pointer; transition: 0.2s;
}
.action-btn:active { transform: scale(0.96); }
.action-btn.primary { background: var(--primary); color: white; box-shadow: 0 4px 15px var(--primary-glow); }
.action-btn.secondary { background: rgba(255,255,255,0.05); color: var(--text-main); border-color: var(--border-light); }
.action-btn.danger { background: rgba(239, 68, 68, 0.1); color: var(--danger); border-color: rgba(239, 68, 68, 0.2); }

/* ========================================================= */
/* ==== TERMINAL UI ==== */
/* ========================================================= */
.terminal-window {
    flex: 1; background: #000000; border: 1px solid var(--border-light);
    border-radius: var(--radius-md); padding: 16px;
    font-family: 'Courier New', Courier, monospace;
    font-size: 13px; color: #00FF88; overflow-y: auto; margin-bottom: 12px; line-height: 1.5;
    box-shadow: inset 0 0 20px rgba(0,0,0,0.8);
}
.term-line { margin-bottom: 8px; word-break: break-all; }
.term-prompt { color: var(--primary); font-weight: bold; margin-right: 8px; }
.term-muted { color: #64748b; font-style: italic; }
.term-error { color: var(--danger); }

.terminal-input-row {
    display: flex; align-items: center;
    background: var(--bg-base); border: 1px solid var(--border-light);
    border-radius: var(--radius-md); padding: 4px 12px;
}
.terminal-input-row input {
    flex: 1; background: transparent; border: none; color: #fff;
    font-family: 'Courier New', Courier, monospace;
    font-size: 14px; padding: 14px 0; outline: none;
}
.btn-send {
    background: var(--primary); border: none; width: 36px; height: 36px;
    border-radius: 10px; color: white; display: flex; align-items: center; justify-content: center; cursor: pointer;
}

/* ==== FILTER PILLS ==== */
.filter-pills { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
.pill { background: rgba(255,255,255,0.05); border: 1px solid var(--border-light); color: var(--text-muted); padding: 8px 16px; border-radius: 20px; font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.pill.active { background: var(--primary); color: white; border-color: var(--primary); }

/* ========================================================= */
/* ==== FULLSCREEN VIEWER ==== */
/* ========================================================= */
.viewer { position: fixed; inset: 0; z-index: 400; background: #000; }
.viewer-header {
    position: absolute; top: 0; left: 0; right: 0; z-index: 20;
    padding: 16px 20px; display: flex; justify-content: space-between; align-items: center;
    color: white; font-weight: 600; font-size: 16px;
    background: linear-gradient(to bottom, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 100%);
    pointer-events: none;
}
.viewer-header > * { pointer-events: auto; }
.viewer-header .icon-btn.light { background: rgba(255,255,255,0.15); backdrop-filter: blur(10px); border: 1px solid rgba(255,255,255,0.1); color: white; }
#viewer-title { text-shadow: 0 2px 4px rgba(0,0,0,0.8); }
.video-container { position: absolute; inset: 0; width: 100%; height: 100%; background: #000; display: flex; align-items: center; justify-content: center; z-index: 1; }
video { width: 100%; height: 100%; object-fit: contain; background: #000; }
.viewer-controls {
    position: absolute; bottom: 0; left: 0; right: 0; z-index: 20;
    display: flex; gap: 12px; padding: 20px 16px calc(20px + env(safe-area-inset-bottom, 0px));
    background: linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0) 100%);
}
.source-btn {
    flex: 1; background: rgba(255,255,255,0.1); backdrop-filter: blur(12px); border: 1px solid rgba(255,255,255,0.15);
    color: rgba(255,255,255,0.7); border-radius: var(--radius-md); padding: 14px 8px;
    font-size: 12px; font-weight: 600; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 6px; transition: all 0.2s ease;
}
.source-btn .material-symbols-rounded { font-size: 24px; }
.source-btn.active { background: var(--primary); color: white; border-color: var(--primary); box-shadow: 0 4px 15px var(--primary-glow); }
.source-btn:active { transform: scale(0.95); }
.source-btn:disabled { opacity: 0.3; cursor: not-allowed; }

.overlay {
    position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; gap: 16px;
    justify-content: center; align-items: center; color: white; background: rgba(5,8,16,0.85); font-size: 14px; font-weight: 500; backdrop-filter: blur(8px);
}
.spinner { border: 3px solid rgba(255,255,255,0.1); border-top-color: var(--primary); border-radius: 50%; width: 40px; height: 40px; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* ==== TOAST ==== */
.toast {
    position: fixed; left: 50%; bottom: 100px; transform: translate(-50%, 20px);
    background: var(--bg-surface); color: var(--text-main); border: 1px solid var(--border-light);
    padding: 12px 24px; border-radius: 30px; font-size: 13px; font-weight: 500;
    opacity: 0; pointer-events: none; transition: all 0.3s ease; z-index: 800;
    max-width: 85vw; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.5);
}
.toast.show { opacity: 1; transform: translate(-50%, 0); }

/* ========================================================= */
/* ==== FLOATING ADB TERMINAL ==== */
/* ========================================================= */
.fab-adb {
    position: absolute; right: 20px; bottom: 90px; z-index: 30;
    width: 56px; height: 56px; border-radius: 50%;
    background: var(--primary); color: white;
    border: 2px solid rgba(255,255,255,0.2);
    box-shadow: 0 4px 20px var(--primary-glow);
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; transition: transform 0.2s;
}
.fab-adb:active { transform: scale(0.9); }
.fab-adb .material-symbols-rounded { font-size: 28px; }

.floating-term {
    position: absolute; z-index: 40;
    width: 90%; max-width: 320px; height: 240px;
    background: rgba(5, 8, 16, 0.75); /* Sangat transparan */
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: var(--radius-md); display: flex; flex-direction: column;
    box-shadow: 0 15px 35px rgba(0,0,0,0.8);
    left: 5%; bottom: 160px; 
}
.ft-header {
    padding: 10px 14px; background: rgba(255,255,255,0.1);
    display: flex; justify-content: space-between; align-items: center;
    cursor: grab; border-radius: var(--radius-md) var(--radius-md) 0 0;
    font-size: 11px; font-weight: 700; color: #fff; letter-spacing: 1px;
    touch-action: none;
}
.ft-header:active { cursor: grabbing; }
.ft-dot { width: 6px; height: 6px; background: var(--success); border-radius: 50%; box-shadow: 0 0 6px var(--success); }
.ft-header button { background: none; border: none; color: var(--text-main); cursor: pointer; display: flex; align-items: center; padding: 0; }
.ft-output {
    flex: 1; padding: 12px; font-family: 'Courier New', Courier, monospace;
    font-size: 12px; color: #00FF88; overflow-y: auto; line-height: 1.4; word-break: break-all;
    text-shadow: 0 1px 3px rgba(0,0,0,0.9);
}
.ft-input-row {
    display: flex; padding: 8px 12px; border-top: 1px solid rgba(255, 255, 255, 0.15);
    background: rgba(0,0,0,0.5); border-radius: 0 0 var(--radius-md) var(--radius-md); align-items: center;
}
.ft-input-row input {
    flex: 1; background: transparent; border: none; color: white;
    font-family: 'Courier New', Courier, monospace; font-size: 13px; outline: none; margin: 0 8px;
}
.ft-input-row button {
    background: var(--primary); border: none; width: 32px; height: 32px;
    border-radius: 8px; color: white; display: flex; align-items: center; justify-content: center; cursor: pointer;
}
