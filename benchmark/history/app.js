import { createMotionHistory } from './motion-history.mjs';

const canvas = document.querySelector('#canvas');
const content = document.querySelector('#content');
const stage = document.querySelector('#stage');
const status = document.querySelector('#status');
const scrollbar = document.querySelector('#scrollbar');
const spacer = document.querySelector('#scrollbar-spacer');

function fallback(message) {
  stage.classList.remove('enhanced');
  stage.classList.add('fallback');
  stage.append(content);
  status.textContent = message;
  status.hidden = false;
}

async function start() {
  if (!navigator.gpu || !canvas.requestPaint || !canvas.updateElementGeometry) {
    fallback('HTML-in-Canvas / WebGPU 非対応：通常表示');
    return;
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('WebGPU adapter unavailable');
  const device = await adapter.requestDevice();
  if (!device.queue.drawElementImageToTexture) {
    fallback('HTML-in-Canvas の WebGPU API 非対応：通常表示');
    return;
  }
  const context = canvas.getContext('webgpu');
  if (!context) throw new Error('WebGPU context unavailable');
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'premultiplied' });

  const response = await fetch(new URL("./blur.wgsl", import.meta.url));
  if (!response.ok) throw new Error("Could not load blur.wgsl");
  const shader = device.createShaderModule({ code: await response.text() });
  const makePipeline = (entryPoint, targetFormat) => device.createRenderPipeline({ layout: 'auto', vertex: { module: shader, entryPoint: 'vertex' }, fragment: { module: shader, entryPoint, targets: [{ format: targetFormat }] }, primitive: { topology: 'triangle-list' } });
  const pipeline = makePipeline('motion', format);
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
  const uniform = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  let texture, group, width = 0, height = 0;
  // A short virtual exposure keeps recent movement visible without an artificial tail.
  const exposureMs = 40;
  const history = createMotionHistory(exposureMs);
  history.reset(performance.now(), content.scrollTop);
  let distance = 0, frame = 0, lastMovement = 0;
  let resizeUntil = 0;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function resetForResize() {
    resizeUntil = performance.now() + 150;
    distance = 0;
    history.reset(performance.now(), content.scrollTop);
    canvas.requestPaint();
  }
  window.addEventListener('resize', resetForResize, { passive: true });
  function animate() {
    const now = performance.now();
    if (now < resizeUntil || reducedMotion.matches) {
      history.reset(now, content.scrollTop);
      distance = 0;
    } else {
      distance = history.record(now, content.scrollTop);
    }
    canvas.requestPaint();
    // Continue through the whole exposure even after a direction reversal.
    frame = now - lastMovement < exposureMs ? requestAnimationFrame(animate) : 0;
  }

  // The external scroll area mirrors the content, but is never copied to the GPU.
  stage.classList.add('enhanced');
  function updateScrollbar() {
    spacer.style.height = `${scrollbar.clientHeight + content.scrollHeight - content.clientHeight}px`;
    scrollbar.scrollTop = content.scrollTop;
  }
  const contentObserver = new ResizeObserver(updateScrollbar);
  contentObserver.observe(content);
  for (const child of content.children) contentObserver.observe(child);
  content.addEventListener('load', updateScrollbar, true);
  document.fonts.ready.then(updateScrollbar);
  scrollbar.addEventListener('scroll', () => {
    if (Math.abs(content.scrollTop - scrollbar.scrollTop) > 0.5) content.scrollTop = scrollbar.scrollTop;
  }, { passive: true });
  content.addEventListener('scroll', () => {
    if (Math.abs(scrollbar.scrollTop - content.scrollTop) > 0.5) scrollbar.scrollTop = content.scrollTop;
    const now = performance.now();
    if (now < resizeUntil || reducedMotion.matches) {
      history.reset(now, content.scrollTop);
      distance = 0;
    } else {
      distance = history.record(now, content.scrollTop);
      lastMovement = now;
      if (!frame) frame = requestAnimationFrame(animate);
    }
    canvas.requestPaint();
  }, { passive: true });
  updateScrollbar();

  canvas.addEventListener('paint', () => {
    try {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scale = Math.min(devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * scale));
      const h = Math.max(1, Math.round(rect.height * scale));
      if (w !== width || h !== height) {
        width = w; height = h;
        canvas.width = width; canvas.height = height;
        texture?.destroy();

        texture = device.createTexture({ size: [width, height], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
        const makeGroup = (pipeline, source) => device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: source.createView() }, { binding: 1, resource: sampler }, { binding: 2, resource: { buffer: uniform } }] });
        group = makeGroup(pipeline, texture);
      }
      device.queue.writeBuffer(uniform, 0, new Float32Array([scale, reducedMotion.matches ? 0 : distance]));
      device.queue.drawElementImageToTexture({ source: content }, { texture, size: { width, height }, premultipliedAlpha: true });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
      pass.setPipeline(pipeline); pass.setBindGroup(0, group); pass.draw(3); pass.end();
      device.queue.submit([encoder.finish()]);
      canvas.updateElementGeometry(content, { canvasTransform: new DOMMatrix() });
    } catch (error) {
      console.error(error);
      fallback('描画に失敗しました：通常表示');
    }
  });
  let canvasWidth = 0, canvasHeight = 0;
  new ResizeObserver(entries => {
    const { width: w, height: h } = entries[0].contentRect;
    if (canvasWidth && (w !== canvasWidth || h !== canvasHeight)) resetForResize();
    canvasWidth = w; canvasHeight = h;
    canvas.requestPaint();
  }).observe(canvas);
  canvas.requestPaint();
}

start().catch(error => { console.error(error); fallback('初期化に失敗しました：通常表示'); });
