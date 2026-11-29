import { POTIONS } from '../data/skills';
import { POT_CSS, POT_FRAME, POT_ICON } from './potFrame';
export { POT_CSS, POT_FRAME, POT_ICON };
/** 写药水数量到角标 span（span 丢失时补建） */
export function potCount(e: HTMLElement, n: number) {
  let sp = e.querySelector('span'); if (!sp) { e.textContent = ''; sp = document.createElement('span'); e.appendChild(sp); }
  const t = String(n); if (sp.textContent !== t) sp.textContent = t;
}
export const potRight = (outerR: number) => outerR + 25 + 50 + 8;
/** 灵符商城入口 #mh-shop 底边（CSS px，相对 safe-area 底）：#mh-auto（底 outerR+58，高 44）上方再留 8px */
export const mobileShopBottom = (outerR: number) => outerR + 58 + 44 + 8;
/** feat/auto-hang：挂机开关 #mh-hang 与 #mh-shop 同一行、在其左侧留 8px（52×44）；
 *  放在商城正上方时 10 技能（outerR=152）在 844/874 宽会与顶栏重叠，故改为同行 */
export const mobileHangBottom = (outerR: number) => mobileShopBottom(outerR);
export const mobileHangRight = 8 + 52 + 8;
import { fmtInt } from './fmt';
import { Settings } from '../settings';
import { fmtExp } from '../data/expCurve';
import type { BattleScene } from '../scenes/BattleScene';
import type { Hud } from './Hud';
import { applyDomSkin } from './domSkin';
import { joyClamp, joyDir, inJoyZone, joyDragged } from './joyMath';
import { PotBarDom, POT_POP_CSS } from './potBar';
/**
 * 手机专用 HUD（DOM 层，CSS 像素 + safe-area）：只替换显示/输入层，所有动作都转发给 BattleScene.onKey / dx,dy，
 * 不复制任何游戏逻辑。电脑端不创建本类（见 UIScene）。docs/mobile-ui.md 有「桌面功能 → 手机入口」对照表。
 */
const CSS = `
#mhud{position:fixed;inset:0;pointer-events:none;z-index:20;font-family:"PingFang SC","Microsoft YaHei",sans-serif;color:#ffe8a0;
 -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:none;
 --sl:max(env(safe-area-inset-left),6px);--sr:max(env(safe-area-inset-right),6px);--st:max(env(safe-area-inset-top),4px);--sb:max(env(safe-area-inset-bottom),6px)}
#mhud.off .ctl,#mhud.off #mh-pos,#mhud.off #mh-posT{display:none}
#mhud .b{pointer-events:auto;box-sizing:border-box;min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center;flex-direction:column;
 background:radial-gradient(circle at 50% 35%,rgba(74,50,22,.9),rgba(30,20,10,.88));border:2px solid #b8893a;border-radius:10px;color:#ffe8a0;font-size:12px;line-height:1.1;
 text-shadow:0 1px 2px #000;touch-action:none}
#mhud .b:active,#mhud .b.on{filter:brightness(1.35)}
#mhud .b .ic{font-size:17px;line-height:1}#mhud .b .ic .ici{width:17px;height:17px;display:block;object-fit:contain}
#mh-bars{position:absolute;left:var(--sl);top:var(--st);width:min(30vw,250px);pointer-events:none}
.mh-bar{position:relative;height:13px;margin-bottom:3px;background:rgba(0,0,0,.6);border:1px solid #6b5020;border-radius:3px;overflow:hidden}
.mh-bar i{position:absolute;left:0;top:0;bottom:0;width:0}
.mh-bar span{position:absolute;inset:0;font-size:11px;line-height:13px;text-align:center;color:#fff;text-shadow:0 0 2px #000,0 0 2px #000}
.mh-bar.exp{height:12px}.mh-bar.exp span{font-size:10px;line-height:12px}
#mh-info{font-size:11px;color:#ffe8a0;text-shadow:0 0 2px #000,0 0 2px #000;white-space:nowrap}
#mh-log{position:absolute;left:var(--sl);top:calc(var(--st) + 66px);width:min(30vw,250px);background:rgba(0,0,0,.35);border-radius:6px;padding:2px 6px;
 font-size:12px;line-height:16px;max-height:50px;overflow:hidden;pointer-events:auto;min-height:44px;box-sizing:border-box}
#mh-log.open{max-height:none;background:rgba(0,0,0,.7)}
#mh-log div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mh-log.open div{white-space:normal}
#mh-top{position:absolute;right:var(--sr);top:var(--st);display:flex;gap:4px}
#mh-top .b{width:48px;height:46px}
#mh-floor{position:absolute;top:var(--st);left:50%;transform:translateX(-50%);font-size:13px;color:#ffe8a0;text-shadow:0 0 3px #000,0 0 3px #000;white-space:nowrap;pointer-events:auto;cursor:pointer;text-align:center;min-height:44px;min-width:120px;padding:2px 8px;box-sizing:border-box}
#mh-pos{position:absolute;top:calc(var(--st) + 22px);left:50%;transform:translateX(-50%);width:200px;height:12px;background:rgba(0,0,0,.55);border:1px solid #8a7040;pointer-events:none}
#mh-pos i{position:absolute;top:-1px;width:5px;height:12px}#mh-pos .on{outline:2px solid #ffe040;background:#ffe040!important}
#mh-pos .h{width:10px;height:10px;top:0;margin-left:-5px;border-radius:50%;background:#fff;border:1px solid #000;box-sizing:border-box}
#mh-pos .bs{width:0;height:0;top:-1px;margin-left:-5px;border:5px solid transparent;border-top:7px solid #f33}
#mh-posT{position:absolute;top:calc(var(--st) + 36px);left:50%;transform:translateX(-50%);font-size:12px;color:#ffe8a0;text-shadow:0 0 3px #000,0 0 3px #000;white-space:nowrap;pointer-events:none}
#mh-ovw{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:50;pointer-events:auto}
#mh-ovw .box{background:#05060c;border:2px solid #d4a64a;border-radius:8px;padding:8px 12px;max-width:min(92vw,640px);max-height:88vh;overflow:auto;box-sizing:border-box;color:#ddd;font-size:13px;line-height:1.45;position:relative}
#mh-ovw h3{margin:0 52px 4px 0;font-size:15px;color:#ffe8a0}#mh-ovw .x{position:absolute;right:4px;top:4px;width:44px;height:44px;font-size:20px;background:#2a1d10;color:#ffe8a0;border:1px solid #b8893a;border-radius:6px}
#mh-ovw .wm{display:block;margin:8px auto 2px;min-width:200px;min-height:44px;font-size:15px;background:#2a1d10;color:#ffe8a0;border:2px solid #b8893a;border-radius:6px}#mh-ovw p{margin:2px 0;white-space:normal;word-break:break-all}
#mh-joy{position:absolute;left:0;top:0;width:50%;height:100%;pointer-events:none;touch-action:none}
#mh-joy .base{position:fixed;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;display:none;
 background:rgba(0,0,0,.18);border:2px solid rgba(255,232,160,.35)}
#mh-joy.act .base{display:block}#mh-joy.act .hint{opacity:.15}
#mh-joy .hint{position:absolute;left:var(--sl);bottom:var(--sb);width:56px;height:56px;border-radius:50%;background:rgba(0,0,0,.25);border:2px solid rgba(255,232,160,.45);
 color:rgba(255,232,160,.85);font-size:11px;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.2}
#mh-joy .knob{position:absolute;left:36px;top:36px;width:48px;height:48px;border-radius:50%;background:rgba(255,232,160,.35);border:2px solid rgba(255,232,160,.6)}
#mh-act.hot{box-shadow:0 0 12px 3px rgba(255,210,90,.85);border-color:#ffd060!important}
#mh-act{position:absolute;right:calc(var(--sr) + 8px);bottom:calc(var(--sb) + 8px);width:68px;height:68px;border-radius:50%!important;font-size:15px!important;font-weight:bold}
#mhud .sk{position:absolute;width:50px;height:50px;border-radius:50%;padding:0;overflow:hidden;background-size:cover;background-position:center}
#mhud .sk .cd{position:absolute;inset:0;border-radius:50%}
#mhud .sk .k{position:absolute;bottom:1px;right:6px;font-size:10px;color:#fff}
#mhud .sk .cdt{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:14px;color:#fff;font-weight:bold}
#mh-pots{position:absolute;bottom:calc(var(--sb) + 4px);display:flex;gap:6px}
#mh-pots .b{width:${POT_CSS}px;height:${POT_CSS}px;position:relative;padding:0;background-size:${POT_ICON}px ${POT_ICON}px;background-repeat:no-repeat;background-position:center}
#mh-pots .b span{position:absolute;right:${POT_FRAME[1] - 1}px;bottom:${POT_FRAME[2] - 2}px;font-size:12px;line-height:12px;font-weight:bold;white-space:nowrap;color:#fff;text-shadow:0 0 2px #000,0 0 2px #000}
#mh-auto{position:absolute;width:52px;height:44px}
#mh-page{position:absolute;width:52px;height:44px}
#mh-shop{position:absolute;width:52px;height:44px;font-size:13px!important;color:#ffe070!important;border-color:#d4a64a!important;line-height:1.05}
#mh-hang{position:absolute;width:52px;height:44px;font-size:13px!important;line-height:1.05}
#mh-hang.on{color:#7fff7f!important;border-color:#5fcf5f!important}
#mh-comp{position:absolute;display:flex;gap:4px}
#mh-comp .b{width:48px;height:44px}
`;
type Btn = HTMLDivElement;
export class MobileHud {
  root: HTMLDivElement; dx = 0; dy = 0; private joyEnd = () => {}; private joyAc = new AbortController(); onStep?: (d: number) => void;
  private bars: Record<string, [HTMLElement, HTMLElement]> = {}; private info!: HTMLElement; private log!: HTMLElement; private floor!: HTMLElement;
  private skBtns: { el: Btn; cd: HTMLElement; t: HTMLElement; i: number }[] = []; potBar!: PotBarDom;
  private act!: Btn; private auto!: Btn; private page!: Btn; private shop!: Btn; private hang!: Btn; skPage = 0; private comp!: HTMLElement; private skSig = ''; private logSig = '';
  constructor(private b: BattleScene, private hud: Hud) {
    if (!document.getElementById('mhud-css')) { const st = document.createElement('style'); st.id = 'mhud-css'; st.textContent = CSS + POT_POP_CSS; document.head.appendChild(st); }
    document.getElementById('mhud')?.remove();
    const r = this.root = document.createElement('div'); r.id = 'mhud'; document.body.appendChild(r);
    (window as any).__mhudSkin = applyDomSkin(r); // B6：@2x 图逐张 onload 后才启用 border-image，失败回退纯 CSS
    // 左上：细条 HP/MP/EXP（带数字）+ 简要属性
    const bars = this.el('div', r, 'ctl'); bars.id = 'mh-bars';
    for (const [k, c] of [['hp', '#c0201a,#ff5a3a'], ['mp', '#1a3cc0,#4a8aff'], ['exp', '#b08a20,#ffd24a']]) {
      const w = this.el('div', bars, 'mh-bar ' + k); const i = this.el('i', w); i.style.background = `linear-gradient(${c})`; this.bars[k] = [i, this.el('span', w)];
    }
    this.info = this.el('div', bars); this.info.id = 'mh-info';
    // 可折叠日志（默认 3 行，点开 6 行）
    this.log = this.el('div', r, 'ctl'); this.log.id = 'mh-log'; this.tap(this.log, () => this.log.classList.toggle('open'));
    this.floor = this.el('div', r, 'ctl'); this.floor.id = 'mh-floor';
    this.floor.addEventListener('pointerdown', ev => { ev.stopPropagation(); this.toggleOverview(); });
    this.pos = this.el('div', r, ''); this.pos.id = 'mh-pos'; this.posT = this.el('div', r, ''); this.posT.id = 'mh-posT';
    // 右上：功能图标，每个功能只出现一次
    const top = this.el('div', r, 'ctl'); top.id = 'mh-top';
    const icon = (ic: string, label: string, k: string, id: string) => { const e = this.btn(top, `<span class="ic">${ic}</span>${label}`, () => b.onKey(k)); e.dataset.id = id; return e; };
    icon('🎒', '角色', 'B', 'bag'); icon('📜', '技能', 'K', 'skills'); icon('<img class="ici" src="assets/items/bounty-icon.png" alt="">', '悬赏', 'Q', 'quests'); // 通缉令图标（文件已从 INV_Misc_Bag_08.png 更名为 bounty-icon.png） icon('🗺', '传送', 'M', 'map'); // 地图面板即传送界面（点已到达入口传送）
    // 商人/传送合并为右下「对话/进入」键（城里 T 与 W 同为 townUse；战斗地图没有商人），不再单列商店图标
    { const e = this.btn(top, '<span class="ic">🏯</span>回城', () => { const en = b.entranceHere(); if (en === 'town' || en === 'prev' || b.world.town) b.mobileAct(); else b.onKey('H'); }); e.dataset.id = 'town'; } // 任务C：在起点入口=回城/上一层，野外其余位置=用回城卷 icon('⚙', '设置', 'ESCAPE', 'settings');
    // feat/float-joystick：浮动摇杆。左半屏（顶栏以下）轻点/短按交给卡牌选合击目标，拖动超过 JOY_DRAG_PX 才在按下点出底盘；拖动方向=移动方向，松手消失并停止。
    // 只在 window 捕获阶段观察「落在画布上」的按下：DOM 按钮（药水栏/顶栏/技能/攻击/日志等）事件目标不是画布，天然不触发摇杆，点击区不变；
    // 画布上的可点物（传送门、城内 NPC/城门，walk 背景除外）由 b.joyBlockedAt 命中测试放行给 Phaser（按下点在这些物体上则不出摇杆）；面板/弹窗打开（#mhud.off 或 b 非 play）不响应。
    // 多点触控按 pointerId 区分：摇杆只认首个指头，其余手指照常点右侧按钮。超出半径：拇指钳在半径边上，底盘不跟随。
    const joy = this.el('div', r, 'ctl'); joy.id = 'mh-joy'; this.el('div', joy, 'hint').innerHTML = '◀ ▶<br>移动';
    const base = this.el('div', joy, 'base'); const knob = this.el('div', base, 'knob');
    let pid = -1, ox = 0, oy = 0, pend = -1, px = 0, py = 0;
    const mv = (e: PointerEvent) => {
      const [x, y] = joyClamp(e.clientX - ox, e.clientY - oy); knob.style.transform = `translate(${x}px,${y}px)`;
      [this.dx, this.dy] = joyDir(x, y);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId === pend) pend = -1;
      if (e.pointerId !== pid) return;
      e.stopImmediatePropagation(); pid = -1; this.dx = this.dy = 0; knob.style.transform = ''; joy.classList.remove('act');
    };
    const cv = () => b.game.canvas;
    const canStart = (e: PointerEvent) => e.target === cv() && !r.classList.contains('off') && !this.ovw && r.isConnected
      && inJoyZone(e.clientX, e.clientY, window.innerWidth) && !b.joyBlockedAt?.(e.clientX, e.clientY);
    const arm = (e: PointerEvent) => {
      e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
      pid = e.pointerId; pend = -1; ox = px; oy = py;
      base.style.left = ox + 'px'; base.style.top = oy + 'px'; joy.classList.add('act'); mv(e);
    };
    const sig = { capture: true, signal: this.joyAc.signal };
    window.addEventListener('pointerdown', e => {
      if (pid >= 0 || pend >= 0) return;
      if (!canStart(e)) return;
      // 轻点不拦事件、不出摇杆，让 CardView pointerdown 能选合击目标
      pend = e.pointerId; px = e.clientX; py = e.clientY;
    }, sig);
    window.addEventListener('pointermove', e => {
      if (e.pointerId === pid) { e.stopImmediatePropagation(); mv(e); return; }
      if (e.pointerId === pend && joyDragged(e.clientX - px, e.clientY - py)) arm(e);
    }, sig);
    window.addEventListener('pointerup', end, sig); window.addEventListener('pointercancel', end, sig);
    this.joyEnd = () => { pend = -1; if (pid >= 0) end({ pointerId: pid, stopImmediatePropagation() {} } as any); };
    // 右下：互动（传送/对话）+ 技能弧 + 自动 + 药水 + 合击
    this.act = this.btn(r, '进入', () => b.mobileAct()); this.act.id = 'mh-act'; this.act.classList.add('ctl');
    this.auto = this.btn(r, '', () => { Settings.autoAttack = !Settings.autoAttack; Settings.save(); }); this.auto.id = 'mh-auto'; this.auto.classList.add('ctl');
    // 灵符商城入口：自动开关正上方（右侧竖排，避开 进入键/技能弧/药水栏/摇杆），52×44 CSS px
    this.shop = this.btn(r, '灵符<br>商城', () => b.onKey('L')); this.shop.id = 'mh-shop'; this.shop.dataset.id = 'lingfu'; this.shop.classList.add('ctl');
    // 技能多于 10 个（传世技能等）：弧形翻页，每页 10 个（内 4 外 6）
    this.hang = this.btn(r, '挂机<br>关', () => b.onKey('J')); this.hang.id = 'mh-hang'; this.hang.dataset.id = 'hang'; this.hang.classList.add('ctl');
    this.page = this.btn(r, '', () => { this.skPage++; this.layoutSkills(); }); this.page.id = 'mh-page'; this.page.classList.add('ctl');
    const pots = this.el('div', r, 'ctl'); pots.id = 'mh-pots';
    this.potBar = new PotBarDom(pots, () => b.world, k => b.onKey(k), k => this.texUrl(k)); // feat/potion-expand：3 格 + 长按换药
    this.comp = this.el('div', r, 'ctl'); this.comp.id = 'mh-comp';
    [['召唤', 'R'], ['状态', 'E'], ['合击', 'G']].forEach(([l, k]) => { const e = this.btn(this.comp, l, () => b.onKey(k)); e.dataset.id = 'comp' + k; });
    // 禁止页面缩放/下拉刷新/长按菜单（body.mobile 已 touch-action:none，这里再兜底）
    r.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    this.layoutSkills();
  }
  private el<K extends keyof HTMLElementTagNameMap>(t: K, p: HTMLElement, cls = '') { const e = document.createElement(t); if (cls) e.className = cls; p.appendChild(e); return e; }
  private tap(e: HTMLElement, fn: () => void) {
    e.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); fn(); });
    // R54：按下即拦截——Phaser 在 window 上监听 touchstart/mousedown（画布外事件），未 preventDefault 时会当成点地图→城内点地行走；这里吞掉，防止快捷栏点击穿透
    const eat = (ev: Event) => { if (ev.cancelable) ev.preventDefault(); ev.stopPropagation(); };
    e.addEventListener('touchstart', eat, { passive: false }); e.addEventListener('mousedown', eat); e.addEventListener('touchend', eat, { passive: false }); e.addEventListener('mouseup', eat);
  }
  private btn(p: HTMLElement, html: string, fn: () => void): Btn { const e = this.el('div', p, 'b'); e.innerHTML = html; this.tap(e, fn); return e; }
  private texUrl(key: string) {
    const t = this.b.textures; if (!t.exists(key)) return '';
    // Phaser 用 blob URL 加载后会回收，不能直接用 img.src；画到 canvas 转 dataURL
    try { const img: any = t.get(key).getSourceImage(); const c = document.createElement('canvas'); const k = Math.min(1, 96 / Math.max(img.width, img.height));
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); return `url("${c.toDataURL()}")`; } catch { return ''; }
  }
  /** 技能弧：以「进入」键为圆心的两圈（内圈 4、外圈其余），被动技能不放 */
  private layoutSkills() {
    this.skBtns.forEach(s => s.el.remove()); this.skBtns = [];
    const sk = this.b.world.skills; const act = sk.map((s, i) => ({ s, i })).filter(o => !o.s.passive);
    this.skSig = sk.map(s => s.id).join();
    const ring = (n: number, k: number, rad: number) => { const a0 = 180, a1 = 270, a = n === 1 ? (a0 + a1) / 2 : a0 + (a1 - a0) * k / (n - 1); return [Math.cos(a * Math.PI / 180) * rad, Math.sin(a * Math.PI / 180) * rad]; };
    const pages = Math.max(1, Math.ceil(act.length / 10)); this.skPage %= pages;
    const cur = act.slice(this.skPage * 10, this.skPage * 10 + 10), inner = cur.slice(0, 4), outer = cur.slice(4, 10);
    this.page.style.display = pages > 1 ? 'flex' : 'none'; this.page.innerHTML = `翻页<br>${this.skPage + 1}/${pages}`;
    [[inner, 92], [outer, 152]].forEach(([list, rad]) => (list as typeof act).forEach((o, k) => {
      const [x, y] = ring((list as typeof act).length, k, rad as number);
      const e = this.btn(this.root, '', () => this.b.onKey(o.s.key)); e.classList.add('sk', 'ctl'); e.dataset.id = 'sk_' + o.s.id; e.title = o.s.name;
      e.style.backgroundImage = this.texUrl('sk_' + o.s.id);
      e.style.right = `calc(var(--sr) + ${42 - 25 - x + 8}px)`; e.style.bottom = `calc(var(--sb) + ${42 - 25 - y + 8}px)`;
      const cd = this.el('div', e, 'cd'), t = this.el('div', e, 'cdt'); this.el('span', e, 'k').textContent = o.s.key.replace('F', 'F');
      this.skBtns.push({ el: e, cd, t, i: o.i });
    }));
    // 自动开关放弧的上方；药水放弧左侧；合击放药水上方
    const outerR = act.length > 4 ? 152 : 92;
    this.auto.style.right = `calc(var(--sr) + 8px)`; this.auto.style.bottom = `calc(var(--sb) + ${outerR + 50 + 8}px)`;
    this.shop.style.right = `calc(var(--sr) + 8px)`; this.shop.style.bottom = `calc(var(--sb) + ${mobileShopBottom(outerR)}px)`;
    this.hang.style.right = `calc(var(--sr) + ${mobileHangRight}px)`; this.hang.style.bottom = `calc(var(--sb) + ${mobileHangBottom(outerR)}px)`;
    this.page.style.right = `calc(var(--sr) + 66px)`; this.page.style.bottom = `calc(var(--sb) + ${outerR + 50 + 8}px)`;
    const pots = this.root.querySelector('#mh-pots') as HTMLElement; pots.style.right = `calc(var(--sr) + ${potRight(outerR)}px)`;
    this.comp.style.right = `calc(var(--sr) + ${potRight(outerR)}px)`; this.comp.style.bottom = `calc(var(--sb) + ${POT_CSS + 10}px)`;
  }
  reset() { this.joyEnd(); this.dx = this.dy = 0; }
  pos!: HTMLElement; posT!: HTMLElement; ovw?: HTMLElement; private posKey = '';
  /** 地图总览（手机 DOM 弹层）：点层名开关；✕ ≥44px */
  toggleOverview() {
    if (this.ovw) { this.ovw.remove(); this.ovw = undefined; return; }
    const o = this.b.mapOverview(); if (!o) return;
    const m = this.ovw = document.createElement('div'); m.id = 'mh-ovw'; const esc = (t: string) => t.replace(/[<&>]/g, c => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' } as any)[c]);
    m.innerHTML = `<div class="box"><button class="x" id="mh-ovw-x">✕</button><h3>当前地图：${esc(o.name)}</h3>` +
      [o.main, o.layer, `推荐等级：Lv${o.recLevel}`, `<b style="color:#f88">BOSS：</b>${o.bosses.join('、') || '无'}`, `<b style="color:#fb4">精英：</b>${o.elites.join('、') || '无'}`, `怪物：${o.monsters.join('、') || '无'}`, o.left, o.right].map(t => `<p>${t.startsWith('<') ? t : esc(t)}</p>`).join('') + '</div>';
    { const box = m.querySelector('.box'); if (box) { const wb = document.createElement('button'); wb.className = 'wm'; wb.id = 'mh-ovw-wm'; wb.textContent = '在世界地图中查看'; wb.addEventListener('pointerdown', ev => { ev.stopPropagation(); this.toggleOverview(); this.b.openWorldMapHere(); }); box.appendChild(wb); } }
    m.addEventListener('pointerdown', ev => { ev.stopPropagation(); if (ev.target === m || (ev.target as HTMLElement).id === 'mh-ovw-x') this.toggleOverview(); });
    this.root.appendChild(m);
  }
  private drawPos() {
    const p = this.b.mapPos(); this.pos.style.display = this.posT.style.display = p ? '' : 'none'; if (!p) return;
    const key = `${Math.round(p.hero * 200)}|${p.near}|${p.hint}|${p.boss}`; if (key === this.posKey) return; this.posKey = key;
    this.pos.innerHTML = `<i style="left:0;background:#5aa8ff" class="${p.near === 'left' ? 'on' : ''}"></i><i style="right:0;background:#7aff7a" class="${p.near === 'right' ? 'on' : ''}"></i>` +
      p.boss.map(b => `<i class="bs" style="left:${b * 100}%"></i>`).join('') + `<i class="h" style="left:${p.hero * 100}%"></i>`;
    this.posT.textContent = p.hint;
  }
  setVisible(v: boolean) { this.root.classList.toggle('off', !v); if (!v) { this.joyEnd(); this.dx = this.dy = 0; } }
  update(cds: number[]) {
    const w = this.b.world, h = w.hero; if (!w) return; this.drawPos();
    if (w.skills.map(s => s.id).join() !== this.skSig) this.layoutSkills();
    const set = (k: string, cur: number, max: number, label: string) => { const [i, s] = this.bars[k]; i.style.width = (100 * Math.max(0, Math.min(1, cur / Math.max(1, max)))) + '%'; s.textContent = label; };
    const hp = h?.hp ?? 0, mhp = h?.maxHp ?? 1, mp = h?.mp ?? 0, mmp = h?.maxMp ?? 1;
    set('hp', hp, mhp, `HP ${Math.ceil(hp)}/${Math.ceil(mhp)}`); set('mp', mp, mmp, `MP ${Math.ceil(mp)}/${Math.ceil(mmp)}`);
    set('exp', w.exp, w.expNext, `Lv${w.level}  ${fmtExp(w.exp)}/${fmtExp(w.expNext)}`);
    this.info.textContent = `${w.classDef.name}  金币 ${w.gold}`;
    const dead = this.hud.dead, left = dead.filter(d => !d).length;
    this.floor.textContent = `${this.hud.floorName}${dead.length ? `  怪 ${left}/${dead.length}` : ''}`;
    const sig = this.hud.lines.map(l => l.t + l.at).join('|');
    if (sig !== this.logSig) { this.logSig = sig; this.log.innerHTML = ''; this.hud.lines.slice().reverse().forEach(l => { const d = this.el('div', this.log); d.textContent = l.t; d.style.color = l.c; }); }
    const en = this.b.entranceHere(); // 入口在范围内时高亮并显示具体去向
    this.act.innerHTML = en === 'talk' ? '对话' : en === 'gate' ? '出城' : en === 'town' ? (/村/.test(w.backGate()?.name ?? '') ? '回村' : '回城') : en === 'prev' ? '上一层' : en === 'sealed' ? '封印' : en === 'mine' ? '挖矿' : w.town ? '对话' : '进入';
    this.act.classList.toggle('hot', !!en && en !== 'sealed');
    this.auto.innerHTML = `自动<br>${Settings.autoAttack ? '开' : '关'}`; this.auto.classList.toggle('on', Settings.autoAttack);
    { const on = !!this.b.hang?.on; const hh = `挂机<br>${on ? '中' : '关'}`; if (this.hang.innerHTML !== hh) this.hang.innerHTML = hh; this.hang.classList.toggle('on', on); }
    this.comp.style.display = w.companion ? 'flex' : 'none';
    this.potBar.refresh(); // 写进角标 span（原先 textContent 覆盖掉 span，数字成了居中文字压在图标上）
    this.skBtns.forEach(s => {
      const max = w.skills[s.i]?.cooldown ?? 0, c = cds[s.i] ?? 0;
      if (max && c > 0) { const deg = 360 * Math.min(1, c / max); s.cd.style.background = `conic-gradient(from ${360 - deg}deg, rgba(0,0,0,.62) 0 ${deg}deg, transparent ${deg}deg)`; s.t.textContent = c >= 0.5 ? fmtInt(c) : ''; }
      else { s.cd.style.background = ''; s.t.textContent = ''; }
      s.el.style.opacity = (h && (h.mp ?? 0) < (w.skills[s.i] ? w.manaCost(w.skills[s.i]) : 0)) ? '0.5' : '1';
    });
    // 拾取飞入动画的目标：手机为「角色」图标（换算成 1280×720 逻辑坐标）
    const bag = this.root.querySelector('[data-id="bag"]') as HTMLElement, cv = this.b.game.canvas.getBoundingClientRect();
    if (bag && cv.width) { const bb = bag.getBoundingClientRect(); this.hud.bagPos = { x: Math.max(0, Math.min(1280, (bb.left + bb.width / 2 - cv.left) * 1280 / cv.width)), y: Math.max(0, (bb.top + bb.height / 2 - cv.top) * 720 / cv.height) }; }
  }
  /** 测试用：所有可点控件 */
  hits() { return Array.from(this.root.querySelectorAll<HTMLElement>('.b, #mh-log, #mh-joy .hint, #mh-floor, #mh-pos, #mh-posT')); }
  destroy() { this.joyAc.abort(); this.potBar?.close(); this.root.remove(); }
}
