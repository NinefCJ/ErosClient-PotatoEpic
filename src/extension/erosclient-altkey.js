;window.__SXSEG='extension/erosclient-altkey.js';

try{
/* ═══════════════════════════════════════════════════════════════════════════
   erosclient-altkey — 游戏帧内的 Alt 键转发

   问题：UI 层跑在 https://www.bilibili.com/toy/potatoepic*（ISOLATED），
        游戏跑在 https://www.bilibilitoy.com/toy/potatoepic/*（MAIN, all_frames）。
        两者跨源。玩家点进游戏画面后键盘焦点在游戏帧文档里，父页收不到
        keydown，MusicPlayer 的 Alt 唤起在游戏里就按不出来。

   做法：在本帧（MAIN world）抓 keydown/keyup，把「单按 Alt」这一件事用
        postMessage 递给父页，由 UI 层 MusicPlayer 的 message 监听接手。
        只转发不拦截（不 preventDefault），避免影响游戏自己的 Alt 组合。

   消息：{ channel:'erosclient-key', type:'alt', phase:'down'|'other'|'up', t }
        phase='other' 表示 Alt 按下期间又按了别的键 → UI 侧判定为组合键不放行。
   ═══════════════════════════════════════════════════════════════════════════ */
(function(){
  var P=null;
  try{ if(window.parent&&window.parent!==window) P=window.parent; }catch(_){ P=null; }
  if(!P) return;                       // 顶层窗口无需转发，UI 层自己就能收到

  var down=false;

  function post(phase){
    try{ P.postMessage({channel:'erosclient-key',type:'alt',phase:phase,t:Date.now()},'*'); }catch(_){}
  }
  function isAlt(e){
    var k=e&&e.key, c=e&&e.code;
    return k==='Alt'||c==='AltLeft'||c==='AltRight';
  }

  window.addEventListener('keydown',function(e){
    if(isAlt(e)){
      if(!down){ down=true; post('down'); }
      return;
    }
    if(down) post('other');
  },true);

  window.addEventListener('keyup',function(e){
    if(isAlt(e)){ post('up'); down=false; }
  },true);

  window.addEventListener('blur',function(){ down=false; },true);
  try{ window.addEventListener('pagehide',function(){ down=false; },true); }catch(_){}
})();
}catch(_e){try{ if(window.__SX_FAIL&&window.__SX_FAIL.push) window.__SX_FAIL.push('extension/erosclient-altkey.js'); }catch(_){}}
;try{window.__SX_SEGS.push('extension/erosclient-altkey.js')}catch(_){}
