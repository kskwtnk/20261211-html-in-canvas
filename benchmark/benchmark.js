const output = document.querySelector('#result');
const frame = document.querySelector('#demo');
const template = await (await fetch('../index.html')).text();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run(mode) {
  const script = mode === 'old' ? '/benchmark/old-app.js' : '/benchmark/history/app.js';
  const html = template.replace('<head>', '<head><base href="/">')
    .replace('src="app.js"', `src="${script}"`);
  frame.srcdoc = html;
  await new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
  const doc = frame.contentDocument;
  const stage = doc.querySelector('#stage');
  for (let i = 0; i < 100 && !stage.classList.contains('enhanced'); i++) {
    if (stage.classList.contains('fallback')) throw new Error(doc.querySelector('#status').textContent);
    await wait(50);
  }
  if (!stage.classList.contains('enhanced')) throw new Error('初期化がタイムアウトしました');
  await doc.fonts.ready;
  await wait(500);
  const content = doc.querySelector('#content');
  const canvas = doc.querySelector('#canvas');
  const maxScroll = content.scrollHeight - content.clientHeight;
  if (maxScroll < 500) throw new Error('スクロール領域が短すぎます');
  let phase = 'idle', idlePaints = 0, movingPaints = 0, settlingPaints = 0;
  canvas.addEventListener('paint', () => {
    if (phase === 'idle') idlePaints++;
    if (phase === 'move') movingPaints++;
    if (phase === 'settle') settlingPaints++;
  });
  content.scrollTop = maxScroll / 2;
  await wait(1000);
  idlePaints = 0;
  await wait(1000);
  phase = 'move';
  const intervals = [];
  let previous = 0, start = 0, lastPosition = content.scrollTop, distance = 0;
  await new Promise(resolve => {
    function tick(now) {
      if (!start) start = now;
      const elapsed = now - start;
      if (previous) intervals.push(now - previous);
      previous = now;
      // Two complete 4-second traversals at the same time-based positions.
      const t = Math.min(elapsed / 4000, 1);
      const position = maxScroll * (1 + Math.sin(t * Math.PI * 4)) / 2;
      content.scrollTop = position;
      distance += Math.abs(content.scrollTop - lastPosition);
      lastPosition = content.scrollTop;
      if (elapsed < 4000) requestAnimationFrame(tick);
      else resolve();
    }
    requestAnimationFrame(tick);
  });
  phase = 'settle';
  await wait(1000);
  phase = 'done';
  intervals.sort((a, b) => a - b);
  const result = {
    mode, maxScroll: Math.round(maxScroll), distance: Math.round(distance),
    frames: intervals.length, averageMs: intervals.reduce((a, b) => a + b, 0) / intervals.length,
    p95Ms: intervals[Math.floor((intervals.length - 1) * .95)],
    slowFrames: intervals.filter(ms => ms > 25).length,
    idlePaints, movingPaints, settlingPaints,
    canvas: `${canvas.width}×${canvas.height}`,
  };
  return result;
}

try {
  const results = [];
  for (const mode of ['old', 'history', 'history', 'old', 'old', 'history']) {
    output.textContent = `計測中 ${results.length + 1}/6: ${mode}\n${results.map(r => JSON.stringify(r)).join('\n')}`;
    results.push(await run(mode));
  }
  output.textContent = `完了\n${results.map(r => JSON.stringify(r)).join('\n')}`;
} catch (error) {
  output.textContent = `計測できませんでした: ${error.message}`;
}
