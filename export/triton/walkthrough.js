import { createCameraArray } from './cameras.js';
import { createViewTransitions } from './view-transitions.js';
import { createDiagnostics } from './diagnostics.js';
import { mountFeedCapture } from './camera-capture.js';

const $ = (selector) => document.querySelector(selector);
const stage = $('.stage'),
  instrument = $('.instrument'),
  glass = $('.glass');
const home = $('.original .home-design'),
  video = $('.reef'),
  zoom = $('#zoom');
const viewTransitions = createViewTransitions(glass);
const panels = [...document.querySelectorAll('.panel')];
const homeCapture = $('.home-capture');
const homeCaptureStatus = $('.home-capture-status');
const homeCameras = Array.from(homeCapture.children, (controls) => {
  const label = controls.dataset.captureFeed;
  return mountFeedCapture({
    image: home.querySelector(`img[data-home-feed="${label}"]`),
    label,
    controls,
    status: homeCaptureStatus,
  });
});
const showDiagnostics = createDiagnostics($('.diagnostic'));
const names = ['Cockpit', 'Map', 'Cameras', 'Diagnostics', 'Robot arm'];
const icons = [
  '<path d="m3 11 9-8 9 8v10h-6v-7H9v7H3z"/>',
  '<path d="m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15"/>',
  '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  '<path d="M2 13h5l3-8 4 14 3-7h5"/>',
  '<path d="M3 21h10M7 20l-1-8 7-5 5 3m-1-4 4 3-3 5"/><circle cx="6" cy="12" r="2"/><circle cx="13" cy="7" r="2"/>',
];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (v) => v * v * (3 - 2 * v);
const cockpitLanding = 0.9;
const dive = $('#dive');
const articleSequence = window.frameElement?.closest('.triton-sequence');
const scrollWindow = articleSequence ? window.parent : window;
dive.classList.toggle('in-case-study', Boolean(articleSequence));
const approachButton = $('#approach');
let landed = false;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduce.matches,
  beat = -1;
let entry = 0,
  frame = 0,
  dirty = true,
  dimensions,
  modelPromise,
  models;
let yaw = -0.47,
  tilt = 0.13,
  zoomTouched = false;
let lastMediaTime = 0,
  voyage = 0;
const seafloor = $('.seafloor');
const vesselMarker = $('.locator');
const arm = { opening: 0.44, roll: 0, pitch: 0, lift: 0, slew: 0, elbow: 0 };
const manuals = new Map();
let gesture = null;
const dock = $('.dock');
names.forEach((name, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.ariaLabel = name;
  button.title = name;
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[index] + '</svg>';
  button.addEventListener('click', () => {
    if (!landed) {
      if (articleSequence) approach('instant');
      landCockpit();
    }
    if (index !== beat) enter(index, performance.now());
    schedule();
  });
  dock.append(button);
});

function landCockpit() {
  landed = true;
  dive.classList.add('landed');
  if (document.activeElement === approachButton) dock.children[0].focus({ preventScroll: true });
  approachButton.hidden = true;
  dirty = true;
}

function approach(behavior) {
  const start = articleSequence ? scrollWindow.scrollY + articleSequence.getBoundingClientRect().top : 0;
  scrollWindow.scrollTo({ top: Math.ceil(start + cockpitLanding * dimensions.h), behavior });
}
approachButton.addEventListener('click', () => approach(paused ? 'instant' : 'smooth'));
function motion(value) {
  paused = value;
  stage.classList.toggle('paused', paused);
  if (paused) {
    gesture = null;
    viewTransitions.finish();
  }
  if (!paused && !document.hidden) {
    if (!video.getAttribute('src')) video.src = '../assets/triton/reef.mp4';
    video.play().catch(() => {});
  } else video.pause();
  syncBowFeed();
  dirty = true;
  schedule();
}
reduce.addEventListener('change', () => motion(reduce.matches));
document.addEventListener('visibilitychange', () => motion(paused));
function measure() {
  const w = stage.clientWidth,
    h = stage.clientHeight;
  const portrait = w <= 680 && h > w;
  const endW = Math.min(w, h * home.offsetWidth / home.offsetHeight);
  const firstW = Math.min(w * (portrait ? 0.63 : 0.32), h * 0.98, endW * 0.67);
  dimensions = {
    h,
    firstW,
    endW,
    portrait,
  };
  dirty = true;
  schedule();
}
new ResizeObserver(measure).observe(stage);
function layout() {
  const { h, firstW, endW, portrait } = dimensions;
  const distance = articleSequence ? -articleSequence.getBoundingClientRect().top : scrollY;
  if (!landed && distance >= (paused ? 0.55 : cockpitLanding) * h - 1) landCockpit();
  const progress = landed ? cockpitLanding : clamp(distance / h, 0, cockpitLanding);
  const t = landed ? 1 : paused ? 0 : smooth(clamp((progress - 0.12) / (cockpitLanding - 0.12)));
  const width = mix(firstW, endW, t);
  instrument.style.width = width + 'px';
  instrument.style.top = mix(h * (portrait ? 0.795 : 0.8), h * 0.5, t) + 'px';
  glass.style.inset = (1 - t) * 0.8 + '%';
  glass.style.setProperty('--home-scale', parseFloat(getComputedStyle(glass).width) / home.offsetWidth);
  $('.intro').style.opacity = 1 - clamp(progress / 0.5);
  $('.intro').style.visibility = progress >= 0.55 ? 'hidden' : 'visible';
  $('.water-shade').style.backgroundColor = 'rgba(1,12,16,' + t * 0.24 + ')';
  // Project the same camera travel onto a reef four times farther away than the console.
  const travel = 1 - firstW / width;
  video.style.transform = 'scale(' + 1 / (1 - travel * 0.25) + ')';
  dirty = false;
}
function cue(element, seconds, from = 0.5, to = from, xFrom = 0.5, xTo = xFrom) {
  if (paused || !element) return;
  gesture = { element, start: performance.now(), seconds, from, to, xFrom, xTo };
}
function drawTouch(time) {
  const dot = $('.touch');
  if (!gesture || paused) {
    dot.style.opacity = 0;
    return;
  }
  const p = clamp((time - gesture.start) / (gesture.seconds * 1000));
  if (p >= 1) {
    gesture = null;
    dot.style.opacity = 0;
    return;
  }
  const r = gesture.element.getBoundingClientRect(),
    screen = glass.getBoundingClientRect();
  // Convert viewport coordinates back into the touchscreen's local space.
  const x = r.left - screen.left + r.width * mix(gesture.xFrom, gesture.xTo, smooth(p));
  const y = r.top - screen.top + r.height * mix(gesture.from, gesture.to, smooth(p));
  dot.style.left = x * glass.offsetWidth / screen.width - glass.clientLeft + 'px';
  dot.style.top = y * glass.offsetHeight / screen.height - glass.clientTop + 'px';
  dot.style.opacity = String(Math.min(1, p * 10, (1 - p) * 8));
}
const cameraArray = createCameraArray($('.feeds'), $('.cameras .capture-status'));
const bowFeed = $('.arm-water');
const bowPoster = new Image();
bowPoster.src = bowFeed.poster;
const bowCapture = mountFeedCapture({
  image: bowPoster,
  video: bowFeed,
  overlay: $('#arm'),
  positionY: 0.68,
  label: 'Bow',
  controls: $('.bow-capture'),
  status: $('.bow-capture-status'),
});
// Keep the two camera angles on the same dive clock across mode changes and pauses.
function alignBowFeed() {
  if (beat !== 4 || bowFeed.seeking || !Number.isFinite(bowFeed.duration)) return;
  const t = video.currentTime % bowFeed.duration;
  const drift = Math.abs(t - bowFeed.currentTime);
  if (Math.min(drift, bowFeed.duration - drift) > 0.12) bowFeed.currentTime = t;
}
bowFeed.addEventListener('loadedmetadata', alignBowFeed);
video.addEventListener('timeupdate', alignBowFeed);
function syncBowFeed() {
  if (beat === 4 && video.hasAttribute('src') && !bowFeed.hasAttribute('src')) {
    bowFeed.src = '../assets/triton/bow.mp4';
  }
  alignBowFeed();
  if (beat === 4 && !paused && !document.hidden) {
    bowFeed.play().catch(() => {});
  } else {
    bowFeed.pause();
  }
}
function enter(next, time) {
  if (beat === 0 && next !== 0) homeCameras.forEach((capture) => capture.stop());
  homeCapture.inert = next !== 0;
  homeCaptureStatus.hidden = next !== 0;
  if (next === 0) homeCaptureStatus.textContent = '';
  gesture = null;
  if (beat === 2) cameraArray.leave();
  if (next === 4) readArm();
  if (beat === 3 || next === 3) showDiagnostics(next === 3);
  if (beat === 4) {
    bowCapture.stop();
    manuals.clear();
    moveKnob($('#grip'), 0, 0);
    moveKnob($('#reach'), 0, 0);
  }
  viewTransitions.select(beat, next, landed && !paused);
  beat = next;
  syncBowFeed();
  entry = time;
  stage.dataset.beat = String(beat);
  panels.forEach((panel, i) => (panel.inert = i + 1 !== beat));
  [...dock.children].forEach((button, i) => {
    if (i === beat) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  zoomTouched = false;
  demoPhase = -1;
  if (beat === 0 || beat === 1) {
    if (beat === 0 && Number(zoom.value) !== 1) seafloor.classList.add('is-recentering');
    setZoom(1);
  }
  if (beat >= 3 && !modelPromise) {
    modelPromise = import('./models.js').then((module) => {
      models = module.createModels();
      schedule();
    });
  }
}
function setZoom(value) {
  if (Number(value) !== 1) seafloor.classList.remove('is-recentering');
  zoom.value = value;
  const level = Number(zoom.value);
  $('.zoom output').textContent = level.toFixed(1) + '×';
  seafloor.style.setProperty('--map-zoom', level);
}
zoom.addEventListener('input', () => {
  zoomTouched = true;
  gesture = null;
  setZoom(zoom.value);
});
zoom.addEventListener('pointerdown', () => {
  zoomTouched = true;
  gesture = null;
});
zoom.addEventListener('keydown', (event) => {
  const level = Number(zoom.value),
    step = Number(zoom.step);
  const values = {
    Home: 1,
    End: 3,
    ArrowUp: level + step,
    ArrowRight: level + step,
    ArrowDown: level - step,
    ArrowLeft: level - step,
  };
  if (!(event.key in values)) return;
  event.preventDefault();
  zoomTouched = true;
  gesture = null;
  setZoom(clamp(values[event.key], 1, 3));
});
function navigation() {
  const now = video.currentTime;
  if (!paused && video.readyState >= 2) {
    // Accumulate actual video travel, including a loop wrap, never wall-clock drift.
    const dt =
      now >= lastMediaTime
        ? now - lastMediaTime
        : Math.max(0, (video.duration || lastMediaTime) - lastMediaTime + now);
    voyage += dt;
  }
  lastMediaTime = now;
  if (beat > 1) return;
  const course = 1 - Math.exp(-voyage / 165);
  // Vessel and destination positions use the original 2792 × 1596 terrain plane.
  const shipX = mix(1181.5, 1334.13, course);
  const shipY = mix(790.5, 558.61, course);
  vesselMarker.setAttribute('transform', `translate(${shipX} ${shipY})`);
  seafloor.style.setProperty('--ship-x', (100 * shipX) / 2792 + '%');
  seafloor.style.setProperty('--ship-y', (100 * shipY) / 1596 + '%');
  $('#lat').textContent = (24.6128 + 0.0008 * course).toFixed(4) + '° N';
  $('#lon').textContent = (76.8152 - 0.0005 * course).toFixed(4) + '° W';
  $('#elapsed').textContent = new Date((1122 + voyage) * 1000).toISOString().slice(11, 19);
}
video.addEventListener('timeupdate', navigation);
function pointerDrag(el, start, move, end) {
  let active = null;
  el.addEventListener('pointerdown', (e) => {
    if (active !== null || e.button !== 0) return;
    active = e.pointerId;
    el.setPointerCapture(active);
    start(e);
  });
  el.addEventListener('pointermove', (e) => {
    if (active === e.pointerId) move(e);
  });
  const finish = (e) => {
    if (active === e.pointerId) {
      active = null;
      end?.();
    }
  };
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    el.addEventListener(event, finish);
}
let previous;
function rotate(dx, dy) {
  gesture = null;
  yaw += dx * 0.012;
  tilt = clamp(tilt + dy * 0.01, -1.1, 1.1);
  schedule();
}
const model = $('.model-window');
pointerDrag(
  model,
  (e) => {
    gesture = null;
    previous = [e.clientX, e.clientY];
  },
  (e) => {
    rotate(e.clientX - previous[0], e.clientY - previous[1]);
    previous = [e.clientX, e.clientY];
  },
);
const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
model.addEventListener('keydown', (e) => {
  if (arrows[e.key]) {
    e.preventDefault();
    rotate(...arrows[e.key].map((v) => v * 13));
  }
});
function moveKnob(el, x, y) {
  el.querySelector('.knob').style.transform = 'translate(' + x * 47 + '%,' + y * 47 + '%)';
}
function drive(id, x, y, dt) {
  if (id === 'grip') {
    arm.roll = clamp(arm.roll + x * dt * 105, -120, 120);
    arm.pitch = clamp(arm.pitch - y * dt * 72, -55, 55);
  } else {
    arm.slew = clamp(arm.slew + x * dt * (32 + 24 * Math.abs(x)), -125, 32);
    arm.lift = clamp(arm.lift - y * dt, -1, 1);
  }
}
for (const id of ['grip', 'reach']) {
  const el = document.getElementById(id);
  function position(e) {
    const r = el.getBoundingClientRect(),
      x = (e.clientX - r.left - r.width / 2) / (r.width * 0.4),
      y = (e.clientY - r.top - r.height / 2) / (r.height * 0.4);
    const length = Math.max(1, Math.hypot(x, y));
    manuals.set(id, [x / length, y / length]);
    moveKnob(el, x / length, y / length);
    schedule();
  }
  pointerDrag(el, position, position, () => {
    manuals.delete(id);
    moveKnob(el, 0, 0);
  });
  el.addEventListener('keydown', (e) => {
    if (!arrows[e.key]) return;
    e.preventDefault();
    const [x, y] = arrows[e.key];
    drive(id, x, y, 0.09);
    moveKnob(el, x, y);
    schedule();
  });
  el.addEventListener('keyup', () => moveKnob(el, 0, 0));
  el.addEventListener('blur', () => moveKnob(el, 0, 0));
}
for (const [id, update] of [
  ['claw-opening', (value) => { arm.opening = value / 100; }],
  ['elbow-angle', (value) => { arm.elbow = value; }],
]) {
  const slider = document.getElementById(id);
  slider.oninput = () => {
    update(Number(slider.value));
    readArm();
    schedule();
  };
}
function readArm() {
  $('#claw-reading').textContent = 'Roll ' + Math.round(arm.roll) + '° · Pitch ' + Math.round(arm.pitch) + '°';
  $('#arm-reading').textContent = 'Slew ' + Math.round(arm.slew) + '° · Lift ' + Math.round(arm.lift * 28) + '°';
  $('#claw-opening').value = Math.round(arm.opening * 100);
  $('#opening-value').textContent = $('#claw-opening').value + '%';
  $('#elbow-angle').value = Math.round(arm.elbow);
  $('#elbow-value').textContent = $('#elbow-angle').value + '°';
}
let demoPhase = -1,
  previousFrame = 0;
function render(time) {
  frame = 0;
  if (!dimensions || document.hidden) return;
  if (dirty) layout();
  const seconds = (time - entry) / 1000,
    dt = clamp((time - previousFrame) / 1000, 0, 0.08);
  previousFrame = time;
  if (beat <= 1 && !paused && video.currentTime !== lastMediaTime) navigation();
  const demo = paused ? 0 : smooth(clamp((seconds - 1) / 2.4));
  if (beat === 1 && seconds >= 1 && !zoomTouched && !paused) {
    if (seconds > 1 && demoPhase < 0) {
      cue(zoom, 2.4, 0.9, 0.43);
      demoPhase = 0;
    }
    setZoom(1 + demo * 0.95);
  }
  if (beat === 3) models?.vessel(yaw, tilt);
  if (beat === 4) {
    for (const [id, [x, y]] of manuals) drive(id, x, y, dt);
    readArm();
    models?.arm(arm);
  }
  drawTouch(time);
  const animating = !paused && (beat <= 1 || gesture);
  if (animating || dirty || manuals.size) schedule();
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(render);
}
scrollWindow.addEventListener(
  'scroll',
  () => {
    dirty = true;
    schedule();
  },
  { passive: true },
);
enter(0, performance.now());
measure();
motion(paused);
