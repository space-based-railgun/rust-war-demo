/* ===========================================================
   铁锈纪元 · 计划战争  —— 数据层
   兵种 / 建筑 / 科技 / 资源 / 编制模板
   =========================================================== */
window.RW = window.RW || {};

(function () {
  const RW = window.RW;

  RW.RES_META = {
    metal:  { name: '金属', glyph: '金', color: '#dcb56b' },
    energy: { name: '能源', glyph: '能', color: '#5fd7ff' },
    silicon:{ name: '硅晶', glyph: '硅', color: '#6ef2b0' },
    oil:    { name: '油料', glyph: '油', color: '#b49bff' }
  };

  RW.RES_ORDER = ['metal', 'energy', 'silicon', 'oil'];

  RW.FACTIONS = {
    player:  { id: 'player',  name: '铁砧联邦', short: '铁砧', color: '#4fc3f7', soft: 'rgba(79,195,247,.16)',  text: '#bfe9ff' },
    red:     { id: 'red',     name: '赤锈军团', short: '赤锈', color: '#ff6b5e', soft: 'rgba(255,107,94,.16)',  text: '#ffd2cd' },
    purple:  { id: 'purple',  name: '暮紫同盟', short: '暮紫', color: '#b98bff', soft: 'rgba(185,139,255,.16)', text: '#e6d8ff' },
    neutral: { id: 'neutral', name: '中立区',   short: '中立', color: '#8b97a8', soft: 'rgba(139,151,168,.14)',text: '#d5dbe4' },
    crisis:  { id: 'crisis',  name: '腐化蜂群', short: '蜂群', color: '#7dff9d', soft: 'rgba(125,255,157,.14)',text: '#d8ffe3' }
  };

  /* ---------------- 地形 ---------------- */
  RW.TERRAIN = {
    plain: { name: '平原', glyph: '▪', defBonus: 0,  color: '#66714f' },
    hill:  { name: '山地', glyph: '⛰', defBonus: 28, color: '#7a6a52' },
    coast: { name: '海岸', glyph: '≈', defBonus: -6, color: '#42636d' }
  };

  /* ---------------- 武器克制 ----------------
     铁锈式克制：同一件武器对不同装甲的效率差异极大，
     纯比面板数值会得出错误结论（机枪面板高，但打重甲几乎无效）。
     vs = 该武器对 轻甲/重甲/空中/舰船 的伤害系数
  ---------------------------------------- */
  RW.WEAPON = {
    bullet:  { name: '轻武器', note: '对重甲几乎无效', vs: { light: 1.00, heavy: 0.22, air: 0.12, ship: 0.08 } },
    cannon:  { name: '坦克炮', note: '通用反装甲',     vs: { light: 1.00, heavy: 0.95, air: 0.00, ship: 0.35 } },
    shell:   { name: '榴弹',   note: '压制步兵与增援', vs: { light: 1.55, heavy: 0.75, air: 0.00, ship: 0.45 } },
    atgm:    { name: '破甲弹', note: '专开重甲',       vs: { light: 0.75, heavy: 1.85, air: 0.00, ship: 0.60 } },
    missile: { name: '导弹',   note: '专打飞行器',     vs: { light: 0.55, heavy: 1.00, air: 2.40, ship: 1.40 } },
    energy:  { name: '能量',   note: '熔穿轻甲',       vs: { light: 1.50, heavy: 1.00, air: 1.00, ship: 0.50 } },
    laser:   { name: '激光',   note: '稳定全能',       vs: { light: 1.35, heavy: 1.25, air: 1.60, ship: 0.40 } },
    torpedo: { name: '鱼雷',   note: '只杀舰船',       vs: { light: 0.00, heavy: 0.00, air: 0.00, ship: 2.20 } },
    bomb:    { name: '航弹',   note: '攻坚轰炸',       vs: { light: 1.30, heavy: 1.55, air: 0.00, ship: 1.15 } },
    acid:    { name: '酸液',   note: '腐蚀软目标',     vs: { light: 1.20, heavy: 0.70, air: 0.85, ship: 0.00 } }
  };

  /* ---------------- 单位特质 ---------------- */
  RW.TRAITS = {
    infantry:  { name: '轻装',   glyph: '轻', note: '山地行军不吃惩罚，易被榴弹压制' },
    siege:     { name: '攻坚',   glyph: '攻', note: '拆防线主力；对敌方增援的炮火压制极强' },
    aa:        { name: '防空',   glyph: '空', note: '只打飞行器，对地几乎无输出' },
    stealth:   { name: '隐蔽',   glyph: '隐', note: '被反击伤害 -35%，适合突袭' },
    airdrop:   { name: '空降',   glyph: '降', note: '掌握制空权时可越过陆路直接投送' },
    amphib:    { name: '两栖',   glyph: '两', note: '登陆不受地形惩罚，仍需制海权掩护' },
    raid:      { name: '斩首',   glyph: '斩', note: '可对敌方建筑发动斩首打击' },
    heavyArmor:{ name: '重装甲', glyph: '重', note: '轻武器对其伤害仅剩 22%' },
    swarm:     { name: '蜂群',   glyph: '群', note: '数量压制，造价低廉' }
  };

  /* ---------------- 开局指挥官（四选一） ---------------- */
  RW.COMMANDERS = {
    command: {
      id: 'command', name: '指挥中心', glyph: '指', color: '#4fc3f7', tag: '全面发展',
      mods: { income: 0.08, allAtk: 0.06, mpCap: 0.10 },
      desc: '均衡路线：全部资源产出 +8%，三军攻击 +6%，人力上限 +10%。',
      perk: '开局额外获得 1 支合成营与 200 金属。', bonus: { units: 1, res: { metal: 200 } }
    },
    builder: {
      id: 'builder', name: '建造者', glyph: '建', color: '#ffcf6b', tag: '专精速度',
      mods: { buildCost: -0.20, buildSpeed: 1, unitCost: -0.08 },
      desc: '工程路线：建筑造价 -20%，建造时间 -1 月，单位造价 -8%。',
      perk: '首都建筑槽位 +2。', bonus: { slots: 2 }
    },
    scout: {
      id: 'scout', name: '侦查者', glyph: '侦', color: '#6ef2b0', tag: '专精情报',
      mods: { intel: 0.10, truceCost: -0.25, intelRange: 2 },
      desc: '情报路线：国境向外两省内的敌方省份可获得基础情报，战斗中先手 +10% 攻击，停战费用 -25%。',
      perk: '开局免费获得 1 支实验蜘蛛。', bonus: { unit: 'sf' }
    },
    lab: {
      id: 'lab', name: '实验室', glyph: '研', color: '#c9b1ff', tag: '专精科研',
      mods: { researchSpeed: 0.35, unitCost: -0.03 },
      desc: '科研路线：研究速度 +35%，单位造价 -3%。',
      perk: '开局额外获得 120 硅晶。', bonus: { res: { silicon: 120 } }
    }
  };

  /* ---------------- 兵种 ----------------
     atk: per-target-armor-class damage, 已包含铁锈式克制倍率
     armor: light / heavy / air / ship
  ---------------------------------------- */
  RW.DOMAIN_META = {
    land: { name: '陆军', glyph: '陆', color: '#d8a15a' },
    sea:  { name: '海军', glyph: '海', color: '#5fb7ff' },
    air:  { name: '空军', glyph: '空', color: '#a7d8ff' }
  };

  /* 数值来源：Rusted Warfare 1.15 原版 assets/units/*.ini
     hp = 原版 maxHp；造价 = 原版 price / 8（多资源为宏观改编）；
     atk = 原版 projectile 伤害开方后按目标类别拆分，保留原版可攻击目标限制。 */
  /* 全局单位造价系数：经济收紧后整体降价，结算与显示统一走此系数 */
  RW.UNIT_COST_SCALE = 0.72;

  RW.UNITS = {
    /* ---- 陆军 ---- */
    tank: {
      name: '坦克', glyph: '坦', domain: 'land', armor: 'heavy', icon: 'assets/icons/tank.png',
      hp: 210, atk: { light: 32, heavy: 18, air: 0, ship: 0 },
      cost: { metal: 45, oil: 8 }, days: 2,
      desc: '原版 c_tank：210 HP，通用装甲，性价比最高的陆军骨干。'
    },
    arty: {
      name: '火炮', glyph: '炮', domain: 'land', armor: 'light', icon: 'assets/icons/arty.png',
      hp: 140, atk: { light: 76, heavy: 32, air: 0, ship: 0 },
      cost: { metal: 112, oil: 6 }, days: 2,
      desc: '原版 c_artillery：140 HP，范围伤害压制轻甲集群，无法对空。'
    },
    heavyArty: {
      name: '重型火炮', glyph: '重', domain: 'land', armor: 'light', icon: 'assets/icons/heavyArty.png',
      hp: 600, atk: { light: 120, heavy: 60, air: 0, ship: 0 },
      cost: { metal: 390, energy: 40 }, days: 4, tech: 'land2',
      desc: '原版 heavy_artillery：600 HP，攻坚火力，拆防线主力。'
    },
    plasma: {
      name: '等离子坦克', glyph: '离', domain: 'land', armor: 'light', icon: 'assets/icons/plasma.png',
      hp: 220, atk: { light: 78, heavy: 42, air: 0, ship: 0 },
      cost: { metal: 125, energy: 45, silicon: 20 }, days: 2,
      desc: '原版 plasma_tank：220 HP，能量弹对轻甲效率极高。'
    },
    laser: {
      name: '激光坦克', glyph: '激', domain: 'land', armor: 'light', icon: 'assets/icons/laser.png',
      hp: 400, atk: { light: 90, heavy: 90, air: 45, ship: 0 },
      cost: { metal: 200, energy: 90, silicon: 50 }, days: 3, tech: 'land2',
      desc: '原版 laser_tank：400 HP，可对空，输出稳定但脆。'
    },
    missileTank: {
      name: '防空导弹车', glyph: '导', domain: 'land', armor: 'light', icon: 'assets/icons/missileTank.png',
      hp: 1100, atk: { light: 0, heavy: 0, air: 236, ship: 0 },
      cost: { metal: 313, energy: 80 }, days: 3,
      desc: '原版 missile_tank：1100 HP，只能打飞行器——纯防空，别当前排。'
    },
    mech: {
      name: '机甲', glyph: '机', domain: 'land', armor: 'heavy', icon: 'assets/icons/mech.png',
      hp: 500, atk: { light: 30, heavy: 22, air: 10, ship: 0 },
      cost: { metal: 75, energy: 25 }, days: 2, tech: 'heavy',
      desc: '原版 mechGun：500 HP，重装甲专精解锁，廉价耐打的填线单位。'
    },
    mammoth: {
      name: '猛犸坦克', glyph: '犸', domain: 'land', armor: 'heavy', icon: 'assets/icons/mammoth.png',
      hp: 2600, atk: { light: 89, heavy: 48, air: 0, ship: 0 },
      cost: { metal: 488, energy: 120 }, days: 4, tech: 'heavy',
      desc: '原版 mammoth_tank：2600 HP，重装甲核心，硬吃正面。'
    },
    exp: {
      name: '实验坦克', glyph: '实', domain: 'land', armor: 'heavy', icon: 'assets/icons/exp.png',
      hp: 6000, atk: { light: 150, heavy: 120, air: 40, ship: 20 },
      cost: { metal: 1750, energy: 500, silicon: 200, oil: 150 }, days: 6, tech: 'expArmy',
      desc: '原版 experimental_tank：6000 HP，四炮塔+防空，单编制就能撕开防线。'
    },
    mg: {
      name: '机枪机甲', glyph: '枪', domain: 'land', armor: 'light', icon: 'assets/icons/mech_gun.png',
      hp: 90, atk: { light: 58, heavy: 3, air: 0, ship: 0 }, wp: 'bullet',
      cost: { metal: 16, oil: 2 }, days: 1, tags: ['infantry', 'swarm'],
      desc: '原版 minigun_mech：加特林机甲，对轻甲/步兵成片扫射，打在猛犸这类重甲上几乎挠痒。'
    },
    atTeam: {
      name: '机动炮塔', glyph: '塔', domain: 'land', armor: 'light', icon: 'assets/icons/turret_at.png',
      hp: 110, atk: { light: 10, heavy: 52, air: 0, ship: 0 }, wp: 'atgm',
      cost: { metal: 34, oil: 4 }, days: 1, tags: ['infantry'],
      desc: '原版 mobile_turret：展开后稳定输出破甲火力，专开重甲，但会被机枪与火炮成片压制。'
    },
    para: {
      name: '空投艇', glyph: '艇', domain: 'land', armor: 'light', icon: 'assets/icons/dropship.png',
      hp: 120, atk: { light: 38, heavy: 14, air: 0, ship: 0 }, wp: 'cannon',
      cost: { metal: 42, silicon: 12, oil: 10 }, days: 2, tags: ['infantry', 'airdrop'],
      desc: '原版 dropship：掌握制空权时可越过陆路直接投送，落地后转为地面突击。'
    },
    sf: {
      name: '实验蜘蛛', glyph: '蛛', domain: 'land', armor: 'light', icon: 'assets/icons/spider.png',
      hp: 150, atk: { light: 44, heavy: 34, air: 8, ship: 0 }, wp: 'atgm',
      cost: { metal: 70, silicon: 30, oil: 20 }, days: 2, tags: ['infantry', 'stealth', 'raid'],
      desc: '原版 exp_spider：隐蔽突袭，被反击伤害 -35%，可执行「斩首建筑」作战。'
    },

    /* ---- 海军 ---- */
    destroyer: {
      name: '防空护卫舰', glyph: '护', domain: 'sea', armor: 'ship', icon: 'assets/icons/frigate.png',
      hp: 1800, atk: { light: 0, heavy: 0, air: 160, ship: 30 },
      cost: { metal: 438, oil: 80 }, days: 3,
      desc: '原版 heavy_aa_ship：1800 HP，舰队防空伞，反舰能力很弱。'
    },
    warship: {
      name: '战列舰', glyph: '舰', domain: 'sea', armor: 'ship', icon: 'assets/icons/warship.png',
      hp: 4000, atk: { light: 120, heavy: 60, air: 0, ship: 260 },
      cost: { metal: 750, oil: 180 }, days: 4,
      desc: '原版 heavy_battleship：4000 HP，舰炮可轰击海岸省份。'
    },
    sub: {
      name: '潜艇', glyph: '潜', domain: 'sea', armor: 'ship', icon: 'assets/icons/sub.png',
      hp: 1000, atk: { light: 0, heavy: 0, air: 0, ship: 320 },
      cost: { metal: 688, oil: 140, silicon: 80 }, days: 4, tech: 'sea2',
      desc: '原版 heavy_sub：1000 HP，鱼雷专杀舰船，对陆对空为零。'
    },
    battleship: {
      name: '鹦鹉螺巨舰', glyph: '螺', domain: 'sea', armor: 'ship', icon: 'assets/icons/battleship.png',
      hp: 4000, atk: { light: 150, heavy: 100, air: 50, ship: 500 },
      cost: { metal: 2250, oil: 600, silicon: 300, energy: 300 }, days: 7, tech: 'battleship',
      desc: '原版 nautilus：4000 HP，巨舰计划的终点，海战几乎无解。'
    },

    /* ---- 空军 ---- */
    fighter: {
      name: '截击机', glyph: '截', domain: 'air', armor: 'air', icon: 'assets/icons/interceptor.png',
      hp: 250, atk: { light: 0, heavy: 0, air: 120, ship: 0 },
      cost: { metal: 75, silicon: 30, oil: 15 }, days: 2,
      desc: '原版 interceptor：250 HP，纯制空，打不了地面。'
    },
    bomber: {
      name: '轰炸机', glyph: '轰', domain: 'air', armor: 'air', icon: 'assets/icons/bomber.png',
      hp: 3000, atk: { light: 100, heavy: 150, air: 0, ship: 0 },
      cost: { metal: 500, silicon: 150, oil: 60 }, days: 3, tech: 'bomber',
      desc: '原版 bomber：3000 HP，重型对地平台，需要制空掩护。'
    },
    gunship: {
      name: '防空炮艇', glyph: '艇', domain: 'air', armor: 'air', icon: 'assets/icons/aaGunship.png',
      hp: 2500, atk: { light: 0, heavy: 0, air: 320, ship: 0 },
      cost: { metal: 750, energy: 250, silicon: 120, oil: 60 }, days: 4, tech: 'air2',
      desc: '原版 aa_beam_gunship：2500 HP，空中防空平台，专克轰炸机群。'
    },
    orbital: {
      name: '实验炮艇', glyph: '轨', domain: 'air', armor: 'air', icon: 'assets/icons/expGunship.png',
      hp: 8000, atk: { light: 200, heavy: 250, air: 400, ship: 100 },
      cost: { metal: 2600, energy: 1200, silicon: 800, oil: 400 }, days: 8, tech: 'orbital',
      desc: '原版 experimental_gunship：8000 HP，轨道武器的终极平台。'
    },

    /* ---- 虫族单位（仅蜂群可用 · 无海军/空军） ---- */
    infect: {
      name: '腐蚀蜂', glyph: '蜂', domain: 'land', armor: 'light', icon: 'assets/icons/bugSwarm.png',
      hp: 200, atk: { light: 55, heavy: 20, air: 10, ship: 0 },
      cost: { metal: 12 }, days: 1, nation: 'swarm',
      desc: '原版 bug_bee：200 HP，造价极低的消耗蜂群，适合虫海铺场。'
    },
    bugRanged: {
      name: '酸液虫', glyph: '酸', domain: 'land', armor: 'light', icon: 'assets/icons/bugRanged.png',
      hp: 380, atk: { light: 50, heavy: 25, air: 20, ship: 0 },
      cost: { metal: 26, oil: 2 }, days: 1, tech: 'swarm', nation: 'swarm',
      desc: '原版 bug_ranged：380 HP，远程酸液，能摸到空中。'
    },
    beast: {
      name: '巨颚虫', glyph: '颚', domain: 'land', armor: 'heavy', icon: 'assets/icons/bugBrute.png',
      hp: 800, atk: { light: 85, heavy: 40, air: 0, ship: 0 },
      cost: { metal: 55, oil: 8 }, days: 2, tech: 'swarm2', nation: 'swarm',
      desc: '原版 bug_melee_large：800 HP，虫群的前排肉盾。'
    },
    bugAlpha: {
      name: '杀戮者·阿尔法', glyph: '阿', domain: 'land', armor: 'heavy', icon: 'assets/icons/bugAlpha.png',
      hp: 6000, atk: { light: 170, heavy: 100, air: 30, ship: 0 },
      cost: { metal: 520, energy: 120, silicon: 40, oil: 60 }, days: 3, tech: 'swarm2', nation: 'swarm',
      desc: '原版 bug_meleet31：6000 HP 的巨兽，一支编制的攻坚核心。'
    }
  };

  /* 原版单位补全武器类型与特质（未显式声明者按手感归档） */
  (function () {
    const WP = {
      tank: 'cannon', arty: 'shell', heavyArty: 'shell', plasma: 'energy', laser: 'laser',
      missileTank: 'missile', mech: 'cannon', mammoth: 'cannon', exp: 'cannon',
      destroyer: 'missile', warship: 'cannon', sub: 'torpedo', battleship: 'cannon',
      fighter: 'missile', bomber: 'bomb', gunship: 'missile', orbital: 'energy',
      infect: 'acid', bugRanged: 'acid', beast: 'acid', bugAlpha: 'acid'
    };
    const TG = {
      tank: ['heavyArmor'], arty: ['siege'], heavyArty: ['siege'], plasma: ['heavyArmor'],
      laser: ['heavyArmor'], missileTank: ['aa'], mech: ['heavyArmor'], mammoth: ['heavyArmor'],
      exp: ['heavyArmor', 'siege'], destroyer: ['aa'], warship: ['siege'], sub: ['stealth'],
      battleship: ['siege', 'heavyArmor'], fighter: ['aa'], bomber: ['siege'], gunship: ['aa'],
      orbital: ['siege'], infect: ['swarm'], bugRanged: ['swarm'], beast: ['swarm', 'heavyArmor'],
      bugAlpha: ['swarm', 'heavyArmor', 'siege']
    };
    Object.keys(RW.UNITS).forEach(id => {
      const u = RW.UNITS[id];
      u.wp = u.wp || WP[id] || 'cannon';
      u.tags = u.tags || TG[id] || [];
    });
  })();

  /* ---------------- 建筑 ---------------- */
  RW.BUILDINGS = {
    smelter:  { name: '冶炼厂', glyph: '熔', cost: { metal: 85, energy: 25 },    days: 3, yld: { metal: 18 },  desc: '+18 金属/日 · 耗电' },
    power:    { name: '发电站', glyph: '电', cost: { metal: 70, energy: 20, silicon: 20 },  days: 3, yld: { energy: 14 }, desc: '+14 能源/日' },
    fab:      { name: '芯片厂', glyph: '芯', cost: { metal: 95, energy: 30, silicon: 25 },    days: 4, yld: { silicon: 6 },desc: '+6 硅晶/日' },
    derrick:  { name: '炼油厂', glyph: '油', cost: { metal: 100, energy: 30 },   days: 4, yld: { oil: 10 },   desc: '+10 油料/日 · 耗电' },
    factory:  { name: '军工厂', glyph: '厂', cost: { metal: 125, energy: 45, silicon: 15 },    days: 4, eff: { production: 1, capacity: 1 }, desc: '可生产陆军编制，容量 +1' },
    fort:     { name: '要塞',   glyph: '堡', cost: { metal: 80, energy: 25 },    days: 3, eff: { defense: 16 }, desc: '省份防御 +16 · 耗电' },
    port:     { name: '港口',   glyph: '港', cost: { metal: 95, energy: 35 },    days: 3, eff: { port: 1 }, coastal: true, desc: '海军基地 +1（仅沿海）' },
    airbase:  { name: '机场',   glyph: '场', cost: { metal: 100, energy: 25, silicon: 30 },   days: 4, eff: { airbase: 1 }, desc: '空军基地 +1' },
    lab:      { name: '实验室', glyph: '研', cost: { metal: 140, energy: 70, silicon: 50 }, days: 5, eff: { research: 0.25 }, desc: '研究速度 +25%' },
    admin:    { name: '后勤中心', glyph: '勤', cost: { metal: 90, energy: 30 },  days: 3, eff: { capacity: 2 }, yld: { energy: 1.5 }, desc: '容量 +2，+1.5 能源/日' },
    road:     { name: '公路',   glyph: '路', cost: { metal: 45, energy: 15 },    days: 2, eff: { infra: 1 }, desc: '交通 +1：经由此省行军更快，增援更及时' },
    rail:     { name: '铁路',   glyph: '轨', cost: { metal: 100, energy: 40 },    days: 3, eff: { infra: 2 }, desc: '交通 +2：大幅提升行军速度与兵力投送' }
  };
  /* 建筑名基线快照：国家皮肤会临时改写 RW.BUILDINGS 的 name/glyph/desc */
  RW.BLD_BASE = {};
  Object.keys(RW.BUILDINGS).forEach(k => {
    const d = RW.BUILDINGS[k];
    RW.BLD_BASE[k] = { name: d.name, glyph: d.glyph, desc: d.desc };
  });
  /* 国家皮肤：非人势力用另一套称呼取代“工厂/发电站”这类工业词汇 */
  RW.NATION_SKIN = {
    swarm: {
      buildings: {
        smelter: { name: '腐化消化池', glyph: '胞', desc: '+18 金属/日 · 吞噬残骸' },
        power:   { name: '生物电囊',   glyph: '囊', desc: '+14 能源/日' },
        fab:     { name: '神经节',     glyph: '节', desc: '+6 硅晶/日' },
        derrick: { name: '油腺',       glyph: '腺', desc: '+10 油料/日' },
        factory: { name: '孵卵巢',     glyph: '卵', desc: '可孵化陆军编制，容量 +1' },
        fort:    { name: '甲壳壁垒',   glyph: '壳', desc: '省份防御 +16' },
        port:    { name: '潮汐巢口',   glyph: '潮', desc: '海军巢穴 +1（仅沿海）' },
        airbase: { name: '浮空囊',     glyph: '浮', desc: '空军巢穴 +1' },
        lab:     { name: '突变之眼',   glyph: '突', desc: '研究速度 +25%' },
        admin:   { name: '菌毯节点',   glyph: '毯', desc: '容量 +2' },
        road:    { name: '菌丝通道',   glyph: '丝', desc: '在菌丝上移动更快' },
        rail:    { name: '菌毯主干',   glyph: '干', desc: '大幅加快虫群移动与投送' }
      },
      unitSuffix: { land: '虫群', sea: '浮巢', air: '翼群' }
    }
  };

  /* ---------------- 科技 ----------------
     effects: landAtk / seaAtk / airAtk / landCost / oilUpkeep / rangeSea / rangeAir
     group: 'apex' 三选一互斥
  ---------------------------------------- */
  RW.TECHS = {
    land1: {
      branch: 'land', name: '陆军学说 I', cost: { metal: 220, energy: 90 }, days: 4,
      effects: { landAtk: 0.15 }, desc: '陆军攻击 +15%'
    },
    land2: {
      branch: 'land', name: '合成兵种', cost: { metal: 300, energy: 150, silicon: 50 }, days: 5,
      req: ['land1'], unlock: ['heavyArty', 'laser'], effects: { landAtk: 0.10 }, desc: '解锁重型火炮与激光坦克；陆军攻击 +10%'
    },
    land3: {
      branch: 'land', name: '弹幕协同', cost: { metal: 300, energy: 160, silicon: 40 }, days: 4,
      req: ['land2'], effects: { landAtk: 0.08, landCost: -0.10 }, desc: '陆军攻击 +8%，陆军造价 -10%'
    },
    heavy: {
      branch: 'land', name: '重装甲专精', cost: { metal: 320, energy: 160, silicon: 40 }, days: 5,
      req: ['land1'], unlock: ['mech', 'mammoth'],
      effects: { landAtk: 0.05 }, desc: '解锁机甲与猛犸坦克；陆军攻击 +5%'
    },
    swarm: {
      branch: 'brood', nat: 'swarm', name: '虫群本能', cost: { metal: 260, energy: 120 }, days: 4,
      unlock: ['bugRanged'],
      effects: { landAtk: 0.08, landCost: -0.15 }, desc: '解锁酸液虫；虫群攻击 +8%，陆军造价 -15%'
    },
    swarm2: {
      branch: 'brood', nat: 'swarm', name: '虫群进化', cost: { metal: 420, energy: 180, silicon: 80 }, days: 5,
      req: ['swarm'], unlock: ['beast', 'bugAlpha'],
      effects: { landAtk: 0.10, mpCap: 0.10 }, desc: '解锁巨颚虫与杀戮者·阿尔法；虫群攻击 +10%，人力上限 +10%'
    },
    brood3: {
      branch: 'brood', nat: 'swarm', name: '酸腺超载', cost: { metal: 380, energy: 160, silicon: 60 }, days: 5,
      req: ['swarm2'], effects: { landAtk: 0.12, landCost: -0.10 }, desc: '虫群攻击 +12%，陆军造价 -10%'
    },
    brood4: {
      branch: 'brood', nat: 'swarm', name: '群体狂化', cost: { metal: 460, energy: 200, silicon: 80 }, days: 6,
      req: ['swarm2'], effects: { landAtk: 0.15, oilUpkeep: -0.10 }, desc: '虫群攻击 +15%，全军油料维护 -10%'
    },
    carapace1: {
      branch: 'carapace', nat: 'swarm', name: '甲壳硬化', cost: { metal: 240, energy: 110 }, days: 4,
      effects: { unitCost: -0.08 }, desc: '虫群甲壳更廉价：单位造价 -8%'
    },
    carapace2: {
      branch: 'carapace', nat: 'swarm', name: '骨质增生', cost: { metal: 340, energy: 150, silicon: 50 }, days: 5,
      req: ['carapace1'], effects: { unitCost: -0.10, landCost: -0.05 }, desc: '单位造价 -10%，陆军造价 -5%'
    },
    carapace3: {
      branch: 'carapace', nat: 'swarm', name: '再生组织', cost: { metal: 400, energy: 180, silicon: 70 }, days: 5,
      req: ['carapace2'], effects: { mpCap: 0.10, unitCost: -0.05 }, desc: '人力上限 +10%，单位造价 -5%'
    },
    hive1: {
      branch: 'hive', nat: 'swarm', name: '巢群意识', cost: { metal: 260, energy: 100 }, days: 4,
      effects: { income: 0.08 }, desc: '巢群高效分配养分：资源产出 +8%'
    },
    hive2: {
      branch: 'hive', nat: 'swarm', name: '孢子扩散', cost: { metal: 360, energy: 160, silicon: 60 }, days: 5,
      req: ['hive1'], effects: { mpCap: 0.20 }, desc: '人力上限 +20%'
    },
    hive3: {
      branch: 'hive', nat: 'swarm', name: '母巢意志', cost: { metal: 520, energy: 240, silicon: 100 }, days: 6,
      req: ['hive2'], effects: { income: 0.12, mpCap: 0.10 }, desc: '资源产出 +12%，人力上限 +10%'
    },
    expArmy: {
      branch: 'land', name: '实验陆军', cost: { metal: 520, energy: 360, silicon: 140, oil: 80 }, days: 7,
      req: ['heavy'], group: 'apex', unlock: ['exp'],
      effects: { landAtk: 0.10 }, desc: '解锁实验坦克。与「巨舰计划」「轨道武器」三选一'
    },
    land4: {
      branch: 'land', name: '野战后勤', cost: { metal: 260, energy: 110 }, days: 4,
      req: ['land1'], effects: { oilUpkeep: -0.15 }, desc: '全军油料维护 -15%'
    },

    sea1: {
      branch: 'sea', name: '海军学说 I', cost: { metal: 220, energy: 90 }, days: 4,
      effects: { seaAtk: 0.15, rangeSea: 1 }, desc: '海军攻击 +15%，海上航程 +1'
    },
    sea2: {
      branch: 'sea', name: '远洋舰队', cost: { metal: 320, energy: 150, silicon: 50 }, days: 5,
      req: ['sea1'], unlock: ['sub'], effects: { seaAtk: 0.10 }, desc: '解锁潜艇；海军攻击 +10%'
    },
    sea3: {
      branch: 'sea', name: '海上补给', cost: { metal: 260, energy: 100 }, days: 4,
      req: ['sea1'], effects: { oilUpkeep: -0.30 }, desc: '全军油料维护 -30%'
    },
    sea4: {
      branch: 'sea', name: '反潜战术', cost: { metal: 300, energy: 160, silicon: 70 }, days: 4,
      req: ['sea2'], effects: { seaAtk: 0.08 }, desc: '海军攻击 +8%'
    },
    sea5: {
      branch: 'sea', name: '海军工业', cost: { metal: 280, energy: 120 }, days: 4,
      req: ['sea1'], effects: { seaAtk: 0.05, oilUpkeep: -0.10 }, desc: '海军攻击 +5%，全军油料维护 -10%'
    },
    battleship: {
      branch: 'sea', name: '巨舰计划', cost: { metal: 520, energy: 300, silicon: 100, oil: 150 }, days: 7,
      req: ['sea2'], group: 'apex', unlock: ['battleship'],
      effects: { seaAtk: 0.15 }, desc: '解锁鹦鹉螺巨舰。与「实验陆军」「轨道武器」三选一'
    },

    air1: {
      branch: 'air', name: '空军学说 I', cost: { metal: 220, energy: 100, silicon: 60 }, days: 4,
      effects: { airAtk: 0.15, rangeAir: 1 }, desc: '空军攻击 +15%，空中航程 +1'
    },
    air2: {
      branch: 'air', name: '制空权', cost: { metal: 350, energy: 180, silicon: 110 }, days: 5,
      req: ['air1'], effects: { airAtk: 0.10 }, unlock: ['gunship'], desc: '解锁防空炮艇；空军攻击 +10%'
    },
    air3: {
      branch: 'air', name: '预警雷达', cost: { metal: 320, energy: 180, silicon: 90 }, days: 5,
      req: ['air2'], effects: { rangeAir: 1, airAtk: 0.05 }, desc: '空中航程 +1，空军攻击 +5%'
    },
    bomber: {
      branch: 'air', name: '精确轰炸', cost: { metal: 300, energy: 160, silicon: 90 }, days: 5,
      req: ['air1'], unlock: ['bomber'], effects: { airAtk: 0.05 }, desc: '解锁轰炸机'
    },
    air4: {
      branch: 'air', name: '战略轰炸', cost: { metal: 340, energy: 200, silicon: 120 }, days: 5,
      req: ['bomber'], effects: { airAtk: 0.10 }, desc: '空军攻击 +10%'
    },
    orbital: {
      branch: 'air', name: '轨道武器', cost: { metal: 600, energy: 400, silicon: 250, oil: 120 }, days: 8,
      req: ['bomber'], group: 'apex', unlock: ['orbital'],
      effects: { airAtk: 0.10 }, desc: '解锁实验炮艇。与「实验陆军」「巨舰计划」三选一'
    },

    /* 钢誓专属：军工后勤线 */
    logi1: {
      branch: 'logi', name: '军工整合', cost: { metal: 280, energy: 120 }, days: 4,
      effects: { unitCost: -0.08, buildCost: -0.10 }, desc: '单位造价 -8%，建筑造价 -10%'
    },
    logi2: {
      branch: 'logi', name: '战时动员', cost: { metal: 320, energy: 150, silicon: 40 }, days: 5,
      req: ['logi1'], effects: { mpCap: 0.10, income: 0.06 }, desc: '人力上限 +10%，资源产出 +6%'
    },

    /* 环礁专属：陆战队线 */
    marine1: {
      branch: 'marine', name: '抢滩登陆', cost: { metal: 260, energy: 110 }, days: 4,
      req: ['land1'], effects: { landAtk: 0.06, landCost: -0.06 }, desc: '陆军攻击 +6%，陆军造价 -6%'
    },
    marine2: {
      branch: 'marine', name: '海陆协同', cost: { metal: 320, energy: 160, silicon: 50 }, days: 5,
      req: ['marine1'], effects: { landAtk: 0.08, seaAtk: 0.08 }, desc: '陆军攻击 +8%，海军攻击 +8%'
    }
  };

  RW.BRANCH_META = {
    land: { name: '陆军专精', short: '陆', color: '#d8a15a' },
    sea:  { name: '海军专精', short: '海', color: '#5fb7ff' },
    air:  { name: '空天专精', short: '空', color: '#a7d8ff' },
    logi: { name: '军工后勤', short: '勤', color: '#dcb56b' },
    marine: { name: '陆战队', short: '陆', color: '#7fd0c0' },
    brood: { name: '虫群裂殖', short: '群', color: '#7dff9d' },
    carapace: { name: '甲壳进化', short: '壳', color: '#9ad08a' },
    hive: { name: '巢群扩张', short: '巢', color: '#59c97a' }
  };
  /* 基线快照：科技名与分支名会随国家改写，切换国家时从这里恢复 */
  RW.TECH_BASE = JSON.parse(JSON.stringify(RW.TECHS));
  RW.BRANCH_BASE = JSON.parse(JSON.stringify(RW.BRANCH_META));

  /* 各国科技树：分支、包含节点、节点改名与专属数值
     - 铁砧：陆海空均衡，三条 apex 三选一
     - 钢誓：装甲 + 空天 + 后勤，无海军科技
     - 环礁：海军 + 海空 + 陆战队，无重装甲科技
     - 蜂群：虫群三线，无海军/空军 */
  RW.NATION_TECH_TREE = {
    anvil: {
      branches: ['land', 'sea', 'air'],
      nodeIds: ['land1', 'land2', 'land3', 'land4', 'heavy', 'expArmy',
        'sea1', 'sea2', 'sea3', 'sea4', 'sea5', 'battleship',
        'air1', 'air2', 'air3', 'air4', 'bomber', 'orbital']
    },
    steel: {
      branches: ['land', 'air', 'logi'],
      branchMeta: { land: { name: '装甲洪流' }, air: { name: '空天打击' }, logi: { name: '军工后勤' } },
      nodeIds: ['land1', 'land2', 'land3', 'heavy', 'expArmy',
        'air1', 'air2', 'air3', 'air4', 'bomber',
        'land4', 'logi1', 'logi2'],
      overrides: {
        land1: { name: '装甲学说', effects: { landAtk: 0.18 }, desc: '陆军攻击 +18%' },
        land2: { name: '突击炮群', desc: '解锁重型火炮与激光坦克；陆军攻击 +10%' },
        heavy: { name: '钢铁巨兽', desc: '解锁机甲与猛犸坦克；陆军攻击 +5%' },
        air1: { name: '空天学说', desc: '空军攻击 +15%，空中航程 +1' },
        land4: { branch: 'logi', name: '野战后勤', desc: '全军油料维护 -15%' }
      }
    },
    reef: {
      branches: ['sea', 'air', 'marine'],
      branchMeta: { sea: { name: '远洋霸权' }, air: { name: '海空掩护' }, marine: { name: '陆战队' } },
      nodeIds: ['sea1', 'sea2', 'sea3', 'sea4', 'sea5', 'battleship',
        'air1', 'air2', 'air4', 'bomber',
        'land1', 'marine1', 'marine2'],
      overrides: {
        sea1: { name: '远洋学说', effects: { seaAtk: 0.18, rangeSea: 1 }, desc: '海军攻击 +18%，海上航程 +1' },
        air1: { name: '海空学说', desc: '空军攻击 +15%，空中航程 +1' },
        land1: { branch: 'marine', name: '陆战学说', desc: '陆军攻击 +15%' }
      }
    },
    swarm: {
      branches: ['brood', 'carapace', 'hive'],
      nodeIds: ['swarm', 'swarm2', 'brood3', 'brood4',
        'carapace1', 'carapace2', 'carapace3',
        'hive1', 'hive2', 'hive3']
    }
  };
  /* 各国科技分支：蜂群没有海军/空军，采用独立的虫族三条线 */
  RW.NATION_TECH_BRANCHES = {
    anvil: ['land', 'sea', 'air'],
    steel: ['land', 'air', 'logi'],
    reef: ['sea', 'air', 'marine'],
    swarm: ['brood', 'carapace', 'hive']
  };

  /* ---------------- 编制模板 ---------------- */
  RW.TEMPLATES = [
    { id: 'tpl_line',  name: '标准合成营', domain: 'land', comp: { tank: 6, mg: 4, arty: 2, missileTank: 2 } },
    { id: 'tpl_armor', name: '装甲突击群', domain: 'land', comp: { tank: 8, arty: 3, plasma: 2 } },
    { id: 'tpl_swarm', name: '虫巢掠群', domain: 'land', comp: { infect: 10, bugRanged: 6, beast: 3 } },
    { id: 'tpl_gar',   name: '守备团',     domain: 'land', comp: { mg: 5, atTeam: 4, missileTank: 3, arty: 1 } },
    { id: 'tpl_cap',   name: '实验战斗群', domain: 'land', comp: { exp: 1, mammoth: 2, missileTank: 2 } },
    { id: 'tpl_spec',  name: '特战小队',   domain: 'land', comp: { sf: 3, para: 3, mg: 2 } },
    { id: 'tpl_at',    name: '反甲防线',   domain: 'land', comp: { atTeam: 6, mg: 5, arty: 2 } },
    { id: 'tpl_airf',  name: '制空联队',   domain: 'air',  comp: { fighter: 6 } },
    { id: 'tpl_airb',  name: '轰炸联队',   domain: 'air',  comp: { bomber: 3, fighter: 2 } },
    { id: 'tpl_aird',  name: '炮艇编队',   domain: 'air',  comp: { gunship: 3 } },
    { id: 'tpl_sea',   name: '海上打击编队', domain: 'sea', comp: { warship: 2 } },
    { id: 'tpl_seam',  name: '主力舰队',   domain: 'sea',  comp: { battleship: 2, sub: 2 } },
    { id: 'tpl_sub',   name: '潜袭编队',   domain: 'sea',  comp: { sub: 3 } }
  ];

  RW.CRISIS_TEMPLATE = { infect: 8, beast: 2, bugAlpha: 1 };

  /* ---------------- 贸易报价 ---------------- */
  RW.TRADES = [
    { id: 'm2e', give: { metal: 150 },  get: { energy: 110 }, label: '金属换能源' },
    { id: 'm2s', give: { metal: 150 },  get: { silicon: 80 }, label: '金属换硅晶' },
    { id: 'e2m', give: { energy: 120 }, get: { metal: 150 },  label: '能源换金属' },
    { id: 'o2m', give: { oil: 100 },    get: { metal: 160 },  label: '油料换金属' }
  ];

  RW.TRUCE = { cost: { metal: 420, oil: 140 }, days: 25 };

  /* ---------------- 动员法案 ---------------- */
  RW.LAWS = [
    { id: 'volunteer', name: '志愿兵役', mp: 1.0, eco: 0, note: '人力上限 ×1.00 · 产出无惩罚' },
    { id: 'service', name: '义务兵役', mp: 1.35, eco: -0.08, note: '人力上限 ×1.35 · 资源产出 -8%' },
    { id: 'mobilize', name: '全面动员', mp: 1.8, eco: -0.18, note: '人力上限 ×1.80 · 资源产出 -18%' }
  ];
  RW.LAW_CD = 6;

  /* ---------------- 政治国策（三条路线，各 4 节点） ---------------- */
  RW.FOCUS_BRANCH = {
    army: { name: '军事路线', color: '#ff8a4c' },
    econ: { name: '工业路线', color: '#dcb56b' },
    diplo: { name: '外交路线', color: '#5fd7ff' }
  };
  RW.FOCUS_ORDER = ['army', 'econ', 'diplo'];
  RW.FOCUS = {
    /* —— 铁砧联邦（均衡工业）—— */
    f_army1: { faction: 'anvil', branch: 'army', name: '战备动员', days: 4, effects: { mpCap: 0.15 }, desc: '人力上限 +15%', spirit: '全民皆兵' },
    f_army2: { faction: 'anvil', branch: 'army', name: '突击战术', days: 5, req: ['f_army1'], effects: { landAtk: 0.12 }, desc: '陆军攻击 +12%', spirit: '突击精神' },
    f_army3: { faction: 'anvil', branch: 'army', name: '纵深防御', days: 4, req: ['f_army1'], effects: { landCost: -0.10 }, desc: '陆军造价 -10%', spirit: '筑垒思想' },
    f_army4: { faction: 'anvil', branch: 'army', name: '总体战令', days: 7, req: ['f_army2'], effects: { mpCap: 0.25, income: -0.10 }, desc: '人力上限 +25%，资源产出 -10%', spirit: '总体战' },

    f_econ1: { faction: 'anvil', branch: 'econ', name: '工业普查', days: 4, effects: { income: 0.12 }, desc: '全部资源产出 +12%', spirit: '计划生产' },
    f_econ2: { faction: 'anvil', branch: 'econ', name: '流水线', days: 5, req: ['f_econ1'], effects: { unitCost: -0.10 }, desc: '全部单位造价 -10%', spirit: '标准化' },
    f_econ3: { faction: 'anvil', branch: 'econ', name: '资源勘探', days: 4, req: ['f_econ1'], effects: { income: 0.08, oilUpkeep: -0.15 }, desc: '资源产出 +8%，油料维护 -15%', spirit: '深井钻探' },
    f_econ4: { faction: 'anvil', branch: 'econ', name: '战时经济', days: 7, req: ['f_econ2'], effects: { income: 0.20, mpCap: -0.05 }, desc: '资源产出 +20%，人力上限 -5%', spirit: '战争机器' },

    f_dip1: { faction: 'anvil', branch: 'diplo', name: '边境谈判', days: 3, effects: { truceCost: -0.30 }, desc: '停战费用 -30%', spirit: '睦邻政策' },
    f_dip2: { faction: 'anvil', branch: 'diplo', name: '军贸协定', days: 4, req: ['f_dip1'], effects: { income: 0.08 }, desc: '资源产出 +8%', spirit: '军贸网络' },
    f_dip3: { faction: 'anvil', branch: 'diplo', name: '缓冲地带', days: 4, req: ['f_dip1'], effects: { landCost: -0.05, seaAtk: 0.05 }, desc: '陆军造价 -5%，海军攻击 +5%', spirit: '绥靖缓冲' },
    f_dip4: { faction: 'anvil', branch: 'diplo', name: '大陆霸权', days: 7, req: ['f_dip2'], effects: { landAtk: 0.08, seaAtk: 0.08, airAtk: 0.08 }, desc: '三军攻击 +8%', spirit: '霸权宣言' },

    /* —— 钢誓军团（装甲洪流）—— */
    f_r1: { faction: 'steel', branch: 'army', name: '装甲兵操典', days: 4, effects: { landAtk: 0.10 }, desc: '陆军攻击 +10%', spirit: '钢誓宣誓' },
    f_r2: { faction: 'steel', branch: 'army', name: '重装量产', days: 5, req: ['f_r1'], effects: { landCost: -0.12 }, desc: '陆军造价 -12%', spirit: '流水装甲' },
    f_r3: { faction: 'steel', branch: 'army', name: '铁油补给线', days: 4, req: ['f_r1'], effects: { oilUpkeep: -0.20 }, desc: '油料维护 -20%', spirit: '燃料优先' },
    f_r4: { faction: 'steel', branch: 'army', name: '钢铁洪流', days: 7, req: ['f_r2'], effects: { landAtk: 0.20, landCost: -0.05, income: -0.08 }, desc: '陆军攻击 +20%，造价 -5%，产出 -8%', spirit: '碾碎一切' },
    f_r5: { faction: 'steel', branch: 'econ', name: '军工优先令', days: 4, effects: { unitCost: -0.12, income: -0.05 }, desc: '单位造价 -12%，产出 -5%', spirit: '炮弹比面包重要' },
    f_r6: { faction: 'steel', branch: 'econ', name: '战利品回收', days: 5, req: ['f_r5'], effects: { income: 0.14 }, desc: '全部资源产出 +14%', spirit: '拆解战场' },
    f_r7: { faction: 'steel', branch: 'econ', name: '奴隶工坊', days: 6, req: ['f_r6'], effects: { income: 0.16, mpCap: -0.08 }, desc: '产出 +16%，人力上限 -8%', spirit: '压榨到底' },
    f_r8: { faction: 'steel', branch: 'diplo', name: '战争威慑', days: 4, effects: { truceCost: -0.20, landAtk: 0.05 }, desc: '停战费用 -20%，陆军攻击 +5%', spirit: '炮口外交' },
    f_r9: { faction: 'steel', branch: 'diplo', name: '焦土令', days: 5, req: ['f_r8'], effects: { landAtk: 0.10, seaAtk: 0.05 }, desc: '陆军攻击 +10%，海军攻击 +5%', spirit: '不留一砖一瓦' },
    f_r10: { faction: 'steel', branch: 'diplo', name: '大陆焚毁计划', days: 7, req: ['f_r9'], effects: { landAtk: 0.10, airAtk: 0.10, income: -0.05 }, desc: '陆空攻击 +10%，产出 -5%', spirit: '废土统一' },

    /* —— 环礁同盟（海军贸易）—— */
    f_s1: { faction: 'reef', branch: 'econ', name: '远洋商约', days: 4, effects: { income: 0.15 }, desc: '全部资源产出 +15%', spirit: '商路即国运' },
    f_s2: { faction: 'reef', branch: 'econ', name: '关税壁垒', days: 4, req: ['f_s1'], effects: { income: 0.08, truceCost: -0.10 }, desc: '产出 +8%，停战费用 -10%', spirit: '贸易保护' },
    f_s3: { faction: 'reef', branch: 'econ', name: '深港造船', days: 5, req: ['f_s1'], effects: { unitCost: -0.08, seaAtk: 0.06 }, desc: '单位造价 -8%，海军攻击 +6%', spirit: '龙骨不息' },
    f_s4: { faction: 'reef', branch: 'econ', name: '环礁金库', days: 7, req: ['f_s2'], effects: { income: 0.22 }, desc: '全部资源产出 +22%', spirit: '富甲四海' },
    f_s5: { faction: 'reef', branch: 'army', name: '岸防工事', days: 4, effects: { landCost: -0.08 }, desc: '陆军造价 -8%', spirit: '守滩头' },
    f_s6: { faction: 'reef', branch: 'army', name: '海军陆战队', days: 5, req: ['f_s5'], effects: { seaAtk: 0.12, landAtk: 0.06 }, desc: '海军攻击 +12%，陆军攻击 +6%', spirit: '抢滩登陆' },
    f_s7: { faction: 'reef', branch: 'army', name: '航母打击群', days: 7, req: ['f_s6'], effects: { seaAtk: 0.10, airAtk: 0.12 }, desc: '海军攻击 +10%，空军攻击 +12%', spirit: '制海制空' },
    f_s8: { faction: 'reef', branch: 'diplo', name: '外交豁免', days: 4, effects: { truceCost: -0.35 }, desc: '停战费用 -35%', spirit: '银弹外交' },
    f_s9: { faction: 'reef', branch: 'diplo', name: '共同防务', days: 5, req: ['f_s8'], effects: { landAtk: 0.05, seaAtk: 0.05, airAtk: 0.05 }, desc: '三军攻击 +5%', spirit: '同盟条约' },
    f_s10: { faction: 'reef', branch: 'diplo', name: '海洋霸权', days: 7, req: ['f_s9'], effects: { seaAtk: 0.15, income: 0.08 }, desc: '海军攻击 +15%，产出 +8%', spirit: '七海称雄' },

    /* —— 腐化蜂群（廉价爆兵）—— */
    f_c1: { faction: 'swarm', branch: 'army', name: '孢子增殖', days: 3, effects: { mpCap: 0.20, landCost: -0.10 }, desc: '人力上限 +20%，陆军造价 -10%', spirit: '数量即真理' },
    f_c2: { faction: 'swarm', branch: 'army', name: '蜕壳甲质', days: 4, req: ['f_c1'], effects: { landAtk: 0.08, landCost: -0.05 }, desc: '陆军攻击 +8%，造价 -5%', spirit: '甲壳硬化' },
    f_c3: { faction: 'swarm', branch: 'army', name: '酸液腺体', days: 5, req: ['f_c2'], effects: { landAtk: 0.14 }, desc: '陆军攻击 +14%', spirit: '腐蚀一切' },
    f_c4: { faction: 'swarm', branch: 'army', name: '百万虫潮', days: 7, req: ['f_c3'], effects: { mpCap: 0.30, landCost: -0.15, income: -0.10 }, desc: '人力上限 +30%，造价 -15%，产出 -10%', spirit: '虫海淹没大地' },
    f_c5: { faction: 'swarm', branch: 'econ', name: '菌毯固氮', days: 4, effects: { income: 0.10 }, desc: '全部资源产出 +10%', spirit: '菌毯滋养' },
    f_c6: { faction: 'swarm', branch: 'econ', name: '吞噬回收', days: 5, req: ['f_c5'], effects: { unitCost: -0.10, income: 0.06 }, desc: '单位造价 -10%，产出 +6%', spirit: '食腐循环' },
    f_c7: { faction: 'swarm', branch: 'econ', name: '巢穴矿脉', days: 6, req: ['f_c6'], effects: { income: 0.16, oilUpkeep: -0.10 }, desc: '产出 +16%，油料维护 -10%', spirit: '地脉同化' },
    f_c8: { faction: 'swarm', branch: 'diplo', name: '信息素恐吓', days: 4, effects: { truceCost: -0.25, landAtk: 0.05 }, desc: '停战费用 -25%，陆军攻击 +5%', spirit: '以恐惧为语言' },
    f_c9: { faction: 'swarm', branch: 'diplo', name: '虫巢扩张', days: 5, req: ['f_c8'], effects: { mpCap: 0.12, landCost: -0.05 }, desc: '人力上限 +12%，造价 -5%', spirit: '巢穴蔓延' },
    f_c10: { faction: 'swarm', branch: 'diplo', name: '终末进化', days: 7, req: ['f_c9'], effects: { landAtk: 0.12, mpCap: 0.15, income: -0.05 }, desc: '攻击 +12%，人力上限 +15%，产出 -5%', spirit: '吞天噬地' }
  };

  /* ---------------- 可选国家（玩家扮演） ----------------
     每个 = 设定 + 颜色 + 专属国策树 + 国家技能。
     选定后玩家侧展示换皮；AI 若与所选国家同源，改用 altName 变体。 */
  RW.NATIONS = {
    anvil: {
      id: 'anvil', name: '铁砧联邦', en: 'IRON ANVIL FEDERATION', short: '铁砧', color: '#4fc3f7', soft: 'rgba(79,195,247,.16)', text: '#bfe9ff',
      lore: '旧时代的工业遗产守护者，靠矿脉与流水线站稳脚跟。三军均衡，根基扎实，是这片大陆上最后的秩序。',
      goal: '把赤锈与暮紫从大陆上抹去。',
      style: '均衡工业 · 三军通用 · 经济稳健',
      branchName: { army: '国防路线', econ: '工业路线', diplo: '外交路线' },
      skill: { name: '紧急动员', glyph: '动', cd: 14, desc: '立即获得 300金 120能 80油，人力补充 +30%（1 日）', kind: 'mobilize' }
    },
    steel: {
      id: 'steel', name: '钢誓军团', en: 'IRON VOW LEGION', short: '钢誓', color: '#ff6b5e', soft: 'rgba(255,107,94,.16)', text: '#ffd2cd',
      lore: '焊死在坦克里的狂信徒，信奉装甲与焦土。他们不需要胜利，只需要碾过去。',
      goal: '碾碎旧秩序，让整片大陆只剩履带印。',
      style: '装甲洪流 · 陆军极强 · 经济向战',
      branchName: { army: '装甲路线', econ: '军工路线', diplo: '焦土路线' },
      skill: { name: '钢铁洪流', glyph: '钢', cd: 16, desc: '5 个月内陆军攻击 +25%、单位造价 -15%', kind: 'steel' }
    },
    reef: {
      id: 'reef', name: '环礁同盟', en: 'REEF ALLIANCE', short: '环礁', color: '#b98bff', soft: 'rgba(185,139,255,.16)', text: '#e6d8ff',
      lore: '海岸线上的商人议会，用金库和舰队说话。买得到的一切，何必去抢？——但舰队也从来没闲着。',
      goal: '控制所有港口与航线，用金库和舰队锁死大陆。',
      style: '海军贸易 · 经济最富 · 制海制空',
      branchName: { army: '岸防路线', econ: '远洋路线', diplo: '同盟路线' },
      skill: { name: '潮汐封锁', glyph: '潮', cd: 16, desc: '5 个月内海军攻击 +30%、资源产出 +10%', kind: 'tide' }
    },
    swarm: {
      id: 'swarm', name: '腐化蜂群', en: 'CORRUPTED SWARM', short: '蜂群', color: '#7dff9d', soft: 'rgba(125,255,157,.14)', text: '#d8ffe3',
      lore: '没有工厂，没有外交，只有地底深处缓缓苏醒的它们。开局潜伏无领地，第 6 月自中立区破土而出，此后每 4 个月虫潮自涌——用无穷的数量淹没大陆。',
      goal: '从地底涌出，把一切工厂与旗帜淹没。',
      style: '天灾蜂潮 · 开局潜伏 · 定期免费爆兵',
      branchName: { army: '虫潮路线', econ: '菌毯路线', diplo: '扩张路线' },
      skill: { name: '孢子增殖', glyph: '孢', cd: 12, desc: '立即孵化 2 支免费虫巢编制（需已进场），3 个月内单位造价 -20%', kind: 'spawn' }
    }
  };
  /* 玩家选 A 国后，AI 同源阵营的变体名与配色 */
  RW.NATION_AI_VARIANT = {
    steel: { name: '赤锈军阀', short: '军阀', color: '#c25048', soft: 'rgba(194,80,72,.16)', text: '#ffc4bf' },
    reef:  { name: '暮紫残部', short: '残部', color: '#8f74cc', soft: 'rgba(143,116,204,.16)', text: '#d9ccf5' },
    swarm: { name: '野生蜂群', short: '野蜂', color: '#59c97a', soft: 'rgba(89,201,122,.14)', text: '#c9f2d5' }
  };

  /* ---------------- 省份名池 ---------------- */
  RW.PROV_NAMES = [
    '铁砧城', '北岭', '灰烬原', '锈水湾', '黑石岗', '赤砂地', '旧铸城', '碎铁丘',
    '铜钟镇', '南港', '白炉', '断桥', '霜谷', '灰鲸湾', '硫磺谷', '东岗',
    '双塔', '沉船滩', '锡林', '乱石原', '熔渣湖', '黄昏港', '风蚀台', '黑铁岭',
    '无名港', '北礁', '旧都', '红锈滩', '终末台', '废铁湾', '赤塔', '雾港', '铁幕站'
  ];
})();
