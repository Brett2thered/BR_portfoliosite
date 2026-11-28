const formats = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp8', 'video/mp4', 'video/webm'];
let activeRecording;
const statusTimers = new WeakMap();

function announce(status, message) {
  clearTimeout(statusTimers.get(status));
  status.textContent = message;
  statusTimers.set(status, setTimeout(() => { status.textContent = ''; }, 4200));
}

function icon(action) {
  if (action === 'stop') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="7" y="7" width="10" height="10" rx="1.6" fill="currentColor"/></svg>';
  }
  const name = action === 'photo' ? '9f049.svg' : 'bb3c9.svg';
  return '<img class="capture-icon" src="../assets/triton/' + name + '" alt="">';
}

function download(blob, label, extension) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  const date = new Date().toISOString().replace(/[:.]/g, '-');
  link.download = 'triton-' + label.toLowerCase().replaceAll(' ', '-') + '-' + date + '.' + extension;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function createFrameSurface({ image, video, overlay, positionY }, limit) {
  const source = () => video?.readyState >= 2 ? video : image;
  if (source() === image) await image.decode();
  const initial = source();
  const nativeWidth = initial.videoWidth || initial.naturalWidth;
  const nativeHeight = initial.videoHeight || initial.naturalHeight;
  // Array captures use the complete source. The bow pass-through is cropped to
  // the viewport, with the rendered manipulator registered over that same crop.
  const aspect = video ? video.clientWidth / video.clientHeight : nativeWidth / nativeHeight;
  const width = Math.min(nativeWidth, nativeHeight * aspect);
  const height = width / aspect;
  const scale = Math.min(1, limit / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, 2 * Math.round(width * scale / 2));
  canvas.height = Math.max(2, 2 * Math.round(height * scale / 2));
  const context = canvas.getContext('2d', { alpha: false });
  function draw() {
    const frame = source();
    const w = frame.videoWidth || frame.naturalWidth, h = frame.videoHeight || frame.naturalHeight;
    if (!w || !h) return;
    const cropWidth = Math.min(w, h * aspect), cropHeight = cropWidth / aspect;
    context.drawImage(frame, (w - cropWidth) / 2, (h - cropHeight) * positionY,
      cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    if (video && overlay?.width && overlay.height) {
      const bounds = video.getBoundingClientRect(), arm = overlay.getBoundingClientRect();
      const sx = canvas.width / bounds.width, sy = canvas.height / bounds.height;
      context.drawImage(overlay, (arm.left - bounds.left) * sx, (arm.top - bounds.top) * sy,
        arm.width * sx, arm.height * sy);
    }
  }
  return { canvas, draw };
}

export function mountFeedCapture({ image, label, controls, status, video, overlay, positionY = 0.5 }) {
  const feed = { image, video, overlay, positionY };
  controls.classList.add('capture-controls');
  const buttons = {};
  for (const action of ['video', 'photo']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.capture = action;
    button.innerHTML = icon(action);
    button.title = action === 'photo' ? 'Take photo of ' + label + ' feed' : 'Record video of ' + label + ' feed';
    button.setAttribute('aria-label', button.title);
    controls.append(button);
    buttons[action] = button;
  }
  const videoButton = buttons.video;
  const recordLabel = videoButton.title;
  const mimeType = window.MediaRecorder && formats.find((type) => MediaRecorder.isTypeSupported(type));
  videoButton.setAttribute('aria-pressed', 'false');
  if (!mimeType || !HTMLCanvasElement.prototype.captureStream) {
    videoButton.disabled = true;
    videoButton.title = 'Video recording is unavailable in this browser';
  }
  let session;

  buttons.photo.addEventListener('click', async () => {
    try {
      const { canvas, draw } = await createFrameSurface(feed, Infinity);
      draw();
      const photo = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.94));
      if (!photo) throw new Error('No captured frame');
      download(photo, label, 'jpg');
      announce(status, label + ' photo saved');
    } catch {
      announce(status, 'Couldn’t save ' + label + ' photo');
    }
  });

  function setRecording(recording) {
    videoButton.innerHTML = icon(recording ? 'stop' : 'video');
    videoButton.title = recording ? 'Stop recording ' + label + ' feed' : recordLabel;
    videoButton.setAttribute('aria-label', videoButton.title);
    videoButton.setAttribute('aria-pressed', String(recording));
  }

  // Keep supplying frames for the entire recording, including stationary feeds.
  async function start() {
    activeRecording?.stop();
    const current = { stop };
    session = current;
    activeRecording = current;
    setRecording(true);
    try {
      const { canvas, draw } = await createFrameSurface(feed, 1280);
      if (session !== current) return;
      current.stream = canvas.captureStream(12);
      const recorder = new MediaRecorder(current.stream, { mimeType, videoBitsPerSecond: 3000000 });
      current.recorder = recorder;
      const chunks = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        current.failed = true;
        announce(status, 'Couldn’t record ' + label + ' video');
        stop(current);
      };
      recorder.onstop = () => {
        release(current);
        if (current.failed) return;
        if (!chunks.length) {
          announce(status, 'Couldn’t save ' + label + ' video');
          return;
        }
        const format = recorder.mimeType || mimeType;
        download(new Blob(chunks, { type: format }), label, format.includes('mp4') ? 'mp4' : 'webm');
        announce(status, label + ' video saved');
      };
      recorder.start();
      draw();
      current.redraw = setInterval(draw, 1000 / 12);
      announce(status, 'Recording ' + label);
    } catch {
      release(current);
      announce(status, 'Couldn’t record ' + label + ' video');
    }
  }

  function release(current) {
    clearInterval(current.redraw);
    current.stream?.getTracks().forEach(track => track.stop());
    if (session === current) {
      session = undefined;
      setRecording(false);
    }
    if (activeRecording === current) activeRecording = undefined;
  }

  function stop(current = session) {
    if (!current || current.stopping) return;
    current.stopping = true;
    if (current.recorder?.state === 'recording') current.recorder.stop();
    else release(current);
  }

  videoButton.addEventListener('click', () => session ? stop() : start());
  return { stop };
}
