import './ui/style.css';
import { View } from './render/view';
import { Physics } from './fighter/physics';
import { Audio } from './core/audio';
import { Input } from './core/input';
import { Ui } from './ui/ui';
import { Game } from './game/game';

const load = document.querySelector('#load') as HTMLElement, bar = load.querySelector('i')!;
const progress = (k: number) => { bar.style.transform = `scaleX(${k})`; return new Promise<void>(r => setTimeout(r, 30)); };

async function boot() {
  const canvas = document.querySelector('#c') as HTMLCanvasElement;
  await progress(0.15);
  const ph = new Physics(); await ph.init(); await progress(0.4);
  const view = new View(canvas); await progress(0.65);
  const audio = new Audio(), input = new Input(canvas), ui = new Ui(audio, input), game = new Game(view, ph, audio, input, ui);
  input.onGesture = () => audio.unlock();
  const pause = () => { if (game.paused || !input.playing) { if (ui.screen === 'pause') { ui.show(null); ui.hooks.resume(); } return; } game.paused = true; input.playing = false; audio.suspend(true); ui.show('pause'); };
  input.onPause = pause;
  ui.hooks = {
    start: w => { audio.suspend(false); game.start(w); }, title: () => { audio.suspend(false); ui.boss(null); game.toTitle(); },
    resume: () => { audio.suspend(false); game.paused = false; input.clear(); input.playing = true; }, quality: () => view.applyQuality(),
  };
  addEventListener('blur', pause); document.addEventListener('visibilitychange', () => document.hidden && pause());
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics device was reset. Reload the page to continue.'); });
  await document.fonts.ready;
  // Compile shaders behind the loading screen so the first fight does not stutter.
  view.renderer.compile(view.stage.scene, view.camera); game.update(0.016); view.render(0.016); await progress(1);
  ui.show('title'); load.classList.add('off');
  let last = performance.now();
  const frame = (dt: number) => { input.update(dt); game.update(dt); audio.update(); view.render(dt); };
  const loop = (now: number) => { const dt = Math.max(0.0001, (now - last) / 1000); last = now; view.adapt(dt); frame(Math.min(dt, 0.1)); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  if (import.meta.env.DEV) { const k = { game, view, input, ui, frame, audio }; const { sheet, bot } = await import('./core/devtools'); const { MOVES } = await import('./fighter/moves'); Object.assign(window, { __k: { ...k, MOVES, bot: (s: number, o?: object) => bot(k, s, o), sheet: (...a: [never, never, never]) => sheet(k, ...a) } }); }
}
function fail(msg: string) { load.classList.remove('off'); load.innerHTML = '<span>Kagefall</span><p></p>'; load.querySelector('p')!.textContent = msg; }
boot().catch(e => { console.error(e); fail('Kagefall needs a browser with WebGL 2 and hardware acceleration turned on.'); });
