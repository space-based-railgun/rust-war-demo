/* ===========================================================
   铁锈纪元 · 计划战争  —— 界面
   =========================================================== */
(function () {
  'use strict';
  const RW = window.RW;
  const G = RW.Game;
  const S = RW.S;
  const TECHS = RW.TECHS;
  const $ = (sel) => document.querySelector(sel);
  const NS = 'http://www.w3.org/2000/svg';

  const UI = RW.UI = {};

  let tab = 'province';
  let difficulty = 'normal';
  let commander = 'command';
  let nation = 'anvil';
  let modalState = null;
  let mapEls = {};
  let mapReady = false;
  let planSig = '';
  let battleSig = '';
  let lastPanelAt = 0;
  let lastLiveAt = 0;
  let lastTs = 0;
  let tickAcc = 0;
  let hoverProv = null;
  let hoverTechNode = null;
  let panelMouse = null;
  let mapMode = 'political';
  let viewZoom = 1, viewCx = 500, viewCy = 500;
  let panState = null, panMoved = false;
  let tourActive = false, tourIdx = 0;
  let pickMove = null;
  let majorOpen = false, majorResume = 0;
  let uiZoom = 1;
  const DAY_MS = 4500;
  const SAVE_SLOTS = 3;
  const SAVE_PREFIX = 'rw_save_v1_';
  const UI_VER = '10';

  const NS_CLASSES = ['light', 'heavy', 'air', 'ship'];

  /* ============================ 工具 ============================ */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function fmt(n) {
    n = Math.round(n || 0);
    if (Math.abs(n) >= 10000) return (n / 1000).toFixed(1) + 'k';
    return String(n);
  }
  function pct(v) { return Math.round(clamp(v, 0, 1) * 100) + '%'; }
  /* 一个 tick = 一个月；12 个月 = 一年 */
  const MONTHS_PER_YEAR = 12;
  function dateParts(d) {
    const n = Math.max(1, Math.floor(d || 1));
    return { y: Math.floor((n - 1) / MONTHS_PER_YEAR) + 1, m: ((n - 1) % MONTHS_PER_YEAR) + 1 };
  }
  function dateText(d) { const p = dateParts(d); return '第 ' + p.y + ' 年 ' + p.m + ' 月'; }
  function dateShort(d) { const p = dateParts(d); return p.y + '年' + p.m + '月'; }
  function bldColor(def) {
    if (def.yld) {
      const k = Object.keys(def.yld)[0];
      return RW.RES_META[k] ? RW.RES_META[k].color : '#dcb56b';
    }
    if (def.eff) {
      if (def.eff.port) return '#5fb7ff';
      if (def.eff.airbase) return '#8fd4ff';
      if (def.eff.research) return '#c9b1ff';
      if (def.eff.defense) return '#ffcf6b';
      if (def.eff.production || def.eff.capacity) return '#ff9a5c';
    }
    return '#c9a45f';
  }
  function s(v) { return String(v == null ? '' : v); }
  function costHtml(cost) {
    return RW.RES_ORDER.filter(k => cost[k]).map(k => {
      const m = RW.RES_META[k];
      return `<span class="ct" style="color:${m.color}"><b>${Math.round(cost[k])}</b>${m.glyph}</span>`;
    }).join('');
  }
  function costText(cost) {
    return RW.RES_ORDER.filter(k => cost[k]).map(k => Math.round(cost[k]) + RW.RES_META[k].glyph).join(' ');
  }
  function unitIcon(u) {
    if (u.icon) return `<span class="uic ${u.domain}"><img src="${u.icon}" alt="${u.name}" draggable="false"></span>`;
    return `<span class="uic ${u.domain}">${u.glyph}</span>`;
  }
  function unitPills(comp) {
    return Object.keys(comp).filter(k => comp[k] > 0).map(k => {
      const u = RW.UNITS[k];
      if (!u) return '';
      return `<span class="unit-pill">${unitIcon(u)}${u.name}×${comp[k]}</span>`;
    }).join('');
  }
  /* 编制构成摘要：前 3 种单位 + 数量 */
  function compSummary(comp) {
    const keys = Object.keys(comp || {}).filter(k => comp[k] > 0 && RW.UNITS[k]);
    if (!keys.length) return '混编';
    const parts = keys.slice(0, 3).map(k => RW.UNITS[k].name + '×' + comp[k]);
    return parts.join(' ') + (keys.length > 3 ? ' 等' + keys.length + ' 种' : '');
  }
  function traitRow(comp) {
    const seen = {};
    const parts = [];
    Object.keys(comp).forEach(uid => {
      const u = RW.UNITS[uid];
      if (!u || !comp[uid]) return;
      const w = RW.WEAPON[u.wp];
      if (w && !seen['w_' + u.wp]) {
        seen['w_' + u.wp] = true;
        parts.push(`<span class="trait-chip" title="${w.note}"><b>${w.name}</b></span>`);
      }
      (u.tags || []).forEach(t => {
        const tr = RW.TRAITS[t];
        if (!tr || seen['t_' + t]) return;
        seen['t_' + t] = true;
        parts.push(`<span class="trait-chip" title="${tr.note}"><b>${tr.glyph}</b>${tr.name}</span>`);
      });
    });
    return parts.join('');
  }
  function ownerChip(owner) {
    const f = RW.FACTIONS[owner];
    return `<span class="chip owner-${owner}"><i style="width:6px;height:6px;background:${f.color};display:inline-block"></i>${f.name}</span>`;
  }
  function terrainChip(p) {
    const t = RW.TERRAIN[p.terrain];
    const sp = { plain: '×1.0', coast: '×0.86', hill: '×0.58' }[p.terrain] || '×1.0';
    const extra = p.terrain === 'hill' ? ' · 建造成本 +30%、工期 +1 月 · 槽位 3' : p.terrain === 'coast' ? ' · 石油产出较高' : '';
    return `<span class="chip" title="地形：${t.name}｜行军速度 ${sp}｜防御 ${t.defBonus >= 0 ? '+' : ''}${t.defBonus}${extra}">${t.glyph} ${t.name}${p.coastal ? ' · 沿海' : ''}</span>`;
  }
  function statusName(st) {
    return { idle: '待命', moving: '行军', fighting: '交战' }[st] || st;
  }
  function hpBarClass(r) { return r > 0.6 ? '' : r > 0.3 ? 'warn' : 'bad'; }
  function toast(text, type) {
    if (!text) return;
    const box = $('#toasts');
    while (box.children.length >= 3) box.removeChild(box.firstChild);
    const div = document.createElement('div');
    div.className = 'toast ' + (type || '');
    div.textContent = text;
    box.appendChild(div);
    setTimeout(() => {
      div.style.transition = 'opacity .35s, transform .35s';
      div.style.opacity = '0';
      div.style.transform = 'translateX(10px)';
      setTimeout(() => div.remove(), 380);
    }, 3600);
  }
  function drainEvents() {
    if (!S.events || !S.events.length) return;
    S.events.splice(0, 4).forEach(e => toast(e.text, e.type));
  }
  function svgEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }
  function resultToast(res) {
    if (!res) return;
    if (!res.ok) { toast(res.msg || '操作失败', 'bad'); RW.Audio.play('error'); }
    else if (res.msg) toast(res.msg, 'eco');
  }

  /* ============================ 地图 ============================ */
  const BAR_W = 50;

  function buildMap() {
    const svg = $('#map');
    const V = RW.MAP.view || 1000;
    const ts = RW.MAP.tileView;
    viewZoom = 1; viewCx = V / 2; viewCy = V / 2;
    applyView();
    svg.innerHTML = `
      <defs>
        ${Object.keys(RW.FACTIONS).map(f => `
          <marker id="arrow-${f}" viewBox="0 0 10 10" refX="8" refY="5"
            markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" fill="${RW.FACTIONS[f].color}"/>
          </marker>`).join('')}
      </defs>
      <image href="${RW.MAP.img}" x="0" y="0" width="${V}" height="${V}" preserveAspectRatio="none"/>
      <rect x="0" y="0" width="${V}" height="${V}" fill="#061019" opacity="0.24"/>
      <g id="layer-wm"></g>
      <g id="layer-plans"></g>
      <g id="layer-provs"></g>
      <g id="layer-battles"></g>
    `;
    const layer = svg.querySelector('#layer-provs');
    mapEls = {};
    S.provinces.forEach(p => {
      const d = p.spans.map(sp => {
        const x = (sp[0] * ts).toFixed(1);
        const y = (sp[1] * ts).toFixed(1);
        const w = (sp[2] * ts).toFixed(1);
        return 'M' + x + ',' + y + 'h' + w + 'v' + ts.toFixed(2) + 'h-' + w + 'z';
      }).join('');
      const od = p.edges.map(e =>
        'M' + (e[0] * ts).toFixed(1) + ',' + (e[1] * ts).toFixed(1) +
        'L' + (e[2] * ts).toFixed(1) + ',' + (e[3] * ts).toFixed(1)
      ).join('');
      const g = svgEl('g', { class: 'prov', 'data-id': p.id, style: '--terr:' + RW.TERRAIN[p.terrain].color });
      const fill = svgEl('path', { d: d, class: 'fill' });
      const outline = svgEl('path', { d: od, class: 'outline' });
      g.appendChild(fill);
      g.appendChild(outline);
      let name = null, stat = null, bar = null;
      const labels = svgEl('g', { class: 'prov-labels' });
      if ((p.area || 0) >= 120) {
        name = svgEl('text', { x: p.cx, y: p.cy - 6, class: 'pname' });
        labels.appendChild(name);
      }
      if ((p.area || 0) >= 260) {
        stat = svgEl('text', { x: p.cx, y: p.cy + 7, class: 'pstat' });
        const barBg = svgEl('rect', {
          x: p.cx - BAR_W / 2, y: p.cy + 12, width: BAR_W, height: 4,
          class: 'gbar-bg', rx: 1
        });
        bar = svgEl('rect', {
          x: p.cx - BAR_W / 2, y: p.cy + 12, width: BAR_W, height: 4,
          class: 'gbar', rx: 1, fill: '#5cd6a0'
        });
        labels.appendChild(stat);
        labels.appendChild(barBg);
        labels.appendChild(bar);
      }
      const ctr = svgEl('g', { class: 'counters' });
      g.appendChild(ctr);
      // 省名/驻防放在编制条之上，避免被编制条遮住
      g.appendChild(labels);
      layer.appendChild(g);
      mapEls[p.id] = { g: g, name: name, stat: stat, bar: bar, ctr: ctr, labels: labels, cx: p.cx, cy: p.cy };
    });
    renderWatermarks();
    mapReady = true;
    planSig = '';
    battleSig = '';
    refreshMap();
    applyView();
  }

  /* ---- 地图缩放 / 平移 ---- */
  let lastZoomK = 0;
  function applyView() {
    const svg = $('#map');
    if (!svg) return;
    const V = RW.MAP.view || 1000;
    const size = V / viewZoom;
    const x = clamp(viewCx - size / 2, 0, V - size);
    const y = clamp(viewCy - size / 2, 0, V - size);
    viewCx = x + size / 2;
    viewCy = y + size / 2;
    svg.setAttribute('viewBox', x.toFixed(2) + ' ' + y.toFixed(2) + ' ' + size.toFixed(2) + ' ' + size.toFixed(2));
    // 省名/驻防/建筑徽记/编制条随缩放缓慢变大（按 1/√zoom）。
    // 该变换只与 zoom 有关：纯平移时跳过 60 次 DOM 重写，这是拖拽卡顿的主因之一
    if (lastZoomK === viewZoom) return;
    lastZoomK = viewZoom;
    const k = (1 / Math.sqrt(viewZoom)).toFixed(3);
    Object.keys(mapEls).forEach(id => {
      const el = mapEls[id];
      if (!el || !el.cx) return;
      const tf = 'translate(' + el.cx + ',' + el.cy + ') scale(' + k + ') translate(' + (-el.cx) + ',' + (-el.cy) + ')';
      if (el.labels) el.labels.setAttribute('transform', tf);
      if (el.ctr) el.ctr.setAttribute('transform', tf);
    });
  }

  function resetView() {
    const V = RW.MAP.view || 1000;
    viewZoom = 1; viewCx = V / 2; viewCy = V / 2;
    applyView();
  }

  function zoomAt(clientX, clientY, factor) {
    const svg = $('#map');
    if (!svg) return;
    const V = RW.MAP.view || 1000;
    const prev = viewZoom;
    const next = clamp(prev * factor, 1, 3.2);
    if (next === prev) return;
    let ax = viewCx, ay = viewCy;
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX; pt.y = clientY;
      const loc = pt.matrixTransform(ctm.inverse());
      const s0 = V / prev, s1 = V / next;
      const fx = (loc.x - (viewCx - s0 / 2)) / s0;
      const fy = (loc.y - (viewCy - s0 / 2)) / s0;
      ax = loc.x - fx * s1 + s1 / 2;
      ay = loc.y - fy * s1 + s1 / 2;
    }
    viewZoom = next;
    viewCx = ax; viewCy = ay;
    applyView();
  }

  const WM_SUB = { player: 'IRON ANVIL FEDERATION', red: 'RUST LEGION', purple: 'DUSK PACT' };

  function renderWatermarks() {
    const layer = document.querySelector('#layer-wm');
    if (!layer) return;
    layer.innerHTML = '';
    ['player', 'red', 'purple'].forEach(f => {
      const ps = S.provinces.filter(p => p.owner === f);
      if (!ps.length) return;
      let sx = 0, sy = 0, w = 0;
      ps.forEach(p => { const a = p.area || 1; sx += p.cx * a; sy += p.cy * a; w += a; });
      const x = sx / w, y = sy / w;
      const t = svgEl('text', { x: x, y: y, class: 'country-mark own-' + f });
      t.textContent = RW.FACTIONS[f].name;
      const sub = svgEl('text', { x: x, y: y + 26, class: 'country-sub own-' + f });
      sub.textContent = WM_SUB[f];
      layer.appendChild(t);
      layer.appendChild(sub);
    });
  }

  function applyMapMode(m) {
    mapMode = m;
    document.body.classList.toggle('terrain-mode', m === 'terrain');
    document.querySelectorAll('#map-modes button').forEach(b => {
      b.classList.toggle('on', b.getAttribute('data-mapmode') === m);
    });
  }

  function refreshMap() {
    if (!mapReady || !S.provinces) return;
    const legal = S.planMode ? new Set(G.legalTargets())
      : pickMove ? pickMove.targets
      : null;
    S.provinces.forEach(p => {
      const el = mapEls[p.id];
      if (!el) return;
      let cls = 'prov own-' + p.owner;
      if (p.id === S.selected) cls += ' sel';
      if (p.isCapital) cls += ' capital';
      if (legal && legal.has(p.id)) cls += ' legal';
      el.g.setAttribute('class', cls);

      const max = G.garrisonMax(p);
      const ratio = clamp(max > 0 ? p.garrisonHp / max : 0, 0, 1);
      const by = { land: 0, air: 0, sea: 0 };
      S.formations.forEach(f => {
        if (f.provinceId === p.id && f.hp > 0) by[f.domain] = (by[f.domain] || 0) + 1;
      });
      const intel = G.intelLevel(p.id);
      if (el.bar) {
        el.bar.setAttribute('width', (intel >= 1 ? BAR_W * ratio : 0).toFixed(1));
        el.bar.setAttribute('fill', ratio > 0.6 ? '#8fbf6a' : ratio > 0.3 ? '#e8bf6a' : '#d1695a');
      }
      if (el.name) {
        el.name.textContent = p.name + (p.isCapital ? ' ★' : '');
      }
      if (el.stat) {
        el.stat.textContent = intel >= 2 ? '驻防 ' + Math.round(ratio * 100) + '%'
          : intel === 1 ? '驻防 ~' + Math.round(ratio * 100) + '%' : '情报不足';
      }
      if (el.ctr && intel < 2) {
        if (el.ctrSig !== 'hidden') { el.ctr.innerHTML = ''; el.ctrSig = 'hidden'; }
      } else if (el.ctr) {
        const blds = p.buildings || [];
        const doms = Object.keys(by).filter(k => by[k] > 0);
        const domTop = {};
        doms.forEach(k => {
          const cnt = {};
          S.formations.forEach(f => {
            if (f.provinceId !== p.id || f.hp <= 0 || f.domain !== k) return;
            Object.keys(f.comp).forEach(u => { cnt[u] = (cnt[u] || 0) + f.comp[u]; });
          });
          domTop[k] = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || '';
        });
        const sig = blds.map(b => b.type + (b.daysLeft > 0 ? 'u' : '')).join(',') + '|' +
          doms.map(k => k + by[k] + domTop[k]).join(',');
        if (el.ctrSig !== sig) {
          el.ctrSig = sig;
          el.ctr.innerHTML = '';
          let y = el.name ? p.cy + 20 : p.cy - 6;
          if (blds.length) {
            const bw = 20, bgap = 2, bmax = 5;
            const list = blds.slice(0, bmax);
            const more = blds.length - list.length;
            const total = list.length * bw + Math.max(0, list.length - 1) * bgap + (more ? bw + bgap : 0);
            let x = p.cx - total / 2;
            list.forEach(b => {
              const def = RW.BUILDINGS[b.type];
              if (!def) return;
              const under = b.daysLeft > 0;
              const col = bldColor(def);
              el.ctr.appendChild(svgEl('rect', {
                x: x, y: y, width: bw, height: bw, rx: 2.5,
                class: 'bld-plate' + (under ? ' under' : ''), style: 'stroke:' + col
              }));
              const t = svgEl('text', { x: x + bw / 2, y: y + bw / 2 + 4, class: 'bld-glyph', style: 'fill:' + col });
              t.textContent = def.glyph;
              el.ctr.appendChild(t);
              x += bw + bgap;
            });
            if (more) {
              const t = svgEl('text', { x: x + bw / 2, y: y + bw / 2 + 4, class: 'bld-more' });
              t.textContent = '+' + more;
              el.ctr.appendChild(t);
            }
            y += bw + 3;
          }
          doms.forEach(k => {
            const fw = 38, fh = 20, fgap = 2;
            const total = doms.length * fw + (doms.length - 1) * fgap;
            let x = p.cx - total / 2 + doms.indexOf(k) * (fw + fgap);
            const u = RW.UNITS[domTop[k]];
            el.ctr.appendChild(svgEl('rect', { x: x, y: y, width: fw, height: fh, rx: 2.5, class: 'ctr-plate ' + p.owner }));
            el.ctr.appendChild(svgEl('rect', { x: x, y: y, width: 2, height: fh, class: 'ctr-stripe ' + p.owner }));
            if (u && u.icon) {
              el.ctr.appendChild(svgEl('image', {
                href: u.icon, x: x + 4, y: y + 3, width: 14, height: 14,
                preserveAspectRatio: 'xMidYMid meet', class: 'frm-ico'
              }));
            } else {
              const g = svgEl('text', { x: x + 9, y: y + 14, class: 'ctr-g ' + k });
              g.textContent = { land: '陆', air: '空', sea: '海' }[k];
              el.ctr.appendChild(g);
            }
            const n = svgEl('text', { x: x + 22, y: y + 14, class: 'ctr-n' });
            n.textContent = '×' + by[k];
            el.ctr.appendChild(n);
          });
        }
      }
    });
    refreshPlanLayer();
    refreshBattleLayer();
    const hint = $('#map-hint');
    if (S.planMode) {
      hint.classList.remove('hidden');
      hint.innerHTML = '<span>选择进攻目标</span><b>高亮省份可被现有编制抵达</b><span class="esc">ESC 取消</span>';
    } else if (pickMove) {
      hint.classList.remove('hidden');
      hint.innerHTML = '<span>选择调动目的地</span><b>点击高亮的己方省份即可出发</b><span class="esc">ESC 取消</span>';
    } else {
      hint.classList.add('hidden');
    }
  }

  function refreshPlanLayer() {
    const layer = document.querySelector('#layer-plans');
    if (!layer) return;
    const marching = (S.plans || []).filter(p => p.status === 'march');
    const sig = marching.map(p => p.id + ':' + p.targetId + ':' + p.faction + ':' + p.formationIds.join('.')).join('|');
    if (sig === planSig) return;
    planSig = sig;
    layer.innerHTML = '';
    marching.forEach(plan => {
      const f = S.formById[plan.formationIds[0]];
      if (!f) return;
      const from = S.byId[f.provinceId];
      const to = S.byId[plan.targetId];
      if (!from || !to) return;
      const dx = to.cx - from.cx, dy = to.cy - from.cy;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const ux = dx / len, uy = dy / len;
      const sx = from.cx + ux * 34, sy = from.cy + uy * 34;
      const ex = to.cx - ux * 38, ey = to.cy - uy * 38;
      const mx = (sx + ex) / 2 - uy * 34, my = (sy + ey) / 2 + ux * 34;
      const d = 'M' + sx + ',' + sy + ' Q' + mx + ',' + my + ' ' + ex + ',' + ey;
      const color = RW.FACTIONS[plan.faction].color;
      const glow = svgEl('path', { d: d, class: 'plan-glow', stroke: color });
      const line = svgEl('path', {
        d: d, class: 'plan-line' + (plan.faction === 'player' ? '' : ' enemy'),
        stroke: color, 'marker-end': 'url(#arrow-' + plan.faction + ')'
      });
      layer.appendChild(glow);
      layer.appendChild(line);
    });
  }

  function refreshBattleLayer() {
    const layer = document.querySelector('#layer-battles');
    if (!layer) return;
    const sig = (S.battles || []).map(b => b.provinceId + ':' + b.attacker).join('|');
    if (sig === battleSig) return;
    battleSig = sig;
    if ((S.battles || []).length) RW.Audio.play('battle');
    RW.Audio.setMood((S.battles || []).length ? 'war' : 'peace');
    layer.innerHTML = '';
    (S.battles || []).forEach(b => {
      const p = S.byId[b.provinceId];
      if (!p) return;
      const ring = svgEl('circle', {
        cx: p.cx, cy: p.cy, r: 27, class: 'battle-ring'
      });
      const icon = svgEl('text', {
        x: p.cx, y: p.cy - 22, class: 'battle-icon' + (b.attacker === 'crisis' ? ' crisis' : '')
      });
      icon.textContent = '⚔';
      layer.appendChild(ring);
      layer.appendChild(icon);
    });
  }

  function bindMap() {
    const stage = $('#map-stage');
    const svg = $('#map');
    /* iOS 会忽略 user-scalable=no，这里拦掉原生捏合，交给地图自己的双指缩放 */
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => {
      stage.addEventListener(t, (e) => e.preventDefault(), { passive: false });
    });
    svg.addEventListener('click', (e) => {
      if (panMoved) { panMoved = false; return; }
      const g = e.target.closest('.prov');
      if (!g) return;
      const id = g.getAttribute('data-id');
      if (S.planMode) {
        const legal = G.legalTargets();
        if (legal.indexOf(id) >= 0) {
          openPlanModal(id);
        } else {
          const tp = S.byId[id];
          const seaApproach = tp && S.provinces.some(p => p.owner === 'player' && (p.seaLinks || []).indexOf(id) >= 0);
          if (seaApproach && !G.hasSeaControl('player')) {
            toast('缺乏制海权与舰队掩护：无法跨海登陆 ' + tp.name + '。', 'bad');
          } else {
            toast('只能进攻与己方领土接壤的前线省份，或通过短程登陆 / 空降突入敌后。', 'bad');
          }
        }
        return;
      }
      if (pickMove) {
        if (!pickMove.targets.has(id)) { toast('该省份不在所选编制的可调动范围内。', 'bad'); return; }
        let moved = 0, lastMsg = '';
        pickMove.fids.forEach(fid => {
          const res = G.moveFormation(fid, id);
          if (res.ok) { moved++; lastMsg = res.msg; }
        });
        pickMove = null;
        refreshMap();
        if (moved > 0) RW.Audio.play('move');
        toast(moved > 1 ? moved + ' 支编制已开始调动' : (moved === 1 ? (lastMsg || '调动已下达') : '调动失败'), moved ? 'war' : 'bad');
        renderPanel();
        return;
      }
      selectProvince(id);
      // 直接点击可进攻的敌方/中立省份，立即打开进攻计划
      const tp = S.byId[id];
      if (!tp || tp.owner === 'player' || !S.started || S.over) return;
      // 尚未交战：边境省份点击后询问是否宣战
      if (tp.owner !== 'neutral' && tp.owner !== 'crisis' && !G.atWar(tp.owner)) {
        const touching = S.provinces.some(q => q.owner === 'player' &&
          ((q.neighbors || []).indexOf(id) >= 0 || (q.seaLinks || []).indexOf(id) >= 0));
        if (touching) {
          const fn = RW.FACTIONS[tp.owner].name;
          openConfirm('向 ' + fn + ' 宣战？',
            '开局双方尚未交战。宣战后你可以进攻 ' + fn + ' 的边境省份，但对方也会放开手脚向你进攻。<br><br>不想开战的话，也可以继续建设、扩张中立区，等对方先动手。',
            'declare-war', tp.owner, '宣战');
        } else {
          toast('与 ' + RW.FACTIONS[tp.owner].name + ' 尚未交战，且该省不在你的边境上。', 'bad');
        }
        return;
      }
      const legal = G.legalTargets();
      if (legal.indexOf(id) >= 0) {
        openPlanModal(id);
        return;
      }
      if (tp.owner !== 'neutral' && (S.playerTruce[tp.owner] || 0) > S.day) {
        toast('与 ' + RW.FACTIONS[tp.owner].name + ' 处于停战期，暂时无法进攻。', 'bad');
        return;
      }
      const seaApproach = S.provinces.some(p => p.owner === 'player' && (p.seaLinks || []).indexOf(id) >= 0);
      const landAdj = S.provinces.some(p => p.owner === 'player' && (p.neighbors || []).indexOf(id) >= 0);
      if (seaApproach && !G.hasSeaControl('player')) {
        toast('缺乏制海权与舰队掩护：无法跨海登陆 ' + tp.name + '。', 'bad');
      } else if (!legal.length) {
        toast('当前没有可出击的编制：先在「编制」里生产或调动部队。', 'bad');
      } else if (landAdj || seaApproach) {
        toast('该省已与你的领土接壤，但没有待命编制能抵达：先把部队调到相邻省份。', 'bad');
      } else {
        toast('只能进攻与己方领土接壤的前线省份，或通过短程登陆 / 空降突入敌后。', 'bad');
      }
    });
    const hintEl = $('#map-hint');
    if (hintEl) {
      hintEl.addEventListener('click', () => {
        if (!pickMove) return;
        pickMove = null;
        refreshMap();
      });
    }
    svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (pickMove) { pickMove = null; refreshMap(); toast('已取消调动', 'info'); return; }
      if (S.planMode) { S.planMode = false; refreshMap(); toast('已取消计划', 'info'); }
    });
    svg.addEventListener('mouseover', (e) => {
      const g = e.target.closest('.prov');
      if (!g) return;
      const id = g.getAttribute('data-id');
      const p = S.byId[id];
      if (!p) return;
      showTip(e, p);
    });
    svg.addEventListener('mousemove', (e) => {
      if (!hoverProv) return;
      const tip = $('#map-tip');
      const rect = stage.getBoundingClientRect();
      const z = uiZoom;
      const mx = (e.clientX - rect.left) / z;
      const my = (e.clientY - rect.top) / z;
      const sw = rect.width / z;
      let x = mx + 16;
      let y = my + 14;
      if (x > sw - 220) x = mx - 200;
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    });
    svg.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.prov')) {
        hoverProv = null;
        $('#map-tip').classList.add('hidden');
      }
    });

    // 缩放：滚轮 / 按钮 / 双击
    /* 视图重排统一走 rAF：一帧最多一次，高频 pointermove/滚轮/捏合不再逐事件卡顿 */
    let viewRaf = 0;
    let pendingPan = false;
    let pendingZoom = null;
    function scheduleView() {
      if (viewRaf) return;
      viewRaf = requestAnimationFrame(() => {
        viewRaf = 0;
        if (pendingZoom) {
          const z = pendingZoom;
          pendingZoom = null;
          zoomAt(z.clientX, z.clientY, z.factor);
        } else if (pendingPan) {
          pendingPan = false;
          applyView();
        }
      });
    }
    stage.addEventListener('wheel', (e) => {
      if (!mapReady) return;
      e.preventDefault();
      const f = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      if (pendingZoom) pendingZoom.factor *= f;   // 同帧多次滚轮：系数累乘，锚点取第一次位置
      else pendingZoom = { clientX: e.clientX, clientY: e.clientY, factor: f };
      scheduleView();
    }, { passive: false });
    /* 双击：有待命编制的己方省份 → 直接进入调动（点目标省即出发，免确认）；其余双击复位视图 */
    svg.addEventListener('dblclick', (e) => {
      const g = e.target.closest('.prov');
      const id = g ? g.getAttribute('data-id') : null;
      const p = id ? S.byId[id] : null;
      const idle = p && p.owner === 'player' && S.started && !S.over && !S.planMode && !pickMove
        ? S.formations.filter(f => f.provinceId === id && f.faction === 'player' && f.status === 'idle' && f.hp > 0)
        : [];
      if (idle.length) {
        startMovePick(idle.map(f => f.id));
        return;
      }
      resetView();
    });
    const zoomBox = $('#map-zoom');
    if (zoomBox) {
      zoomBox.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const act = b.getAttribute('data-zoom');
        if (act === 'reset') { resetView(); return; }
        const r = svg.getBoundingClientRect();
        zoomAt(r.left + r.width / 2, r.top + r.height / 2, act === 'in' ? 1.3 : 1 / 1.3);
      });
    }

    // 平移 / 触屏手势：单指拖动平移，双指捏合缩放（手机端核心操作）
    const pts = new Map();
    let pinch = null;
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('#map-modes, #map-zoom, #map-legend, #map-plate, #map-hint')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const arr = Array.from(pts.values());
        pinch = { d: Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y) };
        panState = null;
        stage.classList.remove('panning');
      } else if (pts.size === 1 && e.button === 0 && mapReady) {
        const ctm = svg.getScreenCTM();
        panState = { x: e.clientX, y: e.clientY, cx: viewCx, cy: viewCy, k: (ctm && ctm.a) ? ctm.a : 1 };
        panMoved = false;
        stage.classList.add('panning');
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const arr = Array.from(pts.values());
        const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
        if (pinch.d > 0 && d > 0 && mapReady) {
          pendingZoom = {
            clientX: (arr[0].x + arr[1].x) / 2,
            clientY: (arr[0].y + arr[1].y) / 2,
            factor: d / pinch.d
          };
          scheduleView();
        }
        pinch.d = d;
        return;
      }
      if (!panState) return;
      const dx = e.clientX - panState.x;
      const dy = e.clientY - panState.y;
      if (!panMoved && Math.abs(dx) + Math.abs(dy) > 4) panMoved = true;
      if (!panMoved) return;
      viewCx = panState.cx - dx / panState.k;
      viewCy = panState.cy - dy / panState.k;
      pendingPan = true;
      scheduleView();
    });
    const endPointer = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (!pts.size && panState) {
        panState = null;
        stage.classList.remove('panning');
        setTimeout(() => { panMoved = false; }, 60);
      }
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
  }

  function showTip(e, p) {
    hoverProv = p.id;
    const lvl = G.intelLevel(p.id);
    const out = G.outputOf(p);
    const max = G.garrisonMax(p);
    const forms = S.formations.filter(f => f.provinceId === p.id && f.hp > 0);
    const blds = p.buildings.filter(b => b.daysLeft === 0).map(b => RW.BUILDINGS[b.type].name);
    const blding = p.buildings.filter(b => b.daysLeft > 0)
      .map(b => RW.BUILDINGS[b.type].name + '(' + b.daysLeft + '月)');
    const tip = $('#map-tip');
    let rows = `
      <div class="tt-row"><span>归属</span><b style="color:${RW.FACTIONS[p.owner].color}">${RW.FACTIONS[p.owner].name}</b></div>
      <div class="tt-row"><span>地形</span><b>${RW.TERRAIN[p.terrain].name}${p.coastal ? ' / 沿海' : ''}</b></div>`;
    if (lvl === 2) {
      rows += `
      <div class="tt-row"><span>防御 / 驻防</span><b>${out.defense} / ${Math.round(p.garrisonHp)}·${Math.round(max)}</b></div>
      <div class="tt-row"><span>产出</span><b>金${out.metal} 能${out.energy} 硅${out.silicon} 油${out.oil}</b></div>
      <div class="tt-row"><span>基地</span><b>港${out.ports} 场${out.airbases} 厂${out.factories}</b></div>
      <div class="tt-row"><span>编制</span><b>${forms.length} 支</b></div>
      ${blds.length ? `<div class="tt-row"><span>建筑</span><b style="max-width:130px;text-align:right">${blds.join('、')}</b></div>` : ''}
      ${blding.length ? `<div class="tt-row"><span>在建</span><b style="max-width:130px;text-align:right;color:#ffb066">${blding.join('、')}</b></div>` : ''}
      ${p.defPlan ? '<div class="tt-row"><span>防御计划</span><b style="color:#ffb066">已部署</b></div>' : ''}`;
    } else if (lvl === 1) {
      rows += `
      <div class="tt-row"><span>防御 / 驻防</span><b>约 ${Math.round(out.defense / 5) * 5} / 约 ${Math.round(p.garrisonHp / 100) * 100}</b></div>
      <div class="tt-row"><span>情报</span><b style="color:#8b98a3">基础 — 明细不明（侦查者可扩展范围）</b></div>`;
    } else {
      rows += `<div class="tt-row"><span>情报</span><b style="color:#8b98a3">无 — 仅知归属与地形</b></div>`;
    }
    tip.innerHTML = `<div class="tt-name">${p.name}${p.isCapital ? ' ★ 首都' : ''}</div>` + rows;
    tip.classList.remove('hidden');
    const stage = $('#map-stage');
    const rect = stage.getBoundingClientRect();
    tip.style.left = (e.clientX - rect.left + 16) + 'px';
    tip.style.top = (e.clientY - rect.top + 14) + 'px';
  }

  function selectProvince(id) {
    S.selected = id;
    tab = 'province';
    syncTabs();
    renderPanel();
    refreshMap();
  }

  /* ============================ 顶栏 ============================ */
  let lastTechN = -1;
  function refreshTopbar() {
    if (S.started && S.researched && S.researched.player.length > lastTechN) {
      if (lastTechN >= 0) RW.Audio.play('tech');
      lastTechN = S.researched.player.length;
    }
    if (!S.started) return;
    const row = $('#res-row');
    row.innerHTML = RW.RES_ORDER.map(k => {
      const m = RW.RES_META[k];
      const net = S.lastNet[k] || 0;
      return `<div class="res-chip" title="${m.name}">
        <span class="res-icon" style="color:${m.color};border:1px solid ${m.color}55">${m.glyph}</span>
        <span class="res-val">${fmt(S.res[k])}</span>
        <span class="res-net ${net >= 0 ? 'pos' : 'neg'}">${net >= 0 ? '+' : ''}${Math.round(net)}</span>
      </div>`;
    }).join('');
    const cap = G.mpCap();
    const mpv = $('#mp-val'), mpc = $('#mp-cap'), mpn = $('#mp-net');
    if (mpv) mpv.textContent = G.fmtNum(S.mp);
    if (mpc) mpc.textContent = '/ ' + G.fmtNum(cap);
    if (mpn) mpn.textContent = '+' + G.fmtNum(Math.max(150, Math.round(cap * 0.02))) + '/月';
    $('#clock-day').textContent = dateText(S.day);
    const subs = S.over ? (S.over === 'win' ? '战役胜利' : S.over === 'end' ? '战役结束' : '战役失败') :
      S.speed === 0 ? '已暂停' : '运行中 · ' + S.speed + '×';
    $('#clock-sub').textContent = subs;
    document.querySelectorAll('#speed-ctl button').forEach(b => {
      b.classList.toggle('on', Number(b.getAttribute('data-speed')) === S.speed);
    });
  }

  function renderLog() {
    const feed = $('#logfeed');
    if (!feed) return;
    const lines = S.log.slice(-60).slice().reverse();
    feed.innerHTML = lines.map(l => {
      const cls = l.type && l.type !== 'info' ? ' ' + l.type : '';
      return `<div class="log-line${cls}"><span class="lt">${dateShort(l.day)}</span><span>${l.text}</span></div>`;
    }).join('');
  }

  /* ============================ 面板公共 ============================ */
  function switchTab(name) {
    tab = name;
    syncTabs();
    renderPanel();
  }

  function syncTabs() {
    document.querySelectorAll('#tabs button').forEach(b => {
      b.classList.toggle('on', b.getAttribute('data-tab') === tab);
    });
  }

  function renderPanel() {
    const el = $('#panel');
    if (!el) return;
    const top = el.scrollTop;
    let html = '';
    if (!S.started) html = '<div class="empty">战役尚未开始</div>';
    else if (tab === 'province') html = provincePanel();
    else if (tab === 'army') html = armyPanel();
    else if (tab === 'tech') html = techPanel();
    else if (tab === 'focus') html = focusPanel();
    else if (tab === 'diplo') html = diploPanel();
    else html = reportPanel();
    el.innerHTML = html;
    el.scrollTop = top;
    refreshTechTip(el);
    lastPanelAt = performance.now();
  }

  /* ============================ 国策面板 ============================ */
  function focusPanel() {
    const cur = S.focus.current;
    const curF = cur ? RW.FOCUS[cur] : null;
    const total = Object.keys(RW.FOCUS).filter(id => (RW.FOCUS[id].faction || 'anvil') === S.nation).length;
    const done = Object.keys(S.focus.done).length;
    const prog = curF ? 1 - S.focus.daysLeft / curF.days : 0;
    const cd = G.lawCdLeft();
    const cap = G.mpCap();

    let html = `<div class="panel-head"><div class="eyebrow">POLITICAL FOCUS</div>
      <div class="panel-title"><h2>国策与动员</h2><span class="sub">已完成 ${done} / ${total}</span></div></div>`;

    html += `<div class="focus-now ${curF ? '' : 'idle'}">
      <div class="fn-top"><span class="fn-label">当前政略</span>
        <span class="fn-state">${curF ? '进行中' : '空闲'}</span></div>
      ${curF ? `<div class="fn-name">${curF.name}</div>
        <div class="fn-bar"><i style="width:${Math.round(prog * 100)}%"></i></div>
        <div class="fn-sub">${curF.desc} · 剩余 ${Math.max(0, S.focus.daysLeft)} 月</div>`
        : `<div class="fn-sub">点击下方可执行国策开始。同一时间只执行一个，中途切换会丢弃当前进度。</div>`}
    </div>`;

    const nat = RW.NATIONS[S.nation] || RW.NATIONS.anvil;
    const skCd = G.skillCd();
    html += `<div class="sec-title">国家技能</div>
      <div class="skill-card" style="border-color:${nat.color}">
        <div class="sk-top"><span class="sk-glyph" style="color:${nat.color}">${nat.skill.glyph}</span>
          <div><b>${nat.skill.name}</b><div class="sk-sub">${nat.skill.desc} · 冷却 ${nat.skill.cd} 月</div></div>
          <button class="btn-mini" data-act="skill" ${skCd > 0 ? 'disabled' : ''}>${skCd > 0 ? '冷却 ' + skCd + ' 月' : '发动'}</button>
        </div>
      </div>`;

    html += `<div class="sec-title">动员法案</div>
      <div class="law-row">${RW.LAWS.map(l => `
        <button class="law-btn ${l.id === S.law ? 'on' : ''}" data-act="law" data-id="${l.id}"
          ${l.id === S.law || cd > 0 ? 'disabled' : ''} title="${l.note}">
          <b>${l.name}</b><span>${l.note}</span>
        </button>`).join('')}
      </div>
      <div class="law-note">可用人力 <b>${G.fmtNum(S.mp)}</b> / 上限 ${G.fmtNum(cap)}${cd > 0 ? ' · 法案冷却 ' + cd + ' 月' : ''}</div>`;

    html += `<div class="sec-title">国策树 · ${nat.name}</div><div class="focus-board">`;
    RW.FOCUS_ORDER.forEach(b => {
      const meta = RW.FOCUS_BRANCH[b];
      const bName = (nat.branchName && nat.branchName[b]) || meta.name;
      html += `<div class="focus-col"><div class="fc-head" style="color:${meta.color}">${bName}</div>`;
      Object.keys(RW.FOCUS).filter(id => RW.FOCUS[id].branch === b && (RW.FOCUS[id].faction || 'anvil') === S.nation).forEach(id => {
        const f = RW.FOCUS[id];
        const st = G.focusState(id);
        const reqTxt = (f.req || []).map(r => RW.FOCUS[r].name).join('、');
        const tag = st === 'done' ? '已完成' : st === 'active' ? '进行中' :
          st === 'locked' ? '需 ' + reqTxt : '可执行';
        html += `<div class="focus-card ${st}" ${st === 'available' ? `data-act="focus" data-id="${id}"` : ''} title="${f.desc}">
          <div class="fc-name">${f.name}</div>
          <div class="fc-meta"><span>${f.days} 月</span><span class="fc-tag">${tag}</span></div>
          <div class="fc-desc">${f.desc}</div>
        </div>`;
      });
      html += `</div>`;
    });
    html += `</div>`;

    const sp = G.spirits();
    if (sp.length) {
      html += `<div class="sec-title">国家精神</div><div class="spirit-row">${sp.map(x =>
        `<span class="spirit" title="${x.desc}">${x.name}</span>`).join('')}</div>`;
    }
    return html;
  }

  /* ============================ 省份面板 ============================ */
  function provincePanel() {
    const p = S.selected ? S.byId[S.selected] : null;
    if (!p) {
      return `<div class="panel-head"><div class="eyebrow">PROVINCE DOSSIER</div>
        <div class="panel-title"><h2>省份档案</h2><span class="sub">未选择</span></div></div>
        <div class="empty">点击地图上的任意省份<br>查看产出、建筑、驻防与编制</div>`;
    }
    const out = G.outputOf(p);
    const max = G.garrisonMax(p);
    const ratio = clamp(p.garrisonHp / max, 0, 1);
    const stationed = S.formations.filter(f => f.provinceId === p.id && f.hp > 0);
    const constructions = p.buildings.filter(b => b.daysLeft > 0);
    const completed = p.buildings.filter(b => b.daysLeft === 0);
    const mine = p.owner === 'player';
    const lvl = G.intelLevel(p.id);
    const limited = !mine && lvl < 2;
    const idleHere = stationed.filter(f => f.faction === 'player' && f.status === 'idle' && !f.transfer);
    const busyHere = stationed.filter(f => f.faction === 'player' && (f.status !== 'idle' || f.transfer));
    const idleWhy = idleHere.length ? ''
      : busyHere.length
        ? '本省编制都在执行任务：' + busyHere.map(f => f.name + '（' + (f.transfer
            ? '调动中 · 剩 ' + Math.max(0, f.transfer.daysLeft) + ' 月'
            : statusName(f.status)) + '）').join('、') + '，恢复待命后才能下达新命令'
        : '本省没有驻军，需先生产或从别处调一支编制过来';

    let html = `
      <div class="panel-head">
        <div class="eyebrow">PROVINCE DOSSIER</div>
        <div class="panel-title"><h2>${p.name}${p.isCapital ? ' ★' : ''}</h2><span class="sub">${p.id.toUpperCase()}</span></div>
      </div>
      <div class="chips">
        ${ownerChip(p.owner)}
        ${terrainChip(p)}
        ${p.isCapital ? '<span class="chip warn">首都</span>' : ''}
        ${p.defPlan && !limited ? '<span class="chip warn">防御计划</span>' : ''}
      </div>
      ${limited ? `<div class="hint-strip" style="margin:8px 0">${lvl === 1
        ? '情报等级：基础 — 只能确认大致防御与驻防，产出、建筑与编制明细无法获取。侦查者指挥官可把基础情报延伸到国境两省之内。'
        : '情报等级：无 — 你只知道它的归属与地形。推进前线、派侦查者或空投侦察后才能获得情报。'}</div>` : ''}

      <div class="section">
        <div class="stat-grid">
          <div class="stat"><div class="k">防御值</div><div class="v">${lvl === 2 ? out.defense : lvl === 1 ? '约 ' + Math.round(out.defense / 5) * 5 : '?'}</div></div>
          <div class="stat"><div class="k">建筑槽位</div><div class="v">${lvl === 2 ? p.buildings.length + '<small>/ ' + p.slots + '</small>' : '?'}</div></div>
          <div class="stat"><div class="k">编制容量</div><div class="v">${lvl === 2 ? stationed.length + '<small>/ ' + out.capacity + '</small>' : '?'}</div></div>
          <div class="stat"><div class="k">交通等级</div><div class="v">${lvl === 2 ? out.infra + '<small>' + (out.infra >= 2 ? '铁路' : out.infra === 1 ? '公路' : '无') + '</small>' : '?'}</div></div>
          <div class="stat"><div class="k">${RW.BUILDINGS.port.name} / ${RW.BUILDINGS.airbase.name}</div><div class="v">${lvl === 2 ? out.ports + '<small>/ ' + out.airbases + '</small>' : '?'}</div></div>
        </div>
      </div>

      <div class="section">
        <div class="bar-label"><span>驻防值</span><span>${lvl === 2 ? Math.round(p.garrisonHp) + ' / ' + Math.round(max) : lvl === 1 ? '约 ' + Math.round(p.garrisonHp / 100) * 100 + ' / 约 ' + Math.round(max / 100) * 100 : '未知'}</span></div>
        ${lvl >= 1 ? `<div class="bar ${hpBarClass(ratio)}"><i style="width:${ratio * 100}%"></i></div>` : ''}
      </div>

      ${limited ? '' : `<div class="section">
        <div class="section-title">资源产出 <span class="hint">每月</span></div>
        <div class="yield-grid">
          ${RW.RES_ORDER.map(k => `<div class="yield"><span class="k" style="color:${RW.RES_META[k].color}">${RW.RES_META[k].glyph}</span><span class="v" style="color:${RW.RES_META[k].color}">+${out[k]}</span></div>`).join('')}
        </div>
      </div>`}
    `;

    if (!limited && constructions.length) {
      html += `<div class="section"><div class="section-title">建造中</div>` +
        constructions.map(b => {
          const def = RW.BUILDINGS[b.type];
          const total = def.days;
          const pr = 1 - b.daysLeft / total;
          return `<div class="queue-row"><div class="qr-main">
            <div class="qr-name">${def.name}</div>
            <div class="bar tech" style="margin-top:5px"><i style="width:${(pr * 100).toFixed(0)}%"></i></div>
            <div class="qr-sub">剩余 ${b.daysLeft} 月</div>
          </div></div>`;
        }).join('') + `</div>`;
    }

    if (!limited && completed.length) {
      html += `<div class="section"><div class="section-title">已建成 <span class="hint">${completed.length} 座</span></div>
        <div class="chips">${completed.map(b => {
          const def = RW.BUILDINGS[b.type];
          return `<span class="chip">${def.glyph} ${def.name}</span>`;
        }).join('')}</div></div>`;
    }

    if (!limited) {
    html += `<div class="section"><div class="section-title">建造 <span class="hint">${!mine ? '非己方省份' : p.terrain === 'hill' ? '山地施工：造价 +30%、工期 +1 月' : '点击立即开工'}</span></div>
      <div class="bld-grid">`;

    Object.keys(RW.BUILDINGS).forEach(type => {
      const def = RW.BUILDINGS[type];
      const chk = G.canBuild(p.id, type);
      const count = p.buildings.filter(b => b.type === type).length;
      const disabled = !mine || !chk.ok;
      const why = !mine ? '非己方省份，无法建造' : (!chk.ok ? def.name + '：' + chk.msg : '');
      const bcost = G.buildCostOf(type, p);
      const bdays = G.buildDaysOf(type, p);
      html += `<div class="bld ${disabled ? 'disabled' : ''} ${disabled && mine ? 'blocked' : ''}" ${disabled ? `data-why="${why}"` : `data-act="build" data-id="${p.id}" data-type="${type}"`}
        title="${def.desc} · ${costText(bcost)} · ${bdays}月${chk.ok ? '' : ' · ' + chk.msg}">
        <div class="bg">${def.glyph}</div>
        <div class="bn">${def.name}${count ? ' ×' + count : ''}</div>
        <div class="bc">${costText(bcost)}</div>
      </div>`;
    });

    html += `</div></div>`;

    html += `<div class="section"><div class="section-title">驻扎编制
      <span class="hint">${stationed.length} 支</span>
      ${stationed.some(f => f.status === 'idle') ? `<button class="btn btn-sm" data-act="move-all" data-id="${p.id}">全部调动</button>` : ''}
    </div>`;
    html += `<div class="hint-strip" style="margin:6px 0 8px">点「调动」单支调，或点「全部调动」整省一起调：在地图上点选高亮的己方省份即可行军；行军需要时间，途中不可作战。</div>`;
    if (!stationed.length) {
      html += `<div class="empty">无编制驻扎于此<br>建造${RW.BUILDINGS.factory.name}后可生产</div>`;
    } else {
      stationed.forEach(f => { html += formCard(f, true); });
    }
    html += `</div>`;
    }

    if (mine) {
      html += `<div class="section"><div class="section-title">作战与防务</div>
        <div class="btn-row">
          <button class="btn" data-act="produce-open" data-id="${p.id}">生产编制</button>
          <button class="btn" data-act="plan-mode" ${idleHere.length ? '' : 'disabled'} title="${idleWhy || '选择敌方省份，投入本省待命编制'}">制定进攻计划</button>
        </div>
        <div class="btn-row">
          ${p.defPlan
            ? `<button class="btn btn-danger btn-block" data-act="undeploy" data-id="${p.id}">撤销防御计划</button>`
            : `<button class="btn btn-block" data-act="deploy" data-id="${p.id}" ${idleHere.length ? '' : 'disabled'} title="${idleWhy || '把本省待命编制转为防御部署'}">部署独立防御计划${idleHere.length ? '' : (busyHere.length ? '（编制执行任务中）' : '（需驻扎编制）')}</button>`}
        </div>
        ${idleWhy ? `<div class="why-line">${idleWhy}</div>` : ''}
        <div class="hint-strip" style="margin-top:8px">
          防御计划：驻防值 +18%，防御 +28，容量 +1。进攻方将优先与驻防和驻扎编制交战。
        </div>
      </div>`;
    }

    return html;
  }

  /* ============================ 编制面板 ============================ */
  function formCard(f, compact) {
    const p = S.byId[f.provinceId];
    const ratio = clamp(f.hp / f.maxHp, 0, 1);
    const dm = RW.DOMAIN_META[f.domain];
    const atk = f.atk;
    const mine = f.faction === 'player';
    let actions = '';
    if (mine) {
      const busyWhy = f.status !== 'idle' ? '该编制正在' + statusName(f.status) + '，恢复待命后才可操作' : '';
      const moveBtn = f.transfer
        ? `<button class="btn btn-sm" data-act="cancel-move" data-id="${f.id}">取消调动</button>`
        : `<button class="btn btn-sm" data-act="move-form" data-id="${f.id}" ${f.status !== 'idle' ? 'disabled' : ''} title="${busyWhy}">调动</button>`;
      const supBtn = `<button class="btn btn-sm" data-act="replenish" data-id="${f.id}" ${f.status !== 'idle' ? 'disabled' : ''} title="${busyWhy}">紧急补充</button>`;
      actions = compact
        ? `<div class="fc-actions">${moveBtn}${supBtn}</div>`
        : `<div class="fc-actions">
        ${moveBtn}
        ${supBtn}
        <button class="btn btn-sm" data-act="focus-prov" data-id="${f.provinceId}">定位省份</button>
        <button class="btn btn-sm btn-danger" data-act="disband" data-id="${f.id}">解散</button>
      </div>`;
    }
    const transferTxt = f.transfer && S.byId[f.transfer.to]
      ? ` · 调动至 ${S.byId[f.transfer.to].name}（剩余 ${Math.max(0, f.transfer.daysLeft)} 月）`
      : '';
    return `<div class="form-card">
      <div class="fc-head">
        <div>
          <div class="fc-name"><span style="color:${dm.color}">${dm.glyph}</span> ${f.name}</div>
          <div class="fc-sub">${dm.name} · 驻地 ${p ? p.name : '—'} · 战力 ${G.formationPower(f)}${transferTxt}</div>
        </div>
        <span class="status-tag ${f.status}">${statusName(f.status)}</span>
      </div>
      <div class="fc-hp">
        <div class="bar-label"><span>兵力 ${Math.round(ratio * 100)}%</span><span>${Math.round(f.hp)} / ${Math.round(f.maxHp)}</span></div>
        <div class="bar ${hpBarClass(ratio)}"><i style="width:${(ratio * 100).toFixed(1)}%"></i></div>
      </div>
      <div class="unit-grid">${unitPills(f.comp)}</div>
      <div class="trait-row">${traitRow(f.comp)}</div>
      ${compact ? '' : `<div class="chips" style="margin-top:7px">
        <span class="chip">对轻 ${Math.round(atk.light * ratio)}</span>
        <span class="chip">对重 ${Math.round(atk.heavy * ratio)}</span>
        <span class="chip">对空 ${Math.round(atk.air * ratio)}</span>
        <span class="chip">对舰 ${Math.round(atk.ship * ratio)}</span>
      </div>`}
      ${actions}
    </div>`;
  }

  function armyPanel() {
    const mine = S.formations.filter(f => f.faction === 'player');
    const plans = S.plans.filter(p => p.faction === 'player');
    const totalHp = mine.reduce((a, f) => a + f.hp, 0);
    const cmd = RW.COMMANDERS[S.commander] || { name: '—', tag: '', glyph: '' };
    const seaOk = G.hasSeaControl('player');
    const airOk = G.hasAirControl('player');

    let html = `
      <div class="panel-head">
        <div class="eyebrow">ORDER OF BATTLE</div>
        <div class="panel-title"><h2>编制</h2><span class="sub">${mine.length} 支 · ${Math.round(totalHp)} 兵力</span></div>
      </div>
      <div class="chips" style="margin-bottom:9px">
        <span class="chip warn">${cmd.glyph} ${cmd.name} · ${cmd.tag}</span>
        <span class="chip ${seaOk ? '' : 'warn'}">制海 ${seaOk ? '已掌握' : '未掌握'}</span>
        <span class="chip ${airOk ? '' : 'warn'}">制空 ${airOk ? '已掌握' : '未掌握'}</span>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary btn-block" data-act="produce-open">新建编制 / 生产队列</button>
      </div>
      <div class="hint-strip" style="margin-top:9px">
        陆海空编制完全独立。跨海登陆需要制海权与舰队，空投艇需要制空权。
        地形与交通（公路/铁路）决定行军速度（山地 ×0.58、海岸 ×0.86）；火炮在敌人不断补入战场时杀伤暴涨；实验蜘蛛可执行「斩首建筑」。山地建造成本 +30%、工期 +1 月，且建筑槽位只有 3 个。
      </div>
    `;

    html += `<div class="section"><div class="section-title">进行中的计划 <span class="hint">${plans.length}</span></div>`;
    if (!plans.length) {
      html += `<div class="empty">暂无作战计划<br>选择一个非己方省份后制定计划</div>`;
    } else {
      plans.forEach(pl => {
        const target = S.byId[pl.targetId];
        const pr = pl.status === 'march' ? 1 - pl.daysLeft / pl.totalDays : 1;
        html += `<div class="plan-row">
          <div class="pr-main">
            <div class="pr-name">→ ${target ? target.name : '未知'} <span class="status-tag ${pl.status === 'march' ? 'moving' : 'fighting'}">${pl.status === 'march' ? '行军' : '交战'}</span></div>
            <div class="bar ${pl.status === 'march' ? 'warn' : 'bad'}" style="margin-top:5px"><i style="width:${(pr * 100).toFixed(0)}%"></i></div>
            <div class="pr-sub">${pl.status === 'march' ? '剩余 ' + Math.max(0, pl.daysLeft) + ' 月抵达' : '自动推演中'} · 编制 ${pl.formationIds.length} 支</div>
          </div>
          ${pl.status === 'march' ? `<button class="btn btn-sm btn-danger" data-act="cancel-plan" data-id="${pl.id}">取消</button>` : ''}
        </div>`;
      });
    }
    html += `</div>`;

    if (S.production.length) {
      html += `<div class="section"><div class="section-title">生产队列 <span class="hint">${S.production.length}</span></div>`;
      S.production.forEach(o => {
        const p = S.byId[o.provinceId];
        const pr = 1 - o.daysLeft / o.days;
        html += `<div class="queue-row"><div class="qr-main">
          <div class="qr-name">${p ? p.name : '—'} · ${RW.DOMAIN_META[o.domain].name}编制</div>
          <div class="bar tech" style="margin-top:5px"><i style="width:${(pr * 100).toFixed(0)}%"></i></div>
          <div class="qr-sub">剩余 ${Math.max(0, o.daysLeft)} 月 · ${Object.keys(o.comp).map(k => RW.UNITS[k].name + '×' + o.comp[k]).join(' ')}</div>
        </div></div>`;
      });
      html += `</div>`;
    }

    /* 按驻地省份分组：一个省一眼看完，整省可一起调动 */
    const byProv = {};
    mine.forEach(f => { (byProv[f.provinceId] = byProv[f.provinceId] || []).push(f); });
    const provIds = Object.keys(byProv).sort((a, b) => {
      const pa = S.byId[a], pb = S.byId[b];
      return (pa && pb ? pa.name.localeCompare(pb.name, 'zh') : 0);
    });
    provIds.forEach(pid => {
      const arr = byProv[pid];
      const p = S.byId[pid];
      const idle = arr.filter(f => f.status === 'idle').length;
      const kind = ['land', 'sea', 'air'].map(d =>
        arr.some(f => f.domain === d) ? RW.DOMAIN_META[d].name : '').filter(Boolean).join('/');
      html += `<div class="section"><div class="section-title">
        ${p ? p.name : '—'} <span class="hint">${arr.length} 支 · ${kind}</span>
        ${idle ? `<button class="btn btn-sm" data-act="move-all" data-id="${pid}">全部调动</button>` : ''}
      </div>`;
      arr.forEach(f => { html += formCard(f, false); });
      html += `</div>`;
    });

    return html;
  }

  /* ============================ 科技面板 ============================ */
  function techBranches() {
    const tree = RW.NATION_TECH_TREE && RW.NATION_TECH_TREE[S.nation];
    if (tree && tree.branches) return tree.branches;
    return (RW.NATION_TECH_BRANCHES && RW.NATION_TECH_BRANCHES[S.nation]) || ['land', 'sea', 'air'];
  }
  function visibleTechCount() {
    return Object.keys(TECHS).filter(id => G.techState(id, 'player') !== 'unknown').length;
  }

  function techPanel() {
    const isSwarm = S.nation === 'swarm';
    let html = `
      <div class="panel-head">
        <div class="eyebrow">${isSwarm ? 'HIVE EVOLUTION' : 'RESEARCH DIRECTIVE'}</div>
        <div class="panel-title"><h2>${isSwarm ? '虫群进化' : '科技'}</h2><span class="sub">速度 ×${G.researchSpeed().toFixed(2)} · 已研究 ${S.researched.player.length}/${visibleTechCount()}</span></div>
      </div>
    `;
    if (S.research) {
      const t = TECHS[S.research.id];
      const pr = 1 - S.research.daysLeft / S.research.total;
      html += `<div class="research-bar">
        <div class="rb-title"><span>${t.name}</span><span>${Math.max(0, Math.ceil(S.research.daysLeft))} 月</span></div>
        <div class="bar tech" style="margin-top:7px"><i style="width:${(pr * 100).toFixed(0)}%"></i></div>
        <div class="rb-sub">同一时间只能进行一项研究 · 实验室可加速</div>
      </div>`;
    } else {
      html += `<div class="research-bar"><div class="rb-title"><span>研究空闲</span><span>—</span></div>
        <div class="rb-sub">选择一项科技开始研究。互斥节点一旦选定不可回头。</div></div>`;
    }

    html += `<div class="tech-legend">
      <span><i class="lg avail"></i>可研究</span>
      <span><i class="lg done"></i>已掌握</span>
      <span><i class="lg lock"></i>锁定</span>
      <span class="tl-hint">点击可研究节点查看详情</span>
    </div>`;

    const NODE_W = 114, NODE_H = 48, COL_GAP = 16, ROW_GAP = 9;
    const treeW = NODE_W * 3 + COL_GAP * 2;

    // 按 req 推导列号（最长路径），叶子按 DFS 顺序分行，父节点取子节点行均值
    function buildTechLayout(branch) {
      const ids = Object.keys(TECHS).filter(id => TECHS[id].branch === branch && G.techState(id, 'player') !== 'unknown');
      const kids = {};
      ids.forEach(id => { kids[id] = []; });
      const roots = [];
      ids.forEach(id => {
        const req = (TECHS[id].req || []).filter(r => TECHS[r] && TECHS[r].branch === branch);
        if (req.length) req.forEach(r => kids[r].push(id));
        else roots.push(id);
      });
      const colOf = {};
      function col(id) {
        if (colOf[id] != null) return colOf[id];
        const req = (TECHS[id].req || []).filter(r => TECHS[r] && TECHS[r].branch === branch);
        colOf[id] = req.length ? Math.max.apply(null, req.map(col)) + 1 : 0;
        return colOf[id];
      }
      ids.forEach(col);
      const rowOf = {};
      let leafRow = 0;
      function row(id) {
        if (rowOf[id] != null) return rowOf[id];
        rowOf[id] = 0;
        const ch = kids[id];
        if (!ch.length) rowOf[id] = leafRow++;
        else {
          const rs = ch.map(row);
          rowOf[id] = (Math.min.apply(null, rs) + Math.max.apply(null, rs)) / 2;
        }
        return rowOf[id];
      }
      roots.forEach(row);
      return { list: ids.map(id => ({ id: id, col: colOf[id], row: rowOf[id] })), rows: Math.max(leafRow, 1) };
    }

    techBranches().forEach(branch => {
      const meta = RW.BRANCH_META[branch];
      const built = buildTechLayout(branch);
      const layout = built.list;
      if (!layout.length) return;
      const treeH = built.rows * NODE_H + (built.rows - 1) * ROW_GAP;
      const pos = {};
      layout.forEach(n => { pos[n.id] = n; });
      const doneN = layout.filter(n => G.techState(n.id, 'player') === 'done').length;

      let edges = '';
      layout.forEach(n => {
        (TECHS[n.id].req || []).forEach(r => {
          if (!pos[r]) return;
          const a = pos[r];
          const x1 = a.col * (NODE_W + COL_GAP) + NODE_W;
          const y1 = a.row * (NODE_H + ROW_GAP) + NODE_H / 2;
          const x2 = n.col * (NODE_W + COL_GAP);
          const y2 = n.row * (NODE_H + ROW_GAP) + NODE_H / 2;
          const mx = (x1 + x2) / 2;
          const st = G.techState(n.id, 'player');
          edges += `<path d="M${x1},${y1} H${mx} V${y2} H${x2}" class="tt-edge ${st}"/>`;
        });
      });

      html += `<div class="tech-branch">
        <div class="tech-col-head"><i style="background:${meta.color}"></i>${meta.name}<span>${doneN}/${layout.length}</span></div>
        <div class="tech-tree" style="width:${treeW}px;height:${treeH}px">
          <svg class="tt-conn" width="${treeW}" height="${treeH}" viewBox="0 0 ${treeW} ${treeH}">${edges}</svg>`;

      layout.forEach(n => {
        const t = TECHS[n.id];
        const st = G.techState(n.id, 'player');
        const cls = st === 'done' ? 'done' : st === 'researching' ? 'researching' : st === 'locked' ? 'locked' : st === 'blocked' ? 'blocked' : 'available';
        const left = n.col * (NODE_W + COL_GAP);
        const top = n.row * (NODE_H + ROW_GAP);
        const badge = st === 'done' ? '✓' : t.group === 'apex' ? '★' : meta.short;
        const metaTxt = st === 'done' ? '已掌握' : st === 'researching' ? '研究中' : st === 'locked' ? '锁定' : st === 'blocked' ? '互斥' : t.days + ' 月';
        html += `<div class="ttech-node ${cls}" style="left:${left}px;top:${top}px;width:${NODE_W}px;height:${NODE_H}px"
          data-id="${n.id}" ${st === 'available' ? 'data-act="tech"' : ''}>
          <span class="ttn-badge">${badge}</span>
          <span class="ttn-body">
            <span class="ttn-name">${t.name}</span>
            <span class="ttn-meta">${metaTxt}</span>
          </span>
        </div>`;
      });

      html += `</div></div>`;
    });

    return html;
  }

  /* ---- 科技节点悬浮提示 ---- */
  const EFFECT_LABEL = {
    landAtk: '陆军攻击', seaAtk: '海军攻击', airAtk: '空军攻击',
    landCost: '陆军造价', oilUpkeep: '全军油料维护',
    rangeSea: '海上航程', rangeAir: '空中航程',
    mpCap: '人力上限', unitCost: '单位造价', income: '资源产出',
    buildSpeed: '建造速度', buildCost: '建筑造价', allAtk: '全军攻击',
    intel: '情报能力', researchSpeed: '研究速度', truceCost: '停战费用'
  };

  function techTipHtml(id) {
    const t = TECHS[id];
    const st = G.techState(id, 'player');
    const reqs = t.req || [];
    const reqHtml = reqs.length
      ? reqs.map(r => {
          const ok = G.techState(r, 'player') === 'done';
          return `<div class="ttp-row"><span class="${ok ? 'ok' : 'miss'}">${ok ? '✓' : '✗'} ${TECHS[r].name}</span><span class="k">${ok ? '已掌握' : '未完成'}</span></div>`;
        }).join('')
      : '<div class="ttp-row"><span class="k">无（起手科技）</span></div>';
    const excls = (t.excludes || []).map(x => TECHS[x].name);
    const effs = Object.keys(t.effects || {}).map(k => {
      const v = t.effects[k];
      const val = k.indexOf('range') === 0
        ? (v > 0 ? '+' : '') + v
        : (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
      return `<div class="ttp-row"><span class="k">${EFFECT_LABEL[k] || k}</span><b>${val}</b></div>`;
    }).join('');
    const unlocks = (t.unlock || []).map(u => RW.UNITS[u] ? RW.UNITS[u].name : u);
    const left = S.research && S.research.id === id ? Math.max(0, Math.ceil(S.research.daysLeft)) : 0;
    const foot = {
      done: '已掌握',
      researching: `研究中 · 剩余 ${left} 月`,
      locked: '前置未完成 · 无法研究',
      blocked: '与已选路线互斥',
      available: '可研究 · 点击查看详情'
    }[st];
    return `
      <div class="ttp-head"><span class="ttp-name">${t.name}</span><span class="ttp-branch">${RW.BRANCH_META[t.branch].name} · ${t.days} 月</span></div>
      <div class="ttp-desc">${t.desc}</div>
      <div class="ttp-sec">前置条件</div>${reqHtml}
      ${excls.length ? `<div class="ttp-sec">互斥</div><div class="ttp-row"><span class="miss">${excls.join('、')}</span></div>` : ''}
      <div class="ttp-sec">效果</div>${effs}
      ${unlocks.length ? `<div class="ttp-row"><span class="k">解锁单位</span><b>${unlocks.join('、')}</b></div>` : ''}
      <div class="ttp-foot${st === 'available' ? ' ready' : ''}">${foot}</div>`;
  }

  function showTechTip(node) {
    const id = node.getAttribute('data-id');
    const tip = $('#tech-tip');
    if (!id || !tip) return;
    tip.innerHTML = techTipHtml(id);
    tip.classList.remove('hidden');
    const r = node.getBoundingClientRect();
    const z = uiZoom;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const sidebar = $('#sidebar');
    let x = (sidebar ? sidebar.getBoundingClientRect().left / z : r.left / z) - w - 12;
    if (x < 8) x = Math.max(8, r.left / z - w - 10);
    let y = (r.top + r.height / 2) / z - h / 2;
    y = Math.max(8, Math.min(y, window.innerHeight / z - h - 8));
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }

  function hideTechTip() {
    const tip = $('#tech-tip');
    if (tip) tip.classList.add('hidden');
    hoverTechNode = null;
  }

  // 面板重绘后按鼠标位置恢复提示，避免时间流动时提示闪烁
  function refreshTechTip(panel) {
    if (!panelMouse) { hideTechTip(); return; }
    const under = document.elementFromPoint(panelMouse.x, panelMouse.y);
    const node = under && under.closest ? under.closest('.ttech-node') : null;
    if (node && panel.contains(node)) {
      hoverTechNode = node;
      showTechTip(node);
    } else {
      hideTechTip();
    }
  }

  /* ============================ 外交面板 ============================ */
  function diploPanel() {
    const enemyProvs = S.provinces.filter(p => ['red', 'purple', 'crisis'].indexOf(p.owner) >= 0).length;
    const playerProvs = G.ownedCount('player');
    let html = `
      <div class="panel-head">
        <div class="eyebrow">DIPLOMATIC DESK</div>
        <div class="panel-title"><h2>外交</h2><span class="sub">轻量化 · 仅贸易与停战</span></div>
      </div>
      <div class="mini-stats">
        <div class="mini-stat"><div class="k">己方省份</div><div class="v">${playerProvs}</div></div>
        <div class="mini-stat"><div class="k">敌对省份</div><div class="v" style="color:#ff9a90">${enemyProvs}</div></div>
        <div class="mini-stat"><div class="k">胜利条件</div><div class="v" style="font-size:10px">占领全部</div></div>
      </div>
    `;

    const DIPLO_DESC = {
      warAlly: '共同对敌，联合军费每月到账，宣战自动联动',
      pact: '互不侵犯 · 贸易冷却减半 · 共同对敌时升级为战争联盟',
      friendly: '高度友好 · 贸易关系紧密',
      partner: '初步信任 · 可继续深化关系',
      neutral: '互不往来 · 无关痛痒',
      hostile: '关系恶化 · 对方可能提前开战'
    };
    if (S.nation === 'swarm') {
      ['red', 'purple'].forEach(fid => {
        const f = RW.FACTIONS[fid];
        const alive = G.factionAlive(fid);
        const provs = S.provinces.filter(p => p.owner === fid).length;
        const st = G.diploState(fid);
        html += `<div class="faction-card" style="${alive ? '' : 'opacity:.45'}">
          <div class="fch">
            <span class="faction-dot" style="background:${f.color}"></span>
            <div style="flex:1">
              <div class="fcn" style="color:${f.text}">${f.name}</div>
              <div class="fcs">${alive ? '拥有 ' + provs + ' 个省份' : '已被消灭'}</div>
            </div>
            ${alive ? `<span class="chip" style="color:${st.color};border-color:${st.color}">${st.name}</span>` : ''}
          </div>
          ${alive ? `<div class="fcb">腐化蜂群没有外交。虫潮不会谈判——消灭它们，或被它们消灭。</div>
          <div class="fca"><button class="btn btn-sm btn-danger" data-act="declare-war" data-id="${fid}" ${st.key === 'war' ? 'disabled' : ''}>${st.key === 'war' ? '交战中' : '宣战'}</button></div>` : ''}
        </div>`;
      });
      html += `<div class="section"><div class="section-title">虫潮即宣言</div>
        <div class="hint-strip">腐化蜂群无外交：不能贸易、赠礼、缔结盟约，也不能购买停战。宣战只能由虫潮发起——点选敌方边境省份，或在上方直接宣战。蜂群不需要盟友，大陆终究会被菌毯覆盖。</div>
      </div>`;
      return html;
    }

    ['red', 'purple'].forEach(fid => {
      const f = RW.FACTIONS[fid];
      const alive = G.factionAlive(fid);
      const truce = G.truceLeft(fid);
      const cd = G.tradeCdLeft(fid);
      const provs = S.provinces.filter(p => p.owner === fid).length;
      const st = G.diploState(fid);
      const rel = G.diploRel(fid);
      const relPct = Math.round((rel + 100) / 2);
      const relColor = rel >= 15 ? '#5cd6a0' : rel > -30 ? '#9fb3c8' : '#ff9a90';
      const pact = G.diploRel(fid) >= 50 || st.key === 'pact';
      html += `<div class="faction-card" style="${alive ? '' : 'opacity:.45'}">
        <div class="fch">
          <span class="faction-dot" style="background:${f.color}"></span>
          <div style="flex:1">
            <div class="fcn" style="color:${f.text}">${f.name}</div>
            <div class="fcs">${alive ? '拥有 ' + provs + ' 个省份' : '已被消灭'}</div>
          </div>
          ${alive ? `<span class="chip" style="color:${st.color};border-color:${st.color}">${st.name}</span>` : ''}
        </div>
        ${alive ? `
        <div class="rel-bar-row">
          <span class="rel-label">好感</span>
          <div class="rel-bar"><div class="rel-fill" style="width:${relPct}%;background:${relColor}"></div></div>
          <span class="rel-num" style="color:${relColor}">${rel >= 0 ? '+' : ''}${Math.round(rel)}</span>
        </div>
        <div class="fcb">${DIPLO_DESC[st.key] || ''}${truce > 0 ? ' · 停战 ' + truce + ' 月' : ''}</div>
        <div class="fca">
          <button class="btn btn-sm" data-act="trade" data-id="${fid}" ${alive ? '' : 'disabled'}>贸易${cd ? '（' + cd + '月）' : ''}</button>
          <button class="btn btn-sm" data-act="gift" data-id="${fid}" ${alive && !G.atWar(fid) ? '' : 'disabled'} title="赠送 150 金，关系 +6">赠礼 150金</button>
          ${st.key === 'pact' || st.key === 'warAlly'
            ? `<button class="btn btn-sm btn-danger" data-act="break-pact" data-id="${fid}">撕毁盟约</button>`
            : `<button class="btn btn-sm" data-act="pact" data-id="${fid}" ${alive && !G.atWar(fid) && G.diploRel(fid) >= 50 ? '' : 'disabled'} title="需关系达到友好合作，缔约 300 金">结盟 300金</button>`}
          ${G.atWar(fid)
            ? `<button class="btn btn-sm" data-act="truce" data-id="${fid}" ${alive && truce <= 0 ? '' : 'disabled'}>停战 ${costText(G.truceCost())}</button>`
            : `<button class="btn btn-sm btn-danger" data-act="declare-war" data-id="${fid}" ${st.key === 'pact' ? 'disabled title="需先撕毁盟约"' : ''}>宣战</button>`}
        </div>` : ''}
      </div>`;
    });

    const cp = S.provinces.filter(p => p.owner === 'crisis').length;
    if (S.nation !== 'swarm') {
      html += `<div class="faction-card" style="${S.crisis.spawned ? '' : 'opacity:.75'}">
        <div class="fch">
          <span class="faction-dot" style="background:${RW.FACTIONS.crisis.color}"></span>
          <div style="flex:1">
            <div class="fcn" style="color:#b9ffc9">${RW.FACTIONS.crisis.name}</div>
            <div class="fcs">${S.crisis.spawned ? '危机势力 · 占据 ' + cp + ' 省' : '异常信号 · 预计 ' + dateText(S.crisis.day) + ' 爆发'}</div>
          </div>
          <span class="chip danger">无外交</span>
        </div>
        <div class="fcb">不属于常规 AI，不参与贸易与停战，会向全图扩张。只有彻底清除其省份才能结束危机。</div>
      </div>`;
    }

    html += `<div class="section"><div class="section-title">好感与警戒</div>
      <div class="hint-strip">好感低于 <b style="color:#ff9a90">−60</b> 时，该国将忍无可忍<b>立即宣战</b>；低于 −30 为「敌对」，对方可能提前开战。会降低好感的行为：<b>扩军</b>（新编制 −1.5～2）、<b>占领省份</b>（−6，对方与旁观国同受影响）、<b>建造军事设施</b>（−1）。贸易 +2、赠礼 +6 可回升好感；盟友对扩张的容忍度更高（激怒减半），但跌破 −40 会退出盟约。<br>外交六级：战争联盟 ＞ 结盟 ＞ 友好合作 ＞ 伙伴 ＞ 中立 ＞ 敌对。缔结盟约需「友好合作」（300金），盟约互不侵犯、贸易冷却减半，共同对敌时升级为战争联盟（联合军费、宣战联动）。撕毁盟约会信誉扫地。</div>
    </div>`;
    return html;
  }

  /* ============================ 战报面板 ============================ */
  function reportPanel() {
    let html = `
      <div class="panel-head">
        <div class="eyebrow">AFTER ACTION REPORT</div>
        <div class="panel-title"><h2>战报</h2><span class="sub">自动结算记录</span></div>
      </div>
      <div class="mini-stats">
        <div class="mini-stat"><div class="k">占领省份</div><div class="v">${S.stats.captures}</div></div>
        <div class="mini-stat"><div class="k">战役场次</div><div class="v">${S.stats.battles}</div></div>
        <div class="mini-stat"><div class="k">损失省份</div><div class="v" style="color:#ff9a90">${S.stats.lostProvinces}</div></div>
      </div>
    `;
    if (!S.reports.length) {
      html += `<div class="empty">尚无战斗记录<br>下达首个作战计划，观察自动推演</div>`;
    } else {
      S.reports.forEach(r => {
        const win = r.result === 'win';
        html += `<div class="report-row ${win ? 'win' : 'fail'}">
          <div class="rrt">${win ? '攻克' : '受挫'} · ${r.province}</div>
          <div class="rrs">
            ${dateShort(r.day)} · ${RW.FACTIONS[r.attacker].short} → ${RW.FACTIONS[r.defender].short}<br>
            进攻方损失 ${fmt(r.atkLoss)} 兵力 / 防守方损失 ${fmt(r.defLoss)} 驻防
          </div>
        </div>`;
      });
    }
    return html;
  }

  /* ============================ 模态框 ============================ */
  function openModal(html) {
    const root = $('#modal-root');
    // 重渲染（如生产弹窗加减数量）时保留滚动位置，避免列表跳回顶部
    const SCROLLERS = ['.modal-body', '.unit-picker'];
    const keep = SCROLLERS.map(sel => {
      const el = root.querySelector(sel);
      return el ? el.scrollTop : 0;
    });
    root.classList.remove('hidden');
    root.innerHTML = html;
    SCROLLERS.forEach((sel, i) => {
      if (keep[i] <= 0) return;
      const el = root.querySelector(sel);
      if (el) el.scrollTop = keep[i];
    });
  }
  function closeModal() {
    const root = $('#modal-root');
    root.classList.add('hidden');
    root.innerHTML = '';
    modalState = null;
  }

  /* ---- 大事件弹窗（自动暂停，关闭后恢复原速度） ---- */
  const MAJOR_TITLE = {
    crisis: '危机警报', war: '战局通报', bad: '紧急军情',
    eco: '大陆要闻', diplo: '外交公报', info: '大陆要闻'
  };
  function drainMajors() {
    if (majorOpen || !S.majors || !S.majors.length) return;
    if (!$('#modal-root').classList.contains('hidden')) return;
    const e = S.majors.shift();
    RW.Audio.play(e.type === 'bad' ? 'event' : 'event');
    const cls = e.type || 'info';
    majorOpen = true;
    majorResume = S.speed;
    S.speed = 0;
    refreshTopbar();
    openModal(`<div class="modal major-modal ${cls}">
      <div class="modal-head">
        <div>
          <h3>${MAJOR_TITLE[cls] || '大陆要闻'}</h3>
          <div class="mh-sub">${dateText(e.day)}</div>
        </div>
      </div>
      <div class="modal-body"><p class="major-text">${e.text}</p></div>
      <div class="modal-foot">
        <div class="foot-info">时间已暂停，关闭后按原速度继续。</div>
        <button class="btn btn-primary" data-mact="major-ok">继续</button>
      </div>
    </div>`);
  }
  function closeMajor() {
    closeModal();
    majorOpen = false;
    if (majorResume) { S.speed = majorResume; majorResume = 0; }
    refreshTopbar();
    setTimeout(drainMajors, 60);
  }

  function openPlanModal(targetId) {
    const elig = G.eligibleFormations(targetId);
    if (!elig.length) {
      toast('没有可用的编制能够抵达该省份。', 'bad');
      return;
    }
    const target = S.byId[targetId];
    elig.sort((a, b) => G.formationPower(b) - G.formationPower(a));
    modalState = {
      type: 'plan',
      targetId: targetId,
      selected: new Set(),
      priority: 'normal',
      mainFormationId: elig[0].id,
      restAllowed: false,
      objective: 'capture',
      targetBuilding: 0
    };
    renderPlanModal();
    void target;
  }

  function renderPlanModal() {
    const st = modalState;
    const target = S.byId[st.targetId];
    const elig = G.eligibleFormations(st.targetId).sort((a, b) => G.formationPower(b) - G.formationPower(a));
    const targetOut = G.outputOf(target);
    const defenders = S.formations.filter(f => f.provinceId === target.id && f.faction === target.owner && f.hp > 0);

    /* 按出发省份分组，每组可一键全选 / 清空 */
    const byProv = {};
    elig.forEach(f => { (byProv[f.provinceId] = byProv[f.provinceId] || []).push(f); });
    let rows = '';
    Object.keys(byProv).forEach(pid => {
      const arr = byProv[pid];
      const p = S.byId[pid];
      rows += `<div class="pf-group">
        <div class="pf-group-head">
          <span>${p ? p.name : '—'} · ${arr.length} 支待命</span>
          <span class="pf-grp-btns">
            <button class="btn btn-sm" data-mact="plan-grp" data-prov="${pid}" data-v="all">全选</button>
            <button class="btn btn-sm" data-mact="plan-grp" data-prov="${pid}" data-v="none">清空</button>
          </span>
        </div>
        ${arr.map(f => {
          const checked = st.selected.has(f.id);
          const terr = RW.TERRAIN[target.terrain];
          const days = G.travelDays(f, target.id);
          const ratio = f.maxHp ? f.hp / f.maxHp : 1;
          const hpCol = ratio > 0.6 ? '#8fbf6a' : ratio > 0.3 ? '#ffcf6b' : '#ff8f86';
          return `<label class="plan-frow">
            <input type="checkbox" class="pf-check" data-fid="${f.id}" ${checked ? 'checked' : ''}>
            <div class="pf-main">
              <div class="pf-name">${f.name} <span style="color:${RW.DOMAIN_META[f.domain].color};font-size:9px">${RW.DOMAIN_META[f.domain].name}</span><span class="status-tag ${f.status}">${statusName(f.status)}</span></div>
              <div class="pf-sub">${compSummary(f.comp)}</div>
              <div class="pf-sub">战力 ${G.formationPower(f)} · 预计 ${days} 月（${terr.name}·交通 ${targetOut.infra}）</div>
            </div>
            <div class="pf-hp">${Math.round(f.hp)} / ${Math.round(f.maxHp)}<br><b style="color:${hpCol}">${pct(ratio)}</b></div>
          </label>`;
        }).join('')}
      </div>`;
    });

    const pri = [['low', '低'], ['normal', '中'], ['high', '高']].map(([v, n]) =>
      `<button class="${st.priority === v ? 'on' : ''}" data-mact="plan-pri" data-v="${v}">${n}</button>`).join('');

    const mainOpts = elig.map(f => {
      const r = f.maxHp ? f.hp / f.maxHp : 1;
      return `<option value="${f.id}" ${st.mainFormationId === f.id ? 'selected' : ''}>${f.name}（战力 ${G.formationPower(f)} · ${compSummary(f.comp)} · 完好 ${pct(r)}）</option>`;
    }).join('');

    const selForms = elig.filter(f => st.selected.has(f.id));
    const canRaid = selForms.some(f => G.hasTrait(f, 'raid') || (f.domain === 'air' && G.hasTrait(f, 'siege')));
    const bldOpts = target.buildings.map((b, i) => {
      const def = RW.BUILDINGS[b.type] || { name: b.type };
      return `<option value="${i}" ${st.targetBuilding === i ? 'selected' : ''} ${b.daysLeft > 0 ? 'disabled' : ''}>${def.name}${b.daysLeft > 0 ? '（建造中）' : ''}</option>`;
    }).join('');
    const decapDisabled = !canRaid || !target.buildings.length;

    openModal(`<div class="modal">
      <div class="modal-head">
        <div>
          <h3>作战计划 · ${target.name}</h3>
          <div class="mh-sub">防守方 ${RW.FACTIONS[target.owner].name} · 防御 ${targetOut.defense} · 驻防 ${Math.round(target.garrisonHp)} · 守军 ${defenders.length} 支</div>
        </div>
        <button class="modal-close" data-mact="close">✕</button>
      </div>
      <div class="modal-body">
        <div class="section-title" style="margin-top:0">参战编制
          <span class="hint">默认不选，按需勾选 ·
            <button class="btn btn-sm" data-mact="plan-grp" data-prov="__all" data-v="all">全选</button>
            <button class="btn btn-sm" data-mact="plan-grp" data-prov="__all" data-v="none">清空</button>
          </span>
        </div>
        <div class="plan-formations" id="plan-forms">${rows}</div>
        <div class="form-row" style="margin-top:12px">
          <label>主攻方向（该编制攻击 +18%）</label>
          <select id="plan-main">${mainOpts}</select>
        </div>
        <div class="form-row">
          <label>作战目标</label>
          <div class="radio-row" id="plan-obj">
            <button class="${st.objective === 'capture' ? 'on' : ''}" data-mact="plan-obj" data-v="capture">占领省份</button>
            <button class="${st.objective === 'decap' ? 'on' : ''}" data-mact="plan-obj" data-v="decap" ${decapDisabled ? 'disabled' : ''} title="${canRaid ? '突击队摧毁指定建筑，不占领省份' : '需要实验蜘蛛，或携带攻坚弹的空军'}">斩首建筑</button>
          </div>
        </div>
        ${st.objective === 'decap' ? `<div class="form-row"><label>斩首目标</label><select id="plan-bld">${bldOpts || '<option>无可摧毁建筑</option>'}</select></div>` : ''}
        <div class="form-row">
          <label>计划优先级</label>
          <div class="radio-row" id="plan-pri">${pri}</div>
        </div>
        <div class="form-row">
          <label class="check-row"><input type="checkbox" id="plan-rest" ${st.restAllowed ? 'checked' : ''}> 允许战斗后休整补员（自动补员优先）</label>
        </div>
        <div class="counter-title">克制分析（同样的面板数值，打不同装甲完全不同）</div>
        <div class="counter-grid" id="plan-counter"></div>
        <div class="compare" id="plan-compare"></div>
      </div>
      <div class="modal-foot">
        <div class="foot-info" id="plan-foot"></div>
        <button class="btn" data-mact="close">取消</button>
        <button class="btn btn-primary" data-mact="plan-submit">下达计划</button>
      </div>
    </div>`);

    updatePlanSummary();
  }

  /* ---- 部队调动（支持单支或同省多支一起调动） ---- */
  function startMovePick(fids) {
    const list = Array.isArray(fids) ? fids : [fids];
    const forms = list.map(id => S.formById[id])
      .filter(f => f && f.faction === 'player' && f.status === 'idle');
    if (!forms.length) return;
    // 所有选中编制都能抵达的省份（取交集）才高亮
    let targets = null;
    forms.forEach(f => {
      const t = new Set(G.legalMoveTargets(f.id).map(x => x.id));
      targets = targets ? new Set(Array.from(targets).filter(id2 => t.has(id2))) : t;
    });
    targets = targets || new Set();
    if (!targets.size) {
      toast(forms.length > 1
        ? '所选编制没有共同可抵达的省份，请逐支调动（不同兵种航程/路径不同）。'
        : '没有可调动的己方省份：陆军需经由己方省份，海空军受航程限制。', 'bad');
      return;
    }
    if (S.planMode) S.planMode = false;
    pickMove = { fids: forms.map(f => f.id), from: forms[0].provinceId, targets: targets };
    refreshMap();
    const from = S.byId[forms[0].provinceId];
    toast((forms.length > 1 ? forms.length + ' 支编制（' + (from ? from.name : '—') + '）' : forms[0].name)
      + '待调动：点击高亮的己方省份，ESC 取消', 'eco');
  }

  function updatePlanSummary() {
    const st = modalState;
    if (!st || st.type !== 'plan') return;
    const target = S.byId[st.targetId];
    if (!target) return;
    const boxes = Array.from(document.querySelectorAll('.pf-check'));
    st.selected = new Set(boxes.filter(b => b.checked).map(b => Number(b.getAttribute('data-fid'))));
    const forms = Array.from(st.selected).map(id => S.formById[id]).filter(Boolean);
    const atkHp = forms.reduce((a, f) => a + f.hp, 0);
    const atkPower = forms.reduce((a, f) => a + G.formationPower(f), 0);
    const defenders = S.formations.filter(f => f.provinceId === target.id && f.faction === target.owner && f.hp > 0);
    const defHp = target.garrisonHp + defenders.reduce((a, f) => a + f.hp, 0);
    const cmp = $('#plan-compare');
    if (cmp) {
      cmp.innerHTML = `
        <div class="cmp-box"><div class="cb-k">进攻兵力</div><div class="cb-v" style="color:#9adcff">${Math.round(atkHp)}</div><div class="cb-s">战力 ${atkPower} · ${forms.length} 支编制</div></div>
        <div class="cmp-vs">VS</div>
        <div class="cmp-box"><div class="cb-k">防守兵力</div><div class="cb-v" style="color:#ffb0a7">${Math.round(defHp)}</div><div class="cb-s">防御 ${G.outputOf(target).defense} · 守军 ${defenders.length} 支</div></div>
      `;
    }
    const counter = $('#plan-counter');
    if (counter) {
      const wps = {};
      forms.forEach(f => Object.keys(f.comp).forEach(uid => {
        const u = RW.UNITS[uid];
        if (u && f.comp[uid] > 0) wps[u.wp || 'cannon'] = (wps[u.wp || 'cannon'] || 0) + 1;
      }));
      const keys = Object.keys(wps);
      counter.innerHTML = keys.length ? keys.map(wp => {
        const w = RW.WEAPON[wp] || { name: wp, note: '' };
        const mul = G.counterMul(wp, target);
        const cls = mul >= 1.25 ? 'good' : mul <= 0.6 ? 'bad' : '';
        return `<span class="counter-row ${cls}"><b>${w.name}</b> ×${mul.toFixed(2)} · ${w.note}</span>`;
      }).join('') : '<span class="counter-row">未选择编制</span>';
    }
    const foot = $('#plan-foot');
    if (foot) {
      const decap = st.objective === 'decap';
      if (!forms.length) foot.innerHTML = '未选择任何编制。';
      else if (decap) foot.innerHTML = '斩首行动：突击队将渗透目标省份，摧毁指定建筑后撤回，不占领省份。';
      else {
        const ds = forms.map(f => G.travelDays(f, target.id));
        const dmin = Math.min.apply(null, ds), dmax = Math.max.apply(null, ds);
        const tn = RW.TERRAIN[target.terrain].name;
        const why = target.terrain === 'hill' ? '山地拖慢行军' : target.terrain === 'coast' ? '海岸行军略慢' : '平原地形好走';
        foot.innerHTML = `预计行军 ${dmin}–${dmax} 天（目标地形：${tn}，${why}）。火炮在敌方增援不断时杀伤暴涨。`;
      }
    }
    const mainSel = $('#plan-main');
    if (mainSel && !forms.some(f => f.id === Number(mainSel.value)) && forms.length) {
      mainSel.value = forms[0].id;
      st.mainFormationId = forms[0].id;
    }
  }

  /* ---- 生产弹窗 ---- */
  function prodDomains() {
    return ['land', 'sea', 'air'].filter(d => Object.keys(RW.UNITS).some(k => {
      const u = RW.UNITS[k];
      return u.domain === d && !u.secret && G.unitAllowed(k);
    }));
  }
  function tplAllowed(t) {
    return Object.keys(t.comp).every(uid => G.unitAllowed(uid));
  }
  /* 模板里的单位若尚未解锁，先不放入默认编制，避免开局就提交失败 */
  function unlockedComp(comp) {
    const out = {};
    Object.keys(comp || {}).forEach(uid => {
      const u = RW.UNITS[uid];
      if (!u || !G.unitAllowed(uid)) return;
      if (u.tech && !G.researched('player', u.tech)) return;
      out[uid] = comp[uid];
    });
    return out;
  }
  function openProduceModal(presetProvince) {
    const domains = prodDomains();
    let domain = domains.indexOf('land') >= 0 ? 'land' : (domains[0] || 'land');
    let prov = presetProvince || null;
    const pickable = () => S.provinces.filter(p => p.owner === 'player' && G.canProduceAt(p.id, domain).ok).map(p => p.id);
    if (!prov) {
      const ids = pickable();
      // 从编制页打开时默认批量排产，省得逐省点击
      prov = ids.length > 1 ? '__all' : (ids[0] || null);
    } else if (prov !== '__all' && !G.canProduceAt(prov, domain).ok) {
      const ids = pickable();
      prov = ids.length > 1 ? '__all' : (ids[0] || prov);
    }
    const tpl = RW.TEMPLATES.find(t => t.domain === domain && tplAllowed(t));
    modalState = {
      type: 'produce',
      domain: domain,
      provinceId: prov,
      comp: unlockedComp(tpl ? tpl.comp : {}),
      templateId: tpl ? tpl.id : null
    };
    renderProduceModal();
    void domains;
  }

  /* 当前资源下，该单位还能加多少（其余单位占用后剩余的资源） */
  function maxAffordable(uid, comp) {
    const others = Object.assign({}, comp);
    delete others[uid];
    const base = G.unitCostOf(others);
    const one = G.unitCostOf({ [uid]: 1 });
    let n = Infinity;
    RW.RES_ORDER.forEach(k => {
      if (!one[k]) return;
      n = Math.min(n, Math.floor(((S.res[k] || 0) - (base[k] || 0)) / one[k]));
    });
    const mpLeft = (S.mp || 0) - G.compMP(others);
    const mpOne = G.compMP({ [uid]: 1 });
    if (mpOne > 0) n = Math.min(n, Math.floor(mpLeft / mpOne));
    return Math.max(0, isFinite(n) ? n : 0);
  }

  function renderProduceModal() {
    const st = modalState;
    if (!st || st.type !== 'produce') return;
    const domain = st.domain;
    const dm = RW.DOMAIN_META[domain];
    const provinces = S.provinces.filter(p => p.owner === 'player');
    const tpls = RW.TEMPLATES.filter(t => t.domain === domain && tplAllowed(t));
    const units = Object.keys(RW.UNITS).filter(k => {
      const u = RW.UNITS[k];
      return u.domain === domain && !u.secret && G.unitAllowed(k);
    });

    const provOpts = provinces.map(p => {
      const chk = G.canProduceAt(p.id, domain);
      return `<option value="${p.id}" ${st.provinceId === p.id ? 'selected' : ''} ${chk.ok ? '' : 'disabled'}>${p.name}${chk.ok ? '' : '（' + chk.msg + '）'}</option>`;
    }).join('');
    const eligProvs = provinces.filter(p => G.canProduceAt(p.id, domain).ok);
    const batch = st.provinceId === '__all';
    const batchOpt = eligProvs.length > 1
      ? `<option value="__all" ${batch ? 'selected' : ''}>全部可用省份（批量，每省 1 支）</option>`
      : '';

    const tplBtns = tpls.map(t => {
      const locked = Object.keys(t.comp).some(uid => RW.UNITS[uid].tech && !G.researched('player', RW.UNITS[uid].tech));
      return `<button class="btn btn-sm ${st.templateId === t.id ? 'btn-primary' : ''}" data-mact="prod-template" data-id="${t.id}" ${locked ? 'disabled' : ''}>${t.name}${locked ? ' · 未解锁' : ''}</button>`;
    }).join('');

    const rows = units.map(uid => {
      const u = RW.UNITS[uid];
      const locked = u.tech && !G.researched('player', u.tech);
      const n = st.comp[uid] || 0;
      const maxN = locked ? 0 : maxAffordable(uid, st.comp);
      const wpn = RW.WEAPON[u.wp] || { name: '—', note: '' };
      return `<div class="uprow ${locked ? 'locked' : ''}">
        ${unitIcon(u)}
        <div class="uinfo">
          <div class="un">${u.name}</div>
          <div class="ud">${costText(G.unitCostOf({ [u.id]: 1 }))} · ${u.hp}HP · <span style="color:#9adcff">${wpn.name}</span> ${wpn.note}${locked ? ' · 未解锁' : ' · <b style="color:#8fbf6a">最多 ' + maxN + '</b>'}</div>
        </div>
        <div class="st-right">
          <div class="stepper">
            <button data-mact="prod-minus" data-id="${uid}">−</button>
            <span class="cnt">${n}</span>
            <button data-mact="prod-plus" data-id="${uid}" ${locked || n >= maxN ? 'disabled' : ''}>+</button>
          </div>
          <button class="st-max" data-mact="prod-max" data-id="${uid}" ${locked || !maxN ? 'disabled' : ''} title="按现有资源补满该单位">最大 ${maxN}</button>
        </div>
      </div>`;
    }).join('');

    const stat = G.compStats(st.comp);
    const cost = G.unitCostOf(st.comp);
    const days = Object.keys(st.comp).reduce((a, uid) => st.comp[uid] > 0 ? Math.max(a, RW.UNITS[uid].days) : a, 0);
    const unitMp = G.compMP(st.comp);
    const chk = batch
      ? { ok: eligProvs.length > 0, msg: eligProvs.length ? '' : '没有可生产的省份' }
      : (st.provinceId ? G.canProduceAt(st.provinceId, domain) : { ok: false, msg: '无可用省份' });
    // 批量时按省份数、资源与人力上限算出实际排产数量
    let planN = 1;
    if (batch) {
      planN = eligProvs.length;
      RW.RES_ORDER.forEach(k => { if (cost[k] > 0) planN = Math.min(planN, Math.floor((S.res[k] || 0) / cost[k])); });
      if (unitMp > 0) planN = Math.min(planN, Math.floor((S.mp || 0) / unitMp));
      planN = Math.max(0, planN);
    }
    const totalCost = {};
    RW.RES_ORDER.forEach(k => { totalCost[k] = (cost[k] || 0) * planN; });
    const lack = RW.RES_ORDER.filter(k => (totalCost[k] || 0) > (S.res[k] || 0))
      .map(k => RW.RES_META[k].name + ' 缺 ' + Math.ceil(totalCost[k] - (S.res[k] || 0))).join('、');
    const mpNeed = unitMp * planN;
    const mpShort = Math.max(0, mpNeed - (S.mp || 0));

    openModal(`<div class="modal">
      <div class="modal-head">
        <div><h3>生产编制</h3><div class="mh-sub">自由混编或载入预设模板 · ${S.nation === 'swarm' ? '虫群' : '陆海空'}不可混编</div></div>
        <button class="modal-close" data-mact="close">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-row">
          <label>军种</label>
          <div class="radio-row">
            ${prodDomains().map(d => `<button data-mact="prod-domain" data-v="${d}" class="${st.domain === d ? 'on' : ''}">${RW.DOMAIN_META[d].name}</button>`).join('')}
          </div>
        </div>
        <div class="form-row">
          <label>生产省份（需对应基地：${S.nation === 'swarm' ? RW.BUILDINGS.factory.name : RW.BUILDINGS.factory.name + ' / ' + RW.BUILDINGS.port.name + ' / ' + RW.BUILDINGS.airbase.name}）</label>
          <select id="prod-prov">${batchOpt}${provOpts || '<option>无可用省份</option>'}</select>
          ${batch
            ? `<div class="settle-note">批量排产：在 ${eligProvs.length} 个可用省份各生产 1 支，按当前资源与人力最多 ${planN} 支。</div>`
            : (chk.ok ? '' : `<div class="settle-note" style="color:#ff9a90">${chk.msg}</div>`)}
        </div>
        <div class="form-row">
          <label>预设模板</label>
          <div class="chips" style="gap:5px">${tplBtns || '<span class="chip">无</span>'}</div>
        </div>
        <div class="editor-layout">
          <div class="unit-picker">${rows}</div>
          <div class="summary-box">
            <div class="sm-title">编制预览</div>
            <div class="summary-line"><span>总兵力</span><b>${Math.round(stat.maxHp)}</b></div>
            <div class="summary-line"><span>对轻甲</span><b>${Math.round(stat.atk.light)}</b></div>
            <div class="summary-line"><span>对重甲</span><b>${Math.round(stat.atk.heavy)}</b></div>
            <div class="summary-line"><span>对飞行器</span><b>${Math.round(stat.atk.air)}</b></div>
            <div class="summary-line"><span>对舰船</span><b>${Math.round(stat.atk.ship)}</b></div>
            <div class="summary-line summary-total"><span>造价${batch ? '（' + planN + ' 支）' : ''}</span><b style="font-size:9.5px;${lack ? 'color:#ff9a90' : ''}">${costText(batch ? totalCost : cost) || '—'}</b></div>
            <div class="summary-line"><span>人力</span><b style="${mpShort ? 'color:#ff9a90' : ''}">${G.fmtNum(mpNeed)}${mpShort ? '（缺 ' + G.fmtNum(mpShort) + '）' : ''}</b></div>
            <div class="summary-line"><span>生产周期</span><b>${days || 0} 月</b></div>
            ${lack ? `<div class="settle-note" style="color:#ff9a90;margin-top:6px">资源不足：${lack}</div>` : ''}
            ${mpShort ? `<div class="settle-note" style="color:#ff9a90;margin-top:4px">人力不足，可调高动员法案或减少兵力</div>` : ''}
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <div class="foot-info">${batch ? '批量排产：每个可用省份各生成 1 支，容量或资源用尽即停止。' : '生产将占用该省编制容量。补给与维护费每月从全局资源扣除。'}</div>
        <button class="btn" data-mact="close">取消</button>
        <button class="btn btn-primary" data-mact="prod-submit" ${chk.ok && days && planN > 0 && !lack && !mpShort ? '' : 'disabled'}>${batch ? '批量生产 ' + planN + ' 支' : '加入生产队列'}</button>
      </div>
    </div>`);
  }

  /* ---- 科技弹窗 ---- */
  function openTechModal(id) {
    const t = TECHS[id];
    const st = G.techState(id, 'player');
    if (st !== 'available') {
      toast(st === 'done' ? '该科技已掌握' : st === 'locked' ? '前置科技未完成' : '该路线已被互斥科技锁定', 'bad');
      return;
    }
    modalState = { type: 'tech', id: id };
    const excl = (t.excludes || []).length ? `<div class="settle-note" style="color:#ff9a90">选择后将永久排斥：${t.excludes.map(x => TECHS[x].name).join('、')}</div>` : '';
    const req = (t.req || []).length ? `<div class="settle-note">前置：${t.req.map(x => TECHS[x].name).join('、')}</div>` : '';
    openModal(`<div class="modal" style="width:min(520px,100%)">
      <div class="modal-head">
        <div><h3>${t.name}</h3><div class="mh-sub">${RW.BRANCH_META[t.branch].name} · ${t.days} 月</div></div>
        <button class="modal-close" data-mact="close">✕</button>
      </div>
      <div class="modal-body">
        <div class="tn-desc" style="font-size:11.5px;line-height:1.9">${t.desc}</div>
        ${req}${excl}
        <div class="section" style="margin-top:14px">
          <div class="section-title">研究消耗</div>
          <div class="cost-row" style="font-size:12px">${costHtml(t.cost)}</div>
          <div class="settle-note" style="margin-top:6px">当前研究速度 ×${G.researchSpeed().toFixed(2)}，预计 ${Math.ceil(t.days / G.researchSpeed())} 月完成。</div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn" data-mact="close">取消</button>
        <button class="btn btn-primary" data-mact="tech-confirm">开始研究</button>
      </div>
    </div>`);
  }

  /* ---- 贸易弹窗 ---- */
  function openTradeModal(fid) {
    modalState = { type: 'trade', faction: fid };
    const f = RW.FACTIONS[fid];
    const cd = G.tradeCdLeft(fid);
    const rows = RW.TRADES.map(t => {
      const can = G.canAfford(t.give) && !cd;
      return `<div class="plan-frow" style="cursor:default">
        <div class="pf-main">
          <div class="pf-name">${t.label}</div>
          <div class="pf-sub">交付 ${costText(t.give)} · 获得 ${costText(t.get)}</div>
        </div>
        <button class="btn btn-sm" data-mact="trade-do" data-id="${t.id}" ${can ? '' : 'disabled'}>交易</button>
      </div>`;
    }).join('');
    openModal(`<div class="modal" style="width:min(560px,100%)">
      <div class="modal-head">
        <div><h3>资源贸易 · ${f.name}</h3><div class="mh-sub">${cd ? '贸易冷却中 · ' + cd + ' 月' : '差价固定，无结盟与附庸'}</div></div>
        <button class="modal-close" data-mact="close">✕</button>
      </div>
      <div class="modal-body">
        <div class="plan-formations" style="max-height:none">${rows}</div>
      </div>
      <div class="modal-foot">
        <div class="foot-info">每 3 个月可交易一次。贸易不会改变敌对状态。</div>
        <button class="btn" data-mact="close">关闭</button>
      </div>
    </div>`);
  }

  /* ---- 确认弹窗 ---- */
  function openConfirm(title, text, action, data, yesText) {
    modalState = { type: 'confirm', action: action, data: data };
    openModal(`<div class="modal" style="width:min(440px,100%)">
      <div class="modal-head">
        <div><h3>${title}</h3></div>
        <button class="modal-close" data-mact="close">✕</button>
      </div>
      <div class="modal-body"><div style="font-size:11.5px;line-height:1.9;color:#a9bacb">${text}</div></div>
      <div class="modal-foot">
        <button class="btn" data-mact="close">取消</button>
        <button class="btn btn-primary" data-mact="confirm-yes">${yesText || '确认'}</button>
      </div>
    </div>`);
  }

  /* ============================ 存档 ============================ */
  function saveSlotKey(i) { return SAVE_PREFIX + i; }
  function diffName(id) { return { easy: '休闲', normal: '标准', hard: '硬核' }[id] || id; }
  function readSaveSlot(i) {
    try {
      const raw = localStorage.getItem(saveSlotKey(i));
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (!o || !o.data || o.data.version !== G.saveVersion) return null;
      return o;
    } catch (e) { return null; }
  }
  function removeSaveSlot(i) { try { localStorage.removeItem(saveSlotKey(i)); } catch (e) {} }

  function openSaveModal(fromStart) {
    modalState = { type: 'save', fromStart: !!fromStart };
    renderSaveModal();
  }

  function renderSaveModal() {
    const fromStart = !!(modalState && modalState.fromStart);
    const canSave = S.started && !S.over && !fromStart;
    let rows = '';
    for (let i = 1; i <= SAVE_SLOTS; i++) {
      const slot = readSaveSlot(i);
      if (!slot) {
        rows += `<div class="save-slot empty">
          <div class="ss-main"><div class="ss-k">存档位 ${i}</div><div class="ss-sub">空存档位</div></div>
          <div class="ss-acts">${canSave ? `<button class="btn btn-primary btn-sm" data-mact="save-slot" data-id="${i}">保存</button>` : ''}</div>
        </div>`;
        continue;
      }
      const st = slot.data.state;
      const nat = RW.NATIONS[st.nation] || {};
      const cmd = RW.COMMANDERS[st.commander] || {};
      rows += `<div class="save-slot">
        <div class="ss-main">
          <div class="ss-k">存档位 ${i} · ${nat.name || st.nation}</div>
          <div class="ss-sub">${dateText(st.day)} · ${diffName(st.difficulty)} · ${cmd.name || st.commander}<br>保存于 ${new Date(slot.at || 0).toLocaleString('zh-CN')}</div>
        </div>
        <div class="ss-acts">
          ${canSave ? `<button class="btn btn-sm" data-mact="save-slot" data-id="${i}" title="用当前进度覆盖该存档">覆盖</button>` : ''}
          <button class="btn btn-primary btn-sm" data-mact="load-slot" data-id="${i}">读取</button>
          <button class="btn btn-danger btn-sm" data-mact="del-slot" data-id="${i}">删除</button>
        </div>
      </div>`;
    }
    openModal(`<div class="modal" style="width:min(540px,100%)">
      <div class="modal-head">
        <div><h3>${fromStart ? '读取存档' : '存档管理'}</h3>
        <div class="mh-sub">本地存档（保存在当前浏览器）· 共 ${SAVE_SLOTS} 个槽位</div></div>
        <button class="modal-close" data-mact="close">✕</button>
      </div>
      <div class="modal-body"><div class="save-list">${rows}</div></div>
      <div class="modal-foot">
        <div class="foot-info">${canSave ? '游戏中可覆盖保存；读取后时间会暂停，先看清局势再推进。' : '从存档继续战役，地图、编制与资源会原样恢复。'}</div>
        <button class="btn" data-mact="close">关闭</button>
      </div>
    </div>`);
  }

  function saveToSlot(i) {
    if (!S.started) return toast('战役尚未开始，无法存档', 'bad');
    if (S.over) return toast('战役已结束，无法存档', 'bad');
    const data = G.exportState();
    try {
      localStorage.setItem(saveSlotKey(i), JSON.stringify({ at: Date.now(), data: data }));
    } catch (e) {
      toast('存档失败：浏览器本地存储空间不足', 'bad');
      return;
    }
    toast('已保存到存档位 ' + i, 'eco');
    renderSaveModal();
  }

  function loadFromSlot(i) {
    const slot = readSaveSlot(i);
    if (!slot) return toast('该存档位为空或已损坏', 'bad');
    const res = G.importState(slot.data);
    if (!res.ok) return toast(res.msg || '存档读取失败', 'bad');
    enterLoadedGame();
  }

  function enterLoadedGame() {
    closeModal();
    lastTechN = -1;
    tickAcc = 0;
    pickMove = null;
    $('#start-screen').classList.add('hidden');
    $('#end-screen').classList.add('hidden');
    /* 同步开局选择，便于之后「返回开始界面」或「再来一局」 */
    difficulty = S.difficulty;
    commander = S.commander;
    nation = S.nation;
    try { renderCommanderCards(); renderNationCards(); } catch (e) {}
    syncDiffPick();
    syncNationUi();
    tab = 'province';
    syncTabs();
    buildMap();
    applyMapMode(mapMode);
    refreshTopbar();
    renderPanel();
    renderLog();
    RW.Audio.startMusic();
    toast('存档已载入：' + dateText(S.day) + '，时间已暂停', 'info');
  }

  function syncDiffPick() {
    document.querySelectorAll('#diff-pick button').forEach(b => {
      b.classList.toggle('on', b.getAttribute('data-diff') === difficulty);
    });
  }

  function returnToStart() {
    closeModal();
    $('#end-screen').classList.add('hidden');
    $('#start-screen').classList.remove('hidden');
    S.started = false;
    S.speed = 0;
    majorOpen = false;
    RW.Audio.stopMusic();
    syncDiffPick();
    try { renderCommanderCards(); renderNationCards(); } catch (e) {}
  }

  function openHelp() {
    modalState = { type: 'help' };
    openModal(`<div class="modal">
      <div class="modal-head">
        <div><h3>战役规则</h3><div class="mh-sub">重策略 · 轻操作</div></div>
        <button class="modal-close" data-mact="close">✕</button>
      </div>
      <div class="modal-body" style="font-size:11.5px;line-height:1.95;color:#a9bacb">
        <p><b style="color:#ffb066">时间与计划</b>　时间自动流动。你只能在省份、编制、计划层面下达命令：选择目标 → 勾选编制 → 确认计划。开战后不能操控前线，只能等待战报或取消行军。</p>
        <p><b style="color:#ffb066">部队调动</b>　点击待命编制所在的己方省份后，地图会自动高亮其可达省份：再点一个高亮省份并确认，即可把全部待命编制调过去（两连击调动）；也可以在「编制」面板点击「调动」精确挑选。陆军走陆路（需经由己方省份），海空军按航程投送；调动期间不可参战。ESC / 右键取消。</p>
        <p><b style="color:#ffb066">省份与建筑</b>　每省有防御、容量、建筑槽位与资源产出。军工厂产陆军，港口产海军，机场产空军；后勤中心提升驻扎容量；要塞与防御计划强化驻防。</p>
        <p><b style="color:#ffb066">资源</b>　金属（工业）、能源（高级单位/研究）、硅晶（空军/电子）、油料（海空军维护）。省份只给少量基础产出，每座建筑、每支部队每月都要维护：能源、硅晶与油料不靠发电站 / 芯片厂 / 炼油厂补充就会持续亏空，金属也要靠冶炼厂与占领新省才能撑住。硅晶与油料超过 200 的部分每月另有 6% 仓储损耗，囤积不会无限增长。</p>
        <p><b style="color:#ffb066">科技</b>　三条分支，互斥节点只能选一边；「实验陆军 / 巨舰计划 / 轨道武器」三选一。同一时间只能研究一项。</p>
        <p><b style="color:#ffb066">克制</b>　防空→飞行器 ×3，反坦克炮→重甲 ×3，鱼雷/反舰→舰船 ×2.5，轰炸机→重甲 ×2；但它们对其它目标效率极低。纯空军无法占领省份，需要地面部队（或海军占领沿海）。</p>
        <p><b style="color:#ffb066">敌人</b>　开局并未宣战：打到对方边境时可以选择宣战，或在外交面板主动开战；赤锈与暮紫也会自行挑时机宣战（会有大事件弹窗）。约 ${S.crisis ? dateText(S.crisis.day) : '第 4 年'} 腐化蜂群爆发，无外交、全图扩张。胜利条件：占领所有敌对省份。</p>
        <p style="color:#6d8196">快捷键：空格暂停/继续，ESC 取消计划模式或关闭弹窗。</p>
      </div>
      <div class="modal-foot"><button class="btn btn-primary" data-mact="close">明白</button></div>
    </div>`);
  }

  /* ============================ 模态事件 ============================ */
  function bindModal() {
    const root = $('#modal-root');
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-mact]');
      if (!el) {
        if (e.target === root) { if (majorOpen) closeMajor(); else closeModal(); }
        return;
      }
      const act = el.getAttribute('data-mact');
      const id = el.getAttribute('data-id');
      const st = modalState;

      if (act === 'major-ok') { closeMajor(); return; }
      if (act === 'close') { if (majorOpen) closeMajor(); else closeModal(); return; }
      if (act === 'save-slot') { saveToSlot(Number(id)); return; }
      if (act === 'load-slot') { loadFromSlot(Number(id)); return; }
      if (act === 'del-slot') {
        removeSaveSlot(Number(id));
        toast('已删除存档位 ' + id, 'info');
        renderSaveModal();
        return;
      }
      if (!st) return;

      if (act === 'plan-pri') {
        st.priority = el.getAttribute('data-v');
        document.querySelectorAll('#plan-pri button').forEach(b => b.classList.toggle('on', b.getAttribute('data-v') === st.priority));
        return;
      }
      if (act === 'plan-grp') {
        const prov = el.getAttribute('data-prov');
        const on = el.getAttribute('data-v') === 'all';
        G.eligibleFormations(st.targetId)
          .filter(f => prov === '__all' || String(f.provinceId) === prov)
          .forEach(f => { if (on) st.selected.add(f.id); else st.selected.delete(f.id); });
        renderPlanModal();
        return;
      }
      if (act === 'plan-obj') {
        st.objective = el.getAttribute('data-v');
        renderPlanModal();
        return;
      }
      if (act === 'plan-submit') {
        const forms = Array.from(st.selected);
        if (!forms.length) { toast('请至少选择一支编制', 'bad'); return; }
        const mainSel = $('#plan-main');
        const bldSel = $('#plan-bld');
        const res = G.startPlan(st.targetId, forms, {
          priority: st.priority,
          mainFormationId: mainSel ? Number(mainSel.value) : null,
          restAllowed: $('#plan-rest') ? $('#plan-rest').checked : false,
          objective: st.objective,
          targetBuilding: st.objective === 'decap' && bldSel ? Number(bldSel.value) : null
        });
        if (!res.ok) { toast(res.msg, 'bad'); return; }
        S.planMode = false;
        closeModal();
        toast(res.msg, 'war');
        refreshMap();
        renderPanel();
        return;
      }
      if (act === 'prod-domain') {
        const d = el.getAttribute('data-v');
        if (prodDomains().indexOf(d) < 0) return;
        st.domain = d;
        const tpl = RW.TEMPLATES.find(t => t.domain === st.domain && tplAllowed(t));
        st.templateId = tpl ? tpl.id : null;
        st.comp = unlockedComp(tpl ? tpl.comp : {});
        const ids = S.provinces.filter(p => p.owner === 'player' && G.canProduceAt(p.id, st.domain).ok).map(p => p.id);
        st.provinceId = ids.length > 1 ? '__all' : (ids[0] || null);
        renderProduceModal();
        return;
      }
      if (act === 'prod-template') {
        const tpl = RW.TEMPLATES.find(t => t.id === id);
        if (tpl && tplAllowed(tpl)) {
          st.templateId = tpl.id;
          st.comp = unlockedComp(tpl.comp);
          renderProduceModal();
        }
        return;
      }
      if (act === 'prod-max') {
        const u = RW.UNITS[id];
        if (!u) return;
        st.comp[id] = maxAffordable(id, st.comp);
        st.templateId = null;
        renderProduceModal();
        return;
      }
      if (act === 'prod-plus' || act === 'prod-minus') {
        const u = RW.UNITS[id];
        if (!u || !G.unitAllowed(id)) return;
        if (u.tech && !G.researched('player', u.tech)) return;
        const cur = st.comp[id] || 0;
        st.comp[id] = act === 'prod-plus' ? cur + 1 : Math.max(0, cur - 1);
        st.templateId = null;
        renderProduceModal();
        return;
      }
      if (act === 'prod-submit') {
        if (st.provinceId === '__all') {
          const elig = S.provinces.filter(p => p.owner === 'player' && G.canProduceAt(p.id, st.domain).ok);
          let done = 0, lastMsg = '';
          for (const p of elig) {
            const r = G.produce(p.id, st.domain, st.comp);
            if (!r.ok) { lastMsg = r.msg; break; }
            done++;
          }
          if (!done) { toast(lastMsg || '资源或人力不足', 'bad'); return; }
          closeModal();
          RW.Audio.play('build');
          toast('已在 ' + done + ' 个省份排产（每省 1 支）', 'eco');
          renderPanel();
          return;
        }
        const res = G.produce(st.provinceId, st.domain, st.comp);
        if (!res.ok) { toast(res.msg, 'bad'); return; }
        closeModal();
        toast(res.msg, 'eco');
        renderPanel();
        return;
      }
      if (act === 'tech-confirm') {
        const res = G.startResearch(st.id);
        if (!res.ok) { toast(res.msg, 'bad'); return; }
        closeModal();
        toast(res.msg, 'tech');
        renderPanel();
        return;
      }
      if (act === 'trade-do') {
        const res = G.trade(st.faction, id);
        if (!res.ok) { toast(res.msg, 'bad'); return; }
        closeModal();
        toast(res.msg, 'diplo');
        renderPanel();
        return;
      }
      if (act === 'confirm-yes') {
        const action = st.action;
        const data = st.data;
        closeModal();
        if (typeof action === 'function') { action(data); return; }
        if (action === 'declare-war') {
          RW.Audio.play('alarm');
          resultToast(G.declareWar(data));
          renderPanel();
          refreshMap();
        }
        if (action === 'pact') {
          resultToast(G.diploPact(data));
          renderPanel();
          refreshTopbar();
        }
        if (action === 'break-pact') {
          resultToast(G.diploBreakPact(data));
          renderPanel();
        }
        if (action === 'disband') {
          const f = S.formById[data];
          if (f) {
            G.destroyFormation(f);
            G.addLog(f.name + ' 已解散。', 'eco');
            toast('编制已解散', 'eco');
            renderPanel();
            refreshMap();
          }
        }
        return;
      }
    });

    root.addEventListener('change', (e) => {
      if (e.target.classList.contains('pf-check')) {
        updatePlanSummary();
      } else if (e.target.id === 'plan-main') {
        if (modalState) modalState.mainFormationId = Number(e.target.value);
      } else if (e.target.id === 'plan-bld') {
        if (modalState) modalState.targetBuilding = Number(e.target.value);
      } else if (e.target.id === 'prod-prov') {
        if (modalState) modalState.provinceId = e.target.value;
        renderProduceModal();
      } else if (e.target.id === 'plan-rest') {
        if (modalState) modalState.restAllowed = e.target.checked;
      }
    });
  }

  /* ============================ 面板事件 ============================ */
  function bindPanel() {
    $('#panel').addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.getAttribute('data-act');
      const id = el.getAttribute('data-id');

      if (act === 'build') {
        const res = G.startBuild(id, el.getAttribute('data-type'));
        if (res && res.ok) RW.Audio.play('build');
        resultToast(res);
        renderPanel();
        refreshMap();
      } else if (act === 'focus') {
        resultToast(G.startFocus(id));
        renderPanel();
      } else if (act === 'law') {
        resultToast(G.setLaw(id));
        renderPanel();
        refreshTopbar();
      } else if (act === 'skill') {
        const res = G.nationSkill();
        resultToast(res);
        renderPanel();
        refreshTopbar();
        refreshMap();
      } else if (act === 'produce-open') {
        openProduceModal(id || null);
      } else if (act === 'plan-mode') {
        S.planMode = true;
        refreshMap();
        toast('计划模式：点击高亮省份选择目标。', 'war');
      } else if (act === 'deploy') {
        resultToast(G.deployDefense(id));
        renderPanel();
        refreshMap();
      } else if (act === 'undeploy') {
        resultToast(G.cancelDefense(id));
        renderPanel();
        refreshMap();
      } else if (act === 'cancel-plan') {
        resultToast(G.cancelPlan(Number(id)));
        renderPanel();
        refreshMap();
      } else if (act === 'move-form') {
        startMovePick([Number(id)]);
      } else if (act === 'move-all') {
        const idle = S.formations
          .filter(f => f.provinceId === id && f.faction === 'player' && f.status === 'idle')
          .map(f => f.id);
        if (idle.length) startMovePick(idle);
      } else if (act === 'cancel-move') {
        resultToast(G.cancelMove(Number(id)));
        renderPanel();
        refreshMap();
      } else if (act === 'replenish') {
        resultToast(G.replenishNow(Number(id)));
        renderPanel();
      } else if (act === 'disband') {
        const f = S.formById[Number(id)];
        if (!f) return;
        openConfirm('解散编制', `确定解散 ${f.name}？该编制将永久消失，不返还资源。`, 'disband', Number(id));
      } else if (act === 'focus-prov') {
        selectProvince(id);
      } else if (act === 'tech') {
        hideTechTip();
        openTechModal(id);
      } else if (act === 'trade') {
        openTradeModal(id);
      } else if (act === 'declare-war') {
        const fn = RW.FACTIONS[id].name;
        openConfirm('向 ' + fn + ' 宣战？',
          '宣战后你可以进攻 ' + fn + ' 的边境省份，但对方也会放开手脚向你进攻。',
          'declare-war', id, '宣战');
      } else if (act === 'truce') {
        const res = G.buyTruce(id);
        resultToast(res);
        renderPanel();
      } else if (act === 'gift') {
        const res = G.diploGift(id);
        resultToast(res);
        renderPanel();
        refreshTopbar();
      } else if (act === 'pact') {
        const fn = RW.FACTIONS[id].name;
        openConfirm('与 ' + fn + ' 缔结盟约？',
          '缔约 300 金：双方互不侵犯、贸易冷却减半；共同对敌时升级为战争联盟（每月联合军费、宣战自动联动）。',
          'pact', id, '缔结盟约');
      } else if (act === 'break-pact') {
        const fn = RW.FACTIONS[id].name;
        openConfirm('撕毁与 ' + fn + ' 的盟约？',
          '信誉扫地：该国关系跌至敌对（−60），另一国关系 −20，且可能招致更早的宣战。',
          'break-pact', id, '撕毁盟约');
      }
    });

    const panel = $('#panel');
    panel.addEventListener('mousemove', (e) => { panelMouse = { x: e.clientX, y: e.clientY }; });
    panel.addEventListener('mouseover', (e) => {
      const node = e.target.closest('.ttech-node');
      if (!node || node === hoverTechNode) return;
      hoverTechNode = node;
      showTechTip(node);
    });
    panel.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.ttech-node')) hideTechTip();
    });
    panel.addEventListener('scroll', hideTechTip, { passive: true });
  }

  /* ============================ 事件绑定 ============================ */
  function bindTop() {
    $('#speed-ctl').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (!S.started) return;
      const v = Number(b.getAttribute('data-speed'));
      G.setSpeed(v);
      refreshTopbar();
    });
    $('#help-btn').addEventListener('click', openHelp);
    $('#tour-btn').addEventListener('click', startTour);
    const saveBtn = $('#save-btn');
    if (saveBtn) saveBtn.addEventListener('click', () => {
      if (!S.started) { toast('战役尚未开始，请先开始战役', 'bad'); return; }
      openSaveModal(false);
    });
    const endBtn = $('#endgame-btn');
    if (endBtn) endBtn.addEventListener('click', () => {
      if (!S.started) { toast('战役尚未开始', 'bad'); return; }
      if (S.over) { UI.onGameOver(S.over); return; }
      openConfirm('结束战役', '将立即终止当前战役并进入结算界面，<b>未保存的进度会丢失</b>。确定结束吗？', function () {
        const res = G.endCampaign();
        if (!res.ok) toast(res.msg, 'bad');
      }, null, '结束战役');
    });
    const musicBtn = $('#music-btn');
    if (musicBtn) musicBtn.addEventListener('click', () => {
      const on = RW.Audio.toggleMusic();
      musicBtn.textContent = on ? '音乐' : '音乐·关';
      musicBtn.classList.toggle('audio-off', !on);
      resultToast({ ok: true, msg: on ? '背景音乐已开启' : '背景音乐已关闭' });
    });
    const sfxBtn = $('#sfx-btn');
    if (sfxBtn) sfxBtn.addEventListener('click', () => {
      const on = RW.Audio.toggle();
      sfxBtn.textContent = on ? '音效' : '音效·关';
      sfxBtn.classList.toggle('audio-off', !on);
      if (on) RW.Audio.play('click');
    });
    /* 通用按钮点击音（委托，地图点击除外） */
    document.addEventListener('click', (ev) => {
      const t = ev.target && ev.target.closest ? ev.target.closest('button, .tab, .chip') : null;
      if (t && RW.Audio && !t.classList.contains('audio-btn')) RW.Audio.play('click');
    }, true);
    const sbBtn = $('#sb-toggle');
    if (sbBtn) {
      sbBtn.addEventListener('click', () => {
        setSidebarCollapsed(!$('#main').classList.contains('sb-collapsed'), true);
      });
    }
    document.querySelectorAll('#map-modes button').forEach(b => {
      b.addEventListener('click', () => applyMapMode(b.getAttribute('data-mapmode')));
    });
    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      switchTab(b.getAttribute('data-tab'));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (tourActive) { endTour(); return; }
        if (majorOpen) { closeMajor(); return; }
        if (!$('#modal-root').classList.contains('hidden')) { closeModal(); return; }
        if (pickMove) { pickMove = null; refreshMap(); toast('已取消调动', 'info'); return; }
        if (S.planMode) { S.planMode = false; refreshMap(); toast('已取消计划', 'info'); }
      }
      if (e.code === 'Space' && S.started && !S.over) {
        const tag = (e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'select' || tag === 'button') return;
        e.preventDefault();
        G.setSpeed(S.speed > 0 ? 0 : 1);
        refreshTopbar();
      }
    });
  }

  function bindStart() {
    /* 开始按钮最先绑定：即使下面任何一步出错，也保证能进游戏 */
    $('#start-btn').addEventListener('click', startCampaign);
    $('#restart-btn').addEventListener('click', () => {
      $('#end-screen').classList.add('hidden');
      startCampaign();
    });
    const startLoadBtn = $('#start-load-btn');
    if (startLoadBtn) startLoadBtn.addEventListener('click', () => openSaveModal(true));
    const endLoadBtn = $('#end-load-btn');
    if (endLoadBtn) endLoadBtn.addEventListener('click', () => openSaveModal(false));
    const endHomeBtn = $('#end-home-btn');
    if (endHomeBtn) endHomeBtn.addEventListener('click', returnToStart);
    document.querySelectorAll('#diff-pick button').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#diff-pick button').forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        difficulty = b.getAttribute('data-diff');
      });
    });
    const cmdBox = $('#cmd-cards');
    if (cmdBox) {
      cmdBox.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cmd]');
        if (!b) return;
        commander = b.getAttribute('data-cmd');
        renderCommanderCards();
      });
      try { renderCommanderCards(); } catch (e) { console.error('[RW] 指挥官卡片渲染失败:', e); }
      try { renderNationCards(); } catch (e) { console.error('[RW] 国家卡片渲染失败:', e); }
    }
  }

  function renderCommanderCards() {
    const box = $('#cmd-cards');
    if (!box) return;
    box.innerHTML = Object.keys(RW.COMMANDERS).map(id => {
      const c = RW.COMMANDERS[id];
      return `<button type="button" class="cmd-card ${id === commander ? 'on' : ''}" data-cmd="${id}" title="${c.perk}">
        <span class="cmd-glyph" style="color:${c.color}">${c.glyph}</span>
        <b>${c.name}</b>
        <em>${c.tag}</em>
        <small>${c.desc}</small>
      </button>`;
    }).join('');
  }

  function updateStartLead() {
    const el = $('#start-lead');
    const n = RW.NATIONS[nation];
    if (!el || !n) return;
    el.innerHTML = '你是' + n.name + '的最高统帅。不操控任何一辆坦克，只下达作战计划。用省份、资源与科技撑起战争机器，' + (n.goal || '把敌人从大陆上抹去。');
  }

  function renderNationCards() {
    const box = $('#nation-cards');
    if (!box) return;
    box.innerHTML = Object.keys(RW.NATIONS).map(id => {
      const n = RW.NATIONS[id];
      return `<button type="button" class="cmd-card nation-card ${id === nation ? 'on' : ''}" data-nation="${id}" style="--nat:${n.color};border-color:${id === nation ? n.color : ''}">
        <span class="cmd-glyph" style="color:${n.color}">${n.short[0]}</span>
        <b style="color:${n.text}">${n.name}</b>
        <em>${n.style}</em>
        <small>${n.lore}</small>
        <small style="color:${n.color}">技能：${n.skill.name}（${n.skill.cd} 月冷却）<br>${n.skill.desc}</small>
      </button>`;
    }).join('');
    box.querySelectorAll('[data-nation]').forEach(b => {
      b.addEventListener('click', () => {
        nation = b.getAttribute('data-nation');
        renderNationCards();
      });
    });
    updateStartLead();
  }

  function syncNationUi() {
    const pf = RW.FACTIONS.player;
    const nat = RW.NATIONS[S.nation] || {};
    const plate = $('#map-plate');
    if (plate) {
      const b = plate.querySelector('.mp-text b');
      const en = plate.querySelector('.mp-text span');
      const flag = plate.querySelector('.mp-flag');
      if (b) b.textContent = pf.name;
      if (en) en.textContent = nat.en || 'PLAYER COMMAND';
      if (flag) flag.style.background = pf.color;
    }
    const lg = $('#map-legend');
    if (lg) {
      const rows = [
        RW.FACTIONS.player, RW.FACTIONS.red, RW.FACTIONS.purple,
        { name: '中立区', color: '#8b97a8' }, RW.FACTIONS.crisis
      ];
      lg.innerHTML = rows.map((f) => `<span class="lg"><i style="background:${f.color}"></i>${f.name}</span>`).join('');
    }
  }

  function startCampaign() {
    if (isTouchPortrait()) lockLandscape();
    G.init(difficulty, commander, nation);
    syncNationUi();
    lastTechN = -1;
    $('#start-screen').classList.add('hidden');
    $('#end-screen').classList.add('hidden');
    closeModal();
    tab = 'province';
    syncTabs();
    buildMap();
    applyMapMode(mapMode);
    refreshTopbar();
    renderPanel();
    renderLog();
    toast(S.nation === 'swarm' ? '蜂群潜伏中：无领地，第 6 月自中立区破土而出。' : '战役开始。时间暂停中，按 1× 开始推进。', 'info');
    RW.Audio.play('start');
    RW.Audio.startMusic();
    let tourSeen = false;
    try { tourSeen = localStorage.getItem('rw_tour_done') === '1'; } catch (e) {}
    if (!tourSeen) setTimeout(startTour, 500);
  }

  /* ============================ 结束 ============================ */
  UI.onGameOver = function (result) {
    const win = result === 'win';
    const ended = result === 'end';
    const nat = RW.NATIONS[S.nation] || { name: '我方' };
    const alive = ['red', 'purple', 'crisis'].filter(f => G.factionAlive(f));
    $('#end-kicker').textContent = win ? 'VICTORY' : ended ? 'CAMPAIGN ENDED' : 'DEFEAT';
    $('#end-title').textContent = win ? '征服胜利' : ended ? '战役结束' : '战役失败';
    $('#end-title').style.color = win ? '#ffcf6b' : ended ? '#e6c88a' : '#ff8f86';
    $('#end-desc').textContent = win
      ? `${RW.FACTIONS.red.name}、${RW.FACTIONS.purple.name}与${RW.FACTIONS.crisis.name}皆已成历史。${nat.name}的旗帜插满大陆每一块省份。`
      : ended
        ? `${nat.name}最高统帅部下达停战令，部队停止推进。本局战果结算如下，可保存或直接重开一局。`
        : `${nat.name}失去了最后的省份。计划再完美，也抵不过资源与防线的崩塌。`;
    $('#end-stats').innerHTML = `
      <div class="end-stat"><div class="k">战役时长</div><div class="v">${dateShort(S.day)}</div></div>
      <div class="end-stat"><div class="k">难度</div><div class="v">${diffName(S.difficulty)}</div></div>
      <div class="end-stat"><div class="k">占领省份</div><div class="v">${S.stats.captures}</div></div>
      <div class="end-stat"><div class="k">战役场次</div><div class="v">${S.stats.battles}</div></div>
      <div class="end-stat"><div class="k">歼敌编制</div><div class="v">${S.stats.kills}</div></div>
      <div class="end-stat"><div class="k">损失编制</div><div class="v">${S.stats.losses}</div></div>
      <div class="end-stat"><div class="k">剩余敌国</div><div class="v">${alive.length}</div></div>
      <div class="end-stat"><div class="k">直属编制</div><div class="v">${S.formations.filter(f => f.faction === 'player').length}</div></div>
    `;
    $('#end-screen').classList.remove('hidden');
    RW.Audio.stopMusic();
    if (!ended) RW.Audio.play(win ? 'win' : 'lose');
  };

  /* ============================ 界面缩放 ============================ */
  function applyUiZoom(z, persist) {
    uiZoom = clamp(z, 1, 2);
    document.documentElement.style.setProperty('--ui-zoom', String(uiZoom));
    document.documentElement.style.zoom = String(uiZoom);
    if (persist) { try { localStorage.setItem('rw_ui_zoom2', String(uiZoom)); } catch (e) {} }
    hideTechTip();
    if (tourActive) placeTour(TOUR_STEPS[tourIdx]);
  }

  function initUiZoom() {
    let z = 0;
    try {
      /* 版本变更时丢弃旧缩放，避免沿用上一版过大的比例 */
      if (localStorage.getItem('rw_ui_ver') === UI_VER) z = parseFloat(localStorage.getItem('rw_ui_zoom2') || '0');
    } catch (e) {}
    if (!z || isNaN(z)) {
      const w = window.innerWidth;
      z = w >= 2300 ? 1.1 : 1;
    }
    applyUiZoom(z, false);
    try {
      localStorage.setItem('rw_ui_ver', UI_VER);
      localStorage.setItem('rw_ui_zoom2', String(z));
    } catch (e) {}
  }

  /* ============================ 侧栏折叠 ============================ */
  function setSidebarCollapsed(v, persist) {
    const main = $('#main');
    if (!main) return;
    main.classList.toggle('sb-collapsed', v);
    document.body.classList.toggle('sb-collapsed', v);
    const b = $('#sb-toggle');
    if (b) {
      b.textContent = v ? '展开' : '收起';
      b.title = v ? '展开侧栏' : '折叠侧栏';
    }
    hideTechTip();
    if (persist) { try { localStorage.setItem('rw_sb_collapsed', v ? '1' : '0'); } catch (e) {} }
  }

  /* ============================ 新手教程 ============================ */
  const TOUR_STEPS = [
    { sel: '#map', place: 'center', title: '战场总览', text: '这是「中原战场」战役地图，共 ' + RW.MAP.provs.length + ' 个省份。点击省份查看详情，我方领土以本国旗帜色标示，其余势力各有其色。目标是占领全部敌对省份。' },
    { sel: '#map-modes', place: 'bottom', title: '两种地图视图', text: '政治地图看归属与前线；地形地图看平原 / 山地 / 海岸的防御加成。' },
    { sel: '#tabs', place: 'bottom', tab: 'province', title: '五个工作台', text: '省份：资源、建筑、驻防；编制：造兵与调动；科技：三条互斥分支；外交：贸易与停战；战报：作战结算。' },
    { sel: '#panel', place: 'left', tab: 'province', title: '省份面板', text: '选中省份后，这里显示产出、容量与建筑槽。军工厂出陆军，港口出海军，机场出空军，实验室加速研究。' },
    { sel: '#panel', place: 'left', tab: 'army', title: '把资源变成编制', text: '在「编制」页按模板生产：选省份 → 调整单位 → 确认。开局先凑出 2–3 支标准合成营，别急着全线开战。' },
    { sel: '#map', place: 'center', tab: 'army', title: '进攻就是下达计划', text: '点击敌方省份进入计划模式：勾选参与编制、选主攻方向、确认。开战后无法微操前线，只能等战报或取消行军。' },
    { sel: '#panel', place: 'left', tab: 'tech', title: '科技只能三选一', text: '三条分支的互斥节点不可兼得；实验陆军 / 巨舰计划 / 轨道武器三选一。悬停科技节点可查看前置与效果。' },
    { sel: '#speed-ctl', place: 'bottom', tab: 'tech', title: '让时间流动', text: '开局处于暂停。生产与计划就绪后按 1× 推进，空格随时暂停。约第 4 年腐化蜂群会全面爆发。' },
    { sel: '#sb-toggle', place: 'left', tab: 'province', title: '折叠侧栏与缩放地图', text: '点这里收起右侧面板，地图区域随之扩大；滚轮缩放、按住拖动平移、双击恢复全图。' },
    { sel: '#help-btn', place: 'bottom', title: '随时查规则', text: '克制关系、快捷键都在「规则」里。本教程可随时点顶栏「教程」重看。' }
  ];

  function startTour() {
    if (!S.started || !$('#tour')) return;
    setSidebarCollapsed(false, false);
    tourActive = true;
    tourIdx = 0;
    $('#tour').classList.remove('hidden');
    showTourStep(0);
  }

  function endTour() {
    tourActive = false;
    const root = $('#tour');
    if (root) root.classList.add('hidden');
    try { localStorage.setItem('rw_tour_done', '1'); } catch (e) {}
  }

  function showTourStep(i) {
    const st = TOUR_STEPS[i];
    const root = $('#tour');
    if (!st || !root) return;
    tourIdx = i;
    if (st.tab) switchTab(st.tab);
    root.querySelector('.tour-stepno').textContent = (i + 1) + ' / ' + TOUR_STEPS.length;
    root.querySelector('.tour-title').textContent = st.title;
    root.querySelector('.tour-text').textContent = st.text;
    root.querySelector('.tour-dots').innerHTML = TOUR_STEPS.map((_, k) =>
      '<i' + (k === i ? ' class="on"' : '') + '></i>').join('');
    root.querySelector('[data-tact="prev"]').disabled = i === 0;
    root.querySelector('[data-tact="next"]').textContent = i === TOUR_STEPS.length - 1 ? '开始作战' : '下一步';
    placeTour(st);
    requestAnimationFrame(() => { if (tourActive && TOUR_STEPS[tourIdx] === st) placeTour(st); });
  }

  function placeTour(st) {
    const root = $('#tour');
    if (!root) return;
    const hole = root.querySelector('.tour-hole');
    const card = root.querySelector('.tour-card');
    const el = st.sel ? document.querySelector(st.sel) : null;
    let r = el ? el.getBoundingClientRect() : null;
    const z = uiZoom;
    if (r) {
      r = { left: r.left / z, top: r.top / z, right: r.right / z, bottom: r.bottom / z, width: r.width / z, height: r.height / z };
    }
    if (r && st.sel === '#map') {
      // 地图是等比正方形，高亮只覆盖实际绘制区域
      const side = Math.min(r.width, r.height);
      if (side > 0) {
        r = { left: r.left + (r.width - side) / 2, top: r.top + (r.height - side) / 2, width: side, height: side };
        r.right = r.left + side;
        r.bottom = r.top + side;
      }
    }
    const cr = card.getBoundingClientRect();
    const cw = cr.width ? cr.width / z : 300;
    const ch = cr.height ? cr.height / z : 160;
    let left, top;
    if (r && r.width > 0 && r.height > 0) {
      const pad = st.sel === '#map' ? 0 : 5;
      hole.style.left = (r.left - pad) + 'px';
      hole.style.top = (r.top - pad) + 'px';
      hole.style.width = (r.width + pad * 2) + 'px';
      hole.style.height = (r.height + pad * 2) + 'px';
      if (st.place === 'left') { left = r.left - cw - 16; top = r.top + r.height / 2 - ch / 2; }
      else if (st.place === 'right') { left = r.right + 16; top = r.top + r.height / 2 - ch / 2; }
      else if (st.place === 'bottom') { left = r.left + r.width / 2 - cw / 2; top = r.bottom + 14; }
      else { left = (window.innerWidth / z - cw) / 2; top = (window.innerHeight / z - ch) / 2; }
    } else {
      hole.style.left = '50%';
      hole.style.top = '50%';
      hole.style.width = '0px';
      hole.style.height = '0px';
      left = (window.innerWidth / z - cw) / 2;
      top = (window.innerHeight / z - ch) / 2;
    }
    left = clamp(left, 10, window.innerWidth / z - cw - 10);
    top = clamp(top, 10, window.innerHeight / z - ch - 10);
    card.style.left = left + 'px';
    card.style.top = top + 'px';
  }

  function bindTour() {
    const root = $('#tour');
    if (!root) return;
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tact]');
      if (!b) return;
      const act = b.getAttribute('data-tact');
      if (act === 'skip') endTour();
      else if (act === 'prev') showTourStep(Math.max(0, tourIdx - 1));
      else if (act === 'next') {
        if (tourIdx >= TOUR_STEPS.length - 1) endTour();
        else showTourStep(tourIdx + 1);
      }
    });
    window.addEventListener('resize', () => {
      if (tourActive) placeTour(TOUR_STEPS[tourIdx]);
    });
  }

  /* ============================ 主循环 ============================ */
  function frame(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(240, ts - lastTs);
    lastTs = ts;

    if (S.started && !S.over && S.speed > 0) {
      tickAcc += dt * S.speed;
      let guard = 0;
      while (tickAcc >= DAY_MS && guard < 10) {
        tickAcc -= DAY_MS;
        G.tick();
        guard++;
      }
      if (guard > 0) {
        drainEvents();
        drainMajors();
        refreshTopbar();
        refreshMap();
        renderLog();
        if (performance.now() - lastPanelAt > 650) renderPanel();
      }
    } else if (S.started) {
      tickAcc = 0;
    }

    if (ts - lastLiveAt > 220) {
      lastLiveAt = ts;
      if (S.started) { refreshTopbar(); drainEvents(); }
    }
    requestAnimationFrame(frame);
  }

  /* 点了灰掉的控件时，把原因说出来 */
  function bindWhyHints() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('.bld.disabled, .disabled, [data-why]');
      if (!el || el.closest('#tour')) return;
      const why = el.getAttribute('data-why');
      if (!why) return;
      e.preventDefault();
      e.stopPropagation();
      toast(why, 'bad');
    }, true);
  }

  /* ============================ 初始化 ============================ */
  /* 手机竖屏：提示并自动锁定横屏 */
  function isTouchPortrait() {
    if (!(navigator.maxTouchPoints > 0)) return false;
    return window.matchMedia('(orientation: portrait) and (pointer: coarse)').matches &&
      Math.min(window.innerWidth, window.innerHeight) <= 900;
  }
  function lockLandscape() {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    const lock = () => {
      try {
        if (screen.orientation && screen.orientation.lock) {
          return screen.orientation.lock('landscape').catch(() => {});
        }
      } catch (e) {}
      return Promise.resolve();
    };
    if (!req) return lock();
    try {
      const p = req.call(el, { navigationUI: 'hide' });
      if (p && p.then) return p.then(lock, lock);
    } catch (e) {}
    return lock();
  }
  function updateRotateGate() {
    const gate = $('#rotate-gate');
    if (!gate) return;
    gate.classList.toggle('hidden', !isTouchPortrait());
  }
  function bindOrientation() {
    const btn = $('#rotate-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        lockLandscape();
        setTimeout(updateRotateGate, 700);
      });
    }
    window.addEventListener('resize', updateRotateGate);
    window.addEventListener('orientationchange', () => setTimeout(updateRotateGate, 250));
    updateRotateGate();
  }

  UI.init = function () {
    const errs = [];
    const step = (name, fn) => {
      try { fn(); } catch (e) {
        errs.push(name + ': ' + (e && e.message ? e.message : e));
        try { console.error('[RW] ' + name + ' 失败:', e); } catch (e2) {}
      }
    };
    step('界面缩放', initUiZoom);
    step('横屏适配', bindOrientation);
    step('提示绑定', bindWhyHints);
    step('顶栏绑定', bindTop);
    step('开局绑定', bindStart);
    step('面板绑定', bindPanel);
    step('弹窗绑定', bindModal);
    step('地图绑定', bindMap);
    step('教程绑定', bindTour);
    step('标签同步', syncTabs);
    step('侧栏状态', () => { setSidebarCollapsed(localStorage.getItem('rw_sb_collapsed') === '1', false); });
    if (errs.length) {
      try {
        const bar = document.createElement('div');
        bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#7a1f18;color:#ffd9d4;font:12px/1.5 Consolas,monospace;padding:8px 12px;border-top:1px solid #ff8f86';
        bar.textContent = '初始化部分失败（请截图反馈）：' + errs.join(' ｜ ');
        document.body.appendChild(bar);
      } catch (e) {}
    }
    requestAnimationFrame(frame);
  };

  UI.renderAll = function () {
    buildMap();
    applyMapMode(mapMode);
    refreshTopbar();
    renderPanel();
    renderLog();
  };

  window.addEventListener('DOMContentLoaded', UI.init);
})();
