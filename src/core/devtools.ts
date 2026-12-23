/** Development only: renders a strip of consecutive poses into one overlay image. */
export function sheet(k: any, setup: () => void, times: number[], o: { d?: number; w?: number; follow?: any; cols?: number } = {}) {
  const { game: g, view: v } = k, cols = o.cols ?? 5, w = o.w ?? 256, h = Math.round(w * 0.9), cv = document.createElement('canvas'), rows = Math.ceil(times.length / cols);
  document.querySelector('#sheet')?.remove(); cv.id = 'sheet'; cv.width = cols * w; cv.height = rows * h; cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99;width:100%';
  const c = cv.getContext('2d')!; g.paused = false; setup(); let t = 0;
  times.forEach((at, i) => {
    while (t < at - 1e-6) { const dt = Math.min(1 / 60, at - t); g.update(dt); t += dt; }
    const f = o.follow ?? g.player, cam = v.camera; cam.position.set(f.x + (f.isPlayer ? 0.4 : -0.4), 1.25, o.d ?? 5.4); cam.lookAt(cam.position.x, 1.1, 0); v.render(0.001);
    const s = v.renderer.domElement, sh = s.height, sw = sh * (w / h); c.drawImage(s, (s.width - sw) / 2, 0, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w, h); c.fillStyle = '#fff'; c.font = '14px sans-serif'; c.fillText(at.toFixed(2), (i % cols) * w + 6, Math.floor(i / cols) * h + 16);
  });
  g.paused = true; document.body.appendChild(cv);
}

/** Development only: a simple player used to run the whole game without rendering. */
export function bot(k: any, seconds: number, o: { god?: boolean; skill?: number } = {}) {
  const { game: g, input: i } = k, log: string[] = [], skill = o.skill ?? 0.6; let wave = -1, mode = '', nan = false, maxX = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const p = g.player, foes = g.foes.filter((b: any) => b.me.alive), n = foes.sort((a: any, b: any) => Math.abs(a.me.x - p.x) - Math.abs(b.me.x - p.x))[0];
    if (o.god) p.hp = Math.max(p.hp, 60);
    i.touchX = 0; i.touchBlock = false; i.touchDown = false;
    if (n && g.input.playing) {
      const d = n.me.x - p.x, a = foes.find((b: any) => b.me.state === 'attack' && Math.abs(b.me.x - p.x) < 4.5);
      const h = a?.me.move.hits[0], eta = h ? h.t - a.me.st : 9;
      if (a && a.me.__m !== a.me.hitDone.size + a.me.move.name + (a.me.st < 0.03 ? t : '')) { if (a.me.st < 0.03 || a.me.__m === undefined) a.me.__d = Math.random() < skill; a.me.__m = a.me.hitDone.size + a.me.move.name; }
      if (h && eta < 0.13 && eta > -0.05 && a.me.__d) { if (h.unblockable) i.press('dodge'); else if (p.state === 'move') { i.touchBlock = true; } }
      else if (h && eta > 0 && eta < 0.45 && a.me.__d) { /* wait for the parry window */ } else if (Math.abs(d) > 1.9) i.touchX = Math.sign(d); else if (Math.random() < 0.2) { i.touchDown = Math.random() < 0.2; i.press(['light', 'light', 'light', 'heavy', 'kick', 'jump'][(Math.random() * 6) | 0]); }
      if (g.meter >= 100) i.press('ult');
    }
    i.update(1 / 60); g.update(1 / 60);
    if (g.wave !== wave || g.mode !== mode) { wave = g.wave; mode = g.mode; log.push(`${t.toFixed(1)}s wave${wave + 1} ${mode} hp${Math.round(p.hp)} score${g.score}`); }
    for (const f of [p, ...g.foes.map((b: any) => b.me)]) { if (!Number.isFinite(f.x + f.y + f.rig.j.head.x + f.rig.j.head.y)) nan = true; maxX = Math.max(maxX, Math.abs(f.rig.j.hip.x)); }
    if (g.modeT >= 100 && (mode === 'win' || mode === 'dead')) break;
  }
  i.touchX = 0; i.touchBlock = false;
  return { log, nan, maxX, parries: g.parries, combo: g.maxCombo, taken: Math.round(g.taken), kills: g.kills, time: Math.round(g.time), score: g.score };
}
