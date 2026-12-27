;window.__SXSEG='ui/settings.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - js/settings-plus.js
 *   - js/modules-extra.js
 *   - js/settings-extra.js
 *   - js/modules-more.js
 *   - js/modules-gap.js
 *   - js/augment.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== js/settings-plus.js ===== */
/*
 * 设置项扩充（重点）
 *
 * 两层：
 *   1. 通用层 —— 给全部模块加统一能力项（延迟生效、控制台反馈），由 erosclient-game.js 统一执行
 *   2. 专用层 —— 按模块补各自的能力参数，每一项在游戏侧都有对应读取
 *
 * 字段：{ t:'b'|'s'|'e', n:显示名, k:配置键, d:说明, v:默认, min/max/step, vals }
 * 已有同名项时只补 k，不重复添加。
 */
(() => {
  'use strict';

  if (typeof RAW_MODULES === 'undefined' || !Array.isArray(RAW_MODULES)) {
    return;
  }

  // ── 通用层：所有模块都加
  const COMMON = [
  ];

  // ── 专用层
  const SPECIAL = {
    AimBot: [
      { t: 'b', n: 'Vis Check', k: 'visCheck', d: '只锁视线内目标', v: 0 },
      { t: 'e', n: 'Priority', k: 'priority', d: 'Distance 最近 / Health 血少 / Crossfire 准星最接近', v: 0, vals: ['Distance', 'Health', 'Crossfire'] },
      { t: 'e', n: 'Aim Part', k: 'aimPart', d: '锁定部位', v: 0, vals: ['Head', 'Chest', 'Feet'] },
      { t: 'b', n: 'Auto Shoot', k: 'autoShoot', d: '锁上就开火', v: 0 },
      { t: 's', n: 'FOV', k: 'fov', d: '触发的视角范围', v: 180, min: 1, max: 180, step: 1 },
      { t: 's', n: 'Range', k: 'aimDist', d: '最大锁定距离', v: 64, min: 2, max: 128, step: 1 },
      { t: 's', n: 'Lock Speed', k: 'aimSpeed', d: '锁定速度，越大越硬', v: 45, min: 1, max: 120, step: 1 },
      { t: 's', n: 'Max Step', k: 'aimMaxStep', d: '每帧最大转角（度），防止甩头', v: 60, min: 1, max: 180, step: 1 }
    ],
    Aura: [
      { t: 's', n: 'Range', k: 'range', v: 4.2, min: 1, max: 8, step: 0.1 },
      { t: 's', n: 'Smooth', k: 'smooth', d: '转向平滑度', v: 12, min: 1, max: 60, step: 1 },
      { t: 'e', n: 'Priority', k: 'priority', d: 'Distance 最近 / Health 血少 / Crossfire 准星最接近', v: 0, vals: ['Distance', 'Health', 'Crossfire'] },
      { t: 'b', n: 'Through Walls', k: 'walls', v: 0 },
      { t: 's', n: 'CPS', k: 'cps', v: 12, min: 1, max: 20, step: 1 },
      { t: 's', n: 'Max Targets', k: 'maxTargets', v: 1, min: 1, max: 6, step: 1 },
      { t: 'b', n: 'Auto Attack', k: 'autoAttack', d: '自动出手，关掉只转视角', v: 1 },
      { t: 'b', n: 'Silent Aim', k: 'silent', d: '不瞄准自动打：视角完全不动，直接对目标结算（服务端/P2P 无视线校验）', v: 0 },
      { t: 'b', n: 'Silent Swing', k: 'silentSwing', d: '静默出手：只结算不播挥臂动画', v: 1 },
      { t: 's', n: 'Silent Range', k: 'netRange', d: '无视线路径的出手距离，仍受 ACF 距离闸约束', v: 3.5, min: 1, max: 8, step: 0.1 }
    ],
    KillAura: [
      { t: 's', n: 'Range', k: 'range', v: 4.5, min: 1, max: 16, step: 0.5 },
      { t: 'b', n: 'Auto Attack', k: 'autoAttack', d: '自动出手', v: 1 },
      { t: 'e', n: 'Priority', k: 'priority', d: 'Distance 最近 / Health 血少 / Crossfire 准星最接近', v: 0, vals: ['Distance', 'Health', 'Crossfire'] },
      { t: 's', n: 'CPS', k: 'cps', v: 12, min: 1, max: 20, step: 1 },
      { t: 's', n: 'Max Targets', k: 'maxTargets', v: 1, min: 1, max: 10, step: 1 },
      { t: 'b', n: 'Through Walls', k: 'walls', v: 0 },
      { t: 'b', n: 'Auto Attack', k: 'autoAttack', d: '自动出手', v: 1 }
    ],
    InfiniteAura: [
      { t: 's', n: 'CPS', k: 'cps', v: 20, min: 1, max: 20, step: 1 },
      { t: 'e', n: 'Priority', k: 'priority', d: 'Distance 最近 / Health 血少 / Crossfire 准星最接近', v: 0, vals: ['Distance', 'Health', 'Crossfire'] },
      { t: 's', n: 'Max Targets', k: 'maxTargets', v: 6, min: 1, max: 20, step: 1 },
      { t: 'b', n: 'Auto Attack', k: 'autoAttack', v: 1 }
    ],
    TriggerBot: [
      { t: 's', n: 'Range', k: 'range', v: 4.5, min: 1, max: 12, step: 0.5 },
      { t: 's', n: 'CPS', k: 'cps', v: 12, min: 1, max: 20, step: 1 },
      { t: 'b', n: 'Wall Check', k: 'wallCheck', v: 1 },
      { t: 'b', n: 'Auto Attack', k: 'autoAttack', d: '准星内自动出手', v: 1 }
    ],
    AutoFire: [
      { t: 's', n: 'Range', k: 'range', v: 8, min: 2, max: 64, step: 1 },
      { t: 's', n: 'CPS', k: 'cps', v: 12, min: 1, max: 20, step: 1 },
      { t: 'b', n: 'Through Walls', k: 'walls', v: 0 },
      { t: 's', n: 'FOV', k: 'fov', d: '准星锥角度', v: 6, min: 1, max: 90, step: 1 }
    ],
    Reach: [
      { t: 's', n: 'Range', k: 'range', v: 6, min: 3, max: 32, step: 0.5 },
      { t: 's', n: 'CPS', k: 'cps', v: 10, min: 1, max: 20, step: 1 },
      { t: 'b', n: 'Through Walls', k: 'walls', v: 0 },
      { t: 'b', n: 'Only Clicking', k: 'onlyClick', d: '按住左键才生效', v: 1 }
    ],
    HitBox: [
      { t: 's', n: 'Scale', k: 'scale', d: '命中盒放大倍数', v: 1.6, min: 1, max: 4, step: 0.1 }
    ],
    AntiBot: [
      { t: 's', n: 'Stationary Ms', k: 'stillMs', d: '多久没动算假人', v: 1500, min: 200, max: 10000, step: 100 },
      { t: 'b', n: 'Require Movement', k: 'needMove', v: 1 },
      { t: 'b', n: 'Ignore Named', k: 'ignoreNamed', d: '过滤名字像 bot 的', v: 0 },
      { t: 'b', n: 'Ignore Invisible', k: 'ignoreInvisible', v: 1 },
      { t: 's', n: 'Min Health', k: 'minHealth', d: '低于这个血量当假人', v: 0, min: 0, max: 40, step: 1 }
    ],
    BackTrack: [
    ],
    ForwardTrack: [
      { t: 's', n: 'Lead Ms', k: 'lead', d: '提前量', v: 100, min: 0, max: 500, step: 10 },
      { t: 's', n: 'Smooth', k: 'smooth', v: 8, min: 1, max: 60, step: 1 },
      { t: 'b', n: 'Auto Aim', k: 'aim', d: '自动把视角带过去', v: 1 }
    ],
    BulletPredict: [
      { t: 's', n: 'CPS', k: 'cps', v: 12, min: 1, max: 20, step: 1 },
      { t: 'b', n: 'Draw Point', k: 'draw', d: '在预判点画标记', v: 1 }
    ],
    Criticals: [
      { t: 'e', n: 'Mode', k: 'mode', v: 0, vals: ['Packet', 'Jump'] }
    ],
    GunTweaks: [
      { t: 'b', n: 'Infinite Ammo', k: 'inf', v: 1 },
      { t: 'b', n: 'No Recoil', k: 'recoil', v: 1 },
      { t: 'b', n: 'No Spread', k: 'spread', v: 1 },
      { t: 'b', n: 'One Shot', k: 'oneshot', v: 0 }
    ],
    OneShot: [
      { t: 's', n: 'Damage', k: 'damage', d: '写进枪械表的伤害值', v: 999, min: 20, max: 9999, step: 10 },
      { t: 'b', n: 'Cheat Flag', k: 'cheat', d: '同时打开 xzguns 的 oneshot 判定', v: 1 },
      { t: 'b', n: 'Restore On Disable', k: 'restore', v: 1 }
    ],
    ESP: [
      { t: 's', n: 'Range', k: 'range', v: 64, min: 4, max: 200, step: 2 },
      { t: 's', n: 'Box Ratio', k: 'ratio', v: 0.45, min: 0.2, max: 1, step: 0.05 },
      { t: 'b', n: 'Health Bar', k: 'health', v: 1 },
      { t: 'b', n: 'Distance', k: 'distance', v: 1 },
      { t: 'b', n: 'Name', k: 'name', v: 0 },
      { t: 'b', n: 'Tracer', k: 'tracer', d: '从准星拉线到目标', v: 0 },
      { t: 'b', n: 'Rainbow', k: 'rainbow', v: 0 }
    ],
    ESP2D: [
      { t: 's', n: 'Range', k: 'maxDistance', v: 64, min: 4, max: 200, step: 2 },
      { t: 's', n: 'Fill Alpha', k: 'alpha', d: '填充透明度', v: 20, min: 0, max: 100, step: 5 }
    ],
    Derp: [
      { t: 's', n: 'Yaw Amp', k: 'yaw', v: 25, min: 0, max: 180, step: 1 },
      { t: 's', n: 'Speed', k: 'speed', d: '抖动频率', v: 6, min: 0.5, max: 30, step: 0.5 }
    ],
    ThirdPersonView: [
      { t: 'e', n: 'Mode', k: 'mode', d: '背后 / 正面', v: 0, vals: ['Back', 'Front'] },
      { t: 'b', n: 'Lock', k: 'lock', d: '锁住视角', v: 1 },
      { t: 'b', n: 'Hide Self Model', k: 'hideSelf', v: 0 },
      { t: 'b', n: 'Restore On Disable', k: 'restore', v: 1 }
    ],
    HeadHide: [
      { t: 'e', n: 'Mode', k: 'mode', d: '生效视角', v: 0, vals: ['Third Person', 'Always'] },
      { t: 'b', n: 'Keep Hat', k: 'hat', v: 0 },
      { t: 'b', n: 'Hide Face Layer', k: 'face', v: 1 },
      { t: 'b', n: 'Only While Aiming', k: 'aiming', v: 0 },
      { t: 'b', n: 'Restore On Disable', k: 'restore', v: 1 }
    ],
    FreeCam: [
      { t: 's', n: 'Distance', k: 'distance', v: 3, min: 0.5, max: 16, step: 0.5 }
    ],
    NoRotate: [
      { t: 'b', n: 'Keep Yaw', k: 'yaw', v: 1 },
      { t: 'b', n: 'Keep Pitch', k: 'pitch', v: 1 },
      { t: 's', n: 'Tolerance', k: 'tolerance', v: 0.05, min: 0.001, max: 1, step: 0.001 }
    ],
    Teams: [
      { t: 'b', n: 'Use Engine Teams', k: 'engine', d: '读游戏下发的队伍表（每局自动更新）', v: 1 },
      { t: 'b', n: 'Use Names', k: 'useNames', d: '白名单兜底', v: 1 },
      { t: 'b', n: 'Same Name Prefix', k: 'samePrefix', d: '同前缀算同队', v: 0 },
      { t: 'b', n: 'Ignore Teammates', k: 'ignore', v: 1 }
    ],
    AutoDisconnect: [
      { t: 's', n: 'Health Threshold', k: 'health', v: 6, min: 1, max: 20, step: 0.5 },
      { t: 's', n: 'Enemy Range', k: 'enemyRange', v: 6, min: 1, max: 32, step: 0.5 },
      { t: 'b', n: 'Disconnect On Health', k: 'useHealth', v: 1 },
      { t: 'b', n: 'Only Multiplayer', k: 'onlineOnly', v: 1 }
    ],
    Timer: [
      { t: 's', n: 'Speed', k: 'speed', v: 1.2, min: 0.2, max: 5, step: 0.05 },
      { t: 'b', n: 'Attack Cooldown', k: 'attack', v: 1 },
      { t: 'b', n: 'World Time', k: 'world', v: 0 }
    ],
    MidClick: [
      { t: 'e', n: 'Action', k: 'action', v: 0, vals: ['Drop', 'Use', 'Attack', 'Jump'] },
      { t: 's', n: 'Cooldown Ms', k: 'cooldown', v: 200, min: 0, max: 2000, step: 50 }
    ],
    Fly: [
      { t: 's', n: 'Speed', k: 'speed', v: 6, min: 0.5, max: 30, step: 0.5 },
      { t: 's', n: 'Vertical', k: 'vertical', v: 4, min: 0, max: 20, step: 0.5 },
      { t: 'b', n: 'Hover', k: 'hover', d: '松开就悬停', v: 1 },
      { t: 'b', n: 'Anti Kick', k: 'antiKick', v: 1 },
      { t: 'b', n: 'Disable In Water', k: 'noWater', v: 0 }
    ],
    Speed: [
      { t: 's', n: 'Speed', k: 'speed', v: 7, min: 1, max: 30, step: 0.5 },
      { t: 'b', n: 'Multiply', k: 'multiply', v: 0 },
      { t: 'b', n: 'Only On Ground', k: 'onlyGround', v: 0 },
      { t: 'b', n: 'In Water Too', k: 'inWater', v: 1 }
    ],
    BHop: [
      { t: 'b', n: 'Only Forward', k: 'forward', v: 1 },
      { t: 's', n: 'Chance', k: 'chance', v: 100, min: 10, max: 100, step: 5 },
      { t: 's', n: 'Boost Speed', k: 'speed', v: 0, min: 0, max: 20, step: 0.5 }
    ],
    AirJump: [
      { t: 's', n: 'Power', k: 'power', v: 0.42, min: 0.1, max: 2, step: 0.02 },
      { t: 's', n: 'Max Jumps', k: 'max', v: 3, min: 1, max: 20, step: 1 },
      { t: 's', n: 'Cooldown', k: 'cooldown', v: 300, min: 0, max: 2000, step: 50 },
      { t: 'b', n: 'Reset On Ground', k: 'reset', v: 1 }
    ],
    AirSpeed: [
      { t: 's', n: 'Speed', k: 'speed', v: 6, min: 0.5, max: 20, step: 0.2 },
      { t: 's', n: 'Lift', k: 'lift', v: 0, min: -2, max: 2, step: 0.05 }
    ],
    ReverseStep: [
      { t: 's', n: 'Speed', k: 'speed', v: 2, min: 0.5, max: 10, step: 0.1 },
      { t: 'b', n: 'Only Descending', k: 'descend', v: 1 }
    ],
    LongJump: [
      { t: 's', n: 'Power', k: 'power', v: 8, min: 1, max: 30, step: 0.5 },
      { t: 's', n: 'Upward', k: 'upward', v: 0.42, min: 0, max: 2, step: 0.02 },
      { t: 's', n: 'Cooldown', k: 'cooldown', v: 1000, min: 100, max: 10000, step: 100 },
      { t: 'b', n: 'Only On Ground', k: 'onlyGround', v: 1 }
    ],
    Phase: [
      { t: 's', n: 'Speed', k: 'speed', v: 3, min: 0.5, max: 15, step: 0.5 },
      { t: 'b', n: 'Only Sneaking', k: 'sneakOnly', v: 0 }
    ],
    DamageBoost: [
      { t: 's', n: 'Multiplier', k: 'multiplier', v: 0.6, min: 0.1, max: 5, step: 0.1 },
      { t: 's', n: 'Upward', k: 'upward', v: 0.42, min: 0, max: 2, step: 0.02 },
      { t: 'b', n: 'Vertical Boost', k: 'vertical', v: 1 }
    ],
    ServerSneak: [
      { t: 'b', n: 'Force Shift', k: 'force', v: 1 },
      { t: 'b', n: 'Keep Camera High', k: 'camera', v: 1 }
    ],
    Surround: [
      { t: 's', n: 'Radius', k: 'radius', v: 1, min: 1, max: 3, step: 1 },
      { t: 'b', n: 'Only In Combat', k: 'combat', v: 1 }
    ],
    Optimize: [
      { t: 's', n: 'Render Dist', k: 'renderDist', v: 4, min: 2, max: 16, step: 1 },
      { t: 's', n: 'Res Scale', k: 'resScale', v: 0.85, min: 0.5, max: 1.4, step: 0.05 },
      { t: 's', n: 'Shaders', k: 'shaders', v: 0, min: 0, max: 3, step: 1 },
      { t: 's', n: 'Max FPS', k: 'maxFps', v: 60, min: 0, max: 240, step: 5 },
      { t: 'b', n: 'Fast Graphics', k: 'fastGraphics', v: 1 },
      { t: 'b', n: 'Clouds', k: 'clouds', v: 0 },
      { t: 'b', n: 'Bobbing', k: 'bobbing', v: 0 },
      { t: 'b', n: 'Dyn Resolution', k: 'dynRes', v: 1 },
      { t: 'b', n: 'Kill Particles', k: 'particles', v: 1 },
      { t: 'b', n: 'Kill PerfMon', k: 'perfmon', v: 1 },
      { t: 's', n: 'FOV Effects', k: 'fovEffects', d: '冲刺/受伤的视场变化', v: 0, min: 0, max: 1, step: 1 },
      { t: 's', n: 'Chunk Budget', k: 'chunkBudget', d: '每帧区块更新上限', v: 10, min: 2, max: 30, step: 1 },
      { t: 'b', n: 'No Weather', k: 'weather', d: '关掉雨雪', v: 1 },
      { t: 'b', n: 'Freeze Time', k: 'freezeTime', d: '冻结世界时间，省光照重算', v: 0 }
    ],
    Cosmetic: [
      { t: 's', n: 'Target Level', k: 'level', v: 999, min: 1, max: 999, step: 1 },
      { t: 'b', n: 'Auto Upgrade', k: 'auto', v: 1 },
      { t: 'b', n: 'Try Equip', k: 'equip', v: 0 },
      { t: 'e', n: 'Equip Slot', k: 'slot', v: 0, vals: ['ar', 'smg', 'sniper', 'pistol', 'shotgun'] },
      { t: 's', n: 'Poll Ms', k: 'poll', v: 2000, min: 500, max: 10000, step: 100 }
    ],
    AutoReport: [
      { t: 's', n: 'Interval Sec', k: 'interval', v: 15, min: 5, max: 120, step: 1 },
      { t: 's', n: 'Max Reports', k: 'maxReports', v: 5, min: 1, max: 20, step: 1 },
      { t: 'e', n: 'Reason', k: 'reason', v: 0, vals: ['Cheat', 'Other'] },
      { t: 'b', n: 'Include Note', k: 'note', v: 1 }
    ],
    Friends: [
      { t: 's', n: 'Max Entries', k: 'max', v: 100, min: 5, max: 500, step: 5 },
      { t: 'b', n: 'Enabled Filter', k: 'filter', v: 1 }
    ],
    AntiDetect: [
      { t: 's', n: 'Poll Ms', k: 'poll', v: 1000, min: 200, max: 10000, step: 100 },
      { t: 'b', n: 'Report To Console', k: 'console', v: 1 }
    ],
    NoPacket: [
      { t: 'b', n: 'Block Attack', k: 'attack', v: 0 },
      { t: 'b', n: 'Block Swing', k: 'swing', v: 0 },
      { t: 'b', n: 'Block Chat', k: 'chat', v: 0 },
      { t: 'b', n: 'Block Move', k: 'move', v: 0 }
    ],
    AutoQueue: [
      { t: 's', n: 'Interval Ms', k: 'interval', v: 2000, min: 500, max: 20000, step: 100 },
      { t: 's', n: 'Max Attempts', k: 'attempts', v: 10, min: 1, max: 100, step: 1 }
    ],
    StaffAlert: [
      { t: 's', n: 'Poll Ms', k: 'poll', v: 1500, min: 200, max: 10000, step: 100 },
      { t: 'b', n: 'Sound Alert', k: 'sound', v: 1 }
    ],
    KillSuit: [
      { t: 's', n: 'Volume', k: 'volume', v: 55, min: 0, max: 100, step: 5 },
      { t: 's', n: 'Max Distance', k: 'maxDistance', v: 24, min: 1, max: 128, step: 1 }
    ],
    LoginSpoof: [
      { t: 'b', n: 'Force Super', k: 'super', v: 1 },
      { t: 'b', n: 'Force Logged In', k: 'loggedIn', v: 1 }
    ],
    DeviceSpoof: [
      { t: 's', n: 'CPU Cores', k: 'cores', v: 16, min: 1, max: 64, step: 1 },
      { t: 's', n: 'Device Memory', k: 'memory', v: 16, min: 1, max: 64, step: 1 },
      { t: 'b', n: 'Hide Webdriver', k: 'webdriver', v: 1 }
    ],
    Disaber: [
      { t: 'b', n: 'Hit Checks', k: 'hit', v: 1 },
      { t: 'b', n: 'Move Checks', k: 'move', v: 1 },
      { t: 'b', n: 'Flag Broadcast', k: 'flag', v: 1 },
      { t: 'b', n: 'Telemetry', k: 'telemetry', v: 1 }
    ]
  };

  // ── 分类重映射：方块游戏遗留功能挪到 Sandbox，不再混在 Movement / Player 里
  const SANDBOX = [
    'phase', 'noslowdown', 'surround', 'serversneak', 'autowalk',
    'reversestep', 'airspeed', 'airjump', 'longjump', 'bhop',
    'faststop', 'damageboost', 'antiaim', 'derp', 'timer',
    'midclick', 'norotate'
  ];

  const sandboxSet = new Set(SANDBOX);

  for (const def of RAW_MODULES) {
    if (sandboxSet.has(String(def.name).toLowerCase().replace(/[^a-z0-9]/g, ''))) {
      def.cat = 'Sandbox';
    }
  }

  // 目标判定层：靶场/练习世界的靶子不是 type==='player'，这一层决定谁算目标
const TARGETING = [
  { t: 'e', n: 'Target Mode', k: 'targetMode', d: 'Player 只打玩家 / Living 玩家与活体 / All 除自己全打', v: 1, vals: ['Player', 'Living', 'All'] },
  { t: 'b', n: 'Full Charge', k: 'fullCharge', d: '出手前把蓄力槽拉满，不然高 CPS 只有两成伤害', v: 1 },
  { t: 'b', n: 'Hitbox Shift', k: 'hitboxShift', d: '不转视角也能命中：把命中盒瞬移到射线上', v: 1 },
  { t: 's', n: 'Net Range', k: 'netRange', d: '联机出手距离上限，服务端按近战约 3 格校验，超了就不结算', v: 3.5, min: 1, max: 8, step: 0.1 },
  { t: 'b', n: 'Net Aim', k: 'netAim', d: '联机出手前把身体真转过去，服务端按位姿校验方向', v: 1 },
  { t: 's', n: 'Aim Tolerance', k: 'netAimTol', d: '朝向差角超过这个度数就不出手（度）', v: 20, min: 5, max: 180, step: 1 }
];
for (const tmod of ['AimBot', 'Aura', 'KillAura', 'InfiniteAura', 'TriggerBot', 'AutoFire', 'Reach', 'HitBox']) {
  SPECIAL[tmod] = (SPECIAL[tmod] || []).concat(TARGETING);
}

const added = Object.create(null);

  for (const def of RAW_MODULES) {
    const list = def.settings || [];
    const names = new Set(list.map((s) => s.n));
    let n = 0;

    const push = (item) => {
      if (names.has(item.n)) {
        const hit = list.find((s) => s.n === item.n);

        if (hit && !hit.k) {
          hit.k = item.k;
        }

        return;
      }

      names.add(item.n);
      list.push(item);
      n += 1;
    };

    for (const extra of SPECIAL[def.name] || []) {
      push(extra);
    }

    for (const extra of COMMON) {
      push(extra);
    }

    def.settings = list;
    added[def.name] = n;
  }

  window.__EROSCLIENT_SETTINGS_PLUS = added;
})();

/* ===== js/modules-extra.js ===== */
/**
 * ErosClient 1.0 新增模块（21 个）
 *
 * 全部走 core.js 的 register() 声明式注册，UI 侧 Arraylist / ClickGUI / 设置页自动带出。
 * 游戏侧实现在 extension/erosclient-extra.js，通过 window.__erosclientRegisterStep 挂进主循环，
 * 读取的配置键与这里每一项的 k 严格一一对应。
 *
 * 分类沿用 CATS：[Combat, Movement, Player, Visual, Misc, Sandbox]
 */
(() => {
  'use strict';

  if (typeof register !== 'function') {
    return;
  }

  const B = (n, k, d, v) => ({ t: 'b', n, k, d, v: v ? 1 : 0 });
  const S = (n, k, v, min, max, step, d) => ({ t: 's', n, k, d, v, min, max, step });
  const E = (n, k, vals, v, d) => ({ t: 'e', n, k, d, v: v || 0, vals });

  const MODULES = [
    // ─────────────────────────────────────────────────────────── Combat
    {
      name: 'SilentAim',
      desc: '不转视角直接结算命中，准星原地不动也能打中。',
      cat: 'Combat',
      settings: [
        S('Range', 'range', 6, 1, 32, 0.5, '作用距离'),
        S('CPS', 'cps', 12, 1, 20, 1, '出手频率'),
        S('Max Targets', 'maxTargets', 1, 1, 8, 1, '单帧处理目标数'),
        B('Through Walls', 'walls', '隔墙也打', 0),
        S('FOV Gate', 'fovGate', 0, 0, 180, 1, '只在准星该夹角内出手，0 表示不限'),
        S('Switch Delay', 'switchDelay', 80, 0, 1000, 10, '换目标后的等待（毫秒）'),
        B('Full Charge', 'fullCharge', '出手前把蓄力槽拉满', 1)
      ]
    },
    {
      name: 'MultiAura',
      desc: '一轮出手同时结算多个目标，专治抱团。',
      cat: 'Combat',
      settings: [
        S('Range', 'range', 5.5, 1, 24, 0.5, '作用距离'),
        S('CPS', 'cps', 10, 1, 20, 1, '每轮出手频率'),
        S('Max Targets', 'maxTargets', 3, 1, 12, 1, '每轮同时命中数'),
        B('Through Walls', 'walls', '隔墙也打', 0),
        E('Order', 'order', ['Distance', 'Health', 'Crosshair'], 0, '多目标排序'),
        B('Full Charge', 'fullCharge', '出手前把蓄力槽拉满', 1)
      ]
    },
    {
      name: 'HitSelect',
      desc: '按先手/后手/残血三种策略决定这一刀砍不砍。',
      cat: 'Combat',
      settings: [
        E('Mode', 'mode', ['First', 'Last', 'Health'], 0, 'First 抢先手 / Last 后手 / Health 等残血'),
        S('Min Health', 'minHealth', 0, 0, 20, 0.5, '目标血量低于该值才追加出手'),
        S('Delay', 'delay', 60, 0, 600, 10, '出手前等待（毫秒）'),
        S('Hold', 'hold', 200, 0, 2000, 10, '单次锁定保持（毫秒）'),
        B('Only Killable', 'onlyKillable', '只在能一击带走时出手', 0)
      ]
    },
    {
      name: 'AutoClicker',
      desc: '带抖动与跳帧的自动点击，节奏更像手打。',
      cat: 'Combat',
      settings: [
        S('CPS', 'cps', 10, 1, 20, 1, '点击频率'),
        S('Jitter', 'jitter', 2, 0, 20, 1, '间隔抖动（±毫秒的倍数）'),
        B('Only Holding', 'onlyHold', '仅在手动按住左键时生效', 0),
        S('Drop Chance', 'dropChance', 0, 0, 50, 1, '跳过出手的概率（%）'),
        S('Burst', 'burst', 1, 1, 5, 1, '每次触发的连击数')
      ]
    },
    {
      name: 'TargetStrafe',
      desc: '锁定后绕着目标走，保持最佳攻击角度。',
      cat: 'Combat',
      settings: [
        S('Radius', 'radius', 3, 1, 12, 0.5, '绕圈半径（格）'),
        S('Speed', 'speed', 5, 1, 20, 0.5, '绕圈速度'),
        E('Direction', 'direction', ['Circle', 'Left', 'Right', 'Random'], 0, '绕行方向'),
        B('Jump', 'jump', '绕圈时附加起跳', 0),
        B('Combat Only', 'combat', '仅在有目标时绕圈', 1)
      ]
    },

    // ─────────────────────────────────────────────────────────── Movement
    {
      name: 'StepUp',
      desc: '撞到台阶自动抬升，不用跳。',
      cat: 'Movement',
      settings: [
        S('Height', 'height', 1.05, 0.5, 3, 0.05, '单次抬升高度（格）'),
        B('Only Sprint', 'onlySprint', '仅在疾跑时触发', 0),
        S('Cooldown', 'cooldown', 120, 0, 1000, 10, '两次抬升间隔（毫秒）')
      ]
    },
    {
      name: 'WaterWalk',
      desc: '在水面维持高度，不往下沉。',
      cat: 'Movement',
      settings: [
        S('Lift', 'lift', 0.12, 0, 1, 0.01, '水面支撑速度'),
        B('Surface Only', 'surfaceOnly', '只在接近水面时生效', 1),
        S('Depth', 'depth', 1.5, 0.2, 8, 0.1, '允许触发的水深')
      ]
    },
    {
      name: 'NoSwimDown',
      desc: '水中不被动下沉，可选仅按住下潜键时生效。',
      cat: 'Movement',
      settings: [
        S('Lift', 'lift', 0.12, 0, 1, 0.01, '抵抗下沉的速度'),
        B('Only Shift', 'onlyShift', '仅在按住下潜键时生效', 0)
      ]
    },
    {
      name: 'WallRun',
      desc: '贴墙横移时沿墙加速并小幅爬升。',
      cat: 'Movement',
      settings: [
        S('Speed', 'speed', 4, 0.5, 20, 0.5, '贴墙速度'),
        S('Range', 'range', 0.9, 0.2, 4, 0.1, '墙距判定（格）'),
        S('Vertical', 'vertical', 0.15, 0, 1, 0.01, '贴墙时的上升速度'),
        S('Max Time', 'maxTime', 1200, 100, 6000, 100, '单次贴墙上限（毫秒）')
      ]
    },
    {
      name: 'Moonwalk',
      desc: '倒着走也保持满速，方向键逻辑反转。',
      cat: 'Movement',
      settings: [
        S('Speed', 'speed', 6, 1, 30, 0.5, '倒退速度'),
        B('Only Ground', 'onlyGround', '只在贴地时生效', 1)
      ]
    },

    // ─────────────────────────────────────────────────────────── Player
    {
      name: 'AntiAFK',
      desc: '定时做小动作，避免挂机被踢。',
      cat: 'Player',
      settings: [
        S('Interval', 'interval', 4000, 500, 30000, 100, '动作间隔（毫秒）'),
        E('Mode', 'mode', ['Rotate', 'Move', 'Jump', 'Mixed'], 0, '保持活跃的方式'),
        S('Amount', 'amount', 25, 1, 180, 1, '每次动作幅度'),
        B('Jump', 'jump', '动作里附带起跳', 1)
      ]
    },
    {
      name: 'AutoLook',
      desc: '自动把视角转向最近的敌人，只转视角不动手。',
      cat: 'Player',
      settings: [
        S('Range', 'range', 24, 1, 128, 1, '看向距离'),
        S('Smooth', 'smooth', 4, 0.5, 40, 0.5, '转向速度'),
        S('Max Step', 'maxStep', 6, 0.5, 45, 0.5, '单帧最大转角（度）'),
        B('Ignore Ally', 'ignoreAlly', '不看队友', 1)
      ]
    },
    {
      name: 'ViewLock',
      desc: '锁定俯仰角，压枪或平视时不会飘。',
      cat: 'Player',
      settings: [
        B('Lock Pitch', 'lockPitch', '锁定俯仰角', 1),
        S('Pitch', 'pitch', 0, -89, 89, 1, '锁定的俯仰角（度）'),
        S('Smooth', 'smooth', 6, 1, 40, 0.5, '回正速度')
      ]
    },
    {
      name: 'Spectate',
      desc: '镜头锁在指定目标身上，可定时轮换。',
      cat: 'Player',
      settings: [
        S('Range', 'range', 32, 1, 128, 1, '锁定距离'),
        E('Mode', 'mode', ['Fixed', 'Rotate'], 0, 'Fixed 锁一个 / Rotate 轮换'),
        S('Cycle', 'cycleMs', 4000, 500, 30000, 100, '轮换间隔（毫秒）')
      ]
    },

    // ─────────────────────────────────────────────────────────── Visual
    {
      name: 'Radar',
      desc: '屏幕角落的俯视雷达，敌我站位一目了然。',
      cat: 'Visual',
      settings: [
        S('Range', 'range', 48, 8, 160, 1, '雷达覆盖半径（格）'),
        S('Size', 'size', 140, 80, 320, 10, '雷达尺寸（像素）'),
        S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
        S('Y', 'y', 20, 0, 2000, 10, '屏幕纵向位置'),
        B('Rotate', 'rotate', '随视角旋转', 1),
        B('Draw Ally', 'ally', '显示队友', 1)
      ]
    },
    {
      name: 'HitLog',
      desc: '右下角滚动显示命中的目标、距离与时间。',
      cat: 'Visual',
      settings: [
        S('Max Lines', 'max', 5, 1, 20, 1, '保留条数'),
        S('Duration', 'dur', 2500, 500, 15000, 100, '单条停留（毫秒）'),
        S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
        S('Y', 'y', 400, 0, 2000, 10, '屏幕纵向位置'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率')
      ]
    },
    // ─────────────────────────────────────────────────────────── Misc
    {
      name: 'KeyStats',
      desc: '实时 CPS 与按键统计，自己看手感。',
      cat: 'Misc',
      settings: [
        S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
        S('Y', 'y', 500, 0, 2000, 10, '屏幕纵向位置'),
        S('Window', 'window', 1000, 200, 5000, 100, 'CPS 统计窗口（毫秒）'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率')
      ]
    },
    {
      name: 'SessionInfo',
      desc: '本次会话的在线时长与出手次数。',
      cat: 'Misc',
      settings: [
        S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
        S('Y', 'y', 540, 0, 2000, 10, '屏幕纵向位置'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
        B('Show Attack', 'attack', '显示出手次数', 1),
        B('Show Uptime', 'uptime', '显示在线时长', 1)
      ]
    },
    {
      name: 'PerfGuard',
      desc: '帧率掉下去自动关视觉模块，回升再打开。',
      cat: 'Misc',
      settings: [
        S('Low FPS', 'lowFps', 40, 10, 120, 1, '低于该帧率判定为卡顿'),
        S('Sample', 'sample', 2000, 500, 10000, 100, '采样窗口（毫秒）'),
        B('Disable Visual', 'visual', '卡顿时自动关掉视觉模块', 1),
        B('Restore', 'restore', '恢复后自动打开', 1)
      ]
    },
    {
      name: 'Crosshair',
      desc: '自绘准星，形状与粗细可调。',
      cat: 'Misc',
      settings: [
        S('Size', 'size', 9, 2, 40, 1, '准星长度（像素）'),
        S('Gap', 'gap', 4, 0, 20, 1, '中心空隙（像素）'),
        S('Width', 'width', 2, 1, 6, 1, '线宽（像素）'),
        S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
        E('Shape', 'shape', ['Cross', 'Dot', 'Circle'], 0, '准星形状')
      ]
    },

    // ─────────────────────────────────────────── 战斗向视觉叠加（1.9.20）
    {
      name: 'TargetHUD',
      desc: '跟随目标头顶的战斗面板：血量平滑条、护甲、手持物品、距离，目标瞄你时高亮。',
      cat: 'Visual',
      settings: [
        S('Range', 'range', 48, 1, 128, 1, '锁定距离'),
        E('Mode', 'mode', ['Nearest', 'Crosshair', 'Lowest HP'], 0, '取最近 / 取准星 / 取血最少的'),
        E('Anchor', 'anchor', ['Above Head', 'Fixed'], 0, '贴目标头顶或固定在屏幕上'),
        S('X', 'x', 20, 0, 2000, 10, 'Fixed 模式下的横向位置'),
        S('Y', 'y', 90, 0, 2000, 10, 'Fixed 模式下的纵向位置'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '面板缩放'),
        S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
        B('HP Text', 'hpText', '显示血量数值', 1),
        B('Distance', 'distance', '显示距离', 1),
        B('Held Item', 'held', '显示手持物品', 1),
        B('Armor', 'armor', '显示护甲点', 1),
        B('Ground Ring', 'ring', '目标脚下画定位圈', 1),
        B('Include Ally', 'ally', '把队友也算进来', 0)
      ]
    },
    {
      name: 'DamageIndicator',
      desc: '按血量差推算伤害，在目标身上飘出数字，底部累计总伤害与 DPS。',
      cat: 'Visual',
      settings: [
        S('Duration', 'dur', 900, 200, 4000, 50, '单个数字停留（毫秒）'),
        S('Rise', 'rise', 1.1, 0, 4, 0.1, '上飘高度（格）'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
        S('X', 'x', 20, 0, 2000, 10, '统计面板横向位置'),
        S('Y', 'y', 620, 0, 2000, 10, '统计面板纵向位置'),
        B('Show Total', 'total', '显示累计与 DPS', 1)
      ]
    },
    {
      name: 'Combo',
      desc: '连续命中计数：间隔内不掉链子就累加，带累计伤害与历史最高连击。',
      cat: 'Visual',
      settings: [
        S('Gap', 'gap', 1200, 200, 8000, 50, '超过该间隔判定断连（毫秒）'),
        S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
        S('Y', 'y', 660, 0, 2000, 10, '屏幕纵向位置'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
        B('Show Damage', 'dmg', '显示本次连击累计伤害', 1),
        B('Show Best', 'best', '显示历史最高连击', 1)
      ]
    },
    {
      name: 'Offscreen',
      desc: '视野外的目标在屏幕边缘给红色箭头，带距离，最多同时标 6 个。',
      cat: 'Visual',
      settings: [
        S('Range', 'range', 48, 4, 160, 1, '检测距离'),
        S('Radius', 'radius', 34, 10, 48, 1, '箭头距屏幕中心的比例（%）'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '箭头缩放'),
        B('Distance', 'distance', '箭头下方标距离', 1),
        B('Include Ally', 'ally', '把队友也算进来', 0)
      ]
    },
    {
      name: 'RangeRing',
      desc: '脚下画攻击距离环，中心显示准星目标的真实距离与超出量，进范围变绿。',
      cat: 'Visual',
      settings: [
        S('Reach', 'reach', 3.6, 1, 12, 0.05, '攻击距离（格）'),
        S('Search', 'search', 16, 4, 64, 1, '距离数值取自该范围内的目标'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
        B('Self Ring', 'self', '自己脚下画攻击距离环', 1),
        B('Show Value', 'value', '屏幕中心显示距离与差值', 1),
        B('On Target', 'onTarget', '目标身上标距离数值', 1)
      ]
    },
    {
      name: 'HitRate',
      desc: '出手数与命中数的实时比率，用来看自己的准头和手感。',
      cat: 'Visual',
      settings: [
        S('Window', 'window', 15000, 2000, 120000, 500, '统计窗口（毫秒）'),
        S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
        S('Y', 'y', 700, 0, 2000, 10, '屏幕纵向位置'),
        S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
        B('Show Total', 'total', '显示累计命中次数', 1)
      ]
    }
  ];

  /* ───────────────────────────────────────────────────────────────────────
   * 视觉空壳模块接真实绘制（1.0.1）
   *
   * 上面 9 个模块此前只有 settings 定义，onRender 为 null —— 开启后什么都不画。
   * 这里用 core.js 暴露的只读绘制原语 __erosclientDraw 给它们接上真实绘制。
   * 全部读同一份状态总线 ErosClientStatus，坐标/数值一律 Number.isFinite 兜底，
   * 与上一轮 NaN 守卫保持一致；不改动任何既有模块收发逻辑，零降级。
   * ─────────────────────────────────────────────────────────────────────── */
  const DRAW = () => window.__erosclientDraw || null;
  const num = (v, fb) => (Number.isFinite(v) ? v : (fb || 0));
  const sv = (mod, k, fb) => {
    const hit = (mod && mod.settings || []).find((s) => s && (s.k === k || s.n === k));
    return hit ? num(hit.v, fb) : fb;
  };
  const ST = () => window.ErosClientStatus || {};

  /* 每个绘制器签名 (mod) -> void；坐标已由 core 的 K 处理，这里用 CSS 像素。 */
  const RENDERERS = {
    Radar(mod) {
      const d = DRAW(); if (!d) return;
      const { W, H } = d.size();
      const s = ST();
      const size = Math.max(80, Math.min(320, sv(mod, 'size', 140)));
      const range = Math.max(8, sv(mod, 'range', 48));
      const x = num(sv(mod, 'x', 20), 20), y = num(sv(mod, 'y', 20), 20);
      const cx = Math.min(W - size / 2, Math.max(size / 2, x + size / 2));
      const cy = Math.min(H - size / 2, Math.max(size / 2, y + size / 2));
      const r = size / 2;
      d.fillRR(cx - r, cy - r, size, size, r, [8, 12, 20], 0.72, 0);
      /* 同心圈 */
      for (let i = 1; i <= 3; i += 1) {
        const c = d.ctx();
        c.save();
        c.strokeStyle = 'rgba(120,180,255,' + (0.10 + i * 0.05) + ')';
        c.lineWidth = 1;
        c.beginPath(); c.arc(cx, cy, r * i / 3, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
      const t = Array.isArray(s.targets) ? s.targets : [];
      const self = Array.isArray(s.pos) ? s.pos : [0, 0, 0];
      const yaw = num(s.yaw, 0);
      const rot = sv(mod, 'rotate', 1) ? yaw : 0;
      const lim = Math.max(1, num(range, 48));
      for (const p of t.slice(0, 24)) {
        if (!p) continue;
        /* 状态总线真实字段是 x/z/d（相对自身的偏移）；兼容 pos/dist 形态 */
        const px = (p.x !== undefined) ? num(p.x) : (Array.isArray(p.pos) ? num(p.pos[0]) - self[0] : NaN);
        const pz = (p.z !== undefined) ? num(p.z) : (Array.isArray(p.pos) ? num(p.pos[2]) - self[2] : NaN);
        if (!Number.isFinite(px) || !Number.isFinite(pz)) continue;
        let dx = px, dy = pz;
        const dist = Number.isFinite(num(p.d, NaN)) ? num(p.d) : Math.sqrt(dx * dx + dy * dy);
        if (dist > lim) continue;
        if (rot) {
          const c = Math.cos(rot), sn = Math.sin(rot);
          const nx = dx * c - dy * sn, ny = dx * sn + dy * c;
          dx = nx; dy = ny;
        }
        const dotX = cx + (dx / lim) * r, dotY = cy + (dy / lim) * r;
        const ally = !!p.ally;
        if (ally && !sv(mod, 'ally', 1)) continue;
        d.fillRR(dotX - 3, dotY - 3, 6, 6, 3, ally ? [80, 200, 255] : [255, 90, 90], 0.95, 0);
      }
      /* 自身朝向三角 */
      const c = d.ctx();
      c.save();
      c.translate(cx, cy);
      c.fillStyle = 'rgba(120,255,150,0.9)';
      c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 6); c.lineTo(-5, 6); c.closePath(); c.fill();
      c.restore();
      d.text(cx - r + 4, cy + r - 16, 'R=' + Math.round(lim), [150, 190, 235], 0.85, true, true, 11);
    },

    HitLog(mod) {
      const d = DRAW(); if (!d) return;
      const log = (window.__erosclientHitLog || []).slice();
      const now = Date.now();
      const dur = Math.max(500, sv(mod, 'dur', 2500));
      const max = Math.max(1, Math.min(20, sv(mod, 'max', 5)));
      const x = num(sv(mod, 'x', 20), 20), y = num(sv(mod, 'y', 400), 400);
      const scale = Math.max(0.5, Math.min(3, sv(mod, 'scale', 1)));
      const fs = Math.max(11, 13 * scale);
      const live = log.filter((e) => e && now - num(e.t) <= dur).slice(-max);
      for (let i = 0; i < live.length; i += 1) {
        const e = live[i];
        const age = now - num(e.t);
        const a = Math.max(0, 1 - age / dur);
        d.text(x, y + i * (fs + 5), String(e.name || 'target') + '  ' + Math.round(num(e.dmg)) + ' dmg',
          [255, 150 + Math.round(80 * a), 90], a, true, true, fs);
      }
    },

    KeyStats(mod) {
      const d = DRAW(); if (!d) return;
      const s = ST();
      const x = num(sv(mod, 'x', 20), 20), y = num(sv(mod, 'y', 500), 500);
      const scale = Math.max(0.5, Math.min(3, sv(mod, 'scale', 1)));
      const fs = Math.max(11, 13 * scale);
      const cps = num(s.cps, 0);
      d.text(x, y, 'CPS  ' + cps.toFixed(1), [120, 220, 255], 0.92, true, true, fs);
    },

    SessionInfo(mod) {
      const d = DRAW(); if (!d) return;
      const s = ST();
      const x = num(sv(mod, 'x', 20), 20), y = num(sv(mod, 'y', 540), 540);
      const scale = Math.max(0.5, Math.min(3, sv(mod, 'scale', 1)));
      const fs = Math.max(11, 13 * scale);
      let row = 0;
      if (sv(mod, 'uptime', 1)) {
        const sec = Math.max(0, Math.floor(num(s.uptime, 0)));
        const m = Math.floor(sec / 60), ss = sec % 60;
        d.text(x, y + row * (fs + 4), 'Session  ' + m + 'm ' + String(ss).padStart(2, '0') + 's',
          [180, 210, 245], 0.9, true, true, fs);
        row += 1;
      }
      if (sv(mod, 'attack', 1)) {
        d.text(x, y + row * (fs + 4), 'Shots  ' + Math.max(0, Math.floor(num(s.shots, 0))),
          [180, 210, 245], 0.9, true, true, fs);
      }
    },

    DamageIndicator(mod) {
      const d = DRAW(); if (!d) return;
      const list = (window.__erosclientDamageFloats || []).slice();
      const now = Date.now();
      const dur = Math.max(200, sv(mod, 'dur', 900));
      const rise = Math.max(0, sv(mod, 'rise', 1.1));
      const scale = Math.max(0.5, Math.min(3, sv(mod, 'scale', 1)));
      const fs = Math.max(12, 15 * scale);
      const s = ST();
      for (const f of list) {
        if (!f) continue;
        const age = now - num(f.t);
        if (age > dur) continue;
        const a = Math.max(0, 1 - age / dur);
        let px = num(f.x), py = num(f.y) - (age / dur) * rise * 18;
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        d.text(px, py, '-' + Math.round(num(f.dmg)), [255, 80 + Math.round(120 * a), 70], a, true, true, fs);
      }
      if (sv(mod, 'total', 1)) {
        const total = Math.max(0, num(window.__erosclientDamageTotal, 0));
        const up = Math.max(1, num(s.uptime, 0)) / 1000;
        d.text(num(sv(mod, 'x', 20), 20), num(sv(mod, 'y', 620), 620),
          'DMG ' + Math.round(total) + '  DPS ' + (total / up).toFixed(1),
          [255, 140, 90], 0.92, true, true, fs);
      }
    },

    Combo(mod) {
      const d = DRAW(); if (!d) return;
      const cb = window.__erosclientCombo || { count: 0, dmg: 0, best: 0 };
      const gap = Math.max(200, sv(mod, 'gap', 1200));
      if (Date.now() - num(cb.t) > gap) cb.count = 0;
      const x = num(sv(mod, 'x', 20), 20), y = num(sv(mod, 'y', 660), 660);
      const scale = Math.max(0.5, Math.min(3, sv(mod, 'scale', 1)));
      const fs = Math.max(12, 16 * scale);
      if (cb.count > 0) {
        d.text(x, y, 'COMBO x' + Math.max(0, Math.floor(num(cb.count))), [255, 200, 80], 0.95, true, true, fs);
        if (sv(mod, 'dmg', 1)) d.text(x, y + fs + 4, Math.round(num(cb.dmg)) + ' dmg', [255, 160, 90], 0.85, true, true, fs - 2);
        if (sv(mod, 'best', 1)) d.text(x, y + 2 * (fs + 4), 'Best x' + Math.max(0, Math.floor(num(cb.best))), [180, 190, 205], 0.75, true, true, fs - 3);
      }
    },

    Offscreen(mod) {
      const d = DRAW(); if (!d) return;
      const { W, H } = d.size();
      const s = ST();
      const cx = W / 2, cy = H / 2;
      const radius = Math.max(10, Math.min(48, sv(mod, 'radius', 34))) / 100 * Math.min(cx, cy);
      const range = Math.max(4, sv(mod, 'range', 48));
      const scale = Math.max(0.5, Math.min(3, sv(mod, 'scale', 1)));
      const fs = Math.max(11, 12 * scale);
      const t = Array.isArray(s.targets) ? s.targets : [];
      const yaw = num(s.yaw, 0);
      let drawn = 0;
      for (const p of t) {
        if (drawn >= 6 || !p) continue;
        if (p.ally && !sv(mod, 'ally', 0)) continue;
        /* 状态总线只有相对坐标 x/z 与距离 d，没有屏幕投影；
         * 用相对方位 + yaw 推算屏幕方向，视野内（|角|很小）跳过。 */
        const rx = (p.x !== undefined) ? num(p.x) : NaN;
        const rz = (p.z !== undefined) ? num(p.z) : NaN;
        if (!Number.isFinite(rx) || !Number.isFinite(rz)) continue;
        const rel = Math.atan2(rx, rz) - yaw;
        const wrapped = Math.atan2(Math.sin(rel), Math.cos(rel));
        if (Math.abs(wrapped) < 0.35) continue;
        const dx = Math.sin(wrapped), dy = -Math.cos(wrapped);
        const ax = cx + dx * radius, ay = cy + dy * radius;
        const c = d.ctx();
        c.save();
        c.translate(ax, ay);
        c.rotate(Math.atan2(dy, dx));
        c.fillStyle = 'rgba(255,80,80,0.9)';
        c.beginPath(); c.moveTo(8, 0); c.lineTo(-5, 5); c.lineTo(-5, -5); c.closePath(); c.fill();
        c.restore();
        if (sv(mod, 'distance', 1)) {
          const dist = Math.max(0, num(p.d !== undefined ? p.d : p.dist, 0));
          d.text(ax - 12, ay + 8, Math.round(dist) + 'm', [255, 130, 130], 0.85, true, true, fs);
        }
        drawn += 1;
      }
    },

    RangeRing(mod) {
      const d = DRAW(); if (!d) return;
      const { W, H } = d.size();
      const reach = Math.max(1, sv(mod, 'reach', 3.6));
      const search = Math.max(4, sv(mod, 'search', 16));
      const s = ST();
      const scale = Math.max(0.5, Math.min(3, sv(mod, 'scale', 1)));
      const fs = Math.max(11, 13 * scale);
      if (sv(mod, 'self', 1)) {
        const c = d.ctx();
        c.save();
        c.strokeStyle = 'rgba(120,220,255,0.55)';
        c.lineWidth = 2;
        c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.12, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
      if (sv(mod, 'value', 1)) {
        const t = Array.isArray(s.targets) ? s.targets : [];
        let best = null, bd = Infinity;
        for (const p of t) {
          const raw = p && (p.d !== undefined ? p.d : p.dist);
          const dist = num(raw, Infinity);
          if (dist < bd && dist <= search) { bd = dist; best = p; }
        }
        const inRange = bd <= reach;
        const label = best ? (bd.toFixed(1) + 'm ' + (inRange ? 'IN' : '+' + (bd - reach).toFixed(1))) : '--';
        d.text(W / 2 - 24, H / 2 + 20, label, inRange ? [90, 255, 140] : [255, 190, 90], 0.92, true, true, fs);
      }
    },

    HitRate(mod) {
      const d = DRAW(); if (!d) return;
      const s = ST();
      const x = num(sv(mod, 'x', 20), 20), y = num(sv(mod, 'y', 700), 700);
      const scale = Math.max(0.5, Math.min(3, sv(mod, 'scale', 1)));
      const fs = Math.max(11, 13 * scale);
      const shots = Math.max(0, num(s.shots, 0));
      const hits = Math.max(0, num(s.landed, 0));
      const rate = shots > 0 ? (hits / shots * 100) : 0;
      d.text(x, y, 'HitRate  ' + rate.toFixed(1) + '%', [120, 240, 180], 0.92, true, true, fs);
      if (sv(mod, 'total', 1)) d.text(x, y + fs + 4, hits + ' / ' + shots, [170, 200, 220], 0.8, true, true, fs - 2);
    }
  };

  for (const def of MODULES) {
    const renderer = RENDERERS[def.name];
    register({
      name: def.name,
      desc: def.desc,
      cat: def.cat,
      settings: def.settings,
      defaultOn: false,
      onRender: renderer ? function () {
        /* this === 运行时 MODS 条目（main.js 以 m.onRender(dt) 调用），
         * 用它的 settings 才能读到用户实时调整的数值，而不是 def 的初始值。 */
        try { renderer(this || def); } catch (e) { /* 单个绘制异常不影响其它 HUD */ }
      } : undefined,
      renderOrder: 210
    });
  }

  window.__EROSCLIENT_MODULES_EXTRA = MODULES.map((m) => m.name);
  try { window.__erosclientVisualRenderers = Object.keys(RENDERERS); } catch (_) {}
})();

/* ===== js/settings-extra.js ===== */
/**
 * ErosClient 1.0 设置项全量补齐
 *
 * 目标：模块能改的点全部变成设置项。
 * 判定基准是 erosclient-game.js 里真实存在的读取调用（num/flag/on），
 * 而不是拍脑袋列参数 —— 每一项都能在游戏侧找到消费点，改了就生效。
 *
 * 匹配方式：按模块 id（name 去符号小写）对齐，不依赖显示名，
 * 所以 AimBot / Aim Bot / aim__bot 三种写法都能挂上。
 *
 * 去重：同名项只补 k，绝不重复堆叠（沿用 settings-plus.js 的语义）。
 */
(() => {
  'use strict';

  if (typeof RAW_MODULES === 'undefined' || !Array.isArray(RAW_MODULES)) {
    return;
  }

  const nid = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

  const B = (n, k, d, v) => ({ t: 'b', n, k, d, v: v ? 1 : 0 });
  const S = (n, k, v, min, max, step, d) => ({ t: 's', n, k, d, v, min, max, step });
  const E = (n, k, vals, v, d) => ({ t: 'e', n, k, d, v: v || 0, vals });

  // ── 逐模块补齐：键名 = 游戏侧 id，值 = 该项缺失的全部设置
  const EXTRA = {
    customname: [
      S('Preset', 'preset', 0, 0, 7, 1, '假名预设槽位，0 为自定义')
    ],
    fxquality: [
      S('Level', 'level', 1, 0, 3, 1, '0 最低耗 / 3 最高画质')
    ],
    // ───────────────────────────────────────────────────────── Combat
    aimassist: [
      E('Aim Mode', 'aiming', ['Off', 'Always', 'Only Combat'], 1, 'Always 一直吸附 / Only Combat 仅在目标进入范围时'),
      S('Deadzone', 'deadzone', 0.4, 0, 3, 0.05, '准星离目标该距离以内不再修正，越小越黏'),
      S('FOV', 'fov', 8, 1, 180, 1, '触发吸附的水平夹角（度）'),
      B('Ignore Ally', 'noAlly', '不吸附队友', 1),
      S('Range', 'range', 48, 1, 128, 1, '最大吸附距离'),
      S('Strength', 'strength', 6, 1, 30, 0.5, '吸附力度，换算成每秒转向速度')
    ],

    aimbot: [
      S('Range', 'aimDist', 64, 2, 128, 1, '最大锁定距离'),
      S('Max Step', 'aimMaxStep', 60, 1, 180, 1, '单帧最大转角（度），防止甩头'),
      E('Aim Part', 'aimPart', ['Head', 'Chest', 'Feet'], 0, '锁定部位'),
      S('Lock Speed', 'aimSpeed', 18, 1, 120, 1, '越大越硬，18 约为半秒锁上'),
      B('Auto Shoot', 'autoShoot', '锁上就开火', 0),
      S('FOV', 'fov', 180, 1, 360, 1, '进入锁定判定的视角范围'),
      E('Priority', 'priority', ['Distance', 'Health', 'Crossfire'], 0, 'Distance 最近 / Health 血少 / Crossfire 准星最接近'),
      B('Vis Check', 'visCheck', '只锁视线内目标', 0),
      S('Aim Smooth', 'smooth', 4, 1, 20, 0.1, '越大转向越缓，跟手但不抖'),
B('Wall Check', 'walls', '只瞄不在墙后的目标', 1),
S('Hit Range', 'range', 64, 1, 128, 1, '超过该距离的目标不参与选靶'),
S('Turn Speed', 'speed', 30, 1, 120, 1, '每秒最大转向系数基准值'),
S('Lead', 'lead', 0, 0, 1, 0.02, '按目标速度提前瞄准的提前量（秒）'),
    ],

    antibot: [
      B('Ignore Invisible', 'ignoreInvisible', '跳过隐身目标，防止对着空气挥刀', 1),
      S('Min Health', 'minHealth', 0, 0, 20, 1, '目标血低于该值不再出手（末刀让给队友）'),
      B('Need Move', 'needMove', '只打正在移动的目标', 0),
      B('Only Player', 'onlyPlayer', '只打真实玩家，放过靶场靶子', 1),
      S('Still Time', 'stillMs', 1500, 0, 10000, 100, '静止多久算挂机目标（毫秒）')
    ],

    aura: [
      S('Range', 'range', 4.5, 1, 16, 0.5, '触发距离'),
      S('CPS Limit', 'cps', 0, 0, 20, 0.5, '每秒出手次数上限'),
      S('Max Targets', 'maxTargets', 1, 1, 8, 1, '每个出手周期内最多命中的目标数'),
      E('Priority', 'priority', ['Nearest', 'Weakest', 'Facing'], 0, 'Nearest 最近优先 / Weakest 血最少优先 / Facing 正对优先'),
      B('Through Walls', 'walls', '隔墙也出手', 0),
      B('Invisible', 'invisible', '连隐身实体一起打', 0),
    ],

    autoarmor: [
      B('Better Only', 'better', '只在属性更高时换装，防止降级', 1),
      S('Poll', 'poll', 800, 100, 5000, 100, '扫描背包间隔（毫秒）')
    ],

    autododge: [
      B('Jump', 'jump', '躲避时用跳跃代替横移', 1),
      S('Range', 'range', 4, 1, 16, 0.5, '多近开始躲避')
    ],

    autofire: [
      S('Range', 'range', 8, 1, 32, 0.5, '自动开火距离'),
      B('Through Walls', 'walls', '隔墙也开火', 0)
    ],

    autoqueue: [
      S('Attempts', 'attempts', 10, 1, 50, 1, '自动排队重试次数'),
      S('Interval', 'interval', 2000, 200, 10000, 100, '重试间隔（毫秒）'),
      E('Mode', 'mode', ['Quick', 'Normal', 'Ranked'], 0, '排队模式'),
      B('Reopen', 'reopen', '排队界面被踢后自动重开', 1),
    ],

    autoswitch: [
      S('Ammo Threshold', 'ammo', 0, 0, 30, 1, '弹药低于该值切枪，0 表示只在打空时切'),
      B('Switch Back', 'back', '原枪装填完自动切回', 1),
      B('On Empty', 'empty', '打空立刻切枪', 1),
      S('Poll', 'poll', 300, 50, 2000, 50, '检查间隔（毫秒）')
    ],

    autowalk: [
      E('Direction', 'direction', ['Forward', 'Back', 'Left', 'Right'], 0, '固定朝向'),
      B('Sprint', 'sprint', '走的时候加速跑', 1)
    ],

    backtrack: [
      S('Delay', 'delay', 150, 0, 1000, 10, '命中回溯的时间窗（毫秒）')
    ],

    blockhighlight: [
      S('Alpha', 'alpha', 90, 0, 100, 1, '不透明度（%）'),
      S('Width', 'width', 2, 1, 6, 1, '描边宽度（像素）')
    ],

    breadcrumbs: [
      S('Alpha', 'alpha', 70, 0, 100, 1, '足迹不透明度（%）'),
      S('Max Points', 'max', 120, 10, 600, 10, '保留的足迹点数'),
      S('Spacing', 'spacing', 0.6, 0.1, 5, 0.1, '两点之间最小间距（格）')
    ],

    bulletpredict: [
      S('Lead Time', 'lead', 120, 0, 600, 10, '预判提前量（毫秒）'),
      S('Max Lead', 'maxLead', 3, 0, 12, 0.5, '提前量上限（格）'),
      B('Moving Only', 'moving', '只对移动中的目标预判', 1),
      S('Range', 'range', 16, 1, 64, 1, '预判生效距离'),
      B('Vertical', 'vertical', '垂直方向也做预判', 1)
    ],

    criticals: [
      B('Only Target', 'onlyTarget', '只在对着当前目标时触发', 1),
      S('Strength', 'strength', 0.12, 0.01, 1, 0.01, '起跳下压幅度，决定暴击判定高度')
    ],

    crouchshot: [
      B('Ground Only', 'ground', '仅在地面时下蹲', 1)
    ],

    damageboost: [
      S('Max Speed', 'maxSpeed', 20, 1, 100, 1, '加速上限（格/秒）'),
      S('Multiplier', 'multiplier', 0.6, 0, 3, 0.05, '击退倍率'),
      S('Upward', 'upward', 0.42, 0, 2, 0.02, '上抛初速度'),
      B('Vertical', 'vertical', '包含垂直方向加速', 1)
    ],

    derp: [
      S('Yaw Range', 'yawRange', 25, 1, 180, 1, '左右摆头幅度（度）')
    ],

    esp: [
      B('Draw Ally', 'allyDraw', '绘制队友方框', 1),
      S('Alpha', 'alpha', 100, 0, 100, 1, '方框不透明度（%）'),
      B('Show Distance', 'distance', '显示距离数字', 1),
      B('Show Health', 'health', '显示血条', 1),
      B('Rainbow', 'rainbow', '方框彩虹色', 0)
    ],

    esp2d: [
      S('Fill Alpha', 'alpha', 20, 0, 100, 1, '填充不透明度（%）')
    ],

    fastreload: [
      S('Cut Percent', 'cut', 70, 0, 95, 1, '装填到该进度即视为完成（%）'),
      S('Min Interval', 'minMs', 80, 10, 1000, 10, '两次触发的最小间隔（毫秒）')
    ],

    fly: [
      B('Anti Kick', 'antiKick', '限制上升速度避免被踢', 1),
      B('Hover', 'hover', '松开按键悬停不动', 1),
      B('No Water', 'noWater', '水中不生效', 0),
      S('Speed', 'speed', 6, 1, 40, 0.5, '水平速度（格/秒）'),
      S('Vertical', 'vertical', 4, 1, 40, 0.5, '垂直速度（格/秒）')
    ],

    forwardtrack: [
      B('Aim', 'aim', '追踪时同时修正视角', 1),
      S('Lead', 'lead', 100, 0, 600, 10, '前推提前量（毫秒）'),
      S('Range', 'range', 12, 1, 64, 1, '追踪距离'),
      S('Smooth', 'smooth', 8, 1, 60, 1, '转向平滑度')
    ],

    fovcircle: [
      S('Alpha', 'alpha', 70, 0, 100, 1, '不透明度（%）'),
      S('FOV', 'fov', 30, 1, 180, 1, '圆圈对应的视角（度）'),
      S('Width', 'width', 1, 1, 6, 1, '线宽（像素）')
    ],

    freecam: [
      S('Distance', 'distance', 3, 1, 32, 0.5, '镜头拉出的距离')
    ],

    friends: [
      B('Filter Targets', 'filter', '队友与好友不进入目标池', 1)
    ],

    guntweaks: [
      B('Infinite Ammo', 'inf', '弹药不消耗', 1),
      B('One Shot', 'oneshot', '单发致死', 0),
      B('No Recoil', 'recoil', '去除后坐力', 1),
      B('No Spread', 'spread', '去除散布', 1)
    ],

    headcircle: [
      S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
      S('Radius', 'radius', 8, 2, 40, 1, '圆圈半径（像素）'),
      S('Width', 'width', 1, 1, 6, 1, '线宽（像素）')
    ],

    headhide: [
      B('Only Aiming', 'aiming', '仅开镜时隐藏头部，减少遮挡', 0),
      B('Hide Face', 'face', '隐藏面部贴图', 1),
      B('Hide Hat', 'hat', '隐藏帽子', 0),
      E('Mode', 'mode', ['Head', 'Head And Body', 'All'], 0, '隐藏范围'),
      B('Restore', 'restore', '模块关闭时还原模型', 1)
    ],

    healthtext: [
      S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
      B('Show Max', 'max', '显示 当前/满血', 0),
      S('Range', 'range', 64, 1, 160, 1, '显示距离'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率')
    ],

    hitbox: [
      S('Scale', 'scale', 1.6, 1, 5, 0.1, '命中盒放大倍率')
    ],

    hitmarker: [
      S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
      S('Duration', 'dur', 180, 40, 1000, 10, '停留时长（毫秒）'),
      S('Size', 'size', 10, 4, 40, 1, '标记大小（像素）')
    ],

    hitscan: [
      B('Only Clicking', 'clicking', '仅在按住左键时扫描', 1),
      S('Max Targets', 'maxTargets', 1, 1, 8, 1, '单次扫描命中上限'),
      S('Range', 'range', 6, 1, 32, 0.5, '扫描距离')
    ],

    infiniteaura: [
      S('Range', 'range', 30, 1, 128, 1, '触发距离'),
      B('Through Walls', 'walls', '隔墙也出手', 1),
      S('CPS Limit', 'cps', 0, 0, 20, 0.5, '每秒出手次数上限'),
      S('Max Targets', 'maxTargets', 1, 1, 8, 1, '每个出手周期内最多命中的目标数'),
      E('Priority', 'priority', ['Nearest', 'Weakest', 'Facing'], 0, 'Nearest 最近优先 / Weakest 血最少优先 / Facing 正对优先')
    ],

    inventorymove: [
      B('Jump', 'jump', '开背包时保持跳跃', 1),
      B('Sprint', 'sprint', '开背包时保持疾跑', 1)
    ],

    itemesp: [
      S('Alpha', 'alpha', 80, 0, 100, 1, '不透明度（%）'),
      B('Show Name', 'name', '显示物品名', 1),
      S('Range', 'range', 32, 1, 128, 1, '显示距离')
    ],

    killaura: [
      S('Range', 'range', 4.5, 1, 16, 0.5, '触发距离'),
      S('CPS Limit', 'cps', 0, 0, 20, 0.5, '每秒出手次数上限'),
      S('Max Targets', 'maxTargets', 1, 1, 8, 1, '每个出手周期内最多命中的目标数'),
      E('Priority', 'priority', ['Nearest', 'Weakest', 'Facing'], 0, 'Nearest 最近优先 / Weakest 血最少优先 / Facing 正对优先'),
      B('Through Walls', 'walls', '隔墙也出手', 0)
    ],

    killsuit: [
      S('Max Distance', 'maxDistance', 24, 1, 96, 1, '音效播放距离'),
      S('Volume', 'volume', 55, 0, 100, 1, '音量')
    ],

    loginspoof: [
      B('Logged In', 'loggedIn', '强制 Account.loggedIn 为真', 1),
      B('Super Account', 'super', 'data.super / data.admin 置真', 1),
      B('Unlock All Cosmetics', 'unlocks', 'has() / tripleOk() / allUnlocked() 恒为真；伪造 Account.data.owned/skin 全量角色时装数据', 1),
      B('Bypass Gate', 'gate', '跳过 /api/gate 关注三连闸门', 1),
      B('Offline Fallback', 'net', '接口 401 或断网时返回本地伪造响应', 1),
      B('Restore On Disable', 'restore', '关闭时还原被改写的 Account 成员', 1)
    ],

    longjump: [
      S('Cooldown', 'cooldown', 1000, 100, 5000, 50, '两次起跳间隔（毫秒）'),
      B('Ground Only', 'onlyGround', '仅在地面触发', 1),
      S('Power', 'power', 8, 1, 40, 0.5, '水平推力'),
      S('Upward', 'upward', 0.42, 0, 2, 0.02, '上抛初速度')
    ],

    midclickaction: [
      E('Action', 'action', ['Pearl', 'Gap', 'Rod', 'Block'], 0, '中键绑定的快捷动作')
    ],

    nametags: [
      S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
      B('Background', 'bg', '名字底下衬底', 1),
      B('Show Distance', 'dist', '显示距离', 1),
      B('Show Health', 'hp', '显示血量', 1),
      S('Range', 'range', 64, 1, 160, 1, '显示距离'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率')
    ],

    nofall: [
      B('Falling Check', 'falling', '仅在坠落中触发', 1),
      E('Mode', 'mode', ['Packet', 'Velocity', 'Jump'], 0, 'Packet 改包 / Velocity 清速度 / Jump 落地前起跳'),
      B('Notify', 'notify', '触发时提示', 0),
      S('Threshold', 'threshold', 2, 0.5, 20, 0.5, '坠落高度达到该值才触发')
    ],

    nojumpdelay: [
      B('Ignore Water', 'ignoreWater', '水中不生效', 1)
    ],

    nopacket: [
      B('Attack', 'attack', '屏蔽攻击包', 0),
      B('Chat', 'chat', '屏蔽聊天包', 0),
      B('Move', 'move', '屏蔽移动包', 0),
      B('Queue', 'queue', '屏蔽队列包', 0),
      B('Swing', 'swing', '屏蔽挥手动画包', 0)
    ],

    norotate: [
      B('Lock Pitch', 'pitch', '锁定俯仰角', 1),
      S('Tolerance', 'tolerance', 0.05, 0.01, 0.5, 0.01, '允许的抖动容差'),
      B('Lock Yaw', 'yaw', '锁定水平角', 1)
    ],

    noslowdown: [
      B('Water', 'water', '水中不减速', 1),
      B('Web', 'web', '蛛网不减速', 1)
    ],

    oneshot: [
      B('Cheat Mode', 'cheat', '走伤害结算通道', 1),
      S('Damage', 'damage', 999, 1, 9999, 1, '单次结算伤害值'),
      B('Restore', 'restore', '关闭后还原原始伤害', 1)
    ],

    optimize: [
      B('View Bobbing', 'bobbing', '关闭视角晃动', 0),
      S('Chunk Budget', 'chunkBudget', 10, 1, 64, 1, '单帧区块构建上限'),
      B('Clouds', 'clouds', '关闭云层', 0),
      B('Dynamic Res', 'dynRes', '动态分辨率', 1),
      B('Fast Graphics', 'fastGraphics', '低画质模式', 1),
      S('FOV Effects', 'fovEffects', 0, 0, 100, 1, '视角特效强度'),
      B('Freeze Time', 'freezeTime', '冻结时间流动', 0),
      S('Max FPS', 'maxFps', 60, 15, 240, 5, '帧率上限'),
      B('Particles', 'particles', '关闭粒子', 1),
      B('Perf Monitor', 'perfmon', '显示性能监视条', 1),
      S('Render Distance', 'renderDist', 4, 1, 16, 1, '渲染距离（区块）'),
      S('Resolution Scale', 'resScale', 0.85, 0.3, 1, 0.05, '渲染分辨率比例'),
      S('Shaders', 'shaders', 0, 0, 2, 1, '着色器等级'),
      B('Weather', 'weather', '关闭天气效果', 1)
    ],

    phase: [
      B('Sneak Only', 'sneakOnly', '仅潜行时穿墙', 0),
      S('Speed', 'speed', 3, 0.5, 20, 0.5, '穿墙移动速度')
    ],

    rapidfire: [
      S('Multiplier', 'mult', 3, 1, 20, 0.5, '射速倍率'),
      B('Restore', 'restore', '关闭后还原射速', 1)
    ],

    reach: [
      B('Only Clicking', 'onlyClick', '仅在点击时拉长', 1),
      S('Range', 'range', 6, 1, 32, 0.5, '攻击距离'),
      S('Extra Blocks', 'add', 1, 0, 6, 0.5, '在真实 reach 上追加的格数，服务端校验时不加'),
      B('Hit Entities', 'entities', '拉长对实体生效', 1),
      B('Through Walls', 'walls', '隔墙也能打到', 0)
    ],
    airjump: [
      S('Max Jumps', 'max', 3, 1, 12, 1, '空中最多补跳次数')
    ],
    reachextend: [
      S('Bonus', 'bonus', 0.6, 0, 4, 0.1, '在引擎 reach 上追加的格数')
    ],

    reversestep: [
      B('Descend', 'descend', '自动下台阶', 1),
      S('Speed', 'speed', 2, 0.5, 20, 0.5, '下坠速度')
    ],

    skeleton: [
      B('Draw Ally', 'allySkel', '绘制队友骨架', 0),
      S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
      B('Head Line', 'head', '画头部连线', 1),
      S('Range', 'range', 64, 1, 160, 1, '显示距离'),
      S('Width', 'width', 1, 1, 6, 1, '线宽（像素）')
    ],

    slide: [
      S('Duration', 'dur', 400, 50, 3000, 50, '滑行时长（毫秒）'),
      B('Low Camera', 'lowCam', '滑行时压低镜头', 1),
      S('Speed', 'speed', 6, 1, 30, 0.5, '滑行速度')
    ],

    speed: [
      B('In Water', 'inWater', '水中也生效', 1),
      B('Multiply', 'multiply', '在现有速度上乘，而不是直接覆盖', 0),
      B('Only Ground', 'onlyGround', '仅在地面生效', 0),
      S('Speed', 'speed', 7, 1, 40, 0.5, '移动速度（格/秒）')
    ],

    sprint: [
      B('Only On Ground', 'onlyOnGround', '仅在地面时保持疾跑', 0)
    ],

    staffalert: [
      S('Poll', 'poll', 1500, 200, 10000, 100, '扫描间隔（毫秒）'),
      B('Sound', 'sound', '发现时播放提示音', 1),
      B('Super Only', 'super', '只对管理员告警', 1)
    ],

    stoponshoot: [
      S('Damping', 'damping', 0.1, 0, 1, 0.01, '开火瞬间的速度衰减'),
      B('Ground Only', 'ground', '仅地面生效', 0),
      S('Hold', 'hold', 120, 0, 1000, 10, '压制持续时间（毫秒）'),
      B('Restore', 'restore', '结束后还原速度', 1)
    ],

    strafe: [
      B('Combat Only', 'combat', '仅在有目标时绕圈', 1),
      B('Jump', 'jump', '绕圈时附加起跳', 0),
      S('Range', 'range', 12, 1, 48, 1, '绕圈触发距离'),
      S('Speed', 'speed', 5, 0.5, 30, 0.5, '绕圈速度'),
      S('Switch Interval', 'switchMs', 320, 40, 2000, 20, '变向间隔（毫秒）')
    ],

    surround: [
      B('Combat Only', 'combat', '仅在有目标时包围', 1),
      S('Delay', 'delay', 60, 10, 1000, 10, '放置间隔（毫秒）'),
      S('Radius', 'radius', 1, 1, 5, 1, '包围半径（格）')
    ],

    targetswitch: [
      B('Alive Only', 'alive', '只切到活着的目标', 1),
      B('Clear On Death', 'clear', '目标死亡立刻清空', 1),
      S('Hold', 'hold', 400, 50, 3000, 50, '锁定保持时长（毫秒）')
    ],

    teams: [
      B('Engine Teams', 'engine', '读引擎的队伍字段', 1),
      B('Ignore Team', 'ignore', '不攻击同队', 1),
      E('Ally Filter', 'allyMode', ['Off', 'Team'], 1, 'Team 按队友判定跳过（AimBot/KillAura 都不锁队友）/ Off 队友照打'),
      B('Same Prefix', 'samePrefix', '名字同前缀视为队友', 0),
      B('Use Names', 'useNames', '读名字判断队友', 1)
    ],

    thirdpersonview: [
      B('Hide Self', 'hideSelf', '隐藏自己模型', 0),
      B('Lock Camera', 'lock', '锁定镜头方位', 1),
      E('Mode', 'mode', ['Behind', 'Front', 'Free'], 0, '镜头方位'),
      B('Restore', 'restore', '关闭后还原镜头', 1)
    ],

    timer: [
      B('Speed Attack', 'attack', '加速攻击节奏', 1),
      S('Speed', 'speed', 1.2, 0.1, 5, 0.05, '时间倍率'),
      B('Speed World', 'world', '加速世界时间', 0)
    ],

    tracers: [
      B('Draw Ally', 'ally', '给队友画线', 1),
      S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
      E('Origin', 'origin', ['Crosshair', 'Top', 'Bottom'], 0, '线的起点'),
      S('Range', 'range', 64, 1, 160, 1, '显示距离'),
      S('Width', 'width', 1, 1, 6, 1, '线宽（像素）')
    ],

    triggerbot: [
      S('CPS Limit', 'cps', 0, 0, 20, 0.5, '出手频率'),
      S('Range', 'range', 4.5, 1, 16, 0.5, '触发距离'),
      S('Trigger FOV', 'trgFov', 8, 1, 90, 1, '准星夹角在该范围内才出手（度）'),
      B('Wall Check', 'wallCheck', '隔着墙不出手', 1),
      B('Wall Check', 'walls', '只对不在墙后的目标开火', 1),
S('Fov', 'fov', 90, 5, 180, 1, '准星与目标夹角门限（度）'),
S('Net Range', 'netRange', 140, 1, 140, 0.5, '服务端判定距离上限'),
S('Fire Interval', 'fireDelay', 0, 0, 500, 10, '两次自动开火的最小间隔（毫秒）'),
    ],

    velocity: [
      S('Horizontal', 'horizontal', 20, 0, 100, 1, '水平击退保留比例（%）'),
      S('Trigger', 'trigger', 0.3, 0, 5, 0.05, '触发所需的速度突变'),
      S('Vertical', 'vertical', 40, 0, 100, 1, '垂直击退保留比例（%）')
    ],

    wallbang: [
      S('Thickness', 'thick', 3, 0, 16, 0.5, '可穿透的墙体厚度（格）')
    ],

    // ───────────────────────────────────────────────────────── 其余
    anticheatdetecter: [
      B('Console Guard', 'console', '拦截控制台检测', 1),
      S('Poll', 'poll', 1000, 200, 10000, 100, '检测间隔（毫秒）')
    ],

    autodisconnect: [
      S('Enemy Range', 'enemyRange', 6, 1, 32, 0.5, '敌人进入该距离即断开'),
      S('Health Threshold', 'health', 6, 1, 20, 0.5, '血量低于该值即断开'),
      B('Online Only', 'onlineOnly', '仅在线对局生效', 1),
      B('Use Health', 'useHealth', '启用血量判定', 1)
    ],

    autoreport: [
      S('Interval', 'interval', 15, 1, 300, 1, '举报间隔（秒）'),
      S('Max Reports', 'maxReports', 5, 1, 50, 1, '单局举报上限'),
      B('Add Note', 'note', '附带说明文本', 1),
      E('Reason', 'reason', ['Cheating', 'Abuse', 'Spam', 'Other'], 0, '举报原因')
    ],

    cosmetic: [
      B('Unlock All Skins', 'unlockAll', 'owns() 恒为真，全部枪皮可见可选', 1),
      S('Max Level', 'level', 4, 1, 999, 1, '所有皮肤拉到该等级'),
      B('Auto Equip', 'equipAll', '每把枪自动挂上已解锁皮肤', 1),
      S('Poll', 'poll', 2000, 300, 10000, 100, '满状态刷新间隔（毫秒）')
    ],

    devicespoof: [
      S('Cores', 'cores', 16, 1, 64, 1, '伪装 CPU 核心数'),
      S('Memory', 'memory', 16, 1, 128, 1, '伪装内存（GB）'),
      B('Hide Webdriver', 'webdriver', '抹掉自动化特征', 1)
    ],

    disaber: [
      B('Flag Checks', 'flag', '屏蔽标记上报', 1),
      B('Hit Checks', 'hit', '屏蔽命中校验', 1),
      B('Move Checks', 'move', '屏蔽移动校验', 1),
      B('Telemetry', 'telemetry', '屏蔽埋点上报', 1)
    ],

    guntweaks: [
      B('Infinite Ammo', 'inf', '弹药不消耗', 1),
      B('One Shot', 'oneshot', '单发致死', 0),
      B('No Recoil', 'recoil', '去除后坐力', 1),
      B('No Spread', 'spread', '去除散布', 1)
    ],

    // ───────────────────────────────────────────────────────── 新模块
    silentaim: [
      S('Range', 'range', 6, 1, 32, 0.5, '作用距离'),
      S('CPS Limit', 'cps', 0, 0, 20, 0.5, '出手频率'),
      S('Max Targets', 'maxTargets', 1, 1, 8, 1, '单帧处理目标数'),
      B('Through Walls', 'walls', '隔墙也打', 0),
      S('FOV Gate', 'fovGate', 0, 0, 180, 1, '只在准星该夹角内出手，0 表示不限'),
      S('Switch Delay', 'switchDelay', 80, 0, 1000, 10, '换目标后的等待（毫秒）'),
      B('Full Charge', 'fullCharge', '只在挥击蓄满时出手', 1),
    ],

    multiaura: [
      S('Range', 'range', 5.5, 1, 24, 0.5, '作用距离'),
      S('CPS Limit', 'cps', 0, 0, 20, 0.5, '每轮出手频率'),
      S('Max Targets', 'maxTargets', 1, 1, 8, 1, '每轮同时命中数'),
      B('Through Walls', 'walls', '隔墙也打', 0),
      E('Order', 'order', ['Distance', 'Health', 'Crosshair'], 0, '多目标排序'),
      B('Full Charge', 'fullCharge', '只在挥击蓄满时出手', 1),
    ],

    hitselect: [
      E('Mode', 'mode', ['First', 'Last', 'Health'], 0, 'First 抢先手 / Last 后手 / Health 等残血'),
      S('Min Health', 'minHealth', 0, 0, 20, 0.5, '目标血量低于该值才追加出手'),
      S('Delay', 'delay', 60, 0, 600, 10, '出手前等待（毫秒）'),
      S('Hold', 'hold', 200, 0, 2000, 10, '单次锁定保持（毫秒）'),
      B('Only Killable', 'onlyKillable', '只在能一击带走时出手', 0)
    ],

    autoclicker: [
      S('CPS Limit', 'cps', 0, 0, 20, 0.5, '点击频率'),
      S('Jitter', 'jitter', 2, 0, 20, 1, '间隔抖动（±毫秒的倍数）'),
      B('Only Holding', 'onlyHold', '仅在手动按住左键时生效', 0),
      S('Drop Chance', 'dropChance', 0, 0, 50, 1, '跳过出手的概率（%）'),
      S('Burst', 'burst', 1, 1, 5, 1, '每次触发的连击数')
    ],

    targetstrafe: [
      S('Radius', 'radius', 3, 1, 12, 0.5, '绕圈半径（格）'),
      S('Speed', 'speed', 5, 1, 20, 0.5, '绕圈速度'),
      E('Direction', 'direction', ['Circle', 'Left', 'Right', 'Random'], 0, '绕行方向'),
      B('Jump', 'jump', '绕圈时附加起跳', 0),
      B('Combat Only', 'combat', '仅在有目标时绕圈', 1)
    ],

    stepup: [
      S('Height', 'height', 1.05, 0.5, 3, 0.05, '单次抬升高度（格）'),
      B('Only Sprint', 'onlySprint', '仅在疾跑时触发', 0),
      S('Cooldown', 'cooldown', 120, 0, 1000, 10, '两次抬升间隔（毫秒）')
    ],

    waterwalk: [
      S('Lift', 'lift', 0.12, 0, 1, 0.01, '水面支撑速度'),
      B('Surface Only', 'surfaceOnly', '只在接近水面时生效', 1),
      S('Depth', 'depth', 1.5, 0.2, 8, 0.1, '允许触发的水深')
    ],

    noswimdown: [
      S('Lift', 'lift', 0.12, 0, 1, 0.01, '抵抗下沉的速度'),
      B('Only Shift', 'onlyShift', '仅在按住下潜键时生效', 0)
    ],

    wallrun: [
      S('Speed', 'speed', 4, 0.5, 20, 0.5, '贴墙速度'),
      S('Range', 'range', 0.9, 0.2, 4, 0.1, '墙距判定（格）'),
      S('Vertical', 'vertical', 0.15, 0, 1, 0.01, '贴墙时的上升速度'),
      S('Max Time', 'maxTime', 1200, 100, 6000, 100, '单次贴墙上限（毫秒）')
    ],

    moonwalk: [
      S('Speed', 'speed', 6, 1, 30, 0.5, '倒退速度'),
    ],

    antiafk: [
      S('Interval', 'interval', 4000, 500, 30000, 100, '动作间隔（毫秒）'),
      E('Mode', 'mode', ['Rotate', 'Move', 'Jump', 'Mixed'], 0, '保持活跃的方式'),
      S('Amount', 'amount', 25, 1, 180, 1, '每次动作幅度'),
      B('Jump', 'jump', '动作里附带起跳', 1)
    ],

    autolook: [
      S('Range', 'range', 24, 1, 128, 1, '看向距离'),
      S('Smooth', 'smooth', 4, 0.5, 40, 0.5, '转向速度'),
      S('Max Step', 'maxStep', 6, 0.5, 45, 0.5, '单帧最大转角（度）'),
      B('Ignore Ally', 'ignoreAlly', '不看队友', 1),
    ],

    viewlock: [
      B('Lock Pitch', 'lockPitch', '锁定俯仰角', 1),
      S('Pitch', 'pitch', 0, -89, 89, 1, '锁定的俯仰角（度）'),
      S('Smooth', 'smooth', 6, 1, 40, 0.5, '回正速度')
    ],

    spectate: [
      S('Range', 'range', 32, 1, 128, 1, '锁定距离'),
      E('Mode', 'mode', ['Fixed', 'Rotate'], 0, 'Fixed 锁一个 / Rotate 轮换'),
      S('Cycle', 'cycleMs', 4000, 500, 30000, 100, '轮换间隔（毫秒）')
    ],

    radar: [
      S('Range', 'range', 48, 8, 160, 1, '雷达覆盖半径（格）'),
      S('Size', 'size', 140, 80, 320, 10, '雷达尺寸（像素）'),
      S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
      S('Y', 'y', 20, 0, 2000, 10, '屏幕纵向位置'),
      B('Rotate', 'rotate', '随视角旋转', 1),
      B('Draw Ally', 'ally', '显示队友', 1)
    ],

    hitlog: [
      S('Max Lines', 'max', 5, 1, 20, 1, '保留条数'),
      S('Duration', 'dur', 2500, 500, 15000, 100, '单条停留（毫秒）'),
      S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
      S('Y', 'y', 400, 0, 2000, 10, '屏幕纵向位置'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率')
    ],

    targetinfo: [
      S('Range', 'range', 24, 1, 128, 1, '读取距离'),
      E('Mode', 'mode', ['Nearest', 'Crosshair'], 0, '信息取自最近目标或准星目标'),
      S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
      S('Y', 'y', 60, 0, 2000, 10, '屏幕纵向位置'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
      B('Show Health', 'health', '显示血量', 1),
      B('Show Distance', 'distance', '显示距离', 1)
    ],

    keystats: [
      S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
      S('Y', 'y', 500, 0, 2000, 10, '屏幕纵向位置'),
      S('Window', 'window', 1000, 200, 5000, 100, 'CPS 统计窗口（毫秒）'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率')
    ],

    sessioninfo: [
      S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
      S('Y', 'y', 540, 0, 2000, 10, '屏幕纵向位置'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
      B('Show Attack', 'attack', '显示出手次数', 1),
      B('Show Uptime', 'uptime', '显示在线时长', 1)
    ],

    perfguard: [
      S('Low FPS', 'lowFps', 40, 10, 120, 1, '低于该帧率判定为卡顿'),
      S('Sample', 'sample', 2000, 500, 10000, 100, '采样窗口（毫秒）'),
      B('Disable Visual', 'visual', '卡顿时自动关掉视觉模块', 1),
      B('Restore', 'restore', '恢复后自动打开', 1)
    ],

    crosshair: [
      S('Size', 'size', 9, 2, 40, 1, '准星长度（像素）'),
      S('Gap', 'gap', 4, 0, 20, 1, '中心空隙（像素）'),
      S('Width', 'width', 2, 1, 6, 1, '线宽（像素）'),
      S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
      E('Shape', 'shape', ['Cross', 'Dot', 'Circle'], 0, '准星形状')
    ],

    targethud2: [
      S('Range', 'range', 48, 1, 128, 1, '锁定距离'),
      E('Mode', 'mode', ['Nearest', 'Crosshair', 'Lowest HP'], 0, '取最近 / 取准星 / 取血最少的'),
      E('Anchor', 'anchor', ['Above Head', 'Fixed'], 0, '贴目标头顶或固定在屏幕上'),
      S('X', 'x', 20, 0, 2000, 10, 'Fixed 模式下的横向位置'),
      S('Y', 'y', 90, 0, 2000, 10, 'Fixed 模式下的纵向位置'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '面板缩放'),
      S('Alpha', 'alpha', 100, 0, 100, 1, '不透明度（%）'),
      B('HP Text', 'hpText', '显示血量数值', 1),
      B('Distance', 'distance', '显示距离', 1),
      B('Held Item', 'held', '显示手持物品', 1),
      B('Armor', 'armor', '显示护甲点', 1),
      B('Ground Ring', 'ring', '目标脚下画定位圈', 1),
      B('Include Ally', 'ally', '把队友也算进来', 0)
    ],

    damageindicator: [
      S('Duration', 'dur', 900, 200, 4000, 50, '单个数字停留（毫秒）'),
      S('Rise', 'rise', 1.1, 0, 4, 0.1, '上飘高度（格）'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
      S('X', 'x', 20, 0, 2000, 10, '统计面板横向位置'),
      S('Y', 'y', 620, 0, 2000, 10, '统计面板纵向位置'),
      B('Show Total', 'total', '显示累计与 DPS', 1)
    ],

    combo: [
      S('Gap', 'gap', 1200, 200, 8000, 50, '超过该间隔判定断连（毫秒）'),
      S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
      S('Y', 'y', 660, 0, 2000, 10, '屏幕纵向位置'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
      B('Show Damage', 'dmg', '显示本次连击累计伤害', 1),
      B('Show Best', 'best', '显示历史最高连击', 1)
    ],

    offscreen: [
      S('Range', 'range', 48, 4, 160, 1, '检测距离'),
      S('Radius', 'radius', 34, 10, 48, 1, '箭头距屏幕中心的比例（%）'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '箭头缩放'),
      B('Distance', 'distance', '箭头下方标距离', 1),
      B('Include Ally', 'ally', '把队友也算进来', 0)
    ],

    rangering: [
      S('Reach', 'reach', 3.6, 1, 12, 0.05, '攻击距离（格）'),
      S('Search', 'search', 16, 4, 64, 1, '距离数值取自该范围内的目标'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
      B('Self Ring', 'self', '自己脚下画攻击距离环', 1),
      B('Show Value', 'value', '屏幕中心显示距离与差值', 1),
      B('On Target', 'onTarget', '目标身上标距离数值', 1)
    ],

    hitrate: [
      S('Window', 'window', 15000, 2000, 120000, 500, '统计窗口（毫秒）'),
      S('X', 'x', 20, 0, 2000, 10, '屏幕横向位置'),
      S('Y', 'y', 700, 0, 2000, 10, '屏幕纵向位置'),
      S('Scale', 'scale', 1, 0.5, 3, 0.1, '字号倍率'),
      B('Show Total', 'total', '显示累计命中次数', 1)
    ]
  };

  // ── 合并：同名项只补 k，不重复添加
  const report = Object.create(null);

  for (const def of RAW_MODULES) {
    const key = nid(def.name);
    const extra = EXTRA[key];

    if (!extra) {
      continue;
    }

    const list = def.settings || (def.settings = []);
    const names = new Set(list.map((s) => s.n));
    let n = 0;

    for (const item of extra) {
      if (names.has(item.n)) {
        const hit = list.find((s) => s.n === item.n);

        if (hit && !hit.k) {
          hit.k = item.k;
        }

        continue;
      }

      names.add(item.n);
      list.push(item);
      n += 1;
    }

    report[def.name] = n;
  }

  window.__EROSCLIENT_SETTINGS_EXTRA = report;

  // ── PerfGuard 页面侧：游戏 iframe 报低帧就关视觉模块，帧率回落后再开回来
  const PERF_VISUAL = ['esp', 'esp2d', 'tracers', 'skeleton', 'nametags', 'headcircle', 'healthtext',
    'itemesp', 'hitmarker', 'blockhighlight', 'breadcrumbs', 'fovcircle', 'bullettracers'];

  if (window.top === window) {
    const perf = { at: 0, saved: [] };

    window.addEventListener('message', (ev) => {
      const d = ev && ev.data;

      if (!d || d.channel !== 'erosclient-perf' || d.type !== 'throttle') {
        return;
      }

      if (Date.now() - perf.at < 3000) {
        return;
      }

      perf.at = Date.now();

      if (typeof BY_NAME === 'undefined' || typeof setModuleOn !== 'function') {
        return;
      }

      const resolve = (id) => BY_NAME[id] || BY_NAME[norm(id)] || null;

      if (d.restore) {
        for (const id of perf.saved) {
          const mod = resolve(id);

          if (mod) {
            setModuleOn(mod, true);
          }
        }

        perf.saved = [];

        return;
      }

      perf.saved = [];

      for (const id of PERF_VISUAL) {
        const mod = resolve(id);

        if (!mod || !mod.on) {
          continue;
        }

        setModuleOn(mod, false);
        perf.saved.push(id);
      }
    });
  }
})();

/* ===== js/modules-more.js ===== */
/* ===== js/modules-more.js ===== */
/**
 * ErosClient mobile —— 模块补齐与游戏侧对齐
 *
 * 三件事：
 *  1) 模块 id 修正：KillSound/UnLock/ThirdPerson/BulletTracers 的 nm.l 和游戏侧
 *     真实 id 对不上（killsuit / cosmetic / thirdpersonview / tracers），
 *     下发出去游戏侧 on(id) 永远为假，开关点了等于没点。
 *  2) 键补齐：只写 k 不写游戏侧真实键名的设置项，下发后在游戏侧读不到，
 *     表现为"滑块能拖、游戏里没反应"。这里按游戏侧 num()/flag() 的键名补 k。
 *  3) 新增模块：游戏侧已有 step 实现、面板里根本没有入口的 41 个功能全部挂出来。
 *
 * 全部靠 k 字段主动对齐，不依赖设置项索引，不会串旧存档。
 */
(() => {
  'use strict';

  if (typeof register !== 'function' || !Array.isArray(RAW_MODULES)) return;

  const norm = (x) => String(x || '').toLowerCase().replace(/[\s_]/g, '');

  /* ── 1. 模块 id 修正 ── */
  const FIX_ID = {
    KillSound: 'killsuit',
    UnLock: 'cosmetic',
    ThirdPerson: 'thirdpersonview',
    ThirdPersonView: 'thirdpersonview',
    BulletTracers: 'tracers'
  };

  for (const def of RAW_MODULES) {
    const id = FIX_ID[def.name];
    if (!id || !def.nm) continue;
    def.nm = Object.assign({}, def.nm, { l: id });
  }

  function hasKey(def, k) {
    return (def.settings || []).some((s) => (s.k || norm(s.n)) === k);
  }

  /* ── 2. 键补齐 ── */

  const KEYPATCH = {
    AimBot: [
      {t:'n',n:'Aim Distance',d:'Max distance to pick a target.',v:64,min:4,max:256,step:1,k:'aimDist'},
      {t:'n',n:'Aim FOV',d:'Field of view used for target pick.',v:120,min:10,max:360,step:5,k:'fov'},
      {t:'n',n:'Aim Speed',d:'Turn speed toward the target.',v:12,min:1,max:60,step:1,k:'aimSpeed'},
      {t:'n',n:'Max Step',d:'Max angle change per tick.',v:1.2,min:0.1,max:6,step:0.1,k:'aimMaxStep'},
      {t:'n',n:'Aim Part',d:'0 body / 1 head / 2 nearest.',v:0,min:0,max:2,step:1,k:'aimPart'},
      {t:'n',n:'Target Priority',d:'0 distance / 1 angle / 2 health / 3 index.',v:0,min:0,max:3,step:1,k:'priority'},
      {t:'b',n:'Visibility Check',d:'Skip targets behind walls.',v:0,k:'visCheck'},
      {t:'b',n:'Auto Shoot',d:'Fire when the crosshair is on target.',v:0,k:'autoShoot'}
    ],
    CrouchShot: [
      {t:'b',n:'Only On Ground',d:'',v:1,k:'ground'}
    ],
    TriggerBot: [
      {t:'n',n:'Trigger Range',d:'',v:3,min:1,max:12,step:0.5,k:'range'},
      {t:'n',n:'Trigger FOV',d:'',v:8,min:1,max:60,step:1,k:'trgFov'},
      {t:'n',n:'CPS',d:'Clicks per second.',v:12,min:1,max:20,step:1,k:'cps'},
      {t:'b',n:'Wall Check',d:'',v:1,k:'wallCheck'}
    ],
    KillSound: [
      {t:'n',n:'Max Distance',d:'',v:24,min:4,max:128,step:4,k:'maxDistance'}
    ],
    UnLock: [
      {t:'n',n:'Max Level',d:'',v:20,min:1,max:100,step:1,k:'level'},
      {t:'n',n:'Poll Ms',d:'',v:2000,min:200,max:8000,step:200,k:'poll'},
      {t:'b',n:'Unlock All',d:'',v:1,k:'unlockAll'},
      {t:'b',n:'Equip All',d:'',v:1,k:'equipAll'}
    ],
    NoJumpDelay: [
      {t:'b',n:'Ignore Water',d:'',v:1,k:'ignoreWater'}
    ],
    Sprint: [
      {t:'b',n:'Only On Ground',d:'',v:0,k:'onlyOnGround'}
    ],
    BulletTracers: [
      {t:'n',n:'Range',d:'',v:64,min:4,max:256,step:4,k:'range'},
      {t:'n',n:'Alpha',d:'',v:100,min:0,max:255,step:5,k:'alpha'},
      {t:'n',n:'Origin',d:'',v:0,min:0,max:3,step:1,k:'origin'},
      {t:'n',n:'Width',d:'',v:1,min:0.2,max:8,step:0.2,k:'width'},
      {t:'b',n:'Draw Allies',d:'',v:1,k:'ally'}
    ],
    ThirdPerson: [
      {t:'n',n:'Mode',d:'',v:0,min:0,max:2,step:1,k:'mode'},
      {t:'b',n:'Restore',d:'',v:1,k:'restore'},
      {t:'b',n:'Lock',d:'',v:1,k:'lock'},
      {t:'b',n:'Hide Self',d:'',v:0,k:'hideSelf'}
    ],
    ThirdPersonView: [
      {t:'n',n:'Mode',d:'',v:0,min:0,max:2,step:1,k:'mode'},
      {t:'b',n:'Restore',d:'',v:1,k:'restore'},
      {t:'b',n:'Lock',d:'',v:1,k:'lock'},
      {t:'b',n:'Hide Self',d:'',v:0,k:'hideSelf'}
    ],
    ESP: [
      {t:'n',n:'Alpha',d:'',v:100,min:0,max:255,step:5,k:'alpha'},
      {t:'b',n:'Draw Allies',d:'',v:1,k:'allyDraw'},
      {t:'b',n:'Rainbow',d:'',v:0,k:'rainbow'},
      {t:'b',n:'Show Health',d:'',v:1,k:'health'},
      {t:'b',n:'Show Distance',d:'',v:1,k:'distance'}
    ],
  };

  for (const def of RAW_MODULES) {
    const patch = KEYPATCH[def.name];
    if (!patch) continue;
    def.settings = def.settings || [];
    for (const st of patch) {
      if (hasKey(def, st.k)) continue;
      def.settings.push(Object.assign({}, st));
    }
  }

  /* ── 3. 新增模块（游戏侧已有 step 实现，这里补面板入口） ── */
  function N(k, v, min, max, step, n, d) {
    return { t: 'n', n: n, d: d || '', v: v, min: min, max: max, step: step, k: k };
  }
  function B(k, v, n, d) {
    return { t: 'b', n: n, d: d || '', v: v ? 1 : 0, k: k };
  }

  function def(name, id, cat, desc, nums, flags, dOn) {
    const settings = [];
    for (const s of nums) settings.push(N(s[0], s[1], s[2], s[3], s[4], labelOf(s[0]), ''));
    for (const f of flags) settings.push(B(f[0], f[1], labelOf(f[0]), ''));
    register({
      name: name,
      desc: desc,
      cat: cat,
      nm: { l: id, ls: wordsOf(name), n: name, ns: wordsOf(name) },
      disp: '',
      settings: settings,
      onRender: null,
      defaultOn: !!dOn,
      onEnable() {}
    });
  }

  function labelOf(k) {
    return String(k).replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).trim();
  }
  function wordsOf(name) {
    return String(name).replace(/([A-Z])/g, ' $1').trim();
  }

  def('KillAura', 'killaura', 'Combat', 'Attacks entities in range automatically.',
      [['range',4.5,1,8,0.5]],
      []);

  def('InfiniteAura', 'infiniteaura', 'Combat', 'Aura without a hard range limit.',
      [['range',30,1,60,0.5]],
      [['walls',1]]);

  def('AutoFire', 'autofire', 'Combat', 'Fires the gun automatically at targets.',
      [['range',8,1,32,0.5]],
      [['walls',0]]);

  def('Hitbox', 'hitbox', 'Combat', 'Expands the hitbox of targets.',
      [['scale',1.6,0.5,4,0.1]],
      []);

  def('Reach', 'reach', 'Combat', 'Extends attack reach.',
      [['range',6,1,12,0.5]],
      [['onlyClick',1], ['walls',0]]);

  def('Backtrack', 'backtrack', 'Combat', 'Delays incoming positions for easier hits.',
      [['delay',150,0,1000,10]],
      []);

  def('ForwardTrack', 'forwardtrack', 'Combat', 'Predicts target movement ahead.',
      [['lead',100,0,500,10], ['range',12,1,64,1], ['smooth',8,1,30,1]],
      [['aim',1]]);

  def('BulletPredict', 'bulletpredict', 'Combat', 'Aims ahead of moving targets.',
      [['range',16,1,64,1], ['lead',120,0,500,10], ['maxLead',3,0,10,0.5]],
      [['vertical',1], ['moving',1]]);

  def('Criticals', 'criticals', 'Combat', 'Forces critical hits.',
      [['strength',0.12,0,1,0.02]],
      [['onlyTarget',1]]);

  def('GunTweaks', 'guntweaks', 'Combat', 'Patches gun stats: ammo, recoil and spread.',
      [],
      [['inf',1], ['recoil',1], ['spread',1], ['oneshot',0]]);

  def('Speed', 'speed', 'Movement', 'Increases movement speed.',
      [['speed',7,1,20,0.1]],
      [['onlyGround',0], ['inWater',1], ['multiply',0]]);

  def('AirSpeed', 'airspeed', 'Movement', 'Allows faster air movement.',
      [['speed',6,1,20,0.5], ['lift',0,0,5,0.1]],
      []);

  def('AirJump', 'airjump', 'Movement', 'Extra jumps while airborne.',
      [['cooldown',300,0,2000,50], ['max',3,1,10,1], ['power',0.42,0,2,0.02]],
      [['reset',1]]);

  def('LongJump', 'longjump', 'Movement', 'Long jump on ground take-off.',
      [['cooldown',1000,0,5000,100], ['power',8,1,30,0.5], ['upward',0.42,0,2,0.02]],
      [['onlyGround',1]]);

  def('DamageBoost', 'damageboost', 'Movement', 'Converts fall damage into horizontal speed.',
      [['maxSpeed',20,1,60,1], ['multiplier',0.6,0,3,0.1], ['upward',0.42,0,2,0.02]],
      [['vertical',1]]);

  def('Bhop', 'bhop', 'Movement', 'Auto jumps to keep momentum.',
      [['chance',100,0,100,5], ['speed',0,0,10,0.5]],
      [['forward',1]]);

  def('Fly', 'fly', 'Movement', 'Free flight.',
      [['speed',6,1,30,0.5], ['vertical',4,0,20,0.5]],
      [['noWater',0], ['hover',1], ['antiKick',1]]);

  def('Phase', 'phase', 'Movement', 'Passes through blocks.',
      [['speed',3,0.5,10,0.5]],
      [['sneakOnly',0]]);

  def('ReverseStep', 'reversestep', 'Movement', 'Pulls you down quickly from ledges.',
      [['speed',2,0.5,10,0.5]],
      [['descend',1]]);

  def('Timer', 'timer', 'Movement', 'Scales the client tick timer.',
      [['speed',1.2,0.2,5,0.05]],
      [['attack',1], ['world',0]]);

  def('NoSlowdown', 'noslowdown', 'Movement', 'Ignores slowdown from water and webs.',
      [],
      [['water',1], ['web',1]]);

  def('FastStop', 'faststop', 'Movement', 'Stops movement instantly.',
      [],
      []);

  def('AutoWalk', 'autowalk', 'Movement', 'Walks forward automatically.',
      [['direction',0,0,3,1]],
      [['sprint',1]]);

  def('ServerSneak', 'serversneak', 'Movement', 'Sneaks server-side while standing.',
      [],
      [['force',1], ['camera',1]]);

  def('Derp', 'derp', 'Movement', 'Randomizes the look direction.',
      [['yaw',25,0,180,5]],
      []);

  def('AntiBot', 'antibot', 'Player', 'Filters out bots from target lists.',
      [['minHealth',0,0,20,1], ['stillMs',1500,0,5000,100]],
      [['ignoreInvisible',1], ['onlyPlayer',1], ['needMove',1]]);

  def('AutoDisconnect', 'autodisconnect', 'Player', 'Leaves when enemies or low health are detected.',
      [['enemyRange',6,1,32,0.5], ['health',6,0,20,1]],
      [['onlineOnly',1], ['useHealth',1]]);

  def('Friends', 'friends', 'Player', 'Treats listed players as friends.',
      [],
      [['filter',1]]);

  def('Teams', 'teams', 'Player', 'Keeps teammates out of target lists.',
      [],
      [['allyMode',1], ['ignore',1], ['engine',1], ['useNames',1], ['samePrefix',0]]);

  def('NoRotate', 'norotate', 'Player', 'Ignores server look corrections.',
      [['tolerance',0.05,0,1,0.01]],
      [['yaw',1], ['pitch',1]]);

  def('NoPacket', 'nopacket', 'Player', 'Blocks outgoing packets of the selected kinds.',
      [],
      [['attack',0], ['swing',0], ['chat',0], ['move',0], ['queue',0]]);

  def('FreeCam', 'freecam', 'Player', 'Free camera detached from the body.',
      [['distance',3,0.5,20,0.5]],
      []);

  def('Surround', 'surround', 'Player', 'Places blocks around the player.',
      [['delay',60,0,500,10], ['radius',1,1,4,1]],
      [['combat',1]]);

  def('AntiDetect', 'antidetect', 'Misc', 'Checks detection vectors on a timer.',
      [['poll',1000,200,8000,200]],
      [['console',1]]);

  def('AutoQueue', 'autoqueue', 'Misc', 'Requeues matches automatically.',
      [['attempts',10,1,50,1], ['interval',2000,200,10000,200], ['mode',0,0,2,1]],
      []);

  def('DeviceSpoof', 'devicespoof', 'Misc', 'Spoofs device fingerprints.',
      [['cores',16,1,64,1], ['memory',16,1,64,1]],
      [['webdriver',1]]);

  def('LoginSpoof', 'loginspoof', 'Misc', 'Account suite: Spoof / Email Register / Both / Real Account (real Bili login).',
      [],
      [['super',1], ['unlocks',1], ['loggedIn',1], ['gate',1], ['net',1], ['restore',1]]);

  def('ACShield', 'acshield', 'Misc', 'Keeps movement and combat inside server-tolerated limits.',
      [['range',3,2,6,0.1], ['cps',12,4,30,1], ['damage',40,5,99,1], ['moveSpeed',12,4,30,1]],
      [['safeRange',1], ['safeCps',1], ['safeMove',1]], true);

  def('StaffAlert', 'staffalert', 'Misc', 'Alerts when staff are detected.',
      [['poll',1500,200,8000,200]],
      [['super',1], ['sound',1]]);

  def('MidClick', 'midclick', 'Misc', 'Binds an action to the middle mouse button.',
      [['action',0,0,3,1]],
      []);

  def('Optimize', 'optimize', 'Misc', 'Low end rendering preset switch.',
      [['renderDist',4,2,16,1], ['resScale',0.85,0.3,1,0.05], ['shaders',0,0,2,1], ['maxFps',60,15,240,15], ['fovEffects',0,0,2,1], ['chunkBudget',10,1,40,1]],
      [['clouds',0], ['bobbing',0], ['dynRes',1], ['fastGraphics',1], ['weather',1], ['freezeTime',0], ['particles',1], ['perfmon',1]]);

  // ESP2D 已并入 ESP（modules/Player/ESP.js）：同 id 会被下面的合并逻辑吃掉，
  // 但键名不同（alpha 在两边语义相反），索性不再声明。

  /* ── 4. 同 id 模块合并（ESP×2 / ThirdPerson×3 争同一组键，后写覆盖前写） ── */
  const byId = new Map();
  const keep = [];
  for (const def of RAW_MODULES) {
    const id = (def.nm && (def.nm.l || def.nm.ls)) || norm(def.name);
    const first = byId.get(id);
    if (!first) {
      byId.set(id, def);
      keep.push(def);
      continue;
    }
    for (const st of def.settings || []) {
      if (hasKey(first, st.k || norm(st.n))) continue;
      (first.settings = first.settings || []).push(st);
    }
  }
  RAW_MODULES.length = 0;
  for (const def of keep) RAW_MODULES.push(def);

  /* ── 5. ToggleSounds：原实现依赖 data-erosclient-audio-base 与外部 wav，
        手机版没有这两个东西，改成 WebAudio 现场合成，三档音色与音量照旧可调。 ── */
  const ts = RAW_MODULES.find((m) => m.name === 'ToggleSounds');
  if (ts && !window.__erosclientToggleAudio) {
    window.__erosclientToggleAudio = true;
    let actx = null;
    function beep(up) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        actx = actx || new AC();
        if (actx.state === 'suspended') actx.resume();
        const mod = typeof getMod === 'function' ? getMod('ToggleSounds') : null;
        let idx = 1;
        let vol = 1;
        if (mod && mod.settings) {
          const snd = mod.settings.find((s) => s.n === 'Sound');
          if (snd) {
            const raw = snd.vals ? snd.vals[Math.round(Number(snd.v))] : snd.v;
            const pos = snd.vals ? ['Smooth', 'Celestial', 'Nursultan'].indexOf(raw) : Math.round(Number(raw));
            idx = pos >= 0 ? pos : 1;
          }
          const vs = mod.settings.find((s) => s.n === 'Volume');
          const v = Number(vs ? vs.v : 1);
          if (Number.isFinite(v)) vol = Math.max(0, Math.min(1, v));
        }
        const base = [520, 720, 300][idx] || 720;
        const t0 = actx.currentTime;
        const osc = actx.createOscillator();
        const gain = actx.createGain();
        osc.type = idx === 0 ? 'sine' : idx === 2 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(up ? base : base * 0.72, t0);
        osc.frequency.exponentialRampToValueAtTime(up ? base * 1.5 : base * 0.5, t0 + 0.12);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.22 * vol), t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
        osc.connect(gain);
        gain.connect(actx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.19);
      } catch (e) {}
    }
    document.addEventListener('erosclient:module-toggle', (event) => {
      const mod = typeof getMod === 'function' ? getMod('ToggleSounds') : null;
      if (!mod || !mod.on) return;
      beep(Boolean(event && event.detail && event.detail.enabled));
    }, true);
  }

  /* ── 6. CustomName：游戏侧靠 hello 包里的 name 生效，这里补 6 档呼号选择，
        下发键 customname.preset，由 erosclient-game.js 的 stepCustomName 消费。 ── */
  const cn = RAW_MODULES.find((m) => m.name === 'CustomName');
  if (cn) {
    if (!hasKey(cn, 'preset')) {
      cn.settings = [
        { t: 'e', n: 'Callsign', d: 'Name shown to other players.', v: 0,
          vals: ['Nova', 'Ace', 'Wraith', 'Ghost', 'Viper', 'Rook'], k: 'preset' }
      ];
    }
    cn.onEnable = function () {};
  }

  /* ── 7. 自检导出：面板外也能核对补齐结果 ── */
  try {
    const ids = [];
    for (const def of RAW_MODULES) {
      const id = (def.nm && (def.nm.l || def.nm.ls)) || norm(def.name);
      if (id && ids.indexOf(id) < 0) ids.push(id);
    }
    const fixed = {};
    for (const def of RAW_MODULES) {
      if (FIX_ID[def.name]) fixed[def.name] = def.nm && def.nm.l;
    }
    const bad = [];
    const cats = {};
    for (const def of RAW_MODULES) {
      const id = (def.nm && (def.nm.l || def.nm.ls)) || norm(String(def.name || ''));
      if (!def.name || !def.cat || !id) bad.push({ name: def.name || null, cat: def.cat || null, id: id || null });
      cats[def.cat] = (cats[def.cat] || 0) + 1;
    }
    window.__erosclientMoreInfo = {
      version: '1.8',
      modules: RAW_MODULES.length,
      uniqueIds: ids.length,
      ids: ids,
      bad: bad,
      cats: cats,
      fixed: fixed,
      keys: {
        aimbot: (RAW_MODULES.find((m) => m.name === 'AimBot') || { settings: [] }).settings.map((s) => s.k).filter(Boolean),
        killsound: (RAW_MODULES.find((m) => m.name === 'KillSound') || { settings: [] }).settings.map((s) => s.k).filter(Boolean)
      }
    };
  } catch (e) {}
})();

/* ===== js/modules-gap.js ===== */
/**
 * ErosClient 1.9.23 —— GodMode 面板入口 + MidClick 动作枚举化
 *
 * 审计口径：扫 extension/erosclient-game.js、erosclient-extra.js、erosclient-plus.js 里真实的
 * on()/num()/flag() 调用，取 (模块 id, 键名)，与 UI 侧 register() 声明做键级比对。
 *
 * 比对结果（v1.9.23）：
 *   - ACShield / MidClick / AntiDetect 在 js/modules-more.js 已有 def，键全在，不动；
 *     AntiDetect 缺的 scrub / surface 两个布尔在本文件就地 push（settings-extra.js 排在
 *     modules-more.js 之前，EXTRA 表查不到尚未创建的 def，只能在 def 出现之后再补）。
 *   - KillSound 缺 volume、TriggerBot 缺 walls / charge，本文件就地 push。
 *   - GodMode 游戏侧 9 个键（net/max/hp/dmg/kb/death/fall/fire/void）全有消费点，
 *     UI 侧无任何 def，面板点不到 —— 本文件负责挂出来。
 *   - MidClick 的 action 在 modules-more 里是 0~3 的裸滑块，游戏侧 midClickRun(mode)
 *     按值分支（0=Key Q、1=空、2=攻击、3=跳跃），滑块看不出对应关系，这里改成枚举。
 *
 * 所有 k 都直接写游戏侧 num()/flag() 的第二参数，不依赖设置项索引，不会串旧存档。
 */
(() => {
  'use strict';

  const REG = (typeof register === 'function')
    ? register
    : (typeof window !== 'undefined' && typeof window.register === 'function' ? window.register : null);

  if (!REG) {
    return;
  }

  const B = (n, k, d, v) => ({ t: 'b', n, k, d, v: v ? 1 : 0 });
  const S = (n, k, v, min, max, step, d) => ({ t: 's', n, k, d, v, min, max, step });

  /* ── GodMode：帧内拦截兜底 ─────────────────────────────────────────── */
  REG({
    name: 'GodMode',
    desc: '血量、伤害、击退、死亡、落地、燃烧、虚空逐个拦；也可直接切到游戏原生创造模式（不走逐帧拦截）。开启后电脑按 G、手机点「创背」按钮呼出创造背包。',
    cat: 'Player',
    settings: [
      B('Net Lock', 'net', '接管联机包通道，关掉 LoginSpoof 也能单开', 1),
      S('Max Events', 'max', 20, 1, 200, 1, '单帧最多处理的拦截次数，掉帧时调大'),
      B('Health Lock', 'hp', '血量锁在上限，外部伤害不落血', 1),
      B('Damage Guard', 'dmg', '伤害落点拦截', 1),
      B('Knockback', 'kb', '击退速度归零', 1),
      B('Death Guard', 'death', '死亡标记实时撤销', 1),
      B('No Fall', 'fall', '落地伤害免疫', 1),
      B('No Fire', 'fire', '燃烧与持续伤害免疫', 1),
      B('Void Save', 'void', '落虚空拉回安全高度', 0),
    B('Creative Mode', 'creative', '直接调用游戏原生创造模式：不掉血/不耗物品/5格距离。枪战页每帧会把创造打回生存，此开关会自动重断言', 0),
    B('Creative NoClip', 'creativeNoclip', '创造模式下同时开启穿墙飞行；只想要无敌不要穿墙可关掉', 1)
    ]
  });

  const beside0 = (typeof RAW_MODULES !== 'undefined' && Array.isArray(RAW_MODULES))
    ? RAW_MODULES
    : (typeof window !== 'undefined' && Array.isArray(window.RAW_MODULES) ? window.RAW_MODULES : null);

  /* ── AntiDetect：modules-more 只给了 poll / console，游戏侧还要 scrub / surface ── */
  if (beside0) {
    const ad = beside0.find((d) => d && d.name === 'AntiDetect');

    if (ad) {
      ad.settings = ad.settings || [];

      const has = (k) => ad.settings.some((s) => s && s.k === k);
      const add = (n, k, d, v) => { if (!has(k)) ad.settings.push(B(n, k, d, v)); };

      add('Scrub', 'scrub', '擦掉自身挂在页面上的痕迹字段', 1);
      add('Surface', 'surface', '还原被改写的原生函数表面', 1);
    }
  }

  /* ── KillSound：游戏侧 stepKillSuit 还读 volume（默认 55），面板只有档位没有音量 ── */
  if (beside0) {
    const ks = beside0.find((d) => d && d.name === 'KillSound');

    if (ks) {
      ks.settings = ks.settings || [];

      const has = (k) => ks.settings.some((s) => s && s.k === k);

      if (!has('volume')) {
        ks.settings.push(S('Volume', 'volume', 55, 0, 100, 5, '击杀音效音量，0 静音'));
      }
    }
  }

  /* ── TriggerBot：游戏侧读 walls；满蓄力已由通用 fullCharge 提供，
   *    早先补的 charge 键既无人读取又会在面板生成同名「Full Charge」重复行，已移除。 ── */
  if (beside0) {
    const tb = beside0.find((d) => d && d.name === 'TriggerBot');

    if (tb) {
      tb.settings = tb.settings || [];

      const has = (k) => tb.settings.some((s) => s && s.k === k);
      const addB = (n, k, d, v) => { if (!has(k)) tb.settings.push(B(n, k, d, v)); };

      addB('Through Walls', 'walls', '射线被方块挡住也照打，服务端校验看它脸色', 0);
    }
  }

  /* ── MidClick：裸滑块 0~3 换成看得懂的动作枚举 ─────────────────────── */
  const beside = (typeof RAW_MODULES !== 'undefined' && Array.isArray(RAW_MODULES))
    ? RAW_MODULES
    : (typeof window !== 'undefined' && Array.isArray(window.RAW_MODULES) ? window.RAW_MODULES : null);

  if (beside) {
    const hit = beside.find((d) => d && d.name === 'MidClick');

    if (hit && Array.isArray(hit.settings)) {
      const item = hit.settings.find((s) => s && s.k === 'action');

      if (item) {
        item.t = 'e';
        item.vals = ['Key Q', 'Off', 'Attack', 'Jump'];
        item.v = Math.max(0, Math.min(3, Number(item.v) || 0));
        item.d = 'Key Q 切/丢物品 · Off 不动作 · Attack 打当前目标 · Jump 起跳';
        delete item.min;
        delete item.max;
        delete item.step;
      }
    }
  }
})();

/* ===== js/augment.js ===== */
/*
 * 模块增强层（MAIN world，外层页 + 游戏 iframe 双分支）
 *
 * 给所有模块补齐可调设置项，并保证补上去的每一项都真的有人执行：
 *   专用项 —— 只补模块源码里确实用 setting() 读过的名字，不造死键
 *   通用项 —— 由本文件自己执行，不依赖模块配合：
 *     Only In Game      非对局中强制禁用（config 下发层门控）
 *     Hide When UI Open 面板打开时强制禁用
 *     Toggle Sound      开关模块时播放音效
 *     Notify            开关模块时推一条通知
 *
 * 加载位置：所有 modules/*.js 之后、js/main.js 之前（main.js 里才 buildModules）。
 */
(() => {
  'use strict';

  const inGame = typeof ErosClientGames !== 'undefined' && ErosClientGames.isGameFrameLocation(location);
  const CHANNEL = 'erosclient-augment';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const PARENT_ORIGIN = 'https://www.bilibili.com';

  /** 通用项：四个都真的会被执行 */
  const COMMON = [
    { t: 'b', n: 'Only In Game', k: 'onlyInGame', v: true },
    { t: 'b', n: 'Hide When UI Open', k: 'hideOnUi', v: true },
    { t: 'b', n: 'Toggle Sound', k: 'toggleSound', v: false },
    { t: 'b', n: 'Notify', k: 'notify', v: false }
  ];

  /** 每个模块的专用项：只能放源码里真正读过的名字 */
  const SPECIAL = {
    AimBot: [
      { t: 's', n: 'Aim Smooth', k: 'smooth', v: 4, min: 1, max: 20, step: 1 },
      { t: 'b', n: 'Wall Check', k: 'wallCheck', v: true },
      { t: 'b', n: 'Right Click', k: 'rightClick', v: false }
    ],
    Aura: [
      { t: 'e', n: 'Mode', k: 'mode', v: 'Single', vals: ['Single', 'Switch', 'Multi'] },
      { t: 's', n: 'Range', k: 'range', v: 4.2, min: 2, max: 8, step: 0.1 },
      { t: 'b', n: 'Wall Check', k: 'wallCheck', v: false },
      { t: 'b', n: 'ADS', k: 'ads', v: false }
    ],
    TriggerBot: [
      { t: 'b', n: 'Wall Check', k: 'wallCheck', v: true }
    ],
    AutoDodge: [
      { t: 's', n: 'Range', k: 'range', v: 4, min: 1, max: 12, step: 0.5 },
      { t: 'b', n: 'Wall Check', k: 'wallCheck', v: false },
      { t: 'b', n: 'Jump', k: 'jump', v: true },
      { t: 'b', n: 'Crouch', k: 'crouch', v: true }
    ],
    ESP: [
      { t: 'e', n: 'Style', k: 'style', v: '2D', vals: ['2D', 'Corner', 'Box', 'Glow'] },
      { t: 'b', n: 'Render Filled', k: 'filled', v: true },
      { t: 'b', n: 'Render Local', k: 'local', v: false },
      { t: 'b', n: 'Show Friends', k: 'friends', v: true }
    ],
    ThirdPerson: [
      { t: 's', n: 'Distance', k: 'distance', v: 3, min: 0.5, max: 8, step: 0.1 },
      { t: 's', n: 'Height', k: 'height', v: 0.3, min: -2, max: 3, step: 0.1 }
    ],
    KillSound: [
      { t: 'e', n: 'Mode', k: 'mode', v: 'Default', vals: ['Default', 'Bell', 'Bass', 'None'] },
      { t: 's', n: 'Volume', k: 'volume', v: 50, min: 0, max: 100, step: 5 }
    ],
    ToggleSounds: [
      { t: 'e', n: 'Sound', k: 'sound', v: 'Click', vals: ['Click', 'Pop', 'Smooth', 'None'] },
      { t: 's', n: 'Volume', k: 'volume', v: 40, min: 0, max: 100, step: 5 }
    ],
    Notifications: [
      { t: 'e', n: 'Style', k: 'style', v: 'Slide', vals: ['Slide', 'Fade', 'Static'] },
      { t: 'b', n: 'Show on toggle', k: 'onToggle', v: true },
      { t: 'b', n: 'Show on join', k: 'onJoin', v: false },
      { t: 'b', n: 'Limit notifications', k: 'limit', v: true },
      { t: 's', n: 'Max notifications', k: 'max', v: 5, min: 1, max: 12, step: 1 }
    ],
    Keystrokes: [
      { t: 'b', n: 'Use Interface Color', k: 'interfaceColor', v: true }
    ],
    AntiAim: [
      { t: 'e', n: 'Mode', k: 'mode', v: 'Jitter', vals: ['Jitter', 'Spin', 'Static', 'Random'] }
    ],
    Sprint: [
      { t: 'e', n: 'Mode', k: 'mode', v: 'Always', vals: ['Always', 'Moving', 'Combat'] },
      { t: 'b', n: 'Only On Ground', k: 'ground', v: false },
      { t: 'b', n: 'Keep Sprint On Hit', k: 'keepOnHit', v: true }
    ],
    NoRecoil: [
      { t: 's', n: 'Strength', k: 'strength', v: 100, min: 20, max: 100, step: 5 },
      { t: 'b', n: 'Only While Shooting', k: 'shooting', v: true },
      { t: 'b', n: 'Reset On Release', k: 'reset', v: true }
    ],
    NoJumpDelay: [
      { t: 'b', n: 'Only Sprinting', k: 'sprintOnly', v: false },
      { t: 'b', n: 'Ignore Water', k: 'ignoreWater', v: true }
    ],
    CrouchShot: [
      { t: 's', n: 'Hold Ms', k: 'hold', v: 120, min: 0, max: 600, step: 10 },
      { t: 'b', n: 'Restore After Shot', k: 'restore', v: true },
      { t: 'b', n: 'Only On Ground', k: 'ground', v: true }
    ],
    UnLock: [
      { t: 'e', n: 'Mode', k: 'mode', v: 'All', vals: ['All', 'Skins', 'Capes', 'Emotes'] },
      { t: 'b', n: 'Persist', k: 'persist', v: true },
      { t: 'b', n: 'Notify Unlocks', k: 'notifyUnlocks', v: false }
    ],
    CustomName: [
      { t: 'b', n: 'Use Prefix', k: 'prefix', v: true },
      { t: 's', n: 'Suffix Len', k: 'suffixLen', v: 3, min: 0, max: 12, step: 1 },
      { t: 'b', n: 'Colorize', k: 'color', v: true }
    ],
    BulletTracers: [
      { t: 's', n: 'Life Ms', k: 'life', v: 500, min: 50, max: 3000, step: 50 },
      { t: 's', n: 'Width', k: 'width', v: 2, min: 1, max: 8, step: 1 },
      { t: 'b', n: 'Fade Out', k: 'fade', v: true }
    ],
    Watermark: [
      { t: 'e', n: 'Layout', k: 'layout', v: 'Name + FPS', vals: ['Name', 'Name + FPS', 'Full'] },
      { t: 's', n: 'Scale', k: 'scale', v: 1, min: 0.6, max: 2, step: 0.05 },
      { t: 'b', n: 'Show Build', k: 'build', v: true }
    ],
    Arraylist: [
      { t: 'e', n: 'Sort', k: 'sort', v: 'Length', vals: ['Length', 'Alphabet', 'Category'] },
      { t: 's', n: 'Scale', k: 'scale', v: 1, min: 0.6, max: 2, step: 0.05 },
      { t: 'b', n: 'Show Suffix', k: 'suffix', v: true },
      { t: 'b', n: 'Rainbow', k: 'rainbow', v: false }
    ],
    ClickGui: [
      { t: 'e', n: 'Animation', k: 'animation', v: 'Elastic', vals: ['Elastic', 'Back', 'Expo'] },
      { t: 's', n: 'Scale', k: 'scale', v: 1, min: 0.7, max: 1.6, step: 0.05 },
      { t: 'b', n: 'Blur Background', k: 'blur', v: true },
      { t: 'b', n: 'Show Tooltips', k: 'tooltips', v: true }
    ],
    HudEditor: [
      { t: 'b', n: 'Show Grid', k: 'grid', v: true },
      { t: 's', n: 'Grid Size', k: 'gridSize', v: 8, min: 2, max: 40, step: 1 },
      { t: 'b', n: 'Snap To Grid', k: 'snap', v: true }
    ],
    Interface: [
      { t: 's', n: 'Roundness', k: 'roundness', v: 6, min: 0, max: 20, step: 1 },
      { t: 's', n: 'Opacity', k: 'opacity', v: 90, min: 30, max: 100, step: 5 },
      { t: 'b', n: 'Shadow', k: 'shadow', v: true },
      { t: 'b', n: 'Animations', k: 'animations', v: true }
    ]
  };

  // ---------------------------------------------------------------------------
  // 游戏 iframe 侧：门控
  // ---------------------------------------------------------------------------

  if (inGame) {
    // 同一上下文里 UI 与逻辑都在，先给模块补设置项再定义门控
    augment();

    const gates = new Map();

    window.addEventListener('message', (event) => {
      /* 同窗直注时消息来自自身 origin，不能只认主站域名，否则门控表永远为空 */
      if (event.origin !== PARENT_ORIGIN && event.origin !== location.origin) {
        return;
      }

      const data = event.data;

      if (!data || data.channel !== CHANNEL || data.type !== 'gates') {
        return;
      }

      gates.clear();

      if (data.map && typeof data.map === 'object') {
        for (const key of Object.keys(data.map)) {
          gates.set(key, data.map[key]);
        }
      }
    });

    /**
     * 桥在把 config 交给模块之前调用。
     * 返回 false 表示这一帧不转发，模块自己会认为自己是关闭的。
     */
    const gate = function erosclientGate(data) {
      if (!data || typeof data.module !== 'string') {
        return true;
      }

      const record = gates.get(data.module);

      if (!record) {
        return true;
      }

      const game = window.game;
      const playing = Boolean(game && game.state === 'play');
      const uiOpen = Boolean(window.ErosClientGame && window.ErosClientGame.uiOpen);

      if (record.onlyInGame && !playing) {
        return false;
      }

      if (record.hideOnUi && uiOpen) {
        return false;
      }

      return true;
    };

    Object.defineProperty(window, 'ErosClientGates', {
      value: { check: gate },
      configurable: false,
      enumerable: false,
      writable: false
    });

    return;
  }

  // ---------------------------------------------------------------------------
  // 外层页：注入设置项 + 下发门控 + 音效通知
  // ---------------------------------------------------------------------------

  function audioBase() {
    return document.documentElement.getAttribute('data-erosclient-audio-base') || '';
  }

  function playSound(file, volume) {
    const base = audioBase();

    if (!base || !file) {
      return;
    }

    try {
      const audio = new Audio(base + file);
      audio.volume = Math.max(0, Math.min(1, volume / 100));
      audio.play().catch(() => {});
    } catch {

    }
  }

  function notify(text) {
    try {
      document.dispatchEvent(new CustomEvent('erosclient:notify', { detail: { text } }));
    } catch {

    }
  }

  /** 把设置项挂到模块定义上（此时 buildModules 还没跑） */
  function augment() {
    if (typeof RAW_MODULES === 'undefined' || !Array.isArray(RAW_MODULES)) {
      return;
    }

    for (const def of RAW_MODULES) {
      const special = SPECIAL[def.name] || [];
      const merged = (def.settings || []).slice();
      const seen = new Set(merged.map((entry) => entry.n));

      for (const entry of special.concat(COMMON)) {
        if (seen.has(entry.n)) {
          continue;
        }

        seen.add(entry.n);
        const item = Object.assign({}, entry);

        /* ArrayList / Watermark 默认在大厅也显示；用户可按需打开 Only In Game */
        if (item.n === 'Only In Game' && (def.name === 'Arraylist' || def.name === 'Watermark')) {
          item.v = false;
        }

        merged.push(item);
      }

      def.settings = merged;
    }
  }

  augment();

  function readSetting(mod, name, fallback) {
    const hit = mod && mod.settings ? mod.settings.find((entry) => entry.n === name) : null;
    return hit ? hit.v : fallback;
  }

  /** 把每个模块的门控值发给游戏侧 */
  function pushGates() {
    if (typeof MODS === 'undefined' || !Array.isArray(MODS)) {
      return;
    }

    const map = {};

    for (const mod of MODS) {
      map[mod.nm && mod.nm.n ? mod.nm.n.toLowerCase() : mod.name.toLowerCase()] = {
        onlyInGame: Boolean(readSetting(mod, 'Only In Game', true)),
        hideOnUi: Boolean(readSetting(mod, 'Hide When UI Open', true))
      };

      // 模块 id 兼容几种写法
      map[mod.name.toLowerCase()] = map[mod.nm && mod.nm.n ? mod.nm.n.toLowerCase() : mod.name.toLowerCase()];
    }

    for (const frame of document.querySelectorAll('iframe')) {
      if (typeof ErosClientGames === 'undefined' || !ErosClientGames.isGameFrame(frame)) {
        continue;
      }

      try {
        frame.contentWindow.postMessage({ channel: CHANNEL, type: 'gates', map }, GAME_ORIGIN);
      } catch {

      }
    }
  }

  setInterval(pushGates, 1000);

  /** 开关模块时的音效与通知 */
  document.addEventListener('erosclient:module-toggle', (event) => {
    const detail = event.detail || {};
    const name = detail.name;

    if (!name || typeof MODS === 'undefined') {
      return;
    }

    const mod = MODS.find((entry) => entry.name === name);

    if (!mod) {
      return;
    }

    if (readSetting(mod, 'Toggle Sound', false)) {
      const palette = mod.name === 'ToggleSounds'
        ? 'smooth_on.wav'
        : detail.enabled ? 'celestial_on.wav' : 'celestial_off.wav';
      const volume = Number(readSetting(mod, 'Volume', 40)) || 40;

      playSound(palette, Number.isFinite(volume) ? volume : 40);
    }

    if (readSetting(mod, 'Notify', false)) {
      notify(`${name} ${detail.enabled ? 'enabled' : 'disabled'}`);
    }
  });
})();

;try{window.__SX_SEGS.push('ui/settings.js')}catch(_){}
