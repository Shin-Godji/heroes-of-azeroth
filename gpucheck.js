// gpucheck.js — stop before the download when this browser cannot run the game.
//
// The engine renders with WebGPU and nothing else. Without this gate a browser that lacks it
// downloads the whole engine and the title-screen data (~75 MB) and only then fails. So the page
// asks for a WebGPU adapter first, and when there is none it shows a plain explanation instead
// of starting the loader, with a "Try anyway" button for the rare false negative.
//
// Page contract: `await ensureWebGPU();` before `boot(init)`. It resolves when WebGPU is usable
// (or the player chose "Try anyway"), and stays pending while the explanation is on screen.
// `?gpucheck=0` skips the check entirely.

const ADAPTER_TIMEOUT_MS = 4000;

/// 'ok' | 'no-api' (no navigator.gpu at all) | 'no-adapter' (API present, GPU blocked/disabled).
/// A hung or throwing requestAdapter() counts as 'ok': only a definite "no" stops the boot.
export async function probeWebGPU() {
  if (!navigator.gpu) return 'no-api';
  try {
    const adapter = await Promise.race([
      navigator.gpu.requestAdapter(),
      new Promise((resolve) => setTimeout(() => resolve(undefined), ADAPTER_TIMEOUT_MS)),
    ]);
    if (adapter === null) return 'no-adapter';
    return 'ok';
  } catch (_) {
    return 'ok';
  }
}

export async function ensureWebGPU() {
  if (new URLSearchParams(location.search).get('gpucheck') === '0') return;
  const status = await probeWebGPU();
  if (status === 'ok') return;
  console.warn(`gpucheck: WebGPU unavailable (${status}); download held back`);
  return new Promise((resolve) => showUnsupported(status, resolve));
}

function describe(status) {
  const ua = navigator.userAgent;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || navigator.userAgentData?.mobile;
  if (!window.isSecureContext) {
    return 'This page was opened over plain HTTP, and browsers only allow WebGPU on secure (https) pages.';
  }
  if (status === 'no-adapter') {
    return 'Your browser supports WebGPU, but could not get access to your graphics card. ' +
      'Make sure hardware acceleration is turned on in your browser settings and that your graphics drivers are up to date.';
  }
  if (mobile) return 'Phones and tablets are not supported yet.';
  if (/Firefox\//.test(ua)) return 'Firefox does not have WebGPU turned on for your system yet.';
  if (/Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua)) {
    return 'This version of Safari does not have WebGPU turned on.';
  }
  return 'Your browser does not support WebGPU, which the game needs to draw its 3D world.';
}

function showUnsupported(status, resolve) {
  const root = document.createElement('div');
  root.id = 'hoa-gpucheck';
  root.setAttribute('role', 'alert');
  root.innerHTML = `
    <style>
      #hoa-gpucheck { position: fixed; inset: 0; z-index: 30; display: grid; place-items: center; overflow: auto;
        color: #d8c9a3; font: 15px/1.5 Georgia, serif; padding: 24px; box-sizing: border-box;
        background:
          radial-gradient(ellipse at 50% 38%, rgba(120, 70, 20, .28), transparent 60%),
          radial-gradient(ellipse at 50% 120%, rgba(160, 30, 10, .35), transparent 55%),
          #070504; }
      #hoa-gpucheck .box { width: min(560px, 100%); text-align: center; }
      #hoa-gpucheck h1 { margin: 0 0 .4rem; font: 44px/1.1 Georgia, serif; font-weight: normal;
        background: linear-gradient(#fff3b0 0%, #ffd25a 38%, #d98a14 62%, #7a3d06 100%);
        -webkit-background-clip: text; background-clip: text; color: transparent; }
      #hoa-gpucheck h2 { margin: 0 0 1.4rem; font-size: 19px; font-weight: normal; color: #ff9a6a; }
      #hoa-gpucheck p { margin: 0 0 1rem; }
      #hoa-gpucheck .why { color: #c8b68a; }
      #hoa-gpucheck .browsers { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; margin: 1.6rem 0 1.2rem; }
      #hoa-gpucheck a.btn, #hoa-gpucheck button { display: inline-block; padding: 10px 18px; border-radius: 6px;
        font: 15px Georgia, serif; text-decoration: none; cursor: pointer; }
      #hoa-gpucheck a.btn { color: #1a0b00; background: linear-gradient(#ffd25a, #d98a14); border: 1px solid #7a3d06; }
      #hoa-gpucheck a.btn:hover { filter: brightness(1.1); }
      #hoa-gpucheck .small { font-size: 13px; color: #8a7a5c; }
      #hoa-gpucheck button { color: #a8956b; background: transparent; border: 1px solid #4a3a1c; margin-top: .6rem; }
      #hoa-gpucheck button:hover { color: #d8c9a3; border-color: #6b5426; }
    </style>
    <div class="box">
      <h1>Heroes of Azeroth</h1>
      <h2>This browser can't run the game</h2>
      <p class="why"></p>
      <p>Please open this page in <b>Google Chrome</b> or <b>Microsoft Edge</b> on a desktop or laptop computer.</p>
      <div class="browsers">
        <a class="btn" href="https://www.google.com/chrome/" target="_blank" rel="noopener">Get Chrome</a>
        <a class="btn" href="https://www.microsoft.com/edge" target="_blank" rel="noopener">Get Edge</a>
      </div>
      <p class="small">Nothing has been downloaded yet. The game is about 75 MB on first visit.</p>
      <button type="button">Try anyway</button>
    </div>`;
  root.querySelector('.why').textContent = describe(status);
  root.querySelector('button').addEventListener('click', () => {
    root.remove();
    resolve();
  });
  document.body.appendChild(root);
}
