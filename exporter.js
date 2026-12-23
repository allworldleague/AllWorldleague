/**
 * Multi-Platform Standalone Game Exporter Module (exporter.js)
 * Opens automatically when URL includes ?export=true (or via window event 'awl:open-exporter').
 * Exports pure, 100% independent single-game HTML5 files & ZIP packages for:
 * CrazyGames · GameDistribution · Huawei AppGallery · Amazon Appstore
 */
(function () {
  'use strict';

  var GAMES = [
    { code: 'AWL/GM-01', slug: 'snooker-pro', title: 'Snooker Pro — 15-Red 3D Billiards', category: 'Sports & Pool' },
    { code: 'AWL/GM-02', slug: 'ludo-royale', title: 'Ludo Royale — 4-Player 3D Dice', category: 'Board & Dice' },
    { code: 'AWL/GM-03', slug: 'chess-grandmaster', title: 'Chess Grandmaster Pro — FIDE Rules', category: 'Strategy' },
    { code: 'AWL/GM-04', slug: 'carrom-disk', title: 'Carrom Disk Pool — Striker Masters', category: 'Board & Tabletop' },
    { code: 'AWL/GM-05', slug: 'gun-fight-sniper-arena', title: 'Gun Fight — 650-Stage 3D Sniper Arena', category: '3D Action Shooter' },
    { code: 'AWL/GM-06', slug: 'pro-boxing-ring', title: 'Pro Boxing Ring — 1v1 Championship', category: 'Sports & Fighting' },
    { code: 'AWL/GM-07', slug: 'snakes-and-ladders-pro', title: 'Snakes & Ladders Pro — 100-Square Race', category: 'Family Board' },
    { code: 'AWL/GM-08', slug: 'nine-mens-morris-9-tehni', title: "Nine Men's Morris — 9 Tehni Classic", category: 'Classic Strategy' },
    { code: 'AWL/GM-09', slug: 'twelve-mens-morris-12-tehni', title: "Twelve Men's Morris — 12 Tehni Pro", category: 'Classic Strategy' },
  ];

  var MODAL_ID = 'awl-standalone-exporter-root';

  function shouldAutoOpen() {
    try {
      var params = new URLSearchParams(window.location.search);
      var val = (params.get('export') || '').toLowerCase();
      return val === 'true' || val === '1' || val === 'yes';
    } catch (e) {
      return false;
    }
  }

  function injectStyles() {
    if (document.getElementById('awl-exporter-styles')) return;
    var style = document.createElement('style');
    style.id = 'awl-exporter-styles';
    style.textContent =
      '#awl-standalone-exporter-root{position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.68);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#0f172a;}' +
      '.awl-exp-card{width:100%;max-width:960px;max-height:92vh;background:#ffffff;border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 24px 60px rgba(0,34,56,0.28);display:flex;flex-direction:column;overflow:hidden;}' +
      '.awl-exp-bar{height:4px;background:#009EDB;width:100%;flex-shrink:0;}' +
      '.awl-exp-header{padding:18px 22px;background:#ffffff;border-bottom:1px solid #e2e8f0;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-shrink:0;}' +
      '.awl-exp-kicker{font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#005A8D;margin:0 0 4px 0;}' +
      '.awl-exp-title{font-family:"Source Serif 4",Georgia,serif;font-size:22px;font-weight:700;color:#002238;margin:0;line-height:1.25;}' +
      '.awl-exp-sub{font-size:13px;color:#475569;margin:4px 0 0 0;line-height:1.45;}' +
      '.awl-exp-close{border:1px solid #cbd5e1;background:#F4F7FA;color:#003B5C;border-radius:8px;width:36px;height:36px;font-size:18px;font-weight:700;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;}' +
      '.awl-exp-close:hover{background:#e2e8f0;}' +
      '.awl-exp-body{padding:20px 22px;overflow-y:auto;flex:1;background:#ffffff;}' +
      '.awl-exp-meta{background:#F4F7FA;border:1px solid #e2e8f0;border-radius:10px;padding:12px 16px;margin-bottom:16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;font-size:12px;color:#334155;}' +
      '.awl-exp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;}' +
      '.awl-exp-item{border:1px solid #e2e8f0;border-radius:10px;padding:14px;background:#ffffff;display:flex;flex-direction:column;justify-content:space-between;gap:12px;transition:border-color 0.15s ease;}' +
      '.awl-exp-item:hover{border-color:#009EDB;}' +
      '.awl-exp-code{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:11px;font-weight:600;color:#005A8D;}' +
      '.awl-exp-name{font-family:"Source Serif 4",Georgia,serif;font-size:15px;font-weight:700;color:#002238;margin:4px 0 2px 0;line-height:1.3;}' +
      '.awl-exp-cat{font-size:12px;color:#64748b;margin:0;}' +
      '.awl-exp-actions{display:flex;gap:8px;padding-top:10px;border-top:1px solid #f1f5f9;}' +
      '.awl-exp-btn{flex:1;border-radius:7px;padding:9px 10px;font-size:12px;font-weight:600;cursor:pointer;border:1px solid transparent;transition:background-color 0.15s ease,opacity 0.15s ease;white-space:nowrap;text-align:center;}' +
      '.awl-exp-btn:disabled{opacity:0.65;cursor:wait;}' +
      '.awl-exp-btn-primary{background:#003B5C;color:#ffffff;}' +
      '.awl-exp-btn-primary:hover:not(:disabled){background:#005A8D;}' +
      '.awl-exp-btn-zip{background:#F4F7FA;color:#003B5C;border-color:#cbd5e1;}' +
      '.awl-exp-btn-zip:hover:not(:disabled){background:#009EDB;color:#ffffff;border-color:#009EDB;}' +
      '.awl-exp-sdk{margin-top:18px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;}' +
      '.awl-exp-sdk-head{padding:10px 14px;background:#F4F7FA;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:700;color:#003B5C;display:flex;justify-content:space-between;align-items:center;gap:8px;}' +
      '.awl-exp-pre{margin:0;padding:12px 14px;background:#0f172a;color:#e2e8f0;font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:11.5px;line-height:1.55;overflow-x:auto;}' +
      '.awl-exp-status{font-size:12px;font-weight:600;color:#047857;min-height:18px;}';
    document.head.appendChild(style);
  }

  function triggerDownload(slug, format, buttonEl, statusEl) {
    var originalLabel = buttonEl.textContent;
    buttonEl.disabled = true;
    buttonEl.textContent = format === 'zip' ? 'Packing ZIP...' : 'Bundling HTML...';
    if (statusEl) {
      statusEl.style.color = '#005A8D';
      statusEl.textContent = 'Building pure standalone bundle for ' + slug + '...';
    }

    var url = '/api/export/standalone/' + encodeURIComponent(slug) + '?format=' + encodeURIComponent(format);

    fetch(url)
      .then(function (res) {
        if (!res.ok) {
          throw new Error('Export failed (HTTP ' + res.status + ')');
        }
        return res.blob();
      })
      .then(function (blob) {
        var objectUrl = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = objectUrl;
        link.download = format === 'zip' ? slug + '-portal-ready.zip' : slug + '-standalone.html';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () {
          URL.revokeObjectURL(objectUrl);
        }, 1500);

        buttonEl.textContent = format === 'zip' ? 'ZIP Saved' : 'HTML Saved';
        if (statusEl) {
          statusEl.style.color = '#047857';
          statusEl.textContent =
            'Exported ' +
            link.download +
            ' (100% standalone, zero external links, Unity Ads iOS hooks included).';
        }
        setTimeout(function () {
          buttonEl.disabled = false;
          buttonEl.textContent = originalLabel;
        }, 1800);
      })
      .catch(function (err) {
        buttonEl.disabled = false;
        buttonEl.textContent = originalLabel;
        if (statusEl) {
          statusEl.style.color = '#b91c1c';
          statusEl.textContent = 'Export error: ' + (err && err.message ? err.message : 'Unable to build bundle.');
        }
      });
  }

  function closeExporter() {
    var existing = document.getElementById(MODAL_ID);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }

  function openExporter() {
    injectStyles();
    closeExporter();

    var overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Multi-Platform Game Exporter');

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeExporter();
    });

    var card = document.createElement('div');
    card.className = 'awl-exp-card';

    var bar = document.createElement('div');
    bar.className = 'awl-exp-bar';
    card.appendChild(bar);

    var header = document.createElement('div');
    header.className = 'awl-exp-header';
    header.innerHTML =
      '<div>' +
      '<p class="awl-exp-kicker">Developer Distribution Tool · ?export=true</p>' +
      '<h2 class="awl-exp-title">Multi-Platform Game Exporter</h2>' +
      '<p class="awl-exp-sub">Export any of the 9 games as a 100% self-contained single-game HTML5 file or upload-ready ZIP for CrazyGames, GameDistribution, Huawei AppGallery, and Amazon Appstore — stripped of all hub menus, external links, other games, and third-party Google ad tags.</p>' +
      '</div>';

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'awl-exp-close';
    closeBtn.setAttribute('aria-label', 'Close Exporter');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', closeExporter);
    header.appendChild(closeBtn);
    card.appendChild(header);

    var body = document.createElement('div');
    body.className = 'awl-exp-body';

    var meta = document.createElement('div');
    meta.className = 'awl-exp-meta';
    var metaLeft = document.createElement('span');
    metaLeft.textContent = 'Target Compliance: 100vw × 100vh Fullscreen · Auto Audio Mute on Ads · Anti-Freeze Timeout';
    var statusEl = document.createElement('span');
    statusEl.className = 'awl-exp-status';
    statusEl.textContent = 'Ready — select any game below to export';
    meta.appendChild(metaLeft);
    meta.appendChild(statusEl);
    body.appendChild(meta);

    var grid = document.createElement('div');
    grid.className = 'awl-exp-grid';

    GAMES.forEach(function (game) {
      var item = document.createElement('div');
      item.className = 'awl-exp-item';

      var info = document.createElement('div');
      info.innerHTML =
        '<div class="awl-exp-code">' +
        game.code +
        ' · ' +
        game.category +
        '</div>' +
        '<h3 class="awl-exp-name">' +
        game.title +
        '</h3>' +
        '<p class="awl-exp-cat">Single-game bundle · CrazyGames / GD / Huawei / Amazon</p>';
      item.appendChild(info);

      var actions = document.createElement('div');
      actions.className = 'awl-exp-actions';

      var htmlBtn = document.createElement('button');
      htmlBtn.type = 'button';
      htmlBtn.className = 'awl-exp-btn awl-exp-btn-primary';
      htmlBtn.textContent = 'Download Standalone HTML';
      htmlBtn.addEventListener('click', function () {
        triggerDownload(game.slug, 'html', htmlBtn, statusEl);
      });

      var zipBtn = document.createElement('button');
      zipBtn.type = 'button';
      zipBtn.className = 'awl-exp-btn awl-exp-btn-zip';
      zipBtn.textContent = 'Portal ZIP';
      zipBtn.addEventListener('click', function () {
        triggerDownload(game.slug, 'zip', zipBtn, statusEl);
      });

      actions.appendChild(htmlBtn);
      actions.appendChild(zipBtn);
      item.appendChild(actions);
      grid.appendChild(item);
    });

    body.appendChild(grid);

    var sdkBox = document.createElement('div');
    sdkBox.className = 'awl-exp-sdk';
    sdkBox.innerHTML =
      '<div class="awl-exp-sdk-head">' +
      '<span>Universal SDK Hooks Embedded at Top of Every Exported HTML File</span>' +
      '<span>Auto-Mute &amp; Anti-Freeze Protected</span>' +
      '</div>' +
      '<pre class="awl-exp-pre">// === PASTE PLATFORM SDK CODE BELOW BEFORE UPLOADING ===\n' +
      'function initPlatformSDK() { /* CrazyGames / GameDistribution / Huawei / Amazon Init */ }\n' +
      'function showMidgameAd() { /* Auto-mutes audio & triggers Interstitial/Midgame Ad on Game Over */ }\n' +
      'function showRewardedAd(onSuccess) { /* Auto-mutes audio & calls onSuccess() after reward */ }</pre>';
    body.appendChild(sdkBox);

    card.appendChild(body);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }

  window.AWLGameExporter = {
    open: openExporter,
    close: closeExporter,
    games: GAMES,
  };

  window.addEventListener('awl:open-exporter', openExporter);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeExporter();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      if (shouldAutoOpen()) openExporter();
    });
  } else if (shouldAutoOpen()) {
    openExporter();
  }
})();
