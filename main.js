import * as THREE from 'three';
import { scene, camera, renderer, resizeRenderer, createLights, initOrbitControls, getOrbitControls } from './scene.js';
import { createScenery } from './entities/scenery.js';
import { createWaterfall, updateWaterfall } from './entities/waterfall.js';
import { initControls } from './systems/controls.js';
import { initGame, updateGame } from './systems/game.js';
import { initDevTools } from './systems/dev.js';
import * as TWEEN from 'tween';
import { getPlayerProgress } from './unlocks.js';
import { getBestUserHighScore } from './systems/leaderboard.js';

// --- SCENE SETUP ---
const scenery = createScenery();
scene.add(scenery);
const waterfall = createWaterfall();
scene.add(waterfall);
createLights(scene);

// --- INITIALIZE SYSTEMS ---
initDevTools(scene);
initGame();
initControls(scene, camera);

// --- RENDERER & RESIZE ---
import { mountRenderer } from './scene.js';
mountRenderer(document.getElementById('game-container'));
window.addEventListener('resize', resizeRenderer);

// --- GAME LOOP ---
function animate() {
    requestAnimationFrame(animate); 
    
    const controls = getOrbitControls();
    if (controls?.enabled) {
        controls.update();
    }

    updateWaterfall(waterfall);
    updateGame();
    TWEEN.update(performance.now()); // drive tween-based animations with timestamp

    renderer.render(scene, camera);
}

// Start the animation loop
animate();

/* Tap To Play overlay interaction */
const overlay = document.getElementById('tap-start-overlay');
const exitBtn = document.getElementById('exit-fs-btn');
let NO_FULLSCREEN = false;
function triggerFsHint(){ exitBtn?.classList.remove('fs-stealth'); exitBtn?.classList.add('fs-intro'); setTimeout(()=>{ exitBtn?.classList.remove('fs-intro'); exitBtn?.classList.add('fs-stealth'); },3000); }

async function requestAnyFullscreen(el) {
  const rfs = el?.requestFullscreen?.bind(el) || el?.webkitRequestFullscreen?.bind(el) || el?.msRequestFullscreen?.bind(el);
  if (rfs) { try { await rfs({ navigationUI: 'hide' }); return true; } catch { try { await rfs(); return true; } catch {} } }
  return false;
}
function isFs() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}
function isIOS() {
  const ua = navigator.userAgent || '';
  return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function enterImmersiveFallback() {
  document.documentElement.classList.add('app-immersive');
  document.body.classList.add('app-immersive');
  document.getElementById('game-container')?.classList.add('app-immersive');
  document.getElementById('ui-container')?.classList.add('app-immersive');
  setTimeout(()=>{ try { window.scrollTo(0,1); } catch {} }, 50);
  exitBtn?.classList.remove('hidden');
  triggerFsHint();
}
async function tryLockOrientation() {
  try { await screen.orientation?.lock?.('landscape'); } catch {}
}
const tryFS = async () => {
  if (NO_FULLSCREEN) return;
  if (isIOS() || (!document.fullscreenEnabled && !document.webkitFullscreenEnabled)) {
    enterImmersiveFallback(); return;
  }
  const targets = [
    document.documentElement,
    document.body,
    document.getElementById('game-container'),
    renderer?.domElement
  ].filter(Boolean);
  for (const t of targets) { if (await requestAnyFullscreen(t)) break; }
  if (!isFs()) enterImmersiveFallback(); /* else tryLockOrientation(); */
};
const dismissOverlay = async () => {
  if (!NO_FULLSCREEN) await tryFS();
  overlay?.classList.add('hidden');
};
overlay?.addEventListener('click', dismissOverlay, { once: true });
overlay?.addEventListener('touchstart', (e)=>{ e.preventDefault(); dismissOverlay(); }, { once: true, passive: false });
overlay?.addEventListener('pointerup', dismissOverlay, { once: true });
window.addEventListener('fullscreenchange', () => {
  if (isFs()) {
    document.documentElement.classList.remove('app-immersive');
    document.body.classList.remove('app-immersive');
    document.getElementById('game-container')?.classList.remove('app-immersive');
    document.getElementById('ui-container')?.classList.remove('app-immersive');
    exitBtn?.classList.remove('hidden');
    triggerFsHint();
  } else {
    if (!NO_FULLSCREEN) { enterImmersiveFallback(); }
    else { exitBtn?.classList.add('hidden'); }
  }
});
window.addEventListener('orientationchange', () => { if (!isFs()) setTimeout(tryFS, 50); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !isFs() && !NO_FULLSCREEN) setTimeout(tryFS, 50); });

/* Exit fullscreen button logic */
async function exitAnyFullscreen() {
  try { await document.exitFullscreen?.(); } catch {}
  try { await document.webkitExitFullscreen?.(); } catch {}
}
exitBtn?.addEventListener('click', async () => {
  NO_FULLSCREEN = true;
  overlay?.classList.add('hidden');
  exitBtn?.classList.remove('fs-intro','fs-stealth');
  if (isFs()) await exitAnyFullscreen();
  document.documentElement.classList.remove('app-immersive');
  document.body.classList.remove('app-immersive');
  document.getElementById('game-container')?.classList.remove('app-immersive');
  document.getElementById('ui-container')?.classList.remove('app-immersive');
  exitBtn?.classList.add('hidden');
});

const settingsBtn = document.getElementById('settings-button');
const settingsModal = document.getElementById('settings-modal');
const settingsClose = document.getElementById('settings-close');
const tipBtn = document.getElementById('settings-tip-btn');
const tipPanel = document.getElementById('settings-tip-panel');
const tipSlider = document.getElementById('tip-amount');
const tipValue = document.getElementById('tip-value');
const tipSubmit = document.getElementById('tip-submit');
const tipLoading = document.getElementById('tip-loading');

async function makeTipBlurb(amt = 10) {
  const best = await getBestUserHighScore();
  return `High score: ${Number(best.score||0).toLocaleString()}. Showing my support with a ${amt} credit tip.`;
}

async function captureReplayThumb(url){
  try{
    const v=document.createElement('video'); v.crossOrigin='anonymous'; v.src=url; v.muted=true; v.playsInline=true;
    await new Promise(res=>v.addEventListener('loadeddata',res,{once:true}));
    v.currentTime=Math.min(0.2, (v.duration||0)); await new Promise(res=>v.addEventListener('seeked',res,{once:true}));
    const c=document.createElement('canvas'); const w=Math.min(640, v.videoWidth||640); const h=Math.max(1, Math.round(w*(v.videoHeight||360)/(v.videoWidth||640)));
    c.width=w; c.height=h; c.getContext('2d').drawImage(v,0,0,w,h);
    const blob=await new Promise(r=>c.toBlob(r,'image/png',0.92)); if(!blob) return null;
    return await window.websim.upload(new File([blob],'replay_thumb.png',{type:'image/png'}));
  }catch(e){ console.warn('Thumb generation failed:', e); return null; }
}

async function uploadFullReplay(url){
  try{
    const res = await fetch(url, { mode: 'cors' });
    const blob = await res.blob();
    const file = new File([blob], `replay_full_${Date.now()}.webm`, { type: blob.type || 'video/webm' });
    return await window.websim.upload(file);
  }catch(e){ console.warn('Full replay upload failed:', e); return null; }
}

settingsBtn?.addEventListener('click', ()=>{ settingsModal?.classList.remove('hidden'); settingsModal?.setAttribute('aria-hidden','false'); });
settingsClose?.addEventListener('click', ()=>{ settingsModal?.classList.add('hidden'); settingsModal?.setAttribute('aria-hidden','true'); });
tipBtn?.addEventListener('click', async ()=>{
  const p = document.querySelector('.settings-tip-text');
  if (p) p.textContent = await makeTipBlurb(parseInt(tipSlider.value,10)||10);
  tipPanel?.classList.toggle('hidden');
});
tipSlider?.addEventListener('input', async ()=>{
  tipValue.textContent = String(tipSlider.value);
  const p = document.querySelector('.settings-tip-text');
  if (p) p.textContent = await makeTipBlurb(parseInt(tipSlider.value,10)||10);
});
tipSubmit?.addEventListener('click', async ()=>{
  const amt = parseInt(tipSlider?.value||'10',10);
  tipSubmit.disabled = true; tipLoading.classList.remove('hidden');
  try {
    NO_FULLSCREEN = true;
    if (isFs()) await exitAnyFullscreen();
    document.documentElement.classList.remove('app-immersive'); document.body.classList.remove('app-immersive');
    document.getElementById('game-container')?.classList.remove('app-immersive'); document.getElementById('ui-container')?.classList.remove('app-immersive');
    exitBtn?.classList.add('hidden'); await new Promise(r=>setTimeout(r,120));
    const best = await getBestUserHighScore();
    const fullVideo = best.replayUrl ? await uploadFullReplay(best.replayUrl) : null;
    const thumb = best.replayUrl ? await captureReplayThumb(best.replayUrl) : null;
    const blurb = await makeTipBlurb(amt) + (fullVideo ? `\nReplay attached: ${fullVideo}` : '');
    await window.websim?.postComment?.({
      content: blurb,
      credits: amt,
      images: thumb ? [thumb] : undefined
    });
  } catch {}
  tipLoading.classList.add('hidden'); tipSubmit.disabled = false; settingsModal?.classList.add('hidden');
});