import { PreloadScene } from './loader';
import Phaser from 'phaser';
import { TitleScene } from './scenes/TitleScene';
import { BattleScene } from './scenes/BattleScene';
import { UIScene } from './scenes/UIScene';
import { IS_MOBILE, setupMobile, enableMobileOnTouch, setMobileEnabledHook } from './mobile';
import { Settings } from './settings';
import { FxQuality } from './ui/Fx';
import { Render, resolveResK, LOGIC_W, LOGIC_H, logicWidthFor, fixedShiftX, textResolution, uiTextScale } from './render';
Settings.load();
Settings.applyZoom();
// 虚拟按键：手机端 showPadMobile===null 即默认开（Settings.wantPad），不写死进存档，避免电脑设置污染手机
if (Settings.lowFx === null) Settings.lowFx = IS_MOBILE;
FxQuality.low = !!Settings.lowFx;
const startedAsMobile = IS_MOBILE;
setupMobile(); enableMobileOnTouch();
// 画质：画布 = 逻辑宽 k×720k，各场景相机 zoom=k 居中，逻辑坐标不变。文字分辨率见 textResolution（含面板缩放和画布到设备像素的放大），不是只按 k。
const K = Render.k = resolveResK(Settings.res, window.devicePixelRatio || 1, window.innerWidth, window.innerHeight, IS_MOBILE);
// 手机铺满（docs/mobile-ui.md「铺满方案」）：逻辑高 720 不变，逻辑宽按可视区（visualViewport，含地址栏收起/展开）宽高比扩展
// PWA 根因修复：iOS 独立模式下 visualViewport 在启动/旋转后可能停在旧（竖屏）尺寸，以 innerWidth/innerHeight 为准；
// 浏览器里地址栏展开时 visualViewport 更小 → 取两者较小的高（不留被遮挡区），宽取 innerWidth
const vp = () => { const v = window.visualViewport, iw = window.innerWidth || v?.width || 0, ih = window.innerHeight || v?.height || 0;
  const vh = v && v.scale <= 1.01 && Math.abs(v.width - iw) < 2 ? v.height : ih; return { w: iw, h: Math.min(ih, vh) || ih }; };
const isMob = () => !!(window as any).__mobile || IS_MOBILE;
{ const v = vp(); Render.lw = logicWidthFor(v.w, v.h, IS_MOBILE); Render.ox = (Render.lw - LOGIC_W) / 2; }
/** 按父容器缩放和画布→设备像素的放大，把文字纹理栅格到接近设备像素。WebGL 用 style.resolution 定显示尺寸；source.resolution 同步，避免 Canvas 渲染器仍按 1 把字形画大。 */
function tuneText<T extends Phaser.GameObjects.Text>(t: T): T {
  const res = textResolution(uiTextScale);
  if (res > 1 && Math.abs(t.style.resolution - res) > 0.02) t.setResolution(res);
  const src = t.frame?.source as { resolution?: number } | undefined;
  if (src && t.style.resolution > 0) src.resolution = t.style.resolution;
  return t;
}
const origText = Phaser.GameObjects.GameObjectFactory.prototype.text;
Phaser.GameObjects.GameObjectFactory.prototype.text = function (this: Phaser.GameObjects.GameObjectFactory, ...a: Parameters<typeof origText>) { return tuneText(origText.apply(this, a)); };
const origMake = Phaser.GameObjects.GameObjectCreator.prototype.text;
Phaser.GameObjects.GameObjectCreator.prototype.text = function (this: Phaser.GameObjects.GameObjectCreator, ...a: Parameters<typeof origMake>) { return tuneText(origMake.apply(this, a)); };
// 逻辑分辨率固定 1280×720，Scale.FIT 等比缩放居中。画布像素仍只跟画质档 k（手机自动最高 1.5），不按 devicePixelRatio 把整张 framebuffer 拉到 3x；文字纹理另按 textResolution 对齐设备像素。
const game = new Phaser.Game({
  type: Phaser.AUTO, width: Render.lw * K, height: LOGIC_H * K, parent: 'game', backgroundColor: '#111',
  // 720p 维持原 pixelArt（最近邻）；高档位：素材多为手绘插画（非像素画），非整数倍放大时最近邻粗细不均，改线性过滤 + 抗锯齿
  pixelArt: K === 1, antialias: K !== 1, roundPixels: K === 1,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 5 },
  scene: [TitleScene, BattleScene, UIScene, PreloadScene],
});
// 每个场景 create 后：相机 zoom=k；非跟随相机把视口中心对准逻辑中心（跟随相机由 Phaser 按 zoom 计算）
if (K !== 1 && !IS_MOBILE) game.events.once('ready', () => { for (const sc of game.scene.scenes) sc.sys.events.on('create', () => { const c = sc.cameras.main; c.setZoom(K); if (!(c as any)._follow) c.centerOn(LOGIC_W / 2, LOGIC_H / 2); }); });
/** 手机：相机尺寸=加宽画布；非跟随相机把 1280 内容居中（两侧显示延伸背景）；sf0 屏幕固定物体按 fixedShiftX 补偿（宽度变化时增量修正） */
function shiftFixed(list: any[]) {
  const want = fixedShiftX();
  for (const o of list) {
    if (o.list && Array.isArray(o.list)) shiftFixed(o.list);
    if (o.scrollFactorX === 0 && typeof o.x === 'number') { const cur = o.__hx ?? 0; if (cur !== want) { o.x += want - cur; o.__hx = want; } }
  }
}
function fitCam(sc: Phaser.Scene) {
  const c = sc.cameras?.main; if (!c) return;
  c.setSize(Render.lw * K, LOGIC_H * K); c.setZoom(K);
  if (!(c as any)._follow) c.centerOn(LOGIC_W / 2, LOGIC_H / 2);
  shiftFixed(sc.children.list); sc.events.emit('fill-resize', Render.lw);
}
function applyFill() {
  if (!isMob()) return;
  const v = vp(), lw = logicWidthFor(v.w, v.h, true);
  if (lw !== Render.lw) { Render.lw = lw; Render.ox = (lw - LOGIC_W) / 2; game.scale.setGameSize(lw * K, LOGIC_H * K); }
  game.scale.refresh(); // 地址栏收起/展开：父容器尺寸变了也要重算 FIT
  for (const sc of game.scene.getScenes(true)) fitCam(sc);
}
/** 手机铺满相机钩子（幂等）。开局已是手机，或首次触摸才切到手机模式时都走这里。 */
let fillArmed = false;
function armMobileFill() {
  if (fillArmed) return;
  fillArmed = true;
  for (const sc of game.scene.scenes) {
    sc.sys.events.on('create', () => fitCam(sc));
    sc.sys.events.on('preupdate', () => shiftFixed(sc.children.list));
  }
}
/** 首次触摸切手机：重排已在场的标题页，战斗中把桌面 HUD 换成 MobileHud（未换过才重启 UI） */
function onFirstTouchMobile() {
  armMobileFill();
  const title = game.scene.getScene('Title') as TitleScene;
  if (title?.sys.isActive()) (title as any).onMobileMode?.();
  // 必须从 Battle 的 ScenePlugin 停/启 UI：从 UI 自己 stop 后再 launch，插件已在关闭，MobileHud 挂不上
  const ui = game.scene.getScene('UI'), battle = game.scene.getScene('Battle');
  if (battle?.sys.isActive() && ui && !(ui as any).mhud) { battle.scene.stop('UI'); battle.scene.launch('UI'); }
}
if (IS_MOBILE) game.events.once('ready', armMobileFill);
(window as any).__applyFill = applyFill; (window as any).__render = Render;
(window as any).__game = game; (window as any).__mobile = IS_MOBILE;
// 画布创建后再应用一次缩放
game.events.once('ready', () => { Settings.applyZoom(); document.getElementById('boot')?.remove(); });
// 尺寸变化/旋转实时重算（iOS 旋转后视口晚到，补两次）
const reflow = () => { applyFill(); setTimeout(applyFill, 120); setTimeout(applyFill, 400); Settings.applyZoom(); setTimeout(() => Settings.applyZoom(), 120); setTimeout(() => Settings.applyZoom(), 400); };
const reflowLate = () => { reflow(); setTimeout(reflow, 1000); setTimeout(reflow, 2000); };
window.addEventListener('resize', reflow);
window.addEventListener('orientationchange', reflowLate);
(screen as any).orientation?.addEventListener?.('change', reflowLate);
window.visualViewport?.addEventListener('resize', reflow);
// PWA：切后台恢复 / bfcache 恢复 / 启动后视口晚到，都多次重排
window.addEventListener('pageshow', reflowLate);
document.addEventListener('visibilitychange', () => { if (!document.hidden) reflowLate(); });
game.events.once('ready', reflowLate);
// 首次触摸才切到手机模式：立刻走现有 reflow（逻辑宽、相机、HUD），不要等下一次 resize。
// 不另挂监听，避免和旋转 / visualViewport / 刘海安全区打架。若触摸发生在 hook 注册前，ready 时补一次。
setMobileEnabledHook(() => { onFirstTouchMobile(); reflow(); });
game.events.once('ready', () => { if (IS_MOBILE && !startedAsMobile) { onFirstTouchMobile(); reflow(); } });
(window as any).__reflow = reflow;
// R10：生产环境注册 Service Worker（重复访问走缓存）
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}));
