;window.__SXSEG='modules/Plus/DeepPack.js';

/**
 * ErosClient 1.0.0 · 深水包（DeepPack）
 *
 * 这些模块的共同点：都需要读游戏内部对象（shader/商店/世界方块/背包/签到接口），
 * 光靠 HUD 层拿不到数据，所以游戏侧实现在 extension/erosclient-deep.js，
 * 这里只负责把开关与设置挂进面板。
 *
 * 键名约定：游戏侧一律 num('<id>', '<k>') / flag('<id>', '<k>') 读取，
 * 与下面的 k 逐字对应；id 由 name 小写去符号得到（core.js 的 norm）。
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
  const N = (n, k, v, min, max, step, d) => ({ t: 's', n, k, d, v, min, max, step });
  const E = (n, k, vals, v, d) => ({ t: 'e', n, k, d, v: v || 0, vals });

  /* ── 商店 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'AutoTrade',
    desc: '【方块模式】打开村民交易界面时自动兑换：按筛选条件挑报价、验得起才动手，完成后自动收手。',
    cat: 'Misc',
    settings: [
      E('Filter', 'filter', ['Any', 'Emeralds', 'Gear', 'Food'], 0, 'Any 有货就换 / Emeralds 只换绿宝石 / Gear 只换装备 / Food 只换食物'),
      N('Max Trades', 'max', 20, 1, 200, 1, '本次界面最多成交几笔'),
      N('Interval', 'interval', 260, 60, 2000, 20, '两笔之间的间隔（毫秒），太快会和服务端记账抢跑'),
      N('Min Uses', 'minUses', 1, 0, 12, 1, '报价剩余次数低于该值就跳过'),
      B('Affordable Only', 'afford', '先核对背包材料够不够，不够不挪动物品', 1),
      B('Dry Run', 'dry', '只把将要成交的报价打到面板，不真的换', 0),
      B('Close When Done', 'close', '没有可换的报价时自动关闭界面', 0)
    ]
  });

  /* ── 签到 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'AutoCheckin',
    desc: '【方块模式】登录状态下自动领取每日签到奖励（走官方 /api/account/checkin/claim，不伪造）。',
    cat: 'Misc',
    settings: [
      B('Auto Claim', 'claim', '到点自动领', 1),
      N('Interval', 'interval', 6, 1, 24, 1, '两次尝试之间的小时数'),
      B('Notify', 'notify', '领取结果写到聊天栏', 1),
      N('Retry', 'retry', 30, 5, 120, 5, '失败后的重试间隔（分钟）')
    ]
  });

  /* ── 生物 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'MobAura',
    desc: '【方块模式】自动攻击范围内的怪物（PvE 专用，和玩家 Aura 分开算，可各自开关）。',
    cat: 'Combat',
    settings: [
      N('Range', 'range', 4.5, 1, 24, 0.5, '索敌距离'),
      N('CPS', 'cps', 6, 1, 20, 1, '每秒出手次数'),
      N('Max Targets', 'maxTargets', 1, 1, 8, 1, '每轮命中的怪物数'),
      N('Damage', 'damage', 3, 1, 20, 0.5, '每次结算的伤害（生物伤害在客户端算）'),
      B('Hostile Only', 'hostile', '只打敌对生物，放过动物与村民', 1),
      B('Rotate', 'rotate', '出手时把视角转过去（看起来更自然）', 1),
      B('Through Walls', 'walls', '隔墙也打', 0),
      N('Max HP', 'maxHp', 0, 0, 200, 5, '只打血量不高于该值的怪（0=不限）')
    ]
  });

  /* ── 矿脉 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'OreScanner',
    desc: '【方块模式】分帧扫描周围的矿石方块，在屏幕上标出位置与距离（不修改世界，纯显示）。',
    cat: 'Visual',
    settings: [
      N('Radius', 'radius', 14, 4, 48, 1, '水平扫描半径（格）'),
      N('Depth', 'depth', 16, 1, 64, 1, '上下扫描范围（格）'),
      E('Ores', 'ores', ['Valuable', 'All Ores', 'Diamond Only'], 0, 'Valuable=钻石/绿宝石/金/铁等值钱矿'),
      E('Style', 'style', ['Label', 'Box', 'Dot'], 0, '标记样式'),
      N('Budget', 'budget', 3000, 500, 12000, 500, '每帧最多扫描多少方块，越小越不卡'),
      N('Max Labels', 'max', 40, 4, 200, 4, '同屏最多画几个标记'),
      B('Distance', 'dist', '标记上带距离', 1),
      N('Scale', 'scale', 1, 0.6, 3, 0.1, '文字倍率')
    ]
  });

  /* ── 手持信息 ───────────────────────────────────────────────────────── */
  REG({
    name: 'ItemInfo',
    desc: '【方块模式】常驻显示手持物品详情：中文名、数量、耐久条、附魔列表，以及四件护甲耐久。',
    cat: 'Visual',
    settings: [
      E('Anchor', 'anchor', ['Top Left', 'Top Right', 'Bottom Left', 'Bottom Right'], 0, '面板停靠的屏幕角'),
      N('X', 'x', 14, 0, 2000, 2, '距离边缘的横向偏移'),
      N('Y', 'y', 74, 0, 2000, 2, '距离边缘的纵向偏移'),
      N('Scale', 'scale', 1, 0.6, 2.4, 0.1, '整体缩放'),
      B('Durability', 'dura', '显示耐久条与数值', 1),
      B('Enchants', 'ench', '列出附魔与等级', 1),
      B('Armor', 'armor', '底部显示四件护甲耐久', 1),
      B('Background', 'bg', '半透明底板', 1)
    ]
  });

  /* ── 死亡点 ─────────────────────────────────────────────────────────── */
  REG({
    name: 'DeathMarker',
    desc: '【方块模式】记录上次死亡坐标，屏幕边缘指方向 + 实时距离，走近自动清除。',
    cat: 'Misc',
    settings: [
      N('Clear Range', 'clear', 6, 1, 32, 1, '走到这个距离以内就认为已到达并清除标记'),
      B('Distance', 'dist', '显示剩余距离', 1),
      B('Arrow', 'arrow', '目标在视野外时屏幕边缘画箭头', 1),
      B('Chat', 'chat', '死亡时把坐标打到聊天栏', 1)
    ]
  });

  /* ── 箱子搬运 ───────────────────────────────────────────────────────── */
  REG({
    name: 'ChestStealer',
    desc: '【方块模式】打开箱子/末影箱/运输矿车等容器时，按间隔把容器侧的物品 shift-click 到背包（走游戏自己的 quickMove，联机不脱同步）。',
    cat: 'Misc',
    settings: [
      N('Interval', 'interval', 90, 30, 600, 10, '两格之间的间隔（毫秒）。太快会跟服务端抢跑'),
      N('Max Moves', 'max', 36, 1, 108, 1, '本次界面最多搬几格'),
      N('Min Count', 'minCount', 1, 1, 64, 1, '堆叠数量低于该值就不搬'),
      B('Include Output', 'output', '连熔炉/工作台的结果格一起取（takeOutput 路径）', 0),
      B('Close When Done', 'close', '容器搬空后自动关界面', 0),
      B('Notify', 'notify', '每搬一格在聊天栏报一次物品名', 0)
    ]
  });

  /* ── 自动整理 ───────────────────────────────────────────────────────── */
  REG({
    name: 'AutoSort',
    desc: '【方块模式】打开背包/箱子时自动调用游戏自带的整理逻辑（等价于点界面上那个「整理」按钮）。',
    cat: 'Misc',
    settings: [
      B('On Open', 'onOpen', '每次界面打开时整理一次', 1),
      N('Repeat', 'interval', 0, 0, 5000, 100, '界面开着时每隔多少毫秒再整理一次（0=不重复）'),
      B('Notify', 'notify', '整理后在聊天栏提示', 0)
    ]
  });

  /* ── 自动穿甲 ───────────────────────────────────────────────────────── */
  REG({
    name: 'AutoEquip',
    desc: '【方块模式】打开背包时自动补齐空护甲槽；单机/本地房间下还会把更差的护甲换成更强的（按护甲点数比）。',
    cat: 'Player',
    settings: [
      B('Fill Empty', 'fill', '空槽自动补上（shift-click 路径）', 1),
      B('Upgrade', 'upgrade', '已有护甲更差时换掉（仅单机，联机自动跳过）', 0),
      N('Interval', 'interval', 400, 100, 3000, 50, '两次检查之间的间隔（毫秒）'),
      B('Notify', 'notify', '换装结果写到聊天栏', 0)
    ]
  });

  /* ── 暴力挖掘 ───────────────────────────────────────────────────────── */
  REG({
    name: 'Nuker',
    desc: '【方块模式】按形状批量挖掉周围方块（单机/本地房间）。每刀都过 ACF 的挖掘闸门，不会把频率顶穿服务端阈值。',
    cat: 'Player',
    settings: [
      N('Radius', 'radius', 3, 1, 6, 1, '挖掘半径（格）'),
      N('Budget', 'budget', 6, 1, 32, 1, '每个逻辑帧最多挖几块，越小越不卡'),
      E('Shape', 'shape', ['Sphere', 'Cube', 'Layer'], 0, 'Sphere 球形 / Cube 立方 / Layer 只挖脚下一层'),
      B('Instant', 'instant', '跳过掉落与耐久消耗（清理用，等同创造模式手感）', 0),
      B('Ores Only', 'ores', '只挖矿石（含远古残骸）', 0),
      B('Allow Fluids', 'fluids', '连水/岩浆一起挖（默认跳过）', 0)
    ]
  });

  /* ── 自动垫脚 ───────────────────────────────────────────────────────── */
  REG({
    name: 'Scaffold',
    desc: '【方块模式】腾空时自动在脚下垫一块手持方块（单机/本地房间）。放置频率同样受 ACF 闸门约束。',
    cat: 'Player',
    settings: [
      N('Reach', 'reach', 3, 1, 6, 1, '向下最多找几格补块'),
      N('Delay', 'delay', 120, 40, 500, 10, '两次放置的最小间隔（毫秒）'),
      B('Only Falling', 'falling', '只在腾空/下落时补，站在地上不动', 1),
      B('Center', 'center', '优先补在玩家正下方（否则补在身体占位格）', 1)
    ]
  });
})();
