/* UX clarity layer: unified coin context, chart-first hierarchy, zero duplicate noise. */
(function () {
  let activeSymbol = 'BTC';

  const cleanSym = (s) => {
    if (typeof miCleanSymbol === 'function') return miCleanSymbol(s) || '';
    return String(s || '').toUpperCase().replace(/USDT|\/|-/g, '').replace(/[^A-Z0-9]/g, '');
  };

  function rememberSymbol(raw) {
    const sym = cleanSym(raw);
    if (!sym) return;
    activeSymbol = sym;
    document.querySelectorAll('.clarity-coin-tag').forEach((el) => {
      el.textContent = sym;
    });
  }

  function syncCoinToPage(page) {
    const sym = activeSymbol;
    if (!sym) return;
    if (page === 'overview' && typeof overviewState !== 'undefined' && overviewState.symbol !== sym) {
      overviewState.symbol = sym;
      if (typeof overviewSyncControls === 'function') overviewSyncControls();
      if (typeof overviewSelectSymbol === 'function') overviewSelectSymbol(sym, null, false);
    } else if (page === 'marketintel' && typeof marketIntelState !== 'undefined' && marketIntelState.symbol !== sym) {
      marketIntelState.symbol = sym;
      if (typeof selectMarketCoin === 'function') selectMarketCoin(sym, null, false);
    } else if (page === 'liquidity' && typeof liquidityState !== 'undefined' && liquidityState.symbol !== sym) {
      liquidityState.symbol = sym;
      if (typeof liquidityScan === 'function') liquidityScan(sym, false);
    } else if (page === 'battle' && typeof battleState !== 'undefined' && battleState.symbol !== sym) {
      battleState.symbol = sym;
      if (typeof battleScan === 'function') battleScan(sym, null, false);
    }
  }

  window.clarityGo = function (page) {
    if (page === 'journal') {
      if (typeof setPair === 'function' && activeSymbol) setPair(activeSymbol + '/USDT');
      if (typeof showPage === 'function') showPage('journal', document.querySelector('[data-page="journal"]'));
      return;
    }
    if (typeof showPage === 'function') {
      showPage(page, document.querySelector('.top-nav [data-page="' + page + '"]'));
    }
    syncCoinToPage(page);
  };

  function buildQuickStrip(currentPage) {
    const nav = document.createElement('nav');
    nav.className = 'clarity-quick-nav';
    nav.setAttribute('aria-label', 'Быстрый переход по монете');
    const items = [
      ['overview', 'Обзор'],
      ['marketintel', 'График и RSI'],
      ['liquidity', 'Карта ликвидности'],
      ['battle', 'Анализ решений'],
      ['journal', '+ Сделка']
    ];
    nav.innerHTML =
      '<span class="clarity-quick-coin"><b class="clarity-coin-tag">' + activeSymbol + '</b></span>' +
      items
        .map(
          ([id, label]) =>
            '<button type="button" class="clarity-quick-btn' +
            (id === currentPage ? ' active' : '') +
            (id === 'journal' ? ' clarity-quick-trade' : '') +
            '" data-clarity-target="' +
            id +
            '" onclick="clarityGo(\'' +
            id +
            '\')">' +
            label +
            '</button>'
        )
        .join('');
    return nav;
  }

  function restructureOverview() {
    const section = document.querySelector('#page-overview .overview-os');
    if (!section || section.dataset.clarityDone) return;
    section.dataset.clarityDone = '1';

    const head = section.querySelector('.ov-head');
    if (head) head.after(buildQuickStrip('overview'));

    const lowerGrid = section.querySelector('.ov-lower-grid');
    const actionCard = document.getElementById('ov-action-card');
    const planCard = section.querySelector('.ov-plan-card');
    const sessionBar = document.getElementById('ov-session-timeline');
    const marketTable = document.getElementById('ov-market-table');

    // Place "Перед сделкой" directly inside the 3-column lower grid alongside News & Plan
    if (lowerGrid && actionCard && planCard) {
      lowerGrid.insertBefore(actionCard, planCard);
    }

    // Move session timeline & full coin table to the bottom so the chart & plan are on screen 1
    if (lowerGrid && sessionBar) lowerGrid.after(sessionBar);
    if (marketTable) section.append(marketTable);
  }

  function restructureMarketIntel() {
    const section = document.getElementById('market-intel');
    if (!section || section.dataset.clarityDone) return;
    section.dataset.clarityDone = '1';

    const head = section.querySelector('.mi-head');
    if (head) head.after(buildQuickStrip('marketintel'));

    const snapshot = document.getElementById('coin-snapshot');
    const mainGrid = section.querySelector('.mi-main-grid');
    const divCard = section.querySelector('.mi-divergence');
    const hero = section.querySelector('.mi-hero');
    const scenario = section.querySelector('.mi-scenario');

    // Chart + RSI Lab immediately under the compact 3-tile snapshot
    if (snapshot && mainGrid) snapshot.after(mainGrid);
    else if (head && mainGrid) head.after(mainGrid);

    // Divergences right under the chart, then compact hero/compass, then scenario
    if (mainGrid && divCard) mainGrid.after(divCard);
    if (divCard && hero) divCard.after(hero);
    if (hero && scenario) hero.after(scenario);
  }

  function highlightPrimaryDivergence() {
    const grid = document.getElementById('mi-div-grid');
    if (!grid) return;
    const cards = [...grid.querySelectorAll('.mi-div-card')];
    cards.forEach((c) => {
      c.classList.remove('clarity-div-primary', 'clarity-div-secondary');
      c.querySelector('.clarity-div-badge')?.remove();
    });
    const found = cards.filter((c) => c.classList.contains('coin-div-found'));
    if (!found.length) return;

    const tfWeight = { '1h': 1.25, '15m': 1.1, '5m': 0.95 };
    let best = found[0];
    let bestRank = -1;
    for (const card of found) {
      const tf = card.dataset.miDivTf || '5m';
      const rawScore = parseInt(card.querySelector('.mi-div-strength')?.textContent || '0', 10) || 0;
      const rank = rawScore * (tfWeight[tf] || 1);
      if (rank > bestRank) {
        bestRank = rank;
        best = card;
      }
    }
    found.forEach((card) => {
      if (card === best) {
        card.classList.add('clarity-div-primary');
        const badge = document.createElement('span');
        badge.className = 'clarity-div-badge';
        badge.textContent = 'ГЛАВНЫЙ СИГНАЛ';
        card.querySelector('.mi-div-top')?.append(badge);
      } else {
        card.classList.add('clarity-div-secondary');
      }
    });
  }

  function restructureLiquidity() {
    const section = document.querySelector('#page-liquidity .liquidity-map');
    if (!section || section.dataset.clarityDone) return;
    section.dataset.clarityDone = '1';

    const head = section.querySelector('.lq-head');
    if (head) head.after(buildQuickStrip('liquidity'));

    const hero = section.querySelector('.lq-hero');
    const vrvp = section.querySelector('.lq-vrvp');
    const main = section.querySelector('.lq-main');
    const pools = section.querySelector('.lq-pools');

    // Visual VRVP map FIRST, right under compact price/nearest hero
    if (hero && vrvp) hero.after(vrvp);
    if (vrvp && main) vrvp.after(main);

    // Collapse the giant duplicate pool table into an expandable details block
    if (pools && !pools.closest('.clarity-collapse')) {
      const details = document.createElement('details');
      details.className = 'clarity-collapse';
      details.innerHTML = '<summary><span>Полная таблица уровней (реестр пулов)</span><small>раскрыть при необходимости</small></summary>';
      pools.before(details);
      details.append(pools);
    }
  }

  function restructureBattle() {
    const section = document.querySelector('#page-battle .battle-screen');
    if (!section || section.dataset.clarityDone) return;
    section.dataset.clarityDone = '1';

    const head = section.querySelector('.bs-head');
    if (head) head.after(buildQuickStrip('battle'));

    // Hide the redundant second-row empty plan placeholders in decision-map
    const planRow = document.getElementById('decision-map-plan');
    if (planRow) planRow.hidden = true;
  }

  function hookSymbolSync() {
    if (typeof window.overviewSelectSymbol === 'function' && !window.overviewSelectSymbol._clarity) {
      const orig = window.overviewSelectSymbol;
      const wrapped = function (sym, ...rest) {
        rememberSymbol(sym);
        return orig.call(this, sym, ...rest);
      };
      wrapped._clarity = true;
      window.overviewSelectSymbol = wrapped;
    }

    if (typeof window.selectMarketCoin === 'function' && !window.selectMarketCoin._clarity) {
      const orig = window.selectMarketCoin;
      const wrapped = function (sym, ...rest) {
        rememberSymbol(sym);
        return orig.call(this, sym, ...rest);
      };
      wrapped._clarity = true;
      window.selectMarketCoin = wrapped;
    }

    if (typeof window.battleScan === 'function' && !window.battleScan._clarity) {
      const orig = window.battleScan;
      const wrapped = function (sym, ...rest) {
        rememberSymbol(sym);
        return orig.call(this, sym, ...rest);
      };
      wrapped._clarity = true;
      window.battleScan = wrapped;
    }

    if (typeof window.liquidityScan === 'function' && !window.liquidityScan._clarity) {
      const orig = window.liquidityScan;
      const wrapped = function (sym, ...rest) {
        rememberSymbol(sym);
        return orig.call(this, sym, ...rest);
      };
      wrapped._clarity = true;
      window.liquidityScan = wrapped;
    }

    if (typeof window.miRenderAnalysis === 'function' && !window.miRenderAnalysis._clarity) {
      const orig = window.miRenderAnalysis;
      const wrapped = function (...args) {
        const res = orig.apply(this, args);
        highlightPrimaryDivergence();
        return res;
      };
      wrapped._clarity = true;
      window.miRenderAnalysis = wrapped;
    }

    if (typeof window.showPage === 'function' && !window.showPage._clarity) {
      const orig = window.showPage;
      const wrapped = function (page, control) {
        const res = orig.call(this, page, control);
        syncCoinToPage(page);
        if (page === 'marketintel') highlightPrimaryDivergence();
        return res;
      };
      wrapped._clarity = true;
      window.showPage = wrapped;
    }
  }

  function installClarity() {
    if (typeof overviewState !== 'undefined' && overviewState.symbol) {
      rememberSymbol(overviewState.symbol);
    }
    restructureOverview();
    restructureMarketIntel();
    restructureLiquidity();
    restructureBattle();
    hookSymbolSync();
    highlightPrimaryDivergence();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installClarity, { once: true });
  } else {
    installClarity();
  }
})();
