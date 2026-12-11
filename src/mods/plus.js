;window.__SXSEG='mods/plus.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - modules/Misc/AutoReport.js
 *   - modules/Plus/PlusPack.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== modules/Misc/AutoReport.js ===== */
try{

/*
 * AutoReport —— 自动举报对面玩家
 *
 * 依据 v58044 源码：房间举报接口是 RoomService.api("/api/rooms/{code}/report")，
 * 参数 { key, from, target, reason, text }，reason 取值 cheat / abuse / grief / other。
 * 只有 P2P 房间模式（game.net.room）才有这个入口，天梯排位没有对应接口。
 *
 * 这里只声明界面，执行在 extension/erosclient-game.js 的 stepAutoReport。
 */
(() => {
  'use strict';

  register({
    name: 'AutoReport',
    desc: 'Reports players in the current room',
    cat: 'Misc',
    nm: { l: 'autoreport', ls: 'autoreport', n: 'AutoReport', ns: 'AutoReport' },
    disp: '',
    settings: [
      { t: 's', n: 'Interval Sec', k: 'interval', d: '两次举报之间的间隔', v: 15, min: 5, max: 120, step: 1 },
      { t: 's', n: 'Max Reports', k: 'maxReports', d: '单局最多举报几个', v: 5, min: 1, max: 20, step: 1 },
      { t: 'e', n: 'Reason', k: 'reason', d: '举报原因', v: 0, vals: ['Cheat', 'Other'] },
      { t: 'b', n: 'Include Note', k: 'note', d: '附带一句说明', v: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/AutoReport.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/AutoReport.js: '+(_e&&_e.message));}

/* ===== modules/Plus/PlusPack.js ===== */
try{

/*
 * ErosClient Plus —— 客户端功能扩展包（UI 侧声明）
 *
 * 走独立通道 erosclient-plus，与既有 erosclient-combat / erosclient-config / erosclient-esp
 * 完全隔离：本包只负责把开关与设置下发到游戏 iframe，实际执行在
 * extension/erosclient-plus.js 里按 step 挂载。
 *
 * 设置项格式与 register()/settings-plus.js 严格一致：
 *   { t:'b'|'s'|'e', n:显示名, k:配置键, d:说明, v:默认, min,max,step, vals }
 * 配置键 k 必须与 erosclient-plus.js 里 num(id,'键',默认) 的键逐字相同。
 */
(() => {
  'use strict';

  const K = window.ErosClientKit;

  if (!K || typeof K.define !== 'function') {
    return;
  }

  if (window.__erosclientPlusPack) {
    return;
  }

  window.__erosclientPlusPack = '1.5';

  const CH = 'erosclient-plus';

  // ---------------------------------------------------------------------------
  // Combat
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Combat',
    modules: [
      {
        id: 'autototem',
        name: 'AutoTotem',
        desc: '血量低于阈值自动把不死图腾换到副手或主手',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger HP', k: 'health', v: 10, min: 1, max: 20, step: 1 },
          { t: 'b', n: 'Offhand', k: 'slot', v: true, d: '开=副手，关=主手' }
        ]
      },
      {
        id: 'autogapple',
        name: 'AutoGapple',
        desc: '低血自动切出面金苹果并进食',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger HP', k: 'health', v: 14, min: 1, max: 20, step: 1 }
        ]
      },
      {
        id: 'autopeal',
        name: 'AutoPearl',
        desc: '低血自动甩末影珍珠脱离',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger HP', k: 'health', v: 8, min: 1, max: 20, step: 1 }
        ]
      },
      // ReachExtend / StepUp 已合并进各自的同名模块（Combat/Extension.js 的 Reach、
      // js/modules-extra.js 的 StepUp）：id 相同会让面板出现两个入口，
      // 且旧版两边共用一套配置键，开一个等于同时开两个。
      {
        id: 'critaura',
        name: 'CritAura',
        desc: '落地即起跳，保持每次挥击都吃跳跃暴击',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Jump Velocity', k: 'jump', v: 0.42, min: 0.2, max: 0.6, step: 0.02 }
        ]
      },
      {
        id: 'noattackcooldown',
        name: 'NoAttackCooldown',
        desc: '攻击冷却压到指定下限，抬高每秒挥击上限',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Cooldown Floor', k: 'floor', v: 0, min: 0, max: 10, step: 1 }
        ]
      },
      {
        id: 'autosword',
        name: 'AutoSword',
        desc: '自动切到背包里伤害最高的武器',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Always Best', k: 'all', v: true, d: '开=总是拿最强，关=仅比当前更强时换' }
        ]
      },
      {
        id: 'breakboost',
        name: 'BreakBoost',
        desc: '挖掘速度倍率，一次判定挖掉多倍进度',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Multiplier', k: 'speed', v: 3, min: 1, max: 20, step: 1 }
        ]
      }
    ]
  });

  // ---------------------------------------------------------------------------
  // Movement
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Movement',
    modules: [
      {
        id: 'safewalk',
        name: 'SafeWalk',
        desc: '走到方块边缘自动刹停，不会踩空',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Probe Distance', k: 'probe', v: 0.45, min: 0.2, max: 1.2, step: 0.05 }
        ]
      },
      {
        id: 'fastfall',
        name: 'FastFall',
        desc: '下落过程持续加速，快速落地',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Accel', k: 'accel', v: 0.08, min: 0.01, max: 0.4, step: 0.01 }
        ]
      },
      {
        id: 'autojump',
        name: 'AutoJump',
        desc: '正前方有障碍自动起跳翻越',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Jump Velocity', k: 'height', v: 0.42, min: 0.2, max: 0.6, step: 0.02 }
        ]
      },
      {
        id: 'sprintjump',
        name: 'SprintJump',
        desc: '起跳时强制保持疾跑，保留加速加成',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Jump Velocity', k: 'height', v: 0.42, min: 0.2, max: 0.6, step: 0.02 }
        ]
      },
      {
        id: 'antivoid',
        name: 'AntiVoid',
        desc: '掉到设定高度以下自动上拉，防止掉出世界',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger Y', k: 'y', v: -60, min: -128, max: 64, step: 1 },
          { t: 's', n: 'Lift', k: 'lift', v: 1.4, min: 0.4, max: 3, step: 0.1 }
        ]
      }
    ]
  });

  // ---------------------------------------------------------------------------
  // Player
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Player',
    modules: [
      {
        id: 'autoeat',
        name: 'AutoEat',
        desc: '饥饿值低于阈值自动切出食物进食',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger Food', k: 'food', v: 14, min: 1, max: 20, step: 1 }
        ]
      },
      {
        id: 'autorespawn',
        name: 'AutoRespawn',
        desc: '死亡后自动重生，不用点确认',
        defaultOn: false,
        settings: []
      },
      {
        id: 'nohunger',
        name: 'NoHunger',
        desc: '冻结饥饿、饱和与消耗值',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Lock Food', k: 'food', v: 20, min: 0, max: 20, step: 1 },
          { t: 's', n: 'Lock Saturation', k: 'saturation', v: 20, min: 0, max: 20, step: 1 }
        ]
      },
      {
        id: 'armorswap',
        name: 'ArmorSwap',
        desc: '自动把护甲值最高的四件装备到身上',
        defaultOn: false,
        settings: []
      },
      {
        id: 'autotool',
        name: 'AutoTool',
        desc: '挖掘时自动换到对应材质最高等级的工具',
        defaultOn: false,
        settings: []
      },
      {
        id: 'fastplace',
        name: 'FastPlace',
        desc: '放置与使用冷却归零，连续摆放不卡手',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Clear Use Cooldown', k: 'use', v: true }
        ]
      }
    ]
  });

  // ---------------------------------------------------------------------------
  // Misc
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Misc',
    modules: [
      /* Nuker / Scaffold 已合并到 Plus/DeepPack.js（真实实现在 extension/erosclient-deep.js：
         breakBlock / placeAt + ACF 闸门 + 单机限定）。这里不再重复声明，
         否则同 id 会有两套设置项互相覆盖。 */
      {
        id: 'autofish',
        name: 'AutoFish',
        desc: '手持鱼竿自动循环收放杆',
        defaultOn: false,
        settings: []
      },
      {
        id: 'autolight',
        name: 'AutoLight',
        desc: '周围过暗自动插火把',
        defaultOn: false,
        settings: []
      },
      {
        id: 'portaltracker',
        name: 'PortalTracker',
        desc: '记录走过的传送门坐标并显示在 HUD',
        defaultOn: false,
        settings: []
      }
    ]
  });

  // ---------------------------------------------------------------------------
  // Visual（文本 HUD 类，画在游戏 iframe 内的 #erosclient-plus-hud）
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Visual',
    modules: [
      {
        id: 'infohud',
        name: 'InfoHud',
        desc: '显示坐标、维度、帧率与血量',
        defaultOn: false,
        settings: []
      },
      {
        id: 'crosshairinfo',
        name: 'CrosshairInfo',
        desc: '显示准星指向的方块或实体',
        defaultOn: false,
        settings: []
      },
      {
        id: 'mobalert',
        name: 'MobAlert',
        desc: '列出附近敌对生物与距离',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Range', k: 'range', v: 18, min: 4, max: 48, step: 1 }
        ]
      },
      {
        id: 'raidalert',
        name: 'RaidAlert',
        desc: '袭击进行中时在 HUD 提示',
        defaultOn: false,
        settings: []
      },
      {
        id: 'dragonstatus',
        name: 'DragonStatus',
        desc: '显示末影龙剩余血量与存活状态',
        defaultOn: false,
        settings: []
      },
      {
        id: 'spawneresp',
        name: 'SpawnerESP',
        desc: '列出附近刷怪笼坐标与距离',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Range', k: 'range', v: 32, min: 8, max: 64, step: 4 }
        ]
      }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Plus/PlusPack.js')}catch(_){};__SX_ERRS.push('SEG@modules/Plus/PlusPack.js: '+(_e&&_e.message));}

;try{window.__SX_SEGS.push('mods/plus.js')}catch(_){}
