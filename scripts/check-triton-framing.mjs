import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

const url = new URL('/triton/', process.argv[2] || 'http://127.0.0.1:4173').href;
const viewports = [
  { width: 1440, height: 900 },
  { width: 320, height: 568 },
  { width: 844, height: 390 },
];

async function selectView(page, beat, key) {
  const button = page.locator('.dock button').nth(beat);
  if (key) await button.press(key);
  else await button.click();
  await page.waitForFunction(
    (expected) => document.querySelector('.stage').dataset.beat === String(expected),
    beat,
  );
  assert.equal(await button.getAttribute('aria-current'), 'step');
}

async function scrollToStageHeight(page, multiple) {
  await page.evaluate(async (multiple) => {
    scrollTo(0, document.querySelector('.stage').clientHeight * multiple);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  }, multiple);
}

async function checkScrollLock(page, beat) {
  const screen = page.locator('.instrument');
  await screen.evaluate(async (el) => {
    await new Promise(requestAnimationFrame);
    await Promise.all(el.getAnimations().map((animation) => animation.finished));
  });
  const parked = await screen.boundingBox();
  for (const destination of [0, 6]) {
    await page.mouse.wheel(0, destination === 0 ? -1400 : 1400);
    await scrollToStageHeight(page, destination);
    assert.equal(await page.locator('.stage').getAttribute('data-beat'), String(beat));
    const current = await screen.boundingBox();
    for (const dimension of ['x', 'y', 'width', 'height']) {
      assert.ok(Math.abs(current[dimension] - parked[dimension]) < 0.6,
        `Scrolling moved the parked console's ${dimension} in mode ${beat}`);
    }
  }
}

async function checkParkedViewChanges(page, motion, settleEach) {
  await page.emulateMedia({ reducedMotion: motion });
  await selectView(page, 0);
  await page.waitForFunction((reduced) => document.querySelector('.stage').classList.contains('paused') === reduced,
    motion === 'reduce');

  await page.evaluate(async ({ motion, settleEach }) => {
    const stage = document.querySelector('.stage');
    const frame = document.querySelector('.instrument');
    const dock = document.querySelector('.dock');
    const buttons = [...dock.querySelectorAll('button')];
    const nextFrame = () => new Promise(requestAnimationFrame);
    const transitioning = () => frame.getAnimations({ subtree: true }).some((animation) =>
      Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
      (animation.pending || animation.playState === 'running'));
    // Start from fully parked Home, then visit every ordered pair of distinct modes.
    await nextFrame();
    while (transitioning()) await nextFrame();
    const baseline = [frame, document.querySelector('.glass'), dock].map((element) =>
      [element, element.getBoundingClientRect()]);
    const check = (from, to) => {
      for (const [element, parked] of baseline) {
        const current = element.getBoundingClientRect();
        for (const key of ['x', 'y', 'width', 'height']) {
          if (Math.abs(current[key] - parked[key]) >= 0.5) {
            throw new Error(`${element.className} changed ${key} from ${parked[key]} to ${current[key]} on ${from} → ${to} (${motion}, viewport ${innerWidth})`);
          }
        }
      }
    };
    const jumps = [1, 0, 2, 0, 3, 0, 4, 1, 2, 1, 3, 1, 4, 2, 3, 2, 4, 3, 4, 0];
    let from = 0;
    for (const [index, to] of jumps.entries()) {
      // Native activation avoids Playwright waiting for stability between rapid taps.
      buttons[to].click();
      if (stage.dataset.beat !== String(to) || buttons[to].getAttribute('aria-current') !== 'step') {
        throw new Error(`Dock did not select mode ${to} after mode ${from}`);
      }
      check(from, to);
      do {
        await nextFrame();
        check(from, to);
      } while ((settleEach || index === jumps.length - 1) && transitioning());
      from = to;
    }
  }, { motion, settleEach });
}

async function checkLandingAndGuide(page) {
  const screen = page.locator('.instrument');
  const opening = await screen.boundingBox();
  await scrollToStageHeight(page, 6);
  await page.locator('#dive.landed').waitFor();
  // The former guided story switched to Map after a 1.8 s pause plus a tap cue.
  await page.waitForTimeout(2300);
  assert.equal(await page.locator('.stage').getAttribute('data-beat'), '0');
  const parked = await screen.boundingBox();
  assert.ok(parked.width > opening.width && parked.y < opening.y, 'Opening scroll should pull into the cockpit');
  await checkScrollLock(page, 0);

  assert.equal(await page.locator('#approach').isVisible(), false);
  assert.equal(await page.locator('.stage > header, .stage > footer, #motion, #beat-number, #beat-name').count(), 0);
}

async function checkCaseStudyFrame(page, viewport) {
  await page.setViewportSize(viewport);
  await page.goto(new URL('/triton-submarines', url).href, { waitUntil: 'domcontentloaded' });
  const figure = page.locator('.triton-prototype');
  const frame = figure.locator('iframe');
  await page.locator('.triton-prototype[data-preview]').waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  const cockpit = frame.contentFrame();
  await figure.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - innerHeight * 0.44));
  await cockpit.locator('#dive.in-case-study').waitFor({ state: 'attached' });
  await page.mouse.move(viewport.width / 2, viewport.height * 0.7);
  // Wheel over the iframe while it is partly visible. The article must continue
  // scrolling until the full reef is pinned, before the cockpit can land.
  await page.mouse.wheel(0, Math.ceil(viewport.height * 0.48));
  await page.waitForFunction(() => document.querySelector('.triton-sequence').getBoundingClientRect().top <= 0);
  assert.equal(await cockpit.locator('#dive.landed').count(), 0);
  await page.waitForFunction(() => !document.querySelector('.triton-prototype').hasAttribute('data-preview'));
  await figure.locator('.project-video').evaluate(async el => {
    await new Promise(requestAnimationFrame);
    await Promise.all(el.getAnimations().map(animation => animation.finished));
  });
  const bounds = await frame.boundingBox();
  const pageWidth = await page.evaluate(() => document.documentElement.clientWidth);
  assert.ok(Math.abs(bounds.x) < 1 && Math.abs(bounds.y) < 1,
    `Frame must meet the top-left viewport edge, got (${bounds.x}, ${bounds.y})`);
  assert.ok(Math.abs(bounds.width - pageWidth) < 1 && Math.abs(bounds.height - viewport.height) < 1,
    'Expanded reef must fill the browser frame');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), pageWidth);
  await page.mouse.wheel(0, Math.ceil(viewport.height * 0.9));
  await cockpit.locator('#dive.landed').waitFor();
  const glass = await cockpit.locator('.glass').boundingBox();
  const housing = await cockpit.locator('.instrument').boundingBox();
  assert.ok(housing.width > bounds.width * 0.8 && housing.width < bounds.width * 0.95,
    'The enlarged display should leave reef visible on both sides');
  assert.ok(glass.width < housing.width && glass.height < housing.height,
    'The bezel should remain visible around the landed touchscreen');
  await page.locator('.project-footer').evaluate(el => el.scrollIntoView({ block: 'end' }));
  assert.ok(await page.locator('.project-footer').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight + 1),
    'Page scrolling must still reach the footer');
}

async function checkMapZoom(page) {
  await selectView(page, 1, 'Enter');
  const zoom = page.locator('#zoom');
  await zoom.press('Home');
  await page.locator('.navigation-track').evaluate(async (track) => {
    await new Promise(requestAnimationFrame);
    await Promise.all(track.getAnimations({ subtree: true }).map((animation) => animation.finished));
  });
  const marker = page.locator('.locator image');
  const baseline = await marker.boundingBox();
  for (const [key, level] of [
    ['End', 3],
    ['Home', 1],
  ]) {
    await zoom.press(key);
    const rect = await marker.boundingBox();
    const dock = await page.locator('.dock').boundingBox();
    assert.ok(rect.y + rect.height <= dock.y, 'Location ball should clear the mode controls');
    assert.ok(
      Math.abs(rect.width - baseline.width * level) < 1,
      'Location ball should scale with zoom',
    );
    assert.ok(
      Math.abs(rect.x + rect.width / 2 - baseline.x - baseline.width / 2) < 1,
      'Map zoom shifted the vessel horizontally',
    );
    assert.ok(
      Math.abs(rect.y + rect.height / 2 - baseline.y - baseline.height / 2) < 1,
      'Map zoom shifted the vessel vertically',
    );
  }
}

async function checkMapHandoff(page) {
  const dock = page.locator('.dock');
  const dockStart = await dock.boundingBox();
  for (const beat of [0, 1]) {
    await dock.locator('button').nth(beat).click();
    await page.waitForFunction((beat) => document.querySelector('.stage').dataset.beat === String(beat), beat);
    const samples = await page.evaluate(async () => {
      const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
      // Sample the same presentation time for all three edges. WebKit can advance
      // compositor animations between sequential bounding-rect reads.
      const track = document.querySelector('.navigation-track');
      const slide = track.getAnimations()[0];
      if (!slide) throw new Error('Expected the cockpit and map to share a slide');
      slide.pause();
      await slide.ready;
      const frames = [];
      for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
        slide.currentTime = slide.effect.getComputedTiming().duration * fraction;
        const edge = bounds('.original').right;
        frames.push({
          terrainGap: Math.abs(bounds('.terrain-framing').left - edge),
          controlsGap: Math.abs(bounds('.chart').left - edge),
          opacity: getComputedStyle(document.querySelector('.original')).opacity,
        });
      }
      slide.finish();
      return frames;
    });
    assert.ok(samples.length > 1, 'The cockpit and map should share a visible push');
    for (const { terrainGap, controlsGap, opacity } of samples) {
      assert.ok(terrainGap < 2 && controlsGap < 2, `Cockpit and map edge gaps: terrain ${terrainGap}px, controls ${controlsGap}px in mode ${beat}`);
      assert.equal(opacity, '1', 'The departing cockpit should remain opaque');
    }
    const dockEnd = await dock.boundingBox();
    for (const dimension of ['x', 'y', 'width', 'height']) {
      assert.ok(Math.abs(dockEnd[dimension] - dockStart[dimension]) < 0.6, `The dock changed ${dimension} from ${dockStart[dimension]} to ${dockEnd[dimension]} during the handoff`);
    }
  }
}

async function checkPortReach(page) {
  await page.locator('.manipulator').evaluate(async (panel) =>
    Promise.all(panel.getAnimations().map((animation) => animation.finished)),
  );
  const shoulder = page.locator('#reach');
  for (let step = 0; step < 32; step++) await shoulder.press('ArrowLeft');
  await page.waitForFunction(() =>
    document.querySelector('#arm-reading').textContent.startsWith('Slew -125°'),
  );
  const extendsToPort = await page.locator('#arm').evaluate((canvas) => {
    const screen = document.querySelector('.glass').getBoundingClientRect();
    const arm = canvas.getBoundingClientRect();
    const width = Math.floor((screen.left + screen.width * 0.12 - arm.left) * canvas.width / arm.width);
    if (width <= 0) return false;
    const pixels = canvas.getContext('2d').getImageData(0, 0, width, canvas.height).data;
    return pixels.some((value, index) => index % 4 === 3 && value > 220);
  });
  assert.ok(extendsToPort, 'Full port slew must visibly reach into the leftmost 12% of the screen');
}

function assertAligned(a, b) {
  assert.ok(Math.abs(a - b) < 0.1, `Expected aligned camera edges, got ${a} and ${b}`);
}

async function checkFraming(page, terrain, label) {
  const framing = await page.evaluate(async (terrain) => {
    const samples = [];
    // Include intermediate animation frames, in both directions.
    for (let i = 0; i < 6; i++) {
      await new Promise(requestAnimationFrame);
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
      const screen = rect('.glass'),
        frame = rect('.instrument'),
        map = terrain.getBoundingClientRect();
      // Both anchors must project to their original pixel in the same SVG world.
      const anchorError = (selector, x, y) => {
        const actual = new DOMPoint(0, 0).matrixTransform(
          document.querySelector(selector).getCTM(),
        );
        const expected = new DOMPoint(x, y).matrixTransform(terrain.getCTM());
        return Math.hypot(actual.x - expected.x, actual.y - expected.y);
      };
      samples.push({
        frameError: Math.abs(frame.height - (frame.width * 1145) / 3484),
        screenError: Math.abs(screen.height - (screen.width * 1117) / 3456),
        bezel: [screen.left - frame.left, frame.right - screen.right,
          screen.top - frame.top, frame.bottom - screen.bottom],
        mapError: Math.abs(map.height - (map.width * 1596) / 2792),
        targetError: anchorError('.waypoint', 1334.13, 463.57),
        vesselError: anchorError('.locator', 1181.5, 790.5),
        sameTerrain:
          document.querySelector('.terrain-image') === terrain && terrain.isConnected,
      });
    }
    return samples;
  }, terrain);
  for (const sample of framing) {
    assert.ok(Math.min(...sample.bezel) > 0 && Math.max(...sample.bezel) - Math.min(...sample.bezel) < 0.1,
      `Expected an even bezel at ${label}, got ${sample.bezel.join(', ')}`);
    assert.ok(
      sample.frameError < 0.1 && sample.screenError < 0.1,
      'Physical screen proportions changed',
    );
    assert.ok(
      sample.mapError < 0.15 && sample.sameTerrain,
      'Terrain was distorted or replaced',
    );
    assert.ok(
      sample.targetError < 1.1,
      `Waypoint drifted ${sample.targetError}px at ${label}`,
    );
    assert.ok(
      sample.vesselError < 1.1,
      `Vessel drifted ${sample.vesselError}px at ${label}`,
    );
  }
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    for (const viewport of [viewports[0], viewports[1]]) await checkCaseStudyFrame(page, viewport);
    await page.setViewportSize(viewports[0]);
    await page.goto(url);
    // Keep the vessel stationary while we measure its registration to the terrain.
    await page.locator('.reef').evaluate((video) => video.pause());
    await checkLandingAndGuide(page);
    await checkMapZoom(page);
    await checkMapHandoff(page);
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.goto(url);
      await page.locator('.reef').evaluate((video) => video.pause());
      const terrain = await page.locator('.terrain-image').elementHandle();
      for (const progress of [0, 0.4]) {
        await scrollToStageHeight(page, progress);
        await checkFraming(page, terrain, `opening ${progress}, ${viewport.width}px`);
      }
      await page.locator('#approach').press('Enter');
      await page.locator('#dive.landed').waitFor();
      for (const beat of [0, 1, 2, 3, 4, 1, 0]) {
        await selectView(page, beat, beat === 3 ? 'Space' : undefined);
        await checkFraming(page, terrain, `mode ${beat}, ${viewport.width}px`);
        await checkScrollLock(page, beat);
        if (beat === 4) await checkPortReach(page);
        if (beat === 2) {
          await page
            .locator('.feed-toggle img')
            .evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
          const [floating, surface, cabin, port, starboard, keel] = await page
            .locator('.camera-feed')
            .evaluateAll((feeds) => feeds.map((feed) => feed.getBoundingClientRect().toJSON()));
          assertAligned(surface.left, cabin.left);
          assertAligned(surface.top, port.top);
          assertAligned(port.top, starboard.top);
          assertAligned(cabin.top, keel.top);
          assert.ok(
            surface.right < port.left && port.right < starboard.left && surface.bottom < cabin.top,
          );
          assertAligned(port.left, keel.left);
          assertAligned(starboard.right, keel.right);
          assert.ok(floating.right < surface.left);
          assert.ok(floating.width > surface.width);
          assertAligned(floating.top, port.top);
          assertAligned(floating.bottom, keel.bottom);
          const floatingCamera = page.getByRole('button', { name: 'Enlarge Floating camera feed' });
          await floatingCamera.click();
          assert.equal(await page.locator('.feed-toggle:visible').count(), 1);
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('.feed-toggle:visible').count(), 6);
        }
      }
      console.log(
        engine.name(),
        viewport.width,
        'opening, scroll lock, dock navigation, map, cameras and port reach passed',
      );
    }
    // Inspect every rendered transition frame, then interrupt transitions on successive frames.
    // Repeat the rapid mode changes at the narrow display size with both motion preferences.
    await page.setViewportSize(viewports[0]);
    await checkParkedViewChanges(page, 'no-preference', true);
    await checkParkedViewChanges(page, 'reduce', true);
    await page.setViewportSize(viewports[1]);
    await checkParkedViewChanges(page, 'no-preference', false);
    await checkParkedViewChanges(page, 'reduce', false);
    console.log(engine.name(), 'parked frame, glass and dock stayed fixed across every mode jump');
  } finally {
    await browser.close();
  }
}
