/* ===========================================================
   铁锈纪元 · 计划战争  —— 引擎
   省份 / 经济 / 建造 / 科技 / 编制 / 计划 / 自动战斗 / AI / 危机
   =========================================================== */
(function () {
  'use strict';
  const RW = window.RW;
  const UNITS = RW.UNITS;
  const BUILDINGS = RW.BUILDINGS;
  const TECHS = RW.TECHS;
  const FOCUS = RW.FOCUS;
  const FACTIONS = RW.FACTIONS;
  const CLASSES = ['light', 'heavy', 'air', 'ship'];

  const S = RW.S = {};

  const DIFF = {
    easy:   { aiSpawn: 15, aiAttack: 11, aiAggro: 1.52, crisisDay: 70, crisisScale: 0.8,  startBonus: 400, aiStartDay: 14 },
    normal: { aiSpawn: 12, aiAttack: 9,  aiAggro: 1.30, crisisDay: 58, crisisScale: 1.0,  startBonus: 100, aiStartDay: 10 },
    hard:   { aiSpawn: 9,  aiAttack: 7,  aiAggro: 1.08, crisisDay: 46, crisisScale: 1.22, startBonus: -200, aiStartDay: 7 }
  };

  const ROUND_SCALE = 1.05;
  const ROUNDS_PER_DAY = 2;
  /* 存档格式版本：结构不兼容时直接拒绝读取，避免把旧档读成坏局 */
  const SAVE_VERSION = 1;

  /* 地形对行军速度的基础系数；公路/铁路再乘交通加成 */
  const TERRAIN_SPEED = { plain: 1.0, coast: 0.86, hill: 0.58 };
  /* 跨海登陆的基准耗时（月），远慢于陆路推进 */
  const SEA_CROSS_COST = 2.6;

  /* ============================ 工具 ============================ */
  function tplComp(id) {
    const t = RW.TEMPLATES.find(x => x.id === id);
    return t ? t.comp : {};
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function round1(v) { return Math.round(v * 10) / 10; }
  function hash2(a, b) {
    let h = a * 374761393 + b * 668265263;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }
  function mulberry(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      let r = t;
      r = Math.imul(r ^ (r >>> 15), r | 1);
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pushLog(text, type, toast, major) {
    const e = { day: S.day, text: text, type: type || 'info' };
    S.log.push(e);
    if (S.log.length > 260) S.log.shift();
    if (toast) S.events.push({ text: text, type: type || 'info' });
    if (major) S.majors.push({ day: S.day, text: text, type: type || 'info' });
  }

  /* ============================ 初始化 ============================ */
  function resetState(difficulty, commander, nation) {
    const diff = DIFF[difficulty] ? difficulty : 'normal';
    Object.keys(S).forEach(k => delete S[k]);
    Object.assign(S, {
      day: 1, speed: 0, started: false, over: null,
      difficulty: diff,
      commander: RW.COMMANDERS[commander] ? commander : 'command',
      nation: RW.NATIONS[nation] ? nation : 'anvil',
      skillCd: 0, buffs: [],
      swarm: { enterDay: 6, entered: false },
      res: { metal: 520 + DIFF[diff].startBonus, energy: 120, silicon: 70, oil: 160 },
      provinces: [], byId: {}, formations: [], formById: {},
      plans: [], battles: [], reports: [], log: [], events: [], majors: [],
      research: null, production: [],
      selected: null, planMode: false,
      tricks: null,
      nextId: 1,
      nameCount: { player: 0, red: 0, purple: 0, crisis: 0 },
      researched: { player: [], red: [], purple: [], crisis: [] },
      playerTruce: { red: 0, purple: 0 },
      diplo: {
        red: { rel: 0, pact: false },
        purple: { rel: 0, pact: false }
      },
      /* 开局不宣战：由玩家或 AI 主动开战 */
      war: { red: false, purple: false },
      warDay: {
        red: DIFF[diff].aiStartDay + 1 + Math.floor(Math.random() * 4),
        purple: DIFF[diff].aiStartDay + 5 + Math.floor(Math.random() * 5)
      },
      tradeCd: { red: 0, purple: 0 },
      eliminated: {},
      mp: 0, law: 'volunteer', lawDay: 0,
      focus: { done: {}, current: null, daysLeft: 0 },
      crisis: { spawned: false, day: DIFF[diff].crisisDay },
      stats: { battles: 0, captures: 0, lostProvinces: 0, kills: 0, losses: 0, plans: 0 },
      lastIncome: { metal: 0, energy: 0, silicon: 0, oil: 0 },
      lastUpkeep: { metal: 0, energy: 0, silicon: 0, oil: 0 },
      lastNet: { metal: 0, energy: 0, silicon: 0, oil: 0 },
      aiMemory: {}
    });
    applyNationSkin();
    applyTechSkin();
    genMap();
    S.provinces.forEach(p => { p.mpPool = Math.round((p.area || 800) / 12) * 100; });
    S.mp = mpCap();
  }

  /* ============================ 存档 ============================ */
  /* 省份的静态几何（spans/edges/neighbors/seaLinks…）由地图数据重建，
     存档只保留会变化的字段，避免 localStorage 被几个 MB 的地图占满 */
  const PROV_DYNAMIC = ['id', 'name', 'owner', 'buildings', 'garrisonHp', 'defPlan', 'mpPool'];
  function serializeState() {
    const state = {};
    Object.keys(S).forEach(k => {
      if (k === 'byId' || k === 'formById') return;
      if (k === 'provinces') {
        state.provinces = S.provinces.map(p => {
          const o = {};
          PROV_DYNAMIC.forEach(f => { o[f] = p[f]; });
          return o;
        });
        return;
      }
      state[k] = S[k];
    });
    return { version: SAVE_VERSION, at: Date.now(), state: JSON.parse(JSON.stringify(state)) };
  }

  function deserializeState(data) {
    if (!data || data.version !== SAVE_VERSION || !data.state) return err('存档损坏或版本不兼容');
    const st = data.state;
    if (!st.difficulty || !st.commander || !st.nation) return err('存档缺少战役设置');
    if (!Array.isArray(st.provinces) || !st.provinces.length) return err('存档地图数据缺失');
    const savedProvs = st.provinces;
    /* 先按存档设置重建基线（应用国家皮肤、科技树并生成地图），再覆盖动态状态 */
    resetState(st.difficulty, st.commander, st.nation);
    const baseProvinces = S.provinces;
    delete st.provinces;
    Object.keys(S).forEach(k => delete S[k]);
    Object.assign(S, st);
    S.provinces = baseProvinces;
    /* 把存档里的动态字段写回对应省份 */
    const dyn = {};
    savedProvs.forEach(p => { if (p && p.id) dyn[p.id] = p; });
    S.provinces.forEach(p => {
      const d = dyn[p.id];
      if (!d) return;
      PROV_DYNAMIC.forEach(f => { if (d[f] !== undefined) p[f] = d[f]; });
    });
    /* 重建运行时索引 */
    S.byId = {};
    S.provinces.forEach(p => { S.byId[p.id] = p; });
    S.formById = {};
    S.formations.forEach(f => { S.formById[f.id] = f; });
    S.started = true;
    S.speed = 0;
    S.planMode = false;
    S.events = [];
    S.selected = S.selected && S.byId[S.selected] ? S.selected
      : (S.provinces.find(p => p.owner === 'player') || S.provinces[0]).id;
    return ok('存档已载入');
  }

  /* 国家展示：屏幕上四个国家名始终与领地绑定；
     玩家键显示所选国家，AI 键显示其控制领地对应的国家 */
  function applyNationSkin() {
    const n = S.nation;
    const pick = (key) => {
      const nat = RW.NATIONS[key];
      return { id: key, name: nat.name, short: nat.short, color: nat.color, soft: nat.soft, text: nat.text };
    };
    const aiOf = (homeNation) => pick(n === homeNation ? 'anvil' : homeNation);
    RW.FACTIONS.player = pick(n);
    RW.FACTIONS.red = aiOf('steel');
    RW.FACTIONS.purple = aiOf('reef');
    RW.FACTIONS.crisis = aiOf('swarm');
    /* 建筑/编制称呼随国家切换（虫族不叫工厂） */
    const skin = (RW.NATION_SKIN && RW.NATION_SKIN[n]) || null;
    Object.keys(BUILDINGS).forEach(k => {
      const base = RW.BLD_BASE[k];
      const sk = skin && skin.buildings ? skin.buildings[k] : null;
      if (!base) return;
      BUILDINGS[k].name = sk ? sk.name : base.name;
      BUILDINGS[k].glyph = sk ? sk.glyph : base.glyph;
      BUILDINGS[k].desc = sk ? sk.desc : base.desc;
    });
  }

  /* 科技树随国家切换：先恢复基线，再套用该国树的分支名、节点改名与数值 */
  function applyTechSkin() {
    const n = S.nation || 'anvil';
    Object.keys(RW.TECH_BASE).forEach(id => {
      const b = RW.TECH_BASE[id];
      const t = TECHS[id];
      if (!t) return;
      t.branch = b.branch;
      t.name = b.name;
      t.desc = b.desc;
      t.days = b.days;
      t.cost = Object.assign({}, b.cost);
      t.effects = Object.assign({}, b.effects || {});
      t.unlock = (b.unlock || []).slice();
      t.req = (b.req || []).slice();
      t.excludes = (b.excludes || []).slice();
      t.group = b.group;
      if (b.nat) t.nat = b.nat; else delete t.nat;
    });
    Object.keys(RW.BRANCH_BASE).forEach(k => {
      RW.BRANCH_META[k] = Object.assign({}, RW.BRANCH_BASE[k]);
    });
    const tree = RW.NATION_TECH_TREE && RW.NATION_TECH_TREE[n];
    if (!tree) return;
    if (tree.branchMeta) {
      Object.keys(tree.branchMeta).forEach(k => {
        RW.BRANCH_META[k] = Object.assign({}, RW.BRANCH_META[k] || {}, tree.branchMeta[k]);
      });
    }
    const ov = tree.overrides || {};
    Object.keys(ov).forEach(id => {
      const t = TECHS[id], o = ov[id];
      if (!t) return;
      if (o.name) t.name = o.name;
      if (o.desc) t.desc = o.desc;
      if (o.branch) t.branch = o.branch;
      if (o.days) t.days = o.days;
      if (o.cost) t.cost = Object.assign({}, t.cost, o.cost);
      if (o.effects) t.effects = Object.assign({}, t.effects, o.effects);
      if (o.unlock) t.unlock = o.unlock.slice();
      if (o.req) t.req = o.req.slice();
    });
  }

  /* 直线采样：两省之间必须真的隔着连续水面，才允许建立登陆通道 */
  function seaGapBetween(a, b) {
    const grid = RW.MAP.grid;
    const ts = RW.MAP.tileView || 5;
    const n = grid.length;
    const at = (px, py) => {
      const ix = Math.floor(px / ts), iy = Math.floor(py / ts);
      if (iy < 0 || iy >= n || ix < 0 || ix >= grid[iy].length) return '.';
      return grid[iy][ix];
    };
    const K = 48;
    let run = 0, best = 0;
    for (let i = 4; i <= K - 4; i++) {
      const t = i / K;
      const c = at(a.cx + (b.cx - a.cx) * t, a.cy + (b.cy - a.cy) * t);
      if (c === '~' || c === '.') { run++; if (run > best) best = run; } else run = 0;
    }
    return best >= 3;
  }

  function genMap() {
    const MAP = RW.MAP;
    const size = MAP.size;
    const grid = MAP.grid;
    /* 国家选择：玩家所选国家与对应 AI 领地交换（键名不变，领地互换） */
    const NATION_KEY = { steel: 'red', reef: 'purple', swarm: 'crisis' };
    let meta = MAP.provs;
    if (NATION_KEY[S.nation]) {
      const k = NATION_KEY[S.nation];
      meta = MAP.provs.map(m => {
        const c = Object.assign({}, m);
        if (c.owner === 'player') { c.owner = k; if (c.capital === 'player') c.capital = k; }
        else if (c.owner === k) { c.owner = 'player'; if (c.capital === k) c.capital = 'player'; }
        return c;
      });
    }
    const chars = '0123456789abcdefghijklmnopqrstuvwxyz';

    // 扫描网格：记录每个省的横向连续段，供 SVG 路径使用
    const spans = meta.map(() => []);
    for (let y = 0; y < size; y++) {
      const row = grid[y];
      let x = 0;
      while (x < size) {
        const ch = row[x];
        if (ch === '.') { x++; continue; }
        let x2 = x;
        while (x2 + 1 < size && row[x2 + 1] === ch) x2++;
        const idx = chars.indexOf(ch);
        if (idx >= 0 && idx < meta.length) spans[idx].push([x, y, x2 - x + 1]);
        x = x2 + 1;
      }
    }

    // 省界线段：仅保留与不同省份/水面相邻的瓦片边
    const edges = meta.map(() => []);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const ch = grid[y][x];
        if (ch === '.') continue;
        const idx = chars.indexOf(ch);
        if (idx < 0) continue;
        const same = (nx, ny) => nx >= 0 && ny >= 0 && nx < size && ny < size && grid[ny][nx] === ch;
        if (!same(x, y - 1)) edges[idx].push([x, y, x + 1, y]);
        if (!same(x, y + 1)) edges[idx].push([x, y + 1, x + 1, y + 1]);
        if (!same(x - 1, y)) edges[idx].push([x, y, x, y + 1]);
        if (!same(x + 1, y)) edges[idx].push([x + 1, y, x + 1, y + 1]);
      }
    }

    // 四邻接扫描
    const nbrSets = meta.map(() => ({}));
    const addNbr = (a, b) => {
      if (a < 0 || b < 0 || a === b) return;
      nbrSets[a][b] = true;
      nbrSets[b][a] = true;
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const ch = grid[y][x];
        if (ch === '.') continue;
        const ia = chars.indexOf(ch);
        if (x + 1 < size) {
          const rc = grid[y][x + 1];
          if (rc !== '.') addNbr(ia, chars.indexOf(rc));
        }
        if (y + 1 < size) {
          const dc = grid[y + 1][x];
          if (dc !== '.') addNbr(ia, chars.indexOf(dc));
        }
      }
    }

    // 名称：固定种子洗牌，首都与海军基地固定命名
    const names = RW.PROV_NAMES.slice();
    const rnd = mulberry(20261124);
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = names[i]; names[i] = names[j]; names[j] = t;
    }
    const usedNames = { '铁砧城': true, '锈水湾': true };

    meta.forEach((m, i) => {
      const id = 'p' + i;
      const isCapital = !!m.capital;
      const isNavalBase = !!m.navalBase;
      const isHome = m.capital === 'player';
      const h = hash2(i * 7 + 3, i * 13 + 5);

      // 地形：沿海→海岸；西部高原/西南山地→山地；其余平原
      let terrain = 'plain';
      const mcx = m.cx || 500, mcy = m.cy || 500;
      if (isCapital) terrain = 'plain';
      else if (m.coastal) terrain = 'coast';
      else if (m.terrain === 'hill' || mcx < 470 || (mcx < 540 && mcy > 560) || (mcy > 660 && mcx < 700)) terrain = 'hill';

      let base;
      if (terrain === 'hill') base = { metal: 5, energy: 0.8, silicon: 1.0, oil: 0 };
      else if (terrain === 'coast') base = { metal: 3, energy: 1.0, silicon: 0.6, oil: 3 };
      else base = { metal: 4, energy: 1.0, silicon: 0.6, oil: 1.2 };
      base.metal += Math.floor(hash2(i + 21, i + 3) * 2);
      base.energy += Math.floor(hash2(i + 31, i + 9) * 2) * 0.4;
      if (isCapital) { base.metal += 3; base.energy += 2; }

      // 面积大的省产出略高
      const af = clamp((m.area || 1200) / 900, 0.75, 1.5);
      Object.keys(base).forEach(k => { base[k] = Math.round(base[k] * af * 10) / 10; });

      const defense = (terrain === 'hill' ? 30 : terrain === 'coast' ? 13 : 17) +
        Math.floor(hash2(i + 41, i + 17) * 8);
      const slots = isCapital ? 6 : (terrain === 'hill' ? 3 : 4);

      let name;
      if (isHome) name = '铁砧城';
      else if (isNavalBase && m.owner === 'player') name = '锈水湾';
      else {
        name = names.find(n => !usedNames[n]) || ('无名' + i);
        usedNames[name] = true;
      }

      const p = {
        id: id, name: name, index: i, area: m.area || 0,
        cx: m.cx, cy: m.cy,
        spans: spans[i],
        edges: edges[i],
        neighbors: Object.keys(nbrSets[i]).map(k => 'p' + k),
        seaLinks: [],
        owner: m.owner || 'neutral',
        terrain: terrain,
        coastal: !!m.coastal,
        baseYield: base,
        baseDefense: defense,
        slots: slots,
        baseCapacity: isCapital ? 4 : 3,
        buildings: [],
        garrisonHp: 0,
        defPlan: false,
        isCapital: isCapital,
        isNavalBase: isNavalBase
      };
      S.provinces.push(p);
      S.byId[p.id] = p;
    });

    S.provinces.forEach(p => {
      p.garrisonHp = garrisonMax(p);
    });

    // 跨海通道：两块沿海省份之间隔着水面（陆路需绕行 ≥3 跳），即为潜在登陆点
    const coastals = S.provinces.filter(p => p.coastal);
    for (let i = 0; i < coastals.length; i++) {
      for (let j = i + 1; j < coastals.length; j++) {
        const a = coastals[i], b = coastals[j];
        if (a.neighbors.indexOf(b.id) >= 0) continue;
        const dx = a.cx - b.cx, dy = a.cy - b.cy;
        if (Math.sqrt(dx * dx + dy * dy) > 190) continue;
        // 必须真的隔着一片水，避免内陆相邻省被误连成登陆点
        if (!seaGapBetween(a, b)) continue;
        a.seaLinks.push(b.id);
        b.seaLinks.push(a.id);
      }
    }

    // 预设建筑
    const capOf = f => S.provinces.find(p => p.owner === f && p.isCapital);
    const cap = capOf('player') || S.provinces.find(p => p.owner === 'player');
    if (cap) {
      addBuilding(cap, 'smelter');
      addBuilding(cap, 'factory');
      addBuilding(cap, 'airbase');
      addBuilding(cap, 'lab');
    }
    const naval = S.provinces.find(p => p.owner === 'player' && p.isNavalBase);
    if (naval) {
      addBuilding(naval, 'port');
      addBuilding(naval, 'smelter');
    }

    ['red', 'purple'].forEach(f => {
      const c = capOf(f);
      if (!c) return;
      addBuilding(c, 'factory');
      addBuilding(c, 'fort');
      addBuilding(c, 'airbase');
    });

    // 玩家边境工事
    const border = S.provinces.filter(p => p.owner === 'player' &&
      p.neighbors.some(n => S.byId[n].owner !== 'player'));
    border.slice(0, 2).forEach(p => { if (p.buildings.length < p.slots) addBuilding(p, 'fort'); });

    // 初始编制
    const mk = (faction, domain, comp, provinceId) => makeFormation(faction, domain, comp, provinceId);
    const nearestOwned = (faction, from) => S.provinces
      .filter(p => p.owner === faction && p.id !== from.id)
      .sort((a, b) => {
        const da = (a.cx - from.cx) * (a.cx - from.cx) + (a.cy - from.cy) * (a.cy - from.cy);
        const db = (b.cx - from.cx) * (b.cx - from.cx) + (b.cy - from.cy) * (b.cy - from.cy);
        return da - db;
      });

    if (cap) {
      mk('player', 'land', RW.TEMPLATES[0].comp, cap.id);
      mk('player', 'land', RW.TEMPLATES[0].comp, cap.id);
      mk('player', 'air', tplComp('tpl_airf'), cap.id);
    }
    if (naval) mk('player', 'sea', tplComp('tpl_sea'), naval.id);

    const redCap = capOf('red');
    if (redCap) {
      mk('red', 'land', RW.TEMPLATES[0].comp, redCap.id);
      mk('red', 'air', tplComp('tpl_airf'), redCap.id);
      nearestOwned('red', redCap).slice(0, 2).forEach((p, idx) => {
        mk('red', 'land', RW.TEMPLATES[idx === 0 ? 1 : 0].comp, p.id);
      });
    }
    const purpleCap = capOf('purple');
    if (purpleCap) {
      mk('purple', 'land', RW.TEMPLATES[0].comp, purpleCap.id);
      mk('purple', 'air', tplComp('tpl_airf'), purpleCap.id);
      nearestOwned('purple', purpleCap).slice(0, 1).forEach(p => {
        mk('purple', 'land', RW.TEMPLATES[1].comp, p.id);
      });
    }

    // 初始日志
    const playerNation = (RW.NATIONS && RW.NATIONS[S.nation] && RW.NATIONS[S.nation].name) || '铁砧联邦';
    pushLog('战役开始：' + playerNation + '动员完毕，时间已暂停。', 'info', true);
    pushLog('目标：占领赤锈军团与暮紫同盟全部省份，并清除任何异常威胁。开局双方尚未宣战，可由你或对方挑起战端。', 'info');
    pushLog('提示：先在「编制」中查看部队，再指定进攻计划。', 'info');
    S.selected = cap ? cap.id : (S.provinces[0] && S.provinces[0].id);
    applyCommander();
  }

  /* 指挥官就任：把开局加成一次性落实到地图与资源上 */
  function applyCommander() {
    const c = RW.COMMANDERS[S.commander];
    if (!c) return;
    const cap = S.provinces.find(p => p.owner === 'player' && p.isCapital) ||
      S.provinces.find(p => p.owner === 'player');
    const b = c.bonus || {};
    if (b.res) gain(b.res);
    if (b.slots && cap) cap.slots += b.slots;
    if (b.units && cap) {
      for (let i = 0; i < b.units; i++) makeFormation('player', 'land', RW.TEMPLATES[0].comp, cap.id);
    }
    if (b.unit && cap) makeFormation('player', 'land', { [b.unit]: 3 }, cap.id);
    pushLog('指挥官就任：' + c.name + '（' + c.tag + '）——' + c.desc, 'diplo', true);
  }

  function addBuilding(p, type) {
    p.buildings.push({ type: type, daysLeft: 0 });
  }

  /* ============================ 省份属性 ============================ */
  function outputOf(p) {
    const out = {
      metal: p.baseYield.metal, energy: p.baseYield.energy,
      silicon: p.baseYield.silicon, oil: p.baseYield.oil,
      defense: p.baseDefense + (RW.TERRAIN[p.terrain].defBonus || 0),
      capacity: p.baseCapacity,
      infra: 0,
      ports: 0, airbases: 0, factories: 0, labs: 0
    };
    (p.buildings || []).forEach(b => {
      if (b.daysLeft > 0) return;
      const def = BUILDINGS[b.type];
      if (!def) return;
      if (def.yld) {
        for (const k in def.yld) out[k] += def.yld[k];
      }
      if (def.eff) {
        if (def.eff.defense) out.defense += def.eff.defense;
        if (def.eff.capacity) out.capacity += def.eff.capacity;
        if (def.eff.port) out.ports += def.eff.port;
        if (def.eff.airbase) out.airbases += def.eff.airbase;
        if (def.eff.production) out.factories += def.eff.production;
        if (def.eff.research) out.labs += 1;
        if (def.eff.infra) out.infra += def.eff.infra;
      }
    });
    if (p.defPlan) {
      out.defense += 28;
      out.capacity += 1;
    }
    return out;
  }

  function garrisonMax(p) {
    const out = outputOf(p);
    let base = 760 + out.defense * 40;
    if (p.defPlan) base *= 1.2;
    if (p.owner === 'crisis') base *= 1.5;
    return Math.round(base);
  }

  function garrisonAtk(p) {
    const out = outputOf(p);
    return {
      light: 40 + out.defense * 2.2,
      heavy: 18 + out.defense * 0.6,
      air: 12 + out.defense * 0.4,
      ship: out.ports > 0 ? 28 + out.defense * 0.8 : 0
    };
  }

  function refreshGarrison(p) {
    const mx = garrisonMax(p);
    if (p.garrisonHp > mx) p.garrisonHp = mx;
  }

  /* ============================ 资源 ============================ */
  function canAfford(cost, faction) {
    faction = faction || 'player';
    for (const k in cost) {
      if ((S.res[k] || 0) < cost[k]) return false;
    }
    return true;
  }
  function pay(cost) {
    for (const k in cost) S.res[k] = Math.max(0, (S.res[k] || 0) - cost[k]);
  }
  function gain(res) {
    for (const k in res) S.res[k] = (S.res[k] || 0) + res[k];
  }
  function unitCostOf(comp, faction) {
    faction = faction || 'player';
    const mods = getMods(faction);
    const cost = { metal: 0, energy: 0, silicon: 0, oil: 0 };
    for (const uid in comp) {
      const u = UNITS[uid];
      if (!u) continue;
      const n = comp[uid];
      const mul = u.domain === 'land' ? (1 + mods.landCost) : 1;
      for (const k in u.cost) cost[k] = (cost[k] || 0) + u.cost[k] * n * mul * (RW.UNIT_COST_SCALE || 1);
    }
    const gmul = 1 + (mods.unitCost || 0);
    for (const k in cost) cost[k] = Math.round(cost[k] * gmul);
    return cost;
  }
  function compStats(comp) {
    const st = { maxHp: 0, atk: { light: 0, heavy: 0, air: 0, ship: 0 } };
    for (const uid in comp) {
      const u = UNITS[uid];
      if (!u) continue;
      const n = comp[uid];
      st.maxHp += u.hp * n;
      CLASSES.forEach(c => { st.atk[c] += u.atk[c] * n; });
    }
    return st;
  }

  /* ============================ 科技 / 修正 ============================ */
  function getMods(faction) {
    faction = faction || 'player';
    const mods = {
      landAtk: 0, seaAtk: 0, airAtk: 0, landCost: 0, oilUpkeep: 0, rangeSea: 0, rangeAir: 0,
      mpCap: 0, income: 0, unitCost: 0, truceCost: 0,
      allAtk: 0, buildCost: 0, buildSpeed: 0, intel: 0, researchSpeed: 0
    };
    (S.researched[faction] || []).forEach(id => {
      const t = TECHS[id];
      if (!t || !t.effects) return;
      for (const k in t.effects) mods[k] = (mods[k] || 0) + t.effects[k];
    });
    if (faction === 'player' && S.focus) {
      Object.keys(S.focus.done).forEach(id => {
        const f = FOCUS[id];
        if (!f || !f.effects) return;
        for (const k in f.effects) mods[k] = (mods[k] || 0) + f.effects[k];
      });
    }
    if (faction === 'player' && S.commander) {
      const c = RW.COMMANDERS[S.commander];
      if (c && c.mods) for (const k in c.mods) mods[k] = (mods[k] || 0) + c.mods[k];
    }
    if (faction === 'player' && S.buffs) {
      S.buffs.forEach(b => {
        if (!b || !b.keys) return;
        for (const k in b.keys) mods[k] = (mods[k] || 0) + b.keys[k];
      });
    }
    return mods;
  }

  function researched(faction, techId) {
    return (S.researched[faction] || []).indexOf(techId) >= 0;
  }

  /* 科技/单位归属：走各国独立的科技树，节点不在本国树内即不可用 */
  function techAllowed(techId) {
    const t = TECHS[techId];
    if (!t) return false;
    const tree = RW.NATION_TECH_TREE && RW.NATION_TECH_TREE[S.nation];
    if (tree && tree.nodeIds) return tree.nodeIds.indexOf(techId) >= 0;
    return t.nat ? t.nat === S.nation : S.nation !== 'swarm';
  }
  function unitAllowed(unitId) {
    const u = UNITS[unitId];
    if (!u) return false;
    if (u.nation) {
      if (u.nation !== S.nation) return false;
    } else if (S.nation === 'swarm') return false;
    /* 解锁该单位的科技不在本国科技树里 → 该国永远拿不到此单位 */
    if (u.tech && !techAllowed(u.tech)) return false;
    return true;
  }

  function techState(techId, faction) {
    faction = faction || 'player';
    const t = TECHS[techId];
    if (!t) return 'unknown';
    if (!techAllowed(techId)) return 'unknown';
    if (researched(faction, techId)) return 'done';
    if (S.research && faction === 'player' && S.research.id === techId) return 'researching';
    if ((t.req || []).some(r => !researched(faction, r))) return 'locked';
    if ((t.excludes || []).some(x => researched(faction, x))) return 'blocked';
    if (t.group && Object.keys(TECHS).some(x => TECHS[x].group === t.group && researched(faction, x))) return 'blocked';
    return 'available';
  }

  function researchSpeed() {
    let bonus = 0;
    S.provinces.forEach(p => {
      if (p.owner !== 'player') return;
      const out = outputOf(p);
      bonus += out.labs * 0.25;
    });
    return clamp((1 + bonus) * (1 + (getMods('player').researchSpeed || 0)), 1, 3.5);
  }

  function startResearch(techId) {
    if (S.over) return err('战役已结束');
    if (S.research) return err('已有研究正在进行：' + TECHS[S.research.id].name);
    const t = TECHS[techId];
    if (!t) return err('未知科技');
    if (!techAllowed(techId)) return err('该国无法研究此科技');
    const st = techState(techId, 'player');
    if (st === 'done') return err('已拥有该科技');
    if (st === 'locked') return err('前置科技未完成');
    if (st === 'blocked') return err('与已拥有科技互斥');
    if (!canAfford(t.cost)) return err('资源不足');
    pay(t.cost);
    S.research = { id: techId, daysLeft: t.days, total: t.days };
    pushLog('开始研究「' + t.name + '」，预计 ' + t.days + ' 天。', 'tech');
    return ok('开始研究 ' + t.name);
  }

  function progressResearch() {
    if (!S.research) return;
    S.research.daysLeft -= researchSpeed();
    if (S.research.daysLeft <= 0.001) {
      const t = TECHS[S.research.id];
      S.researched.player.push(S.research.id);
      S.research = null;
      pushLog('研究完成：「' + t.name + '」。' + (t.desc || ''), 'tech', true);
    }
  }

  function unlockedUnits(faction) {
    faction = faction || 'player';
    const out = [];
    for (const id in UNITS) {
      const u = UNITS[id];
      if (u.secret) continue;
      if (!unitAllowed(id)) continue;
      if (u.tech && !researched(faction, u.tech)) continue;
      out.push(id);
    }
    return out;
  }

  /* ============================ 编制 ============================ */
  function makeFormation(faction, domain, comp, provinceId) {
    const st = compStats(comp);
    S.nameCount[faction] = (S.nameCount[faction] || 0) + 1;
    const n = S.nameCount[faction];
    const suffixMap = domain === 'land' ? 'land' : domain === 'sea' ? 'sea' : 'air';
    let suffix = suffixMap === 'land' ? '旅' : suffixMap === 'sea' ? '舰队' : '航空队';
    const natSkin = faction === 'player' && RW.NATION_SKIN && RW.NATION_SKIN[S.nation];
    if (natSkin && natSkin.unitSuffix) suffix = natSkin.unitSuffix[suffixMap];
    const f = {
      id: S.nextId++,
      faction: faction,
      domain: domain,
      comp: Object.assign({}, comp),
      name: (faction === 'player' && S.nation === 'swarm' ? '第' + n + suffix : FACTIONS[faction].short + '第' + n + suffix),
      provinceId: provinceId,
      hp: st.maxHp, maxHp: st.maxHp,
      atk: st.atk,
      status: 'idle',
      planId: null,
      battleId: null,
      autoReplenish: true,
      shield: false
    };
    S.formations.push(f);
    S.formById[f.id] = f;
    return f;
  }

  function destroyFormation(f, silent) {
    const idx = S.formations.indexOf(f);
    if (idx >= 0) S.formations.splice(idx, 1);
    delete S.formById[f.id];
    f.hp = 0;
    if (!silent) {
      if (f.faction === 'player') S.stats.losses++;
      else S.stats.kills++;
    }
  }

  function formationPower(f) {
    const ratio = f.hp / f.maxHp;
    let p = 0;
    CLASSES.forEach(c => { p += f.atk[c] * ratio; });
    return Math.round(p);
  }

  function stationedAt(provId, faction) {
    return S.formations.filter(f => f.provinceId === provId && f.hp > 0 && (!faction || f.faction === faction));
  }

  /* ---- 生产 ---- */
  function maxFormationsAt(p) {
    return outputOf(p).capacity;
  }

  function canProduceAt(provId, domain) {
    if (S.nation === 'swarm' && domain !== 'land') return { ok: false, msg: '虫群没有海军与空军' };
    const p = S.byId[provId];
    if (!p || p.owner !== 'player') return { ok: false, msg: '该省份不属于你' };
    const out = outputOf(p);
    if (domain === 'land' && out.factories < 1) return { ok: false, msg: '需要军工厂' };
    if (domain === 'sea' && out.ports < 1) return { ok: false, msg: '需要港口' };
    if (domain === 'air' && out.airbases < 1) return { ok: false, msg: '需要机场' };
    const stationed = stationedAt(provId).length;
    if (stationed >= out.capacity) return { ok: false, msg: '驻扎已满（' + stationed + '/' + out.capacity + '），需建后勤中心' };
    return { ok: true, msg: '' };
  }

  function produce(provId, domain, comp) {
    if (S.over) return err('战役已结束');
    const check = canProduceAt(provId, domain);
    if (!check.ok) return err(check.msg);
    const ids = Object.keys(comp).filter(k => comp[k] > 0);
    if (!ids.length) return err('编制为空');
    for (const uid of ids) {
      const u = UNITS[uid];
      if (!u) return err('未知兵种');
      if (!unitAllowed(uid)) return err('该国无法生产：' + u.name);
      if (u.domain !== domain) return err('陆海空不可混编');
      if (u.tech && !researched('player', u.tech)) return err('未解锁：' + u.name);
    }
    const cost = unitCostOf(comp);
    if (!canAfford(cost)) return err('资源不足');
    const mpNeed = compMP(comp);
    if (mpNeed > S.mp) return err('人力不足：需 ' + fmtNum(mpNeed) + '，现有 ' + fmtNum(S.mp) + '（可调高动员法案）');
    pay(cost);
    S.mp -= mpNeed;
    let days = 1;
    ids.forEach(uid => { days = Math.max(days, UNITS[uid].days); });
    const order = {
      id: S.nextId++,
      provinceId: provId,
      domain: domain,
      comp: Object.assign({}, comp),
      cost: cost,
      days: days,
      daysLeft: days
    };
    S.production.push(order);
    pushLog('生产队列：' + S.byId[provId].name + ' 开始组建新编制（' + days + ' 个月）。', 'eco');
    return ok('已加入生产队列');
  }

  function progressProduction() {
    for (let i = S.production.length - 1; i >= 0; i--) {
      const o = S.production[i];
      o.daysLeft -= 1;
      if (o.daysLeft <= 0) {
        S.production.splice(i, 1);
        const p = S.byId[o.provinceId];
        if (!p || p.owner !== 'player') {
          pushLog('生产取消：' + (p ? p.name : '目标省份') + ' 已失守。', 'bad');
          continue;
        }
        const f = makeFormation('player', o.domain, o.comp, o.provinceId);
        pushLog('新编制抵达：' + f.name + '（' + p.name + '）。', 'eco', true);
        provoke(o.domain === 'land' ? 1.5 : 2, '扩军');
      }
    }
  }

  /* ---- 补给 ---- */
  function replenishCost(f) {
    const missing = Math.max(0, f.maxHp - f.hp);
    return { metal: Math.round(missing * 0.12), energy: Math.round(missing * 0.035) };
  }

  function replenishDaily() {
    S.formations.forEach(f => {
      if (f.faction !== 'player' || !f.autoReplenish) return;
      if (f.status === 'moving' || f.status === 'fighting') return;
      if (f.hp >= f.maxHp - 0.5) return;
      const heal = Math.min(f.maxHp * 0.05, f.maxHp - f.hp);
      const cost = { metal: heal * 0.12, energy: heal * 0.035 };
      if (!canAfford(cost)) return;
      pay(cost);
      f.hp = Math.min(f.maxHp, f.hp + heal);
    });
  }

  function replenishNow(fid) {
    const f = S.formById[fid];
    if (!f || f.faction !== 'player') return err('无效编制');
    if (f.status === 'moving' || f.status === 'fighting') return err('行军中无法补充');
    if (f.hp >= f.maxHp - 0.5) return err('编制已满员');
    const cost = replenishCost(f);
    if (!canAfford(cost)) return err('资源不足');
    pay(cost);
    f.hp = f.maxHp;
    pushLog(f.name + ' 完成紧急补充。', 'eco');
    return ok('已补充至满员');
  }

  /* ============================ 建造 ============================ */
  function buildCostOf(type, prov) {
    const def = BUILDINGS[type];
    const m = getMods('player');
    let mul = Math.max(0.3, 1 + (m.buildCost || 0));
    // 山地施工困难，造价与工期都上浮
    if (prov && prov.terrain === 'hill') mul *= 1.3;
    const cost = {};
    for (const k in def.cost) cost[k] = Math.round(def.cost[k] * mul);
    return cost;
  }
  function buildDaysOf(type, prov) {
    const def = BUILDINGS[type];
    let d = def.days - Math.round(getMods('player').buildSpeed || 0);
    if (prov && prov.terrain === 'hill') d += 1;
    return Math.max(1, d);
  }

  function canBuild(provId, type) {
    const p = S.byId[provId];
    if (!p || p.owner !== 'player') return { ok: false, msg: '该省份不属于你' };
    if (p.buildings.length >= p.slots) return { ok: false, msg: '建筑槽位已满（' + p.buildings.length + '/' + p.slots + '）' };
    const def = BUILDINGS[type];
    if (!def) return { ok: false, msg: '未知建筑' };
    if (def.coastal && !p.coastal) return { ok: false, msg: '仅沿海省份可建造' };
    if (!canAfford(buildCostOf(type, p))) return { ok: false, msg: '资源不足' };
    return { ok: true, msg: '' };
  }

  function startBuild(provId, type) {
    if (S.over) return err('战役已结束');
    const chk = canBuild(provId, type);
    if (!chk.ok) return err(chk.msg);
    const def = BUILDINGS[type];
    pay(buildCostOf(type, S.byId[provId]));
    const p = S.byId[provId];
    const days = buildDaysOf(type, p);
    p.buildings.push({ type: type, daysLeft: days });
    pushLog(p.name + ' 开始建造「' + def.name + '」（' + days + ' 天）。', 'eco');
    return ok('开始建造 ' + def.name);
  }

  function progressBuilds() {
    S.provinces.forEach(p => {
      p.buildings.forEach(b => {
        if (b.daysLeft > 0) {
          b.daysLeft -= 1;
          if (b.daysLeft <= 0) {
            b.daysLeft = 0;
            const def = BUILDINGS[b.type];
            if (p.owner === 'player') {
              pushLog(p.name + ' 的「' + def.name + '」建造完成。', 'eco', true);
              p.garrisonHp = Math.min(garrisonMax(p), p.garrisonHp + 300);
              /* 军事设施会让他国警觉 */
              if (def.eff && (def.eff.production || def.eff.defense || def.eff.port || def.eff.airbase)) {
                provoke(1, '军事建设');
              }
            }
          }
        }
      });
    });
  }

  /* ---- 防御计划 ---- */
  function deployDefense(provId) {
    const p = S.byId[provId];
    if (!p || p.owner !== 'player') return err('该省份不属于你');
    if (p.defPlan) return err('已部署防御计划');
    const idle = stationedAt(provId, 'player').filter(f => f.status === 'idle');
    if (!idle.length) return err('需要至少一支驻扎中的编制');
    p.defPlan = true;
    p.garrisonHp = garrisonMax(p);
    pushLog(p.name + ' 部署独立防御计划，驻防与编制进入最高戒备。', 'eco');
    return ok('已部署防御计划');
  }

  function cancelDefense(provId) {
    const p = S.byId[provId];
    if (!p || p.owner !== 'player') return err('该省份不属于你');
    if (!p.defPlan) return err('未部署防御计划');
    p.defPlan = false;
    p.garrisonHp = Math.min(p.garrisonHp, garrisonMax(p));
    return ok('已撤销防御计划');
  }

  function hasTrait(f, tag) {
    for (const uid in f.comp) {
      const u = UNITS[uid];
      if (u && (u.tags || []).indexOf(tag) >= 0) return true;
    }
    return false;
  }

  function compShare(f, tag) {
    let hit = 0, all = 0;
    for (const uid in f.comp) {
      const u = UNITS[uid];
      if (!u) continue;
      const n = u.hp * f.comp[uid];
      all += n;
      if ((u.tags || []).indexOf(tag) >= 0) hit += n;
    }
    return all > 0 ? hit / all : 0;
  }

  function domainHp(faction, domain) {
    let hp = 0;
    S.formations.forEach(f => {
      if (f.faction === faction && f.domain === domain && f.hp > 0) hp += f.hp;
    });
    return hp;
  }

  /* 敌方单一家族的同域兵力（取最强的一家，避免被两家之和误判） */
  function enemyDomainHp(faction, domain) {
    const by = {};
    S.formations.forEach(f => {
      if (f.faction === faction || f.faction === 'neutral' || f.domain !== domain || f.hp <= 0) return;
      by[f.faction] = (by[f.faction] || 0) + f.hp;
    });
    let mx = 0;
    Object.keys(by).forEach(k => { if (by[k] > mx) mx = by[k]; });
    return mx;
  }

  /* 制海权：没有舰队就没有投送能力；敌方舰队更强时也会丢失 */
  function hasSeaControl(faction) {
    const own = domainHp(faction, 'sea');
    if (own <= 0) return false;
    return own >= enemyDomainHp(faction, 'sea') * 0.7;
  }

  /* 制空权：敌方空军过半则视为争夺失败 */
  function hasAirControl(faction) {
    const own = domainHp(faction, 'air');
    const enemy = enemyDomainHp(faction, 'air');
    if (own <= 0) return enemy <= 0;
    return own >= enemy * 0.7;
  }

  /* ============================ 情报 ============================ */
  /* 从己方全部省份出发的跳数（陆地邻接 + 海路） */
  function distFromOwn(faction, targetId) {
    const seen = {};
    const queue = [];
    S.provinces.forEach(p => {
      if (p.owner === faction) { seen[p.id] = 0; queue.push(p.id); }
    });
    while (queue.length) {
      const cur = queue.shift();
      const d = seen[cur];
      if (d >= 6) continue;
      const p = S.byId[cur];
      (p.neighbors || []).concat(p.seaLinks || []).forEach(n => {
        if (seen[n] == null) { seen[n] = d + 1; queue.push(n); }
      });
    }
    return seen[targetId] == null ? 99 : seen[targetId];
  }

  /* 0=无情报，1=基础（归属/地形/大致防御与驻防），2=完整 */
  function intelLevelFor(faction, id) {
    const p = S.byId[id];
    if (!p) return 0;
    if (p.owner === faction) return 2;
    const d = distFromOwn(faction, id);
    if (d <= 1) return 2;                       // 前线：直接接触，情报完整
    const extra = getMods(faction).intelRange || 0;
    if (extra > 0 && d <= 1 + extra) return 1;  // 侦察者：扩展纵深基础情报
    if (p.isCapital) return 1;                  // 首都：基础情报
    if ((p.area || 0) >= 1200) return 1;        // 大城市：基础情报
    return 0;
  }

  function isSeaLink(a, b) {
    const p = S.byId[a];
    return !!(p && p.seaLinks && p.seaLinks.indexOf(b) >= 0);
  }

  /* 地形 + 交通 + 兵种对行军速度的影响 */
  function unitSpeedOn(f, p) {
    const infra = outputOf(p).infra || 0;
    let sp = (TERRAIN_SPEED[p.terrain] || 1) * (1 + 0.22 * infra);
    if (p.terrain === 'hill') sp *= 0.76 + 0.34 * compShare(f, 'infantry');
    if (hasTrait(f, 'amphib')) sp *= 1.15;
    return clamp(sp, 0.35, 2.2);
  }

  /* ============================ 航程 / 目标 ============================ */
  function bfsDistance(startId, maxDepth) {
    const seen = {};
    seen[startId] = 0;
    const queue = [startId];
    while (queue.length) {
      const cur = queue.shift();
      const d = seen[cur];
      if (maxDepth != null && d >= maxDepth) continue;
      S.byId[cur].neighbors.forEach(n => {
        if (seen[n] == null) { seen[n] = d + 1; queue.push(n); }
      });
    }
    return seen;
  }

  function distance(a, b) {
    if (a === b) return 0;
    const seen = bfsDistance(a);
    return seen[b] == null ? 999 : seen[b];
  }

  /* 陆军只能打前线；跨海登陆限短程海峡；空降限两跳内突袭 */
  const SEA_LANDING_MAX = 180;

  function rangeOf(f) {
    const mods = getMods(f.faction);
    if (f.domain === 'land') {
      // 陆军可以打任意「与己方领土接壤」的前线省，部队从驻地行军过去
      const out = [];
      const push = (id) => { if (S.byId[id] && out.indexOf(id) < 0) out.push(id); };
      const seaOk = hasSeaControl(f.faction);
      S.provinces.forEach(p => {
        if (p.owner !== f.faction) return;
        (p.neighbors || []).forEach(push);
        // 跨海登陆：需要制海权，且只限短程海峡
        if (seaOk && p.coastal) {
          (p.seaLinks || []).forEach(id => {
            const q = S.byId[id];
            if (!q) return;
            const dx = p.cx - q.cx, dy = p.cy - q.cy;
            if (Math.sqrt(dx * dx + dy * dy) > SEA_LANDING_MAX) return;
            push(id);
          });
        }
      });
      // 空投：从编制当前位置出发，限两跳内突入敌后
      if (hasTrait(f, 'airdrop') && hasAirControl(f.faction)) {
        const seen = bfsDistance(f.provinceId, 2 + mods.rangeAir);
        Object.keys(seen).forEach(push);
      }
      return out.filter(id => id !== f.provinceId);
    }
    if (f.domain === 'air') {
      const seen = bfsDistance(f.provinceId, 3 + mods.rangeAir);
      delete seen[f.provinceId];
      return Object.keys(seen);
    }
    const seen = bfsDistance(f.provinceId, 3 + mods.rangeSea);
    delete seen[f.provinceId];
    return Object.keys(seen).filter(id => S.byId[id].coastal);
  }

  function isTruce(faction) {
    return faction !== 'player' && (S.playerTruce[faction] || 0) > S.day;
  }

  /* 是否已进入交战状态（中立与腐化蜂群不受宣战限制） */
  function atWarWith(faction) {
    if (faction === 'player' || faction === 'neutral' || faction === 'crisis') return true;
    return !!S.war[faction];
  }

  function declareWar(faction) {
    if (S.diplo[faction] && S.diplo[faction].pact) {
      return err('与 ' + FACTIONS[faction].name + ' 处于同盟，需先解除盟约');
    }
    if (!S.war[faction]) {
      S.war[faction] = true;
      if (S.diplo[faction]) { S.diplo[faction].rel = -100; S.diplo[faction].pact = false; }
      pushLog(FACTIONS.player.name + ' 向 ' + FACTIONS[faction].name + ' 宣战！', 'diplo', true, true);
      /* 联合参战：战争联盟状态下盟友自动对同一敌人开战并派兵协助 */
      ['red', 'purple'].forEach(ally => {
        if (ally !== faction && S.diplo[ally] && S.diplo[ally].pact) {
          S.diplo[ally].rel = Math.min(90, S.diplo[ally].rel + 8);
          pushLog('【战争联盟】' + FACTIONS[ally].name + ' 履行盟约，共同对 ' + FACTIONS[faction].name + ' 作战！', 'diplo', true, true);
        }
      });
    }
    return { ok: true, msg: '已向 ' + FACTIONS[faction].name + ' 宣战' };
  }

  /* ============================ 六级外交 ============================
     战争联盟 > 结盟 > 友好合作 > 伙伴 > 中立 > 敌对（交战另计） */
  function commonEnemy(faction) {
    const other = faction === 'red' ? 'purple' : 'red';
    if (S.war[other]) return true;
    return S.nation !== 'swarm' && S.crisis.spawned && S.provinces.some(p => p.owner === 'crisis');
  }
  function diploStateOf(faction) {
    const d = S.diplo[faction];
    if (!d) return { key: 'none', name: '—', color: '#8fa3b8' };
    if (S.war[faction]) {
      return d.pact && commonEnemy(faction)
        ? { key: 'warAlly', name: '战争联盟', color: '#ffb35c' }
        : { key: 'war', name: '交战', color: '#ff6b5e' };
    }
    if (d.pact) {
      return commonEnemy(faction)
        ? { key: 'warAlly', name: '战争联盟', color: '#ffb35c' }
        : { key: 'pact', name: '结盟', color: '#5cd6a0' };
    }
    if (d.rel >= 50) return { key: 'friendly', name: '友好合作', color: '#7dff9d' };
    if (d.rel >= 15) return { key: 'partner', name: '伙伴', color: '#bfe9ff' };
    if (d.rel > -30) return { key: 'neutral', name: '中立', color: '#9fb3c8' };
    return { key: 'hostile', name: '敌对', color: '#ff9a90' };
  }
  function diploTick() {
    if (S.nation === 'swarm') return; /* 虫族无外交 */
    ['red', 'purple'].forEach(f => {
      const d = S.diplo[f];
      if (!d || !factionAlive(f)) return;
      if (S.war[f]) return;
      if (d.pact && commonEnemy(f)) {
        d.rel = Math.min(95, d.rel + 1);
        gain({ metal: 40 });
        pushLog('【战争联盟】' + FACTIONS[f].name + ' 联合军费到账（40金）。', 'diplo');
      } else if (d.pact) {
        d.rel = Math.min(95, d.rel + 0.5);
        gain({ metal: 25 });
      } else {
        /* 未缔约：好感缓慢回归中立；共同对敌时靠拢 */
        if (commonEnemy(f)) d.rel += 0.8;
        else if (d.rel > 0) d.rel -= 0.25;
        else if (d.rel < 0) d.rel += 0.25;
        d.rel = clamp(d.rel, -100, 95);
      }
    });
  }
  /* 好感度：扩军、夺省、军事建设都会激怒他国；跌破阈值即强制宣战 */
  function provoke(amount, reason) {
    if (!S.started || S.over || !S.diplo) return;
    if (S.nation === 'swarm') return; /* 虫族无外交 */
    ['red', 'purple'].forEach(f => {
      const d = S.diplo[f];
      if (!d || !factionAlive(f)) return;
      if (S.war[f]) return;
      const before = d.rel;
      d.rel = clamp(d.rel - amount * (d.pact ? 0.5 : 1), -100, 95);
      if (d.pact && d.rel <= -40) {
        d.pact = false;
        pushLog('【同盟破裂】' + FACTIONS[f].name + ' 无法忍受你的扩张，宣布退出盟约！', 'diplo', true, true);
        return;
      }
      if (before > -60 && d.rel <= -60) {
        S.war[f] = true;
        d.rel = -100;
        pushLog('【忍无可忍】' + FACTIONS[f].name + ' 已对你的「' + reason + '」忍无可忍，正式宣战！', 'diplo', true, true);
      }
    });
  }

  function diplomacyPanelHint() {
    return -60;
  }

  function diploGift(faction) {
    const nd = noDiplo();
    if (nd) return nd;
    if (S.over) return err('战役已结束');
    const d = S.diplo[faction];
    if (!d || !factionAlive(faction)) return err('该势力不参与外交');
    if (S.war[faction]) return err('交战状态下对方拒收礼金');
    const gift = { metal: 150 };
    if (!canAfford(gift)) return err('资源不足');
    pay(gift);
    d.rel = Math.min(95, d.rel + 6);
    pushLog('外交赠礼：向 ' + FACTIONS[faction].name + ' 赠送 150 金，关系改善。', 'diplo');
    return ok('关系 +6');
  }
  function diploPact(faction) {
    const nd = noDiplo();
    if (nd) return nd;
    if (S.over) return err('战役已结束');
    const d = S.diplo[faction];
    if (!d || !factionAlive(faction)) return err('该势力不参与外交');
    if (d.pact) return err('已是同盟');
    if (S.war[faction]) return err('交战状态下无法结盟');
    if (d.rel < 50) return err('关系不足：需达到「友好合作」以上');
    const cost = { metal: 300 };
    if (!canAfford(cost)) return err('缔约需要 300 金');
    pay(cost);
    d.pact = true;
    d.rel = Math.max(d.rel, 60);
    pushLog('【同盟条约】与 ' + FACTIONS[faction].name + ' 缔结盟约：互不侵犯、贸易互惠；共同对敌时升级为战争联盟。', 'diplo', true, true);
    return ok('已缔结盟约');
  }
  function diploBreakPact(faction) {
    if (S.over) return err('战役已结束');
    const d = S.diplo[faction];
    if (!d || !d.pact) return err('并未结盟');
    d.pact = false;
    d.rel = -60;
    const other = faction === 'red' ? 'purple' : 'red';
    if (S.diplo[other]) S.diplo[other].rel = Math.max(-100, S.diplo[other].rel - 20);
    pushLog('【背盟】单方面撕毁与 ' + FACTIONS[faction].name + ' 的盟约！大陆哗然，各国信任骤降。', 'diplo', true, true);
    return ok('盟约已撕毁');
  }

  /* 空军不能单独发动入侵：目标必须已有地面/海上部队能推进到位 */
  function groundReachable(faction, targetId) {
    return S.formations.some(g => {
      if (g.faction !== faction || g.hp <= 0 || g.domain === 'air') return false;
      const gp = S.byId[g.provinceId];
      if (!gp || gp.owner !== faction) return false;
      return rangeOf(g).indexOf(targetId) >= 0;
    });
  }

  function canTargetProvince(f, targetId) {
    const t = S.byId[targetId];
    if (!t) return false;
    if (t.owner === f.faction) return false;
    if (isTruce(t.owner)) return false;
    if (!atWarWith(t.owner)) return false;
    if (rangeOf(f).indexOf(targetId) < 0) return false;
    if (f.domain === 'air' && !groundReachable(f.faction, targetId)) return false;
    return true;
  }

  function legalTargetsForPlayer() {
    const set = {};
    S.formations.forEach(f => {
      if (f.faction !== 'player' || f.status !== 'idle' || f.domain === 'air') return;
      const p = S.byId[f.provinceId];
      if (!p || p.owner !== 'player') return;
      rangeOf(f).forEach(id => {
        const t = S.byId[id];
        if (!t || t.owner === 'player' || isTruce(t.owner) || !atWarWith(t.owner)) return;
        set[id] = true;
      });
    });
    return Object.keys(set);
  }

  function eligibleFormations(targetId) {
    return S.formations.filter(f => {
      if (f.faction !== 'player' || f.status !== 'idle') return false;
      const p = S.byId[f.provinceId];
      if (!p || p.owner !== 'player') return false;
      return canTargetProvince(f, targetId);
    });
  }

  /* ============================ 作战计划 ============================ */
  /* 进攻行军耗时：受目标地形、交通与兵种影响 */
  function attackTravelDays(f, targetId) {
    const mods = getMods(f.faction);
    if (f.domain === 'sea') {
      const seen = bfsDistance(f.provinceId, 3 + mods.rangeSea);
      return Math.max(1, Math.ceil((seen[targetId] == null ? 3 : seen[targetId]) / 1.5));
    }
    if (f.domain === 'air') {
      const seen = bfsDistance(f.provinceId, 3 + mods.rangeAir);
      return Math.max(1, Math.ceil((seen[targetId] == null ? 3 : seen[targetId]) / 2));
    }
    const p = S.byId[f.provinceId];
    const t = S.byId[targetId];
    if (p.neighbors.indexOf(targetId) >= 0) {
      return Math.max(1, Math.ceil(0.95 / unitSpeedOn(f, t)));
    }
    if (isSeaLink(p.id, targetId)) {
      return Math.max(2, Math.ceil(SEA_CROSS_COST / (hasTrait(f, 'amphib') ? 1.2 : 1)));
    }
    return Math.max(1, Math.min(6, Math.ceil(Math.min(12, distance(p.id, targetId)) / 2)));
  }

  function createPlan(targetId, formationIds, opts) {
    opts = opts || {};
    if (S.over) return err('战役已结束');
    const target = S.byId[targetId];
    if (!target) return err('目标无效');
    if (target.owner === 'player') return err('不能进攻自己的省份');
    if (isTruce(target.owner)) return err('与该势力处于停战期，无法进攻');
    const forms = formationIds.map(id => S.formById[id]).filter(f => f && f.faction === 'player' && f.status === 'idle');
    if (!forms.length) return err('没有可用编制');
    const bad = forms.find(f => !canTargetProvince(f, targetId));
    if (bad) return err(bad.name + ' 无法抵达该省份（超出航程或地形限制）');
    if (opts.objective === 'decap') {
      const canRaid = forms.some(f => hasTrait(f, 'raid') || (f.domain === 'air' && hasTrait(f, 'siege')));
      if (!canRaid) return err('缺少斩首能力：需要实验蜘蛛，或携带攻坚弹的空军');
    }

    let days = 1;
    const origins = {};
    forms.forEach(f => {
      const t = attackTravelDays(f, targetId);
      days = Math.max(days, t);
      origins[f.id] = f.provinceId;
    });

    const plan = {
      id: S.nextId++,
      faction: 'player',
      targetId: targetId,
      formationIds: forms.map(f => f.id),
      origins: origins,
      daysLeft: days,
      totalDays: days,
      status: 'march',
      priority: opts.priority || 'normal',
      mainFormationId: opts.mainFormationId || null,
      restAllowed: !!opts.restAllowed,
      objective: opts.objective === 'decap' ? 'decap' : 'capture',
      targetBuilding: opts.targetBuilding != null ? opts.targetBuilding : null,
      battleId: null
    };
    forms.forEach(f => { f.status = 'moving'; f.planId = plan.id; });
    S.plans.push(plan);
    S.stats.plans++;
    const names = forms.map(f => f.name).join('、');
    pushLog('作战计划：' + names + ' 向 ' + target.name + ' 推进，预计 ' + days + ' 个月抵达。', 'war', true);
    return ok('计划已下达');
  }

  function cancelPlan(planId) {
    const plan = S.plans.find(p => p.id === planId);
    if (!plan) return err('计划不存在');
    if (plan.status !== 'march') return err('战斗已开始，无法取消');
    plan.formationIds.forEach(id => {
      const f = S.formById[id];
      if (f) { f.status = 'idle'; f.planId = null; }
    });
    S.plans.splice(S.plans.indexOf(plan), 1);
    pushLog('作战计划已取消。', 'war');
    return ok('计划已取消');
  }

  /* ---- 部队调动：在己方省份之间转场，不触发战斗 ---- */
  function moveDays(f, targetId) {
    if (targetId === f.provinceId) return null;
    const target = S.byId[targetId];
    if (!target || target.owner !== f.faction) return null;
    if (f.domain === 'land') {
      const dist = {};
      dist[f.provinceId] = 0;
      const open = [f.provinceId];
      while (open.length) {
        open.sort((a, b) => dist[a] - dist[b]);
        const cur = open.shift();
        const cp = S.byId[cur];
        const steps = [];
        cp.neighbors.forEach(nid => steps.push([nid, false]));
        if (hasSeaControl(f.faction)) (cp.seaLinks || []).forEach(nid => steps.push([nid, true]));
        steps.forEach(pair => {
          const nid = pair[0], cross = pair[1];
          const np = S.byId[nid];
          if (!np || np.owner !== f.faction) return;
          const cost = cross ? SEA_CROSS_COST : 0.95 / unitSpeedOn(f, np);
          const nd = dist[cur] + cost;
          if (dist[nid] == null || nd < dist[nid]) { dist[nid] = nd; open.push(nid); }
        });
      }
      return dist[targetId] == null ? null : Math.max(1, Math.ceil(dist[targetId]));
    }
    const mods = getMods(f.faction);
    if (f.domain === 'air') {
      const seen = bfsDistance(f.provinceId, 3 + mods.rangeAir);
      if (seen[targetId] == null) return null;
      return Math.max(1, Math.ceil(seen[targetId] / 2));
    }
    const seen = bfsDistance(f.provinceId, 3 + mods.rangeSea);
    if (seen[targetId] == null || !target.coastal) return null;
    return Math.max(1, Math.ceil(seen[targetId] / 1.5));
  }

  function legalMoveTargets(fid) {
    const f = S.formById[fid];
    if (!f || f.faction !== 'player' || f.status !== 'idle') return [];
    const out = [];
    S.provinces.forEach(p => {
      if (p.owner !== 'player' || p.id === f.provinceId) return;
      const d = moveDays(f, p.id);
      if (d != null) out.push({ id: p.id, name: p.name, days: d });
    });
    out.sort((a, b) => a.days - b.days);
    return out;
  }

  function moveFormation(fid, targetId) {
    if (S.over) return err('战役已结束');
    const f = S.formById[fid];
    if (!f || f.faction !== 'player') return err('无效编制');
    if (f.status !== 'idle') return err('编制正在行动，无法调动');
    const d = moveDays(f, targetId);
    if (d == null) return err(f.domain === 'sea' ? '海上调动需目标为沿海己方省份且在航程内' : '无法抵达该省份（需经由己方省份 / 在航程内）');
    f.status = 'moving';
    f.transfer = { to: targetId, from: f.provinceId, daysLeft: d, total: d };
    pushLog(f.name + ' 开始调动：' + S.byId[f.provinceId].name + ' → ' + S.byId[targetId].name + '（' + d + ' 天）。', 'war');
    return ok('调动已下达');
  }

  function cancelMove(fid) {
    const f = S.formById[fid];
    if (!f || !f.transfer) return err('该编制没有调动任务');
    if (f.status === 'fighting') return err('交战中无法取消');
    f.transfer = null;
    f.status = 'idle';
    return ok('调动已取消');
  }

  function progressTransfers() {
    S.formations.forEach(f => {
      if (!f.transfer) return;
      f.transfer.daysLeft -= 1;
      if (f.transfer.daysLeft > 0) return;
      const to = f.transfer.to;
      const dest = S.byId[to];
      const safe = dest && dest.owner === f.faction ? to : nearestOwned(f.faction, to);
      const prevId = f.provinceId;
      f.provinceId = safe || prevId;
      f.transfer = null;
      f.status = 'idle';
      if (f.faction === 'player') {
        pushLog(f.name + ' 抵达 ' + S.byId[f.provinceId].name + '。', 'eco', true);
      }
    });
  }

  function progressPlans() {
    for (let i = 0; i < S.plans.length; i++) {
      const plan = S.plans[i];
      if (plan.status !== 'march') continue;
      plan.daysLeft -= 1;
      if (plan.daysLeft > 0) continue;
      const target = S.byId[plan.targetId];
      if (!target) continue;
      if (target.owner === plan.faction) {
        plan.formationIds.forEach(id => {
          const f = S.formById[id];
          if (f) { f.status = 'idle'; f.planId = null; }
        });
        plan.status = 'done';
        continue;
      }
      startBattle(plan);
    }
  }

  function startBattle(plan) {
    plan.status = 'battle';
    let b = S.battles.find(x => x.provinceId === plan.targetId && x.attacker === plan.faction);
    if (!b) {
      b = {
        id: S.nextId++,
        provinceId: plan.targetId,
        attacker: plan.faction,
        formationIds: [],
        planIds: [],
        mainFormationId: plan.mainFormationId,
        origins: {},
        startHp: 0,
        days: 0,
        stall: 0,
        warning: '',
        objective: plan.objective || 'capture',
        targetBuilding: plan.targetBuilding != null ? plan.targetBuilding : null,
        reinforce: 0,
        atkReinforce: 0,
        seenDef: {},
        seenAtk: {}
      };
      S.battles.push(b);
      S.stats.battles++;
      const t = S.byId[plan.targetId];
      // 初始守军不算增援
      S.formations.forEach(f => {
        if (f.provinceId === plan.targetId && f.faction === t.owner && f.hp > 0) b.seenDef[f.id] = true;
      });
      const ownerName = FACTIONS[t.owner].short;
      if (t.owner === 'player' && plan.faction !== 'player') {
        pushLog('敌军来袭：' + FACTIONS[plan.faction].name + ' 正在进攻你的 ' + t.name + '。', 'bad', true, true);
      } else {
        pushLog('战斗爆发：' + FACTIONS[plan.faction].name + ' 进攻 ' + t.name + '（' + ownerName + '）。', 'war', true);
      }
    }
    plan.formationIds.forEach(id => {
      const f = S.formById[id];
      if (!f) return;
      if (b.formationIds.indexOf(id) < 0) {
        b.formationIds.push(id);
        b.startHp += f.hp;
        b.origins[id] = plan.origins[id];
      }
      f.status = 'fighting';
      f.planId = plan.id;
      f.battleId = b.id;
    });
    b.planIds.push(plan.id);
    plan.battleId = b.id;
  }

  /* ============================ 战斗结算 ============================ */
  function sideStats(forms, factionId, prov, includeGarrison, mainId, extra) {
    const mods = getMods(factionId);
    const pools = { light: 0, heavy: 0, air: 0, ship: 0 };
    const atk = { light: 0, heavy: 0, air: 0, ship: 0 };
    const units = [];
    let hp = 0;
    const allMul = 1 + (mods.allAtk || 0) + (factionId === 'player' ? (mods.intel || 0) : 0);
    forms.forEach(f => {
      if (f.hp <= 0) return;
      const ratio = f.hp / f.maxHp;
      let mult = allMul;
      if (f.domain === 'land') mult += mods.landAtk;
      else if (f.domain === 'air') mult += mods.airAtk;
      else mult += mods.seaAtk;
      if (f.id === mainId) mult *= 1.18;
      hp += f.hp;
      for (const uid in f.comp) {
        const u = UNITS[uid];
        if (!u) continue;
        const n = f.comp[uid];
        pools[u.armor] += f.hp * ((u.hp * n) / f.maxHp);
        let uMult = mult;
        if (extra && extra.siege && (u.tags || []).indexOf('siege') >= 0) uMult *= extra.siege;
        units.push({ atk: u.atk, ratio: ratio, mult: uMult, wp: u.wp || 'cannon' });
        CLASSES.forEach(c => { atk[c] += u.atk[c] * n * ratio * uMult; });
      }
    });
    if (includeGarrison && prov && prov.garrisonHp > 0) {
      const gmax = garrisonMax(prov);
      const gr = prov.garrisonHp / gmax;
      pools.light += prov.garrisonHp;
      hp += prov.garrisonHp;
      const ga = garrisonAtk(prov);
      units.push({ atk: ga, ratio: gr, mult: 1, wp: 'bullet' });
      CLASSES.forEach(c => { atk[c] += (ga[c] || 0) * gr; });
    }
    return { pools: pools, atk: atk, hp: hp, units: units };
  }

  /* 一件武器打在「目标装甲构成」上的综合系数 */
  function weaponMul(wp, defenderStats) {
    const w = RW.WEAPON[wp] || RW.WEAPON.cannon;
    let m = 0;
    CLASSES.forEach(c => {
      m += (defenderStats.pools[c] / Math.max(1, defenderStats.hp)) * (w.vs[c] || 0);
    });
    return m;
  }

  function damageTo(attackerStats, defenderStats, defense) {
    if (defenderStats.hp <= 0) return 0;
    let dmg = 0;
    attackerStats.units.forEach(un => {
      const m = weaponMul(un.wp, defenderStats);
      if (m <= 0) return;
      CLASSES.forEach(c => { dmg += un.atk[c] * un.ratio * un.mult * m; });
    });
    return dmg * ROUND_SCALE / (1 + defense / 140);
  }

  /* 攻坚火力：火炮/重炮/轰炸机等，用于压制增援 */
  function siegePower(f) {
    if (!f || f.hp <= 0) return 0;
    const r = f.hp / f.maxHp;
    let p = 0;
    for (const uid in f.comp) {
      const u = UNITS[uid];
      if (!u || (u.tags || []).indexOf('siege') < 0) continue;
      p += (u.atk.light + u.atk.heavy) * f.comp[uid] * r;
    }
    return p;
  }

  /* 斩首火力：实验蜘蛛与精确轰炸 */
  function raidPower(forms) {
    let p = 0;
    forms.forEach(f => {
      if (!f || f.hp <= 0) return;
      const r = f.hp / f.maxHp;
      for (const uid in f.comp) {
        const u = UNITS[uid];
        if (!u) continue;
        const tags = u.tags || [];
        const raid = tags.indexOf('raid') >= 0;
        const siege = tags.indexOf('siege') >= 0;
        if (!raid && !siege) continue;
        p += (u.atk.light + u.atk.heavy) * f.comp[uid] * r * (raid ? 1.5 : 0.8);
      }
    });
    return p;
  }

  function resolveDecap(b, prov, atkForms) {
    b.days++;
    const idx = b.targetBuilding;
    const bld = idx != null ? prov.buildings[idx] : null;
    if (!bld) {
      pushLog('斩首取消：' + prov.name + ' 的目标建筑已不存在。', 'war');
      endBattle(b, 'fail', '目标已不存在');
      return;
    }
    const bdef = BUILDINGS[bld.type] || { name: '建筑' };
    const defPower = outputOf(prov).defense + prov.garrisonHp / 10;
    const power = raidPower(atkForms);

    // 守备反击（规模较小）
    const atkStats = sideStats(atkForms, b.attacker, prov, false, b.mainFormationId);
    const ga = garrisonAtk(prov);
    let raw = 0;
    CLASSES.forEach(c => { raw += (ga[c] || 0) * (atkStats.pools[c] / Math.max(1, atkStats.hp)); });
    applyDamage(atkForms, { garrisonHp: 0 }, raw * ROUND_SCALE * 0.55);

    if (power > defPower * 1.15) {
      prov.buildings.splice(idx, 1);
      prov.garrisonHp = Math.max(0, prov.garrisonHp * 0.75);
      prov.garrisonHp = Math.min(prov.garrisonHp, garrisonMax(prov));
      pushLog('斩首成功：' + prov.name + ' 的「' + bdef.name + '」被突击队摧毁。', 'war', true, true);
      endBattle(b, 'done', null, true);
    } else if (b.days >= 3) {
      pushLog('斩首失败：' + prov.name + ' 的「' + bdef.name + '」防御过强，突击队撤回。', 'bad', true);
      endBattle(b, 'fail', '斩首未达成');
    } else if (!b.warning) {
      b.warning = '突击中';
      pushLog('斩首行动：突击队已渗透 ' + prov.name + '，正在接近「' + bdef.name + '」。', 'war');
    }
  }

  function totalHp(forms) {
    let hp = 0;
    forms.forEach(f => { hp += Math.max(0, f.hp); });
    return hp;
  }

  function hurtFormation(f, dmg) {
    f.hp -= dmg;
    if (f.hp <= 0.5) {
      f.hp = 0;
      destroyFormation(f);
    }
  }

  function applyDamage(forms, prov, dmg) {
    let total = Math.max(0, prov.garrisonHp);
    forms.forEach(f => { total += Math.max(0, f.hp); });
    if (total <= 0 || dmg <= 0) return;
    const ratio = Math.min(0.92, dmg / total);
    forms.slice().forEach(f => {
      if (f.hp <= 0) return;
      const guard = 1 - 0.35 * compShare(f, 'stealth');
      hurtFormation(f, f.hp * ratio * guard);
    });
    if (prov.garrisonHp > 0) {
      prov.garrisonHp = Math.max(0, prov.garrisonHp * (1 - ratio));
      if (prov.garrisonHp < 1) prov.garrisonHp = 0;
    }
  }

  function hasCaptureCapability(forms, prov) {
    return forms.some(f => f.hp > 0 && (f.domain === 'land' || (f.domain === 'sea' && prov.coastal)));
  }

  function resolveBattles() {
    const list = S.battles.slice();
    list.forEach(b => {
      if (S.battles.indexOf(b) < 0) return;
      const prov = S.byId[b.provinceId];
      if (!prov) { endBattle(b, 'fail'); return; }

      const atkForms = b.formationIds.map(id => S.formById[id]).filter(f => f && f.hp > 0);
      if (!atkForms.length) { endBattle(b, 'fail'); return; }
      if (prov.owner === b.attacker) { endBattle(b, 'done'); return; }

      const defForms = S.formations.filter(f => f.provinceId === prov.id && f.faction === prov.owner && f.hp > 0);
      defForms.forEach(f => {
        if (f.status !== 'fighting') { f.status = 'fighting'; f.battleId = b.id; }
      });

      if (b.objective === 'decap') { resolveDecap(b, prov, atkForms); return; }

      // 增援识别：本场战斗中新加入的守军
      const newDefs = defForms.filter(f => !b.seenDef[f.id]);
      newDefs.forEach(f => { b.seenDef[f.id] = true; });
      if (newDefs.length) {
        b.reinforce += newDefs.length;
        const art = atkForms.reduce((a, f) => a + siegePower(f), 0);
        if (art > 0) {
          applyDamage(newDefs, { garrisonHp: 0 }, art * 0.9);
          pushLog('炮火拦阻：' + prov.name + ' 的 ' + newDefs.length + ' 支增援在进入阵地前被覆盖。', 'war');
        }
      }
      // 火炮对增援的压制：每当有敌人补进战场，攻坚单位的输出显著放大
      const siegeExtra = { siege: 1 + Math.min(1.2, 0.30 * b.reinforce) };

      b.days++;
      let dealt = 0;
      for (let round = 0; round < ROUNDS_PER_DAY; round++) {
        const atkStats = sideStats(atkForms, b.attacker, prov, false, b.mainFormationId, siegeExtra);
        const defStats = sideStats(defForms, prov.owner, prov, true, null);
        const defOut = outputOf(prov).defense;

        const dmgDef = damageTo(atkStats, defStats, defOut);
        // 防御方反击：同样受武器克制影响（机枪打重甲几乎无反伤）
        let dmgAtk = 0;
        if (defStats.hp > 0) {
          dmgAtk = damageTo(defStats, atkStats, 0) * (1 + defOut / 240);
        }
        dealt += dmgDef;
        applyDamage(defForms, prov, dmgDef);
        applyDamage(atkForms, { garrisonHp: 0 }, dmgAtk);
      }

      const defHpLeft = prov.garrisonHp + totalHp(defForms);
      const atkHpLeft = totalHp(atkForms);

      // 僵局检测
      if (dealt < 2) b.stall++; else b.stall = 0;

      if (prov.garrisonHp <= 0 && defForms.filter(f => f.hp > 0).length === 0) {
        if (hasCaptureCapability(atkForms, prov)) {
          captureProvince(b, prov, atkForms);
        } else {
          if (!b.warning) {
            b.warning = '需要地面部队';
            pushLog('空中打击已摧毁守备，但 ' + prov.name + ' 需要地面部队才能占领。', 'war');
          }
          if (b.stall >= 3) endBattle(b, 'fail', '缺乏占领能力');
        }
        return;
      }

      if (!atkForms.some(f => f.hp > 0) || atkHpLeft < b.startHp * 0.30 || b.stall >= 4) {
        endBattle(b, 'fail');
        return;
      }

      // 守军反击耗尽
      if (defHpLeft <= 0 && !hasCaptureCapability(atkForms, prov)) {
        endBattle(b, 'fail', '缺乏占领能力');
      }
    });
  }

  function captureProvince(b, prov, atkForms) {
    const previous = prov.owner;
    const defHpBefore = prov.garrisonHp;
    prov.owner = b.attacker;
    prov.defPlan = false;
    prov.buildings = prov.buildings.filter(x => x.daysLeft === 0);
    // 玩家丢失省份：防御工事撤退前自毁，其余建筑各有一半概率在混战中被破坏
    if (previous === 'player' && b.attacker !== 'player') {
      const razed = [], wrecked = [];
      prov.buildings = prov.buildings.filter(x => {
        const def = BUILDINGS[x.type];
        if (!def) return true;
        if (def.eff && def.eff.defense) {
          razed.push(def.name);
          return false;
        }
        if (Math.random() < 0.5) {
          wrecked.push(def.name);
          return false;
        }
        return true;
      });
      const parts = [];
      if (razed.length) parts.push('自毁了 ' + razed.join('、'));
      if (wrecked.length) parts.push(wrecked.join('、') + ' 在混战中被破坏');
      if (parts.length) pushLog('撤退前' + parts.join('，') + '（' + prov.name + '），没有完整留给敌军。', 'bad');
    }
    prov.garrisonHp = Math.round(garrisonMax(prov) * 0.25);
    atkForms.forEach(f => {
      f.provinceId = prov.id;
      f.status = 'idle';
      f.planId = null;
      f.battleId = null;
    });

    // 结束本省所有战斗
    S.battles.slice().forEach(x => {
      if (x.provinceId === prov.id) endBattle(x, 'done', null, true);
    });

    if (b.attacker === 'player') {
      S.stats.captures++;
      provoke(6, '领土扩张');
      const taken = prov.buildings.map(x => BUILDINGS[x.type]).filter(Boolean).map(d => d.name);
      pushLog('占领：' + prov.name + ' 已并入' + FACTIONS.player.name + '。' + (taken.length ? '接收了 ' + taken.join('、') + '。' : ''), 'war', true);
    } else if (previous === 'player') {
      S.stats.lostProvinces++;
      // 首都陷落有单独的「警告」大事件，避免同一战况连弹两次
      pushLog('失守：' + prov.name + ' 被 ' + FACTIONS[prov.owner].name + ' 占领。', 'bad', true, !prov.isCapital);
    } else {
      pushLog('易手：' + FACTIONS[b.attacker].name + ' 占领 ' + prov.name + '。', 'war');
    }

    const atkLoss = Math.max(0, b.startHp - totalHp(atkForms));
    addReport({
      day: S.day,
      province: prov.name,
      attacker: b.attacker,
      defender: previous,
      result: 'win',
      atkLoss: Math.round(atkLoss),
      defLoss: Math.round(defHpBefore + 800)
    });

    if (prov.isCapital && prov.owner !== 'player') {
      pushLog('警告：' + prov.name + ' 陷落。', 'bad', true, true);
    }

    checkFactionElim(previous);
    checkFactionElim(b.attacker);
    checkEnd();
  }

  function endBattle(b, result, note, silent) {
    const idx = S.battles.indexOf(b);
    if (idx >= 0) S.battles.splice(idx, 1);
    const prov = S.byId[b.provinceId];
    const survivorHp = b.formationIds.reduce((a, id) => {
      const f = S.formById[id];
      return a + (f ? Math.max(0, f.hp) : 0);
    }, 0);

    b.formationIds.forEach(id => {
      const f = S.formById[id];
      if (!f || f.hp <= 0) return;
      if (f.battleId !== b.id) return;
      f.battleId = null;
      f.planId = null;
      if (result === 'fail') {
        // 撤退至最近己方省份
        const home = nearestOwned(f.faction, b.provinceId) || b.origins[id] || f.provinceId;
        f.provinceId = home;
        f.status = 'idle';
      } else {
        f.status = 'idle';
      }
    });

    // 解除守军战斗状态
    if (prov) {
      S.formations.forEach(f => {
        if (f.provinceId === prov.id && f.battleId === b.id) {
          f.battleId = null;
          f.status = 'idle';
        }
      });
    }

    b.planIds.forEach(pid => {
      const pi = S.plans.findIndex(p => p.id === pid);
      if (pi < 0) return;
      const plan = S.plans[pi];
      if (result === 'fail') {
        plan.status = 'failed';
      } else {
        plan.status = 'done';
      }
      S.plans.splice(pi, 1);
    });

    if (result === 'fail') {
      const nm = prov ? prov.name : '目标';
      pushLog('进攻失败：进攻方在 ' + nm + ' 兵力不足以继续推进，残部撤回。' + (note ? '（' + note + '）' : ''), 'bad', true);
      addReport({
        day: S.day,
        province: nm,
        attacker: b.attacker,
        defender: prov ? prov.owner : 'neutral',
        result: 'fail',
        atkLoss: Math.round(Math.max(0, b.startHp - survivorHp)),
        defLoss: Math.round((prov ? prov.garrisonHp : 0))
      });
    } else if (!silent) {
      // 目标已提前易手
    }
  }

  function nearestOwned(faction, fromId) {
    const seen = bfsDistance(fromId);
    let best = null, bestD = 999;
    S.provinces.forEach(p => {
      if (p.owner !== faction) return;
      const d = seen[p.id] == null ? 999 : seen[p.id];
      if (d < bestD) { bestD = d; best = p.id; }
    });
    return best;
  }

  function addReport(r) {
    S.reports.unshift(r);
    if (S.reports.length > 80) S.reports.pop();
  }

  /* ============================ 经济 ============================ */
  function economy() {
    const inc = { metal: 0, energy: 0, silicon: 0, oil: 0 };
    const up = { metal: 0, energy: 0, silicon: 0, oil: 0 };
    const mods = getMods('player');

    S.provinces.forEach(p => {
      if (p.owner !== 'player') return;
      const out = outputOf(p);
      inc.metal += out.metal;
      inc.energy += out.energy;
      inc.silicon += out.silicon;
      inc.oil += out.oil;
      p.buildings.forEach(b => {
        if (b.daysLeft !== 0) return;
        const def = BUILDINGS[b.type];
        up.metal += 0.5;
        up.energy += 1.0;                       // 每座建筑都要耗电
        up.silicon += 0.15;                     // 电子设备维护
        up.oil += 0.25;                         // 机械与发电机燃油
        const eff = def && def.eff ? def.eff : null;
        const yld = def && def.yld ? def.yld : null;
        if ((eff && (eff.production || eff.research)) || (yld && yld.silicon)) up.silicon += 0.5;
      });
    });

    S.formations.forEach(f => {
      if (f.faction !== 'player') return;
      const ratio = clamp(f.hp / f.maxHp, 0.25, 1);
      up.metal += f.maxHp * 0.0031 * ratio;
      up.energy += f.maxHp * 0.0002 * ratio;    // 部队日常用电
      up.silicon += f.maxHp * 0.0004 * ratio;   // 电子元件消耗
      if (f.domain === 'air') up.oil += f.maxHp * 0.0016 * ratio;
      else if (f.domain === 'sea') up.oil += f.maxHp * 0.0012 * ratio;
      else up.oil += f.maxHp * 0.0003 * ratio;
    });

    // 硅晶 / 油料超过安全库存的部分每月 6% 仓储损耗，避免只涨不落
    up.silicon += Math.max(0, (S.res.silicon || 0) - 200) * 0.06;
    up.oil += Math.max(0, (S.res.oil || 0) - 200) * 0.06;

    const oilMod = 1 + mods.oilUpkeep;
    up.oil *= oilMod;

    // 国策产出加成 + 动员法案产出惩罚
    const law = (RW.LAWS || []).find(l => l.id === S.law);
    const incMul = Math.max(0.4, 1 + (mods.income || 0) + (law ? law.eco : 0));
    RW.RES_ORDER.forEach(k => { inc[k] = inc[k] * incMul; });

    // 人力每月自然补充（占上限 2%/月，保底 150）
    const mpMax = mpCap();
    S.mp = Math.min(mpMax, (S.mp || 0) + Math.max(150, Math.round(mpMax * 0.02)));

    const net = {};
    RW.RES_ORDER.forEach(k => {
      const v = inc[k] - up[k];
      net[k] = round1(v);
      S.res[k] = Math.max(0, (S.res[k] || 0) + v);
    });
    S.lastIncome = inc;
    S.lastUpkeep = up;
    S.lastNet = net;
  }

  /* ============================ 战后 / AI ============================ */
  function factionAlive(faction) {
    if (S.eliminated[faction]) return false;
    return S.provinces.some(p => p.owner === faction);
  }

  function checkFactionElim(faction) {
    if (!faction || faction === 'neutral' || faction === 'player') return;
    if (S.eliminated[faction]) return;
    if (factionAlive(faction)) return;
    S.eliminated[faction] = true;
    S.formations.slice().filter(f => f.faction === faction).forEach(f => destroyFormation(f, true));
    pushLog(FACTIONS[faction].name + ' 已被彻底消灭。', 'war', true, true);
  }

  function ownedCount(faction) {
    return S.provinces.filter(p => p.owner === faction).length;
  }

  function aiBuild(faction) {
    const own = S.provinces.filter(p => p.owner === faction);
    if (!own.length) return;
    own.sort((a, b) => (b.garrisonHp) - (a.garrisonHp));
    const p = own[Math.floor(Math.random() * Math.min(3, own.length))];
    if (p.buildings.length >= p.slots) return;
    const pool = ['fort', 'factory', 'smelter', 'airbase', 'power'];
    const type = pool[Math.floor(Math.random() * pool.length)];
    if (type === 'airbase' && !p.buildings.some(b => b.type === 'airbase') && Math.random() < 0.35) {
      p.buildings.push({ type: type, daysLeft: 0 });
    } else if (type !== 'airbase') {
      p.buildings.push({ type: type, daysLeft: 0 });
    }
  }

  function aiSpawn(faction) {
    const own = S.provinces.filter(p => p.owner === faction);
    if (!own.length) return;
    const cap = Math.max(2, Math.ceil(own.length * 0.72));
    const count = S.formations.filter(f => f.faction === faction && f.hp > 0).length;
    if (count >= cap) return;
    // 前线省份优先
    const front = own.filter(p => p.neighbors.some(n => S.byId[n].owner !== faction));
    const pool = front.length ? front : own;
    const p = pool[Math.floor(Math.random() * pool.length)];
    const comp = faction === 'purple' && S.day > 40 ? RW.TEMPLATES[1].comp : RW.TEMPLATES[0].comp;
    const f = makeFormation(faction, 'land', comp, p.id);
    pushLog('情报：' + FACTIONS[faction].name + ' 在 ' + p.name + ' 组建了新的编制。', 'war');
    void f;
  }

  function aiAttack(faction) {
    if (!S.war[faction]) return;
    const diff = DIFF[S.difficulty];
    const forms = S.formations.filter(f => f.faction === faction && f.status === 'idle' && f.hp > 0);
    if (!forms.length) return;
    let best = null;
    forms.forEach(f => {
      const p = S.byId[f.provinceId];
      if (!p) return;
      p.neighbors.forEach(nid => {
        const t = S.byId[nid];
        if (!t || t.owner === faction) return;
        if (t.owner === 'player' && isTruce(faction)) return;
        if (t.owner !== 'player' && isTruce(t.owner)) return;
        const defForms = S.formations.filter(x => x.provinceId === nid && x.faction === t.owner && x.hp > 0);
        const defHp = t.garrisonHp + totalHp(defForms) * 1.15;
        const attHp = f.hp * 1.25;
        if (attHp > defHp * diff.aiAggro) {
          const score = defHp - attHp;
          if (!best || score < best.score) best = { f: f, target: nid, score: score };
        }
      });
    });
    if (best) createAIPlan(faction, [best.f.id], best.target);
  }

  function createAIPlan(faction, formationIds, targetId) {
    const forms = formationIds.map(id => S.formById[id]).filter(f => f && f.status === 'idle');
    if (!forms.length) return;
    const origins = {};
    forms.forEach(f => { origins[f.id] = f.provinceId; });
    const plan = {
      id: S.nextId++,
      faction: faction,
      targetId: targetId,
      formationIds: forms.map(f => f.id),
      origins: origins,
      daysLeft: 1,
      totalDays: 1,
      status: 'march',
      priority: 'normal',
      mainFormationId: forms[0].id,
      restAllowed: false,
      battleId: null
    };
    forms.forEach(f => { f.status = 'moving'; f.planId = plan.id; });
    S.plans.push(plan);
    const t = S.byId[targetId];
    pushLog('侦察：' + FACTIONS[faction].name + ' 部队正在向 ' + t.name + ' 推进。', 'war', t.owner === 'player');
  }

  function aiTick() {
    const diff = DIFF[S.difficulty];
    if (S.day < DIFF[S.difficulty].aiStartDay) return;
    ['red', 'purple'].forEach((faction, idx) => {
      if (!factionAlive(faction)) return;
      // 宣战：开局保持和平，到点后由 AI 主动开战并弹出大事件；盟友不会背刺，敌对则提前开战
      const d = S.diplo[faction];
      if (!S.war[faction] && (!d || !d.pact) && S.day >= (S.warDay[faction] || diff.aiStartDay + 3) - (d && d.rel <= -30 ? 4 : 0)) {
        S.war[faction] = true;
        if (d) d.rel = -100;
        pushLog(FACTIONS[faction].name + ' 向 ' + FACTIONS.player.name + ' 宣战！边境进入战备状态。', 'diplo', true, true);
      }
      if (S.day % diff.aiSpawn === (idx === 0 ? 1 : 3)) {
        aiBuild(faction);
        aiSpawn(faction);
      }
      if (S.day % diff.aiAttack === (idx === 0 ? 2 : 4)) {
        aiAttack(faction);
      }
    });
  }

  /* ============================ 危机 ============================ */
  function spawnCrisis(force) {
    if (S.crisis.spawned) return;
    const playerCap = S.provinces.find(p => p.isCapital);
    const candidates = S.provinces.filter(p => {
      if (p.owner !== 'neutral') return false;
      if (!playerCap) return true;
      return distance(p.id, playerCap.id) >= 4;
    });
    let picks = candidates.slice();
    if (!picks.length) {
      picks = S.provinces.filter(p => p.owner !== 'player' && p.owner !== 'crisis');
    }
    picks = picks.sort((a, b) => (distance(b.id, playerCap ? playerCap.id : a.id)) - (distance(a.id, playerCap ? playerCap.id : a.id)));
    const chosen = picks.slice(0, 2);

    S.crisis.spawned = true;
    if (!chosen.length) {
      pushLog('异常信号出现，但大陆已无腐化落脚点。', 'crisis');
      return;
    }

    const scale = DIFF[S.difficulty].crisisScale;
    chosen.forEach(p => {
      p.owner = 'crisis';
      const comp = {};
      for (const k in RW.CRISIS_TEMPLATE) {
        comp[k] = Math.max(1, Math.round(RW.CRISIS_TEMPLATE[k] * scale));
      }
      makeFormation('crisis', 'land', comp, p.id);
      p.garrisonHp = garrisonMax(p);
    });

    pushLog('危机爆发：腐化蜂群自 ' + chosen.map(p => p.name).join('、') + ' 涌出，对所有势力宣战。', 'crisis', true, true);
    pushLog('腐化蜂群没有外交，只会扩张。必须将其彻底清除。', 'crisis');
    void force;
  }

  function crisisTick() {
    if (S.nation === 'swarm') return; /* 玩家就是蜂群：没有野生天灾 */
    if (!S.crisis.spawned) {
      if (S.day >= S.crisis.day) spawnCrisis(false);
      else if (S.day === S.crisis.day - 3) {
        pushLog('监测到大陆边缘出现异常能量信号……', 'crisis', true, true);
      }
      return;
    }
    if (!factionAlive('crisis')) return;
    if (S.day % 5 !== 0) return;

    // 扩张：寻找相邻的非蜂群省份
    const forms = S.formations.filter(f => f.faction === 'crisis' && f.status === 'idle' && f.hp > 0);
    if (!forms.length) {
      // 蜂群也会从自有省份补充
      const own = S.provinces.filter(p => p.owner === 'crisis');
      if (own.length) {
        const p = own[Math.floor(Math.random() * own.length)];
        makeFormation('crisis', 'land', RW.CRISIS_TEMPLATE, p.id);
      }
      return;
    }
    forms.sort((a, b) => b.hp - a.hp);
    const f = forms[0];
    const p = S.byId[f.provinceId];
    const targets = p.neighbors.map(id => S.byId[id]).filter(t => t && t.owner !== 'crisis');
    if (!targets.length) return;
    targets.sort((a, b) => a.garrisonHp - b.garrisonHp);
    const t = targets[0];
    const defHp = t.garrisonHp + totalHp(S.formations.filter(x => x.provinceId === t.id && x.hp > 0));
    if (f.hp * 1.15 > defHp * 0.95) {
      createAIPlan('crisis', [f.id], t.id);
    }
  }

  /* ============================ 外交 ============================
     腐化蜂群没有外交：不能贸易、赠礼、缔约、停战，只有战争 */
  function noDiplo() {
    return S.nation === 'swarm' ? err('腐化蜂群没有外交，只有虫潮与战争') : null;
  }
  function trade(faction, tradeId) {
    const nd = noDiplo();
    if (nd) return nd;
    if (S.over) return err('战役已结束');
    if (!factionAlive(faction)) return err('该势力已不存在');
    if ((S.tradeCd[faction] || 0) > S.day) return err('对方短期内不愿再交易');
    const t = RW.TRADES.find(x => x.id === tradeId);
    if (!t) return err('报价无效');
    if (!canAfford(t.give)) return err('资源不足');
    pay(t.give);
    gain(t.get);
    S.tradeCd[faction] = S.day + (S.diplo[faction] && S.diplo[faction].pact ? 1 : 3);
    if (S.diplo[faction]) S.diplo[faction].rel = Math.min(95, S.diplo[faction].rel + 2);
    const giveTxt = RES_TEXT(t.give), getTxt = RES_TEXT(t.get);
    pushLog('贸易：向 ' + FACTIONS[faction].name + ' 交付 ' + giveTxt + '，换得 ' + getTxt + '。', 'diplo');
    return ok('贸易完成');
  }

  function buyTruce(faction) {
    const nd = noDiplo();
    if (nd) return nd;
    if (S.over) return err('战役已结束');
    if (!factionAlive(faction)) return err('该势力已不存在');
    if (isTruce(faction)) return err('已处于停战期');
    const tCost = truceCost();
    if (!canAfford(tCost)) return err('资源不足');
    pay(tCost);
    S.playerTruce[faction] = S.day + RW.TRUCE.days;
    if (S.diplo[faction]) { S.diplo[faction].rel = 0; S.diplo[faction].pact = false; }
    pushLog('停战协议：与 ' + FACTIONS[faction].name + ' 停战 ' + RW.TRUCE.days + ' 个月。', 'diplo', true);
    return ok('停战协议生效');
  }

  function RES_TEXT(cost) {
    return RW.RES_ORDER.filter(k => cost[k]).map(k => Math.round(cost[k]) + RW.RES_META[k].glyph).join(' ');
  }

  /* ============================ 主循环 ============================ */
  function tick() {
    if (!S.started || S.over) return;
    S.day++;
    if (S.skillCd > 0) S.skillCd--;
    if (S.buffs) {
      for (let i = S.buffs.length - 1; i >= 0; i--) {
        if (--S.buffs[i].left <= 0) {
          pushLog('国家技能效果已结束：' + S.buffs[i].name, 'info');
          S.buffs.splice(i, 1);
        }
      }
    }
    economy();
    progressFocus();
    progressResearch();
    progressBuilds();
    progressProduction();
    progressTransfers();
    replenishDaily();
    progressPlans();
    resolveBattles();
    swarmTick();
    diploTick();
    aiTick();
    crisisTick();
    checkEnd();
  }

  /* 蜂群国家：开局潜伏无领地，enterDay 破土进场，之后定期虫潮自涌 */
  function swarmComp(scale) {
    const comp = {};
    for (const k in RW.CRISIS_TEMPLATE) {
      comp[k] = Math.max(1, Math.round(RW.CRISIS_TEMPLATE[k] * scale));
    }
    return comp;
  }
  function swarmTick() {
    if (S.nation !== 'swarm') return;
    if (!S.swarm.entered) {
      if (S.day === S.swarm.enterDay - 2) pushLog('监测到中立区地脉异动，深处传来规律的凿击声……', 'crisis', true, true);
      if (S.day >= S.swarm.enterDay) swarmEnter();
      return;
    }
    if (S.day % 4 === 0) swarmWave();
  }
  function swarmEnter() {
    let cands = S.provinces.filter(p => p.owner === 'neutral' && !p.isCapital);
    if (cands.length < 2) cands = cands.concat(S.provinces.filter(p => p.owner !== 'player' && !p.isCapital));
    cands.sort((a, b) => (b.area || 0) - (a.area || 0));
    const chosen = cands.slice(0, 2);
    if (!chosen.length) return;
    chosen.forEach(p => {
      p.owner = 'player';
      p.garrisonHp = garrisonMax(p);
      makeFormation('player', 'land', swarmComp(1), p.id);
    });
    makeFormation('player', 'land', swarmComp(1), chosen[0].id);
    S.swarm.entered = true;
    S.selected = chosen[0].id;
    pushLog('【蜂潮涌现】腐化蜂群自 ' + chosen.map(p => p.name).join('、') + ' 破土而出，菌毯开始蔓延！', 'crisis', true, true);
    if (RW.UI && RW.UI.onNationEvent) RW.UI.onNationEvent();
  }
  function swarmWave() {
    const own = S.provinces.filter(p => p.owner === 'player');
    if (!own.length) return;
    const n = S.day >= 40 ? 3 : S.day >= 20 ? 2 : 1;
    const scale = S.day >= 36 ? 1.4 : 1;
    for (let i = 0; i < n; i++) {
      const p = own[Math.floor(Math.random() * own.length)];
      makeFormation('player', 'land', swarmComp(scale), p.id);
    }
    pushLog('虫潮涌出：' + n + ' 支巢群编制自菌毯中孵化。', 'crisis', true);
  }

  function checkEnd() {
    if (S.over) return;
    if (S.nation === 'swarm' && !S.swarm.entered) return; /* 蜂群潜伏期不败亡 */
    const pcount = ownedCount('player');
    if (pcount === 0) {
      S.over = 'lose';
      S.speed = 0;
      pushLog('全线崩溃：' + FACTIONS.player.name + '失去全部省份。', 'bad', true);
      if (RW.UI && RW.UI.onGameOver) RW.UI.onGameOver('lose');
      return;
    }
    const enemies = ['red', 'purple', 'crisis'];
    const conventional = ['red', 'purple'].filter(f => factionAlive(f));

    if (!S.crisis.spawned && conventional.length === 0) {
      spawnCrisis(true);
    }

    const alive = enemies.filter(f => factionAlive(f) || S.formations.some(x => x.faction === f && x.hp > 0));
    if (S.crisis.spawned && alive.length === 0) {
      S.over = 'win';
      S.speed = 0;
      pushLog('大陆统一：所有敌对势力与腐化蜂群均被清除。', 'war', true);
      if (RW.UI && RW.UI.onGameOver) RW.UI.onGameOver('win');
    }
  }

  /* 主动结束战役：立即进入结算（参考原版铁锈战争「结束游戏」） */
  function endCampaign() {
    if (!S.started) return err('战役尚未开始');
    if (S.over) return err('战役已结束');
    S.over = 'end';
    S.speed = 0;
    pushLog('战役结束：统帅部下令终止作战，所有计划停止推进。', 'info', true);
    if (RW.UI && RW.UI.onGameOver) RW.UI.onGameOver('end');
    return ok('战役已结束');
  }

  /* ============================ 人力 ============================ */
  function fmtNum(n) {
    n = Math.round(n || 0);
    return Math.abs(n) >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(n);
  }

  function mpCap() {
    const law = (RW.LAWS || []).find(l => l.id === S.law) || (RW.LAWS || [])[0];
    let pool = 0;
    S.provinces.forEach(p => { if (p.owner === 'player') pool += (p.mpPool || 0); });
    return Math.round(pool * (law ? law.mp : 1) * (1 + (getMods('player').mpCap || 0)));
  }

  function compMP(comp) {
    let n = 0;
    for (const uid in comp) {
      const u = UNITS[uid];
      if (u) n += (u.hp || 100) * 2 * comp[uid];
    }
    return Math.round(n);
  }

  function lawCdLeft() {
    if (!S.lawDay) return 0;
    return Math.max(0, S.lawDay + RW.LAW_CD - S.day);
  }

  function setLaw(id) {
    if (S.over) return err('战役已结束');
    const law = (RW.LAWS || []).find(l => l.id === id);
    if (!law) return err('未知法案');
    if (S.law === id) return err('已是该法案');
    if (lawCdLeft() > 0) return err('法案调整冷却中（剩 ' + lawCdLeft() + ' 个月）');
    S.law = id;
    S.lawDay = S.day;
    if (S.mp > mpCap()) S.mp = mpCap();
    pushLog('动员法案调整为「' + law.name + '」。', 'diplo', true);
    return ok('已调整为：' + law.name);
  }

  /* ============================ 政治国策 ============================ */
  function focusState(id) {
    const f = FOCUS[id];
    if (!f) return 'unknown';
    if (S.focus.done[id]) return 'done';
    if (S.focus.current === id) return 'active';
    if ((f.req || []).some(r => !S.focus.done[r])) return 'locked';
    return 'available';
  }

  function startFocus(id) {
    if (S.over) return err('战役已结束');
    const f = FOCUS[id];
    if (!f) return err('未知政略');
    const st = focusState(id);
    if (st === 'done') return err('该政略已完成');
    if (st === 'locked') return err('前置政略未完成');
    if (st === 'active') return err('正在执行该政略');
    S.focus.current = id;
    S.focus.daysLeft = f.days;
    pushLog('政略：开始执行「' + f.name + '」（' + f.days + ' 个月）。', 'diplo', true);
    return ok('开始执行：' + f.name);
  }

  function progressFocus() {
    const id = S.focus.current;
    if (!id) return;
    S.focus.daysLeft--;
    if (S.focus.daysLeft > 0) return;
    const f = FOCUS[id];
    S.focus.current = null;
    S.focus.daysLeft = 0;
    if (f) {
      S.focus.done[id] = true;
      pushLog('政略完成：「' + f.name + '」——' + f.desc + '。', 'diplo', true, true);
    }
    if (S.mp > mpCap()) S.mp = mpCap();
  }

  function spirits() {
    return Object.keys(S.focus.done).map(id => {
      const f = FOCUS[id];
      return f && f.spirit ? { id: id, name: f.spirit, desc: f.desc } : null;
    }).filter(Boolean);
  }

  function truceCost() {
    const m = getMods('player');
    const mul = Math.max(0.2, 1 + (m.truceCost || 0));
    const c = {};
    RW.RES_ORDER.forEach(k => { if (RW.TRUCE.cost[k]) c[k] = Math.round(RW.TRUCE.cost[k] * mul); });
    return c;
  }

  /* ============================ 对外接口 ============================ */
  function ok(msg) { return { ok: true, msg: msg || '' }; }
  function err(msg) { return { ok: false, msg: msg || '操作失败' }; }

  RW.Game = {
    S: S,
    init: function (difficulty, commander, nation) {
      resetState(difficulty, commander, nation);
      S.started = true;
      S.speed = 0;
    },
    reset: function (difficulty, commander, nation) { resetState(difficulty, commander, nation); S.started = true; S.speed = 0; },
    saveVersion: SAVE_VERSION,
    exportState: serializeState,
    importState: deserializeState,
    endCampaign: endCampaign,
    tick: tick,
    setSpeed: function (v) { S.speed = S.over ? 0 : v; },
    outputOf: outputOf,
    intelLevel: function (id) { return intelLevelFor('player', id); },
    intelLevelFor: intelLevelFor,
    garrisonMax: garrisonMax,
    garrisonAtk: garrisonAtk,
    compStats: compStats,
    unitCostOf: unitCostOf,
    canAfford: canAfford,
    costText: RES_TEXT,
    getMods: getMods,
    buildCostOf: buildCostOf,
    buildDaysOf: buildDaysOf,
    hasTrait: hasTrait,
    hasSeaControl: hasSeaControl,
    hasAirControl: hasAirControl,
    counterMul: function (wp, prov) {
      const defForms = S.formations.filter(f => f.provinceId === prov.id && f.faction === prov.owner && f.hp > 0);
      return weaponMul(wp, sideStats(defForms, prov.owner, prov, true, null));
    },
    siegePower: siegePower,
    raidPower: raidPower,
    travelDays: attackTravelDays,
    mpCap: mpCap,
    compMP: compMP,
    fmtNum: fmtNum,
    setLaw: setLaw,
    lawCdLeft: lawCdLeft,
    focusState: focusState,
    startFocus: startFocus,
    spirits: spirits,
    truceCost: truceCost,
    researched: researched,
    techState: techState,
    researchSpeed: researchSpeed,
    unlockedUnits: unlockedUnits,
    startResearch: startResearch,
    canBuild: canBuild,
    startBuild: startBuild,
    deployDefense: deployDefense,
    cancelDefense: cancelDefense,
    canProduceAt: canProduceAt,
    unitAllowed: unitAllowed,
    techAllowed: techAllowed,
    produce: produce,
    replenishNow: replenishNow,
    replenishCost: replenishCost,
    formationPower: formationPower,
    startPlan: createPlan,
    cancelPlan: cancelPlan,
    moveFormation: moveFormation,
    cancelMove: cancelMove,
    legalMoveTargets: legalMoveTargets,
    moveDays: moveDays,
    legalTargets: legalTargetsForPlayer,
    eligibleFormations: eligibleFormations,
    rangeOf: rangeOf,
    canTargetProvince: canTargetProvince,
    atWar: atWarWith,
    declareWar: declareWar,
    diploState: diploStateOf,
    diploGift: diploGift,
    diploPact: diploPact,
    diploBreakPact: diploBreakPact,
    diploRel: function (f) { return S.diplo[f] ? S.diplo[f].rel : 0; },
    commonEnemy: commonEnemy,
    provoke: provoke,
    warThreshold: diplomacyPanelHint,
    nationSkill: function () {
      const nat = RW.NATIONS[S.nation];
      if (!nat || !nat.skill) return err('该国没有国家技能');
      if (S.over) return err('战争已结束');
      if (S.skillCd > 0) return err(nat.skill.name + ' 冷却中：还需 ' + S.skillCd + ' 月');
      const sk = nat.skill;
      S.skillCd = sk.cd;
      if (sk.kind === 'mobilize') {
        S.res.metal += 300; S.res.energy += 120; S.res.oil += 80;
        S.mp = Math.min(mpCap(), S.mp + Math.round(mpCap() * 0.3));
        pushLog('【国家技能】紧急动员：战争储备与兵员瞬间到位。', 'good', true, true);
      } else if (sk.kind === 'steel') {
        S.buffs.push({ name: sk.name, keys: { landAtk: 0.25, unitCost: -0.15 }, left: 5 });
        pushLog('【国家技能】钢铁洪流：5 个月内陆军攻击 +25%、单位造价 -15%。', 'war', true, true);
      } else if (sk.kind === 'tide') {
        S.buffs.push({ name: sk.name, keys: { seaAtk: 0.30, income: 0.10 }, left: 5 });
        pushLog('【国家技能】潮汐封锁：5 个月内海军攻击 +30%、资源产出 +10%。', 'war', true, true);
      } else if (sk.kind === 'spawn') {
        const cap = S.provinces.find(p => p.owner === 'player' && p.isCapital) || S.provinces.find(p => p.owner === 'player');
        if (!cap) { S.skillCd = 0; return err('蜂群尚未破土：进场后才能孵化巢群'); }
        makeFormation('player', 'land', swarmComp(1), cap.id);
        makeFormation('player', 'land', swarmComp(1), cap.id);
        S.buffs.push({ name: sk.name, keys: { unitCost: -0.20 }, left: 3 });
        pushLog('【国家技能】孢子增殖：首都孵化 2 支虫巢编制，3 个月内单位造价 -20%。', 'crisis', true, true);
      }
      return ok(sk.name + ' 已发动');
    },
    skillCd: function () { return S.skillCd || 0; },
    distance: distance,
    stationedAt: stationedAt,
    trade: trade,
    buyTruce: buyTruce,
    isTruce: isTruce,
    truceLeft: function (f) { return Math.max(0, (S.playerTruce[f] || 0) - S.day); },
    tradeCdLeft: function (f) { return Math.max(0, (S.tradeCd[f] || 0) - S.day); },
    ownedCount: ownedCount,
    factionAlive: factionAlive,
    addLog: pushLog,
    destroyFormation: destroyFormation
  };
})();
