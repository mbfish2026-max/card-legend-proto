/** 独立截图流程（非 e2e 断言）：docs/shots/r87-mobile-opt/ */
import { startPreview, launch, watch, sleep, findPos, toScreen } from '../tests/e2e/lib.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = process.argv[2] ?? 'docs/shots/r87-mobile-opt';
mkdirSync(DIR, { recursive: true });
const notes = [];
const log = (...a) => { const s = a.map(String).join(' '); console.log(s); notes.push(s); };
const UA_PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const UA_DESK = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const stoneSave = () => {
  const it = (uid, item, name, extra = {}) => ({ uid, item, name, rarity: 'common', stats: {}, req: 1, price: 0, bound: true, slot: 'stone', ...extra });
  return { v: 1, cls: 'taoist', level: 45, exp: 0, gold: 99999, pots: [0, 0, 0, 0], floorIndex: 3, kills: 0, nextUid: 200, mapV: 3, eqV: 2, expV: 2,
    equip: { stone: it(1, 'stone_m', '血石（中）', { req: 35, charge: { hp: 50000, mp: 12345 } }) },
    bag: [it(3, 'stone_s', '血石（小）', { charge: { hp: 19997, mp: 20000 } }), it(4, 'stone_x', '血石（特）', { req: 45, charge: { hp: 0, mp: 0 } }), it(5, 'stone_l', '血石（大）', { req: 40, charge: { hp: 0, mp: 80000 } }), it(6, 'stone_s', '血石（小）')],
    learned: [] };
};
const fightSave = () => ({
  v: 1, cls: 'warrior', level: 40, exp: 0, gold: 99999, pots: [5, 3, 2, 9], floorIndex: 2, kills: 0, nextUid: 100, mapV: 3, eqV: 2, expV: 2,
  equip: {}, bag: [], learned: [],
  companion: { cls: 'warrior', name: '测试英雄', level: 40, exp: 0, bag: [], equip: {}, mode: 'fight', rage: 0, heartStore: 0, out: true },
});
const snapMob = p => p.evaluate(() => {
  const g = window.__game, R = window.__render || {}, body = document.body.classList.contains('mobile');
  const sc = g?.scene.getScenes(true).map(s => s.sys.settings.key) || [];
  const cam = g?.scene.getScenes(true)[0]?.cameras?.main;
  const cv = g?.canvas?.getBoundingClientRect();
  const sub = g?.scene.getScene('Title')?.children?.getByName?.('titleSub')?.text;
  const keys = g?.scene.getScene('Title')?.children?.getByName?.('titleKeys');
  return {
    mobile: !!(window).__mobile, isMobExport: undefined, body, lw: R.lw, ox: R.ox, k: R.k,
    scenes: sc, camW: cam ? cam.width : null, camZoom: cam ? cam.zoom : null,
    canvas: cv ? { x: +cv.left.toFixed(1), y: +cv.top.toFixed(1), w: +cv.width.toFixed(1), h: +cv.height.toFixed(1) } : null,
    inner: { w: innerWidth, h: innerHeight }, mhud: !!document.getElementById('mhud'),
    titleSub: sub || null, titleKeysOn: keys ? keys.visible : null,
  };
});

const sv = await startPreview(), b = await launch();
try {
  // ========== 1. 首次触摸才切手机：立刻 reflow ==========
  {
    const VW = 1920, VH = 800;
    const prep = async (save) => {
      const p = await b.newPage();
      await p.setUserAgent(UA_DESK);
      await p.setViewport({ width: VW, height: VH, hasTouch: true, isMobile: false, deviceScaleFactor: 1, isLandscape: true });
      await p.evaluateOnNewDocument((s) => {
        Object.defineProperty(window.screen, 'width', { get: () => 1920 });
        Object.defineProperty(window.screen, 'height', { get: () => 1080 });
        const orig = window.matchMedia.bind(window);
        window.matchMedia = (query) => {
          const q = String(query);
          const fake = (matches) => ({ matches, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } });
          if (/pointer:\s*coarse/i.test(q) || /any-pointer:\s*coarse/i.test(q)) return fake(false);
          if (/pointer:\s*fine/i.test(q) || /any-pointer:\s*fine/i.test(q)) return fake(true);
          return orig(query);
        };
        if (s) { localStorage.clear(); localStorage.setItem('fcl_save_v1', JSON.stringify(s)); }
        else localStorage.clear();
      }, save);
      const w = watch(p);
      await p.goto(sv.url, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => window.__game?.scene.getScene('Title')?.sys.isActive(), { timeout: 60000 });
      await sleep(1500);
      const detected = await p.evaluate(() => {
        // 与 src/mobile.ts detectMobile 同期条件，便于记录
        return { started: !!window.__mobile, maxTouch: navigator.maxTouchPoints, ua: navigator.userAgent.slice(0, 80) };
      });
      return { p, w, detected };
    };

    // 标题页：触摸前 / 触摸后
    {
      const { p, w, detected } = await prep(null);
      const before = await snapMob(p);
      log('1-title before', JSON.stringify({ detected, before }));
      await p.screenshot({ path: join(DIR, `${VW}x${VH}-title-before-touch.png`) });
      // 用触摸（不是鼠标）触发 enableMobileOnTouch
      await p.touchscreen.tap(VW / 2, 80);
      await sleep(800);
      const after = await snapMob(p);
      log('1-title after', JSON.stringify(after));
      log('1-title errs', (w.errs || []).slice(0, 8).join(' | ') || 'none');
      await p.screenshot({ path: join(DIR, `${VW}x${VH}-title-after-touch.png`) });
      if (before.mobile) log('NOTE: 开局已被 detectMobile 判为手机，未能演示「首次触摸才切换」路径');
      else if (!after.mobile) log('WARN: 触摸后仍未进入手机模式');
      else if (after.lw === before.lw) log('NOTE: 触摸后逻辑宽未变（可能宽高比仍是 1280）');
      else log(`ok 标题页首次触摸后 lw ${before.lw}→${after.lw}，body.mobile=${after.body}，canvas ${before.canvas?.w}→${after.canvas?.w}`);
      await p.close();
    }

    // 战斗页：鼠标进战斗（不触发触摸切换），再触摸
    {
      const { p, w, detected } = await prep(fightSave());
      const t0 = await findPos(p, 'Title', '继');
      if (!t0) { log('WARN: 找不到「继续」'); await p.screenshot({ path: join(DIR, `${VW}x${VH}-battle-no-continue.png`) }); await p.close(); }
      else {
        await p.mouse.click(t0.x, t0.y);
        await p.waitForFunction(() => window.__game.scene.getScene('Battle')?.world?.hero && window.__game.scene.getScene('Battle').state === 'play', { timeout: 60000 });
        await sleep(1500);
        const before = await snapMob(p);
        log('1-battle before', JSON.stringify({ detected, before }));
        await p.screenshot({ path: join(DIR, `${VW}x${VH}-battle-before-touch.png`) });
        await p.touchscreen.tap(80, 80); // 点在顶栏附近，尽量不走到摇杆逻辑
        await sleep(1000);
        const after = await snapMob(p);
        log('1-battle after', JSON.stringify(after));
        log('1-battle errs', (w.errs || []).slice(0, 8).join(' | ') || 'none');
        await p.screenshot({ path: join(DIR, `${VW}x${VH}-battle-after-touch.png`) });
        if (!before.mobile && after.mobile && after.mhud && !before.mhud) log(`ok 战斗页首次触摸后挂上 MobileHud，lw ${before.lw}→${after.lw}`);
        else log('NOTE: 战斗页触摸切换结果见上（可能开局已是手机，或 HUD 未换上）');
        await p.close();
      }
    }
    log('未能拍摄修改前「只 setup 未 reflow」对照：当前构建已含立刻 reflow，未另开旧 main 构建。对照为「触摸前桌面布局」vs「触摸后重排」。');
  }

  // ========== 2. 摇杆：轻点选怪 / 拖动出杆 / 点门 ==========
  const VPS = [[844, 390], [874, 402], [932, 430]];
  const joyState = p => p.evaluate(() => {
    const j = document.getElementById('mh-joy');
    const b = j?.querySelector('.base')?.getBoundingClientRect();
    const B = window.__game.scene.getScene('Battle');
    const foes = (B?.world?.alive('enemy') || []).map(u => ({ uid: u.uid, x: u.x, name: u.name }));
    return {
      dx: window.__mhud?.dx ?? null, dy: window.__mhud?.dy ?? null,
      act: !!j?.classList.contains('act'),
      bx: b ? b.left + b.width / 2 : null, by: b ? b.top + b.height / 2 : null,
      heroX: B?.world?.hero?.x ?? null, target: B?.world?.companionTarget ?? null,
      companionOut: !!B?.world?.companion?.out, companionUnit: !!B?.world?.companionUnit,
      foes,
    };
  });
  const worldToScreen = (p, x, y) => toScreen(p, x, y);
  const cdpTouch = async (p) => {
    const cdp = await p.target().createCDPSession();
    const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    return { cdp, T };
  };

  for (const [VW, VH] of VPS) {
    const tag = `${VW}x${VH}`;
    const p = await b.newPage();
    await p.setUserAgent(UA_PHONE);
    await p.setViewport({ width: VW, height: VH, isMobile: true, hasTouch: true, deviceScaleFactor: 2, isLandscape: true });
    const w = watch(p);
    await p.evaluateOnNewDocument(s => { localStorage.clear(); localStorage.setItem('fcl_save_v1', JSON.stringify(s)); }, fightSave());
    await p.goto(sv.url, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__game?.scene.getScene('Title')?.sys.isActive(), { timeout: 60000 });
    await sleep(1500);
    const t0 = await findPos(p, 'Title', '继');
    await p.touchscreen.tap(t0.x, t0.y);
    await p.waitForFunction(() => window.__game.scene.getScene('Battle')?.world?.hero && window.__game.scene.getScene('Battle').state === 'play' && window.__mhud, { timeout: 60000 });
    await sleep(1500);
    await p.evaluate(() => {
      const B = window.__game.scene.getScene('Battle'), W = B.world;
      window.__settings ?? null;
      try { const { Settings } = window; } catch {}
    });
    // 关自动普攻、放英雄、尽量把一只活怪放到镜头左侧
    await p.evaluate(() => {
      const B = window.__game.scene.getScene('Battle'), W = B.world;
      const S = (window).Settings;
      if (S) { S.autoAttack = false; S.save?.(); }
      W.hero.x = 1100;
      const e = W.alive('enemy')[0];
      if (e) { e.x = 850; e.y = W.hero.y; e.ai = 'idle'; }
    });
    await sleep(400);
    const { T } = await cdpTouch(p);

    // 2a 短按怪物：应选中且不出摇杆
    const foePos = await p.evaluate(() => {
      const B = window.__game.scene.getScene('Battle');
      const e = B.world.alive('enemy')[0]; if (!e) return null;
      const v = B.views.get(e.uid); if (!v) return null;
      const cv = B.game.canvas.getBoundingClientRect(), cam = B.cameras.main, wv = cam.worldView;
      const cx = v.x + (v.dispOff || 0), cy = v.y - (v.cardH || 190) / 2;
      return { uid: e.uid, x: cv.left + (cx - wv.x) * cv.width / wv.width, y: cv.top + (cy - wv.y) * cv.height / wv.height };
    });
    if (!foePos) log(`WARN ${tag} 找不到怪物卡位置`);
    else {
      log(`${tag} foe screen`, JSON.stringify(foePos));
      // 若怪不在左半屏，向右挪英雄使怪进入左半屏
      if (foePos.x >= VW * 0.5) {
        await p.evaluate((sx) => { const B = window.__game.scene.getScene('Battle'); B.world.hero.x += 200; }, foePos.x);
        await sleep(300);
      }
      const fp = await p.evaluate(() => {
        const B = window.__game.scene.getScene('Battle');
        const e = B.world.alive('enemy')[0]; if (!e) return null;
        const v = B.views.get(e.uid); if (!v) return null;
        const cv = B.game.canvas.getBoundingClientRect(), wv = B.cameras.main.worldView;
        const cx = v.x + (v.dispOff || 0), cy = v.y - (v.cardH || 190) / 2;
        return { uid: e.uid, x: cv.left + (cx - wv.x) * cv.width / wv.width, y: cv.top + (cy - wv.y) * cv.height / wv.height };
      });
      const x = Math.round(fp.x), y = Math.round(fp.y);
      const beforeT = await joyState(p);
      await T('touchStart', [{ x, y, id: 1 }]); await sleep(120);
      const mid = await joyState(p);
      await p.screenshot({ path: join(DIR, `${tag}-tap-foe-hold.png`) });
      await T('touchEnd', []); await sleep(400);
      const afterT = await joyState(p);
      log(`${tag} short-tap foe`, JSON.stringify({ x, y, beforeT: { target: beforeT.target, act: beforeT.act }, mid: { act: mid.act, dx: mid.dx, target: mid.target }, after: { act: afterT.act, target: afterT.target, companionOut: afterT.companionOut } }));
      await p.screenshot({ path: join(DIR, `${tag}-tap-foe.png`) });
    }

    // 2b 空地起拖：出摇杆且英雄移动
    {
      const pos = [Math.round(VW * 0.22), Math.round(VH * 0.72)];
      const okCanvas = await p.evaluate((x, y) => {
        const el = document.elementFromPoint(x, y);
        return { canvas: el === window.__game.canvas, blocked: !!window.__game.scene.getScene('Battle').joyBlockedAt(x, y) };
      }, pos[0], pos[1]);
      log(`${tag} empty-drag point`, JSON.stringify({ pos, okCanvas }));
      const h0 = (await joyState(p)).heroX;
      await T('touchStart', [{ x: pos[0], y: pos[1], id: 1 }]); await sleep(80);
      const down = await joyState(p);
      await T('touchMove', [{ x: pos[0] + 60, y: pos[1], id: 1 }]); await sleep(80);
      const armed = await joyState(p);
      await sleep(700);
      const moved = await joyState(p);
      await p.screenshot({ path: join(DIR, `${tag}-drag-empty.png`) });
      await T('touchEnd', []); await sleep(150);
      log(`${tag} drag-empty`, JSON.stringify({ h0, downAct: down.act, armed, h1: moved.heroX }));
    }

    // 2c 在怪物上起拖：出摇杆
    if (foePos) {
      const fp = await p.evaluate(() => {
        const B = window.__game.scene.getScene('Battle');
        const e = B.world.alive('enemy')[0]; if (!e) return null;
        const v = B.views.get(e.uid); if (!v) return null;
        const cv = B.game.canvas.getBoundingClientRect(), wv = B.cameras.main.worldView;
        const cx = v.x + (v.dispOff || 0), cy = v.y - (v.cardH || 190) / 2;
        return { uid: e.uid, x: cv.left + (cx - wv.x) * cv.width / wv.width, y: cv.top + (cy - wv.y) * cv.height / wv.height };
      });
      if (fp && fp.x < VW * 0.5) {
        const x = Math.round(fp.x), y = Math.round(fp.y);
        const h0 = (await joyState(p)).heroX;
        await T('touchStart', [{ x, y, id: 1 }]); await sleep(60);
        await T('touchMove', [{ x: x + 70, y, id: 1 }]); await sleep(700);
        const st = await joyState(p);
        await p.screenshot({ path: join(DIR, `${tag}-drag-foe.png`) });
        await T('touchEnd', []); await sleep(150);
        log(`${tag} drag-foe`, JSON.stringify({ x, y, h0, st }));
      } else log(`NOTE ${tag} 怪物不在左半屏，跳过在怪上起拖截图`);
    }

    // 2d 点传送门：不出摇杆，走游戏逻辑
    {
      await p.evaluate(() => {
        const B = window.__game.scene.getScene('Battle'), W = B.world;
        W.hero.x = W.exitX - 90;
        B.cameras.main.centerOn(W.hero.x, 360);
      });
      await sleep(500);
      const portal = await p.evaluate(() => {
        const B = window.__game.scene.getScene('Battle'), W = B.world;
        B.cameras.main.centerOn(W.hero.x, 360);
        const o = B.portal; if (!o) return null;
        const cv = B.game.canvas.getBoundingClientRect(), wv = B.cameras.main.worldView;
        return {
          x: cv.left + (o.x - wv.x) * cv.width / wv.width,
          y: cv.top + (o.y - wv.y) * cv.height / wv.height,
          atExit: !!W.atExit, blocked: null,
        };
      });
      if (!portal) log(`WARN ${tag} 无传送门对象`);
      else {
        const x = Math.round(portal.x), y = Math.round(portal.y);
        const blocked = await p.evaluate((x, y) => window.__game.scene.getScene('Battle').joyBlockedAt(x, y), x, y);
        const floor0 = await p.evaluate(() => window.__game.scene.getScene('Battle').world.floorIndex);
        const log0 = await p.evaluate(() => (window.__game.scene.getScene('Battle').hud?.lines || []).slice(-3));
        await T('touchStart', [{ x, y, id: 1 }]); await sleep(80);
        const mid = await joyState(p);
        await T('touchEnd', []); await sleep(500);
        const floor1 = await p.evaluate(() => window.__game.scene.getScene('Battle').world.floorIndex);
        const log1 = await p.evaluate(() => (window.__game.scene.getScene('Battle').hud?.lines || []).slice(-3));
        await p.screenshot({ path: join(DIR, `${tag}-tap-portal.png`) });
        log(`${tag} tap-portal`, JSON.stringify({ x, y, blocked, act: mid.act, atExit: portal.atExit, floor0, floor1, log0, log1 }));
      }
    }

    log(`${tag} errs`, (w.errs || []).slice(0, 8).join(' | ') || 'none');
    await p.close();
  }

  // 2e 城内 NPC：单独一页（比奇）
  {
    const VW = 844, VH = 390, tag = `${VW}x${VH}`;
    const p = await b.newPage();
    await p.setUserAgent(UA_PHONE);
    await p.setViewport({ width: VW, height: VH, isMobile: true, hasTouch: true, deviceScaleFactor: 2, isLandscape: true });
    const townSave = { ...fightSave(), floorIndex: 0, town: 'bichi' };
    await p.evaluateOnNewDocument(s => { localStorage.clear(); localStorage.setItem('fcl_save_v1', JSON.stringify(s)); }, townSave);
    await p.goto(sv.url, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__game?.scene.getScene('Title')?.sys.isActive(), { timeout: 60000 });
    await sleep(1500);
    const t0 = await findPos(p, 'Title', '继');
    await p.touchscreen.tap(t0.x, t0.y);
    await p.waitForFunction(() => window.__game.scene.getScene('Battle')?.world?.hero && window.__game.scene.getScene('Battle').state === 'play' && window.__mhud, { timeout: 60000 });
    await sleep(2000);
    const inTown = await p.evaluate(() => window.__game.scene.getScene('Battle').world.town);
    log('town session', inTown);
    // 找可点 NPC 命中区
    const npc = await p.evaluate(() => {
      const B = window.__game.scene.getScene('Battle');
      const cv = B.game.canvas.getBoundingClientRect(), wv = B.cameras.main.worldView;
      const list = ((B.input)._list ?? []) ;
      const hits = [];
      for (const o of list) {
        if (!o.input?.enabled || o.visible === false || o.getData?.('walkBg') || o.unit) continue;
        const bb = o.getBounds?.(); if (!bb) continue;
        hits.push({
          x: cv.left + (bb.centerX - wv.x) * cv.width / wv.width,
          y: cv.top + (bb.centerY - wv.y) * cv.height / wv.height,
          w: bb.width * cv.width / wv.width,
          name: o.name || '',
        });
      }
      return { town: B.world.town, hits };
    });
    log('town hits', JSON.stringify(npc).slice(0, 800));
    const { T } = await cdpTouch(p);
    const target = (npc.hits || []).find(h => h.x > 0 && h.x < VW && h.y > 64 && h.y < VH) || npc.hits?.[0];
    if (target) {
      const x = Math.round(target.x), y = Math.round(Math.max(80, Math.min(VH - 40, target.y)));
      // 先走到附近
      await p.evaluate((wx) => {
        // wx is screen; move hero toward first door if any
        const B = window.__game.scene.getScene('Battle'), W = B.world;
        const d = W.doors?.[0] || W.townDoors?.[0];
        if (W.nearDoor) { /* later */ }
      }, x);
      await T('touchStart', [{ x, y, id: 1 }]); await sleep(80);
      const mid = await joyState(p);
      await T('touchEnd', []); await sleep(600);
      const panel = await p.evaluate(() => ({ open: !!window.__game.scene.getScene('UI')?.panel?.open, mode: window.__game.scene.getScene('UI')?.panel?.mode, townTarget: window.__game.scene.getScene('Battle').townTarget }));
      await p.screenshot({ path: join(DIR, `${tag}-tap-npc.png`) });
      log(`${tag} tap-npc`, JSON.stringify({ x, y, act: mid.act, panel }));
    } else {
      await p.screenshot({ path: join(DIR, `${tag}-tap-npc-none.png`) });
      log('NOTE 城内未找到可点 NPC 命中区');
    }
    await p.close();
  }

  // ========== 3. 血石格字号 ==========
  const stoneVps = [[1280, 720, false], [844, 390, true], [932, 430, true]];
  const scanStone = p => p.evaluate(() => {
    const s = window.__game.scene.getScene('UI'), cv = window.__game.canvas.getBoundingClientRect(), wv = s.cameras.main.worldView, kx = cv.width / wv.width, ky = cv.height / wv.height;
    const sc = bb => ({ x: cv.left + (bb.x - wv.x) * kx, y: cv.top + (bb.y - wv.y) * ky, w: bb.width * kx, h: bb.height * ky });
    const out = { caps: [], empty: [], icons: [], slots: [], cssU: s.panel?.cssU?.() ?? null, mscale: s.panel?.mscale };
    const walk = l => l.forEach(o => { if (!o.visible) return;
      if (o.type === 'Text' && /^stoneCap_/.test(o.name)) out.caps.push({ t: o.text, fs: o.style?.fontSize, scale: o.scaleX, h: o.getBounds().height, cssH: o.getBounds().height * ky, c: o.style.color, ...sc(o.getBounds()) });
      if (o.type === 'Text' && o.name === 'stoneEmpty') out.empty.push(sc(o.getBounds()));
      if (o.type === 'Image' && /^item_stone_/.test(o.texture?.key)) out.icons.push({ k: o.texture.key, ...sc(o.getBounds()) });
      if (o.getData?.('slot')) out.slots.push({ n: o.name, hit: (o.getData('slotHit') || o.getData('slotSize')) * (s.panel.mscale || 1) * kx, ...sc(o.getBounds()) });
      if (o.list) walk(o.list); });
    walk(s.children.list); return out;
  });
  for (const [VW, VH, touch] of stoneVps) {
    const tag = `${VW}x${VH}${touch ? '' : '-desktop'}`;
    const p = await b.newPage();
    if (touch) await p.setUserAgent(UA_PHONE);
    else await p.setUserAgent(UA_DESK);
    await p.setViewport({ width: VW, height: VH, hasTouch: touch, isMobile: touch, isLandscape: touch, deviceScaleFactor: touch ? 2 : 1 });
    await p.evaluateOnNewDocument(s => { localStorage.clear(); localStorage.setItem('fcl_save_v1', JSON.stringify(s)); }, stoneSave());
    await p.goto(sv.url, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__game?.scene.getScene('Title')?.sys.isActive(), { timeout: 60000 });
    await sleep(1500);
    const t0 = await findPos(p, 'Title', '继');
    if (touch) await p.touchscreen.tap(t0.x, t0.y); else await p.mouse.click(t0.x, t0.y);
    await p.waitForFunction(() => window.__game.scene.getScene('Battle')?.world?.hero, { timeout: 60000 });
    await sleep(1200);
    await p.evaluate(() => { const B = window.__game.scene.getScene('Battle'); B.scene.pause(); B.openPanel('bag'); });
    await sleep(900);
    const o = await scanStone(p);
    const eq = o.slots.filter(s => /^eq_/.test(s.n));
    const minHit = eq.length ? Math.min(...eq.map(s => s.hit)) : 0;
    log(`${tag} stone caps`, o.caps.map(c => `${c.t}@${c.cssH?.toFixed(1)}css`).join(' | '));
    log(`${tag} empty=${o.empty.length} equipMinHit=${minHit.toFixed(1)} cssU=${o.cssU}`);
    await p.screenshot({ path: join(DIR, `${tag}-equip-bag.png`) });
    const es = o.slots.find(s => s.n === 'eq_stone');
    if (es) {
      const cx = es.x + es.w / 2, cy = es.y + es.h / 2;
      if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.move(cx, cy);
      await sleep(500);
      const tip = await p.evaluate(() => {
        const t = window.__game.scene.getScene('UI').panel.tip; if (!t) return null;
        const out = []; const walk = l => l.forEach(o => { if (o.type === 'Text') out.push(o.text); if (o.list) walk(o.list); });
        walk(t.list); return out;
      });
      log(`${tag} tip`, (tip || []).filter(t => /储量|耗尽|血石/.test(t)).join(' | '));
      await p.screenshot({ path: join(DIR, `${tag}-tip-equip.png`) });
    }
    await p.close();
  }

  // ========== 7. 悬赏图标 ==========
  {
    const VW = 844, VH = 390;
    const p = await b.newPage();
    await p.setUserAgent(UA_PHONE);
    await p.setViewport({ width: VW, height: VH, isMobile: true, hasTouch: true, deviceScaleFactor: 2, isLandscape: true });
    await p.evaluateOnNewDocument(s => { localStorage.clear(); localStorage.setItem('fcl_save_v1', JSON.stringify(s)); }, fightSave());
    await p.goto(sv.url, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__game?.scene.getScene('Title')?.sys.isActive(), { timeout: 60000 });
    await sleep(1500);
    const t0 = await findPos(p, 'Title', '继');
    await p.touchscreen.tap(t0.x, t0.y);
    await p.waitForFunction(() => window.__mhud, { timeout: 60000 });
    await sleep(1000);
    const info = await p.evaluate(() => {
      const img = document.querySelector('#mh-top [data-id="quests"] img.ici');
      const b = document.querySelector('#mh-top [data-id="quests"]');
      const r = b?.getBoundingClientRect();
      return { src: img?.getAttribute('src'), natural: img ? [img.naturalWidth, img.naturalHeight] : null, w: r?.width, h: r?.height };
    });
    log('bounty icon', JSON.stringify(info));
    await p.screenshot({ path: join(DIR, `${VW}x${VH}-bounty-icon.png`) });
    await p.close();
  }
} finally {
  writeFileSync(join(DIR, 'NOTES.txt'), notes.join('\n') + '\n');
  await b.close(); sv.stop();
}
log('shots done');
