// Walkthrough telemetry. The cabin approaches its setpoint over simulated time.
export function createDiagnostics(panel) {
  const find = (selector) => panel.querySelector(selector);
  const tabs = [...panel.querySelectorAll('[role="tab"]')];
  const tempReadings = panel.querySelectorAll('[data-cabin-temp]');
  const cooler = find('#cooler'), warmer = find('#warmer'), boost = find('#fan-boost');
  const run = find('#run-check'), result = find('#check-result');
  let target = 22, temperature = 22, boosted = false;
  let updated = performance.now(), tick, scanTimer, visible = false;

  function select(tab) {
    tabs.forEach((button) => {
      const active = tab === button;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      find('#' + button.getAttribute('aria-controls')).hidden = !active;
    });
  }
  tabs.forEach((tab, index) => {
    tab.onclick = () => select(tab);
    tab.onkeydown = (event) => {
      const next = {
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(tabs[next]);
      tabs[next].focus();
    };
  });

  function advanceTemperature() {
    const now = performance.now();
    const elapsed = (now - updated) / 1000;
    updated = now;
    const difference = target - temperature;
    const change = Math.min(Math.abs(difference), elapsed * (boosted ? .065 : .04));
    temperature += Math.sign(difference) * change;
  }

  function refresh() {
    clearTimeout(tick);
    advanceTemperature();
    const current = temperature.toFixed(1);
    const heating = Number(current) < target;
    const cooling = Number(current) > target;
    const active = heating || cooling;
    for (const reading of tempReadings) reading.textContent = current;
    find('#target-temp').textContent = target;
    find('#thermal-state').textContent = heating ? 'Heating cabin' : cooling ? 'Cooling cabin' : 'Holding temperature';
    find('#fan-speed').textContent = boosted ? '1,680' : active ? '1,120' : '840';
    find('#power-draw').textContent = (3.2 + (heating ? .5 : cooling ? .4 : 0) + (boosted ? .2 : 0)).toFixed(1);
    boost.setAttribute('aria-pressed', String(boosted));
    cooler.disabled = target <= 18;
    warmer.disabled = target >= 26;
    if (visible && temperature !== target) tick = setTimeout(refresh, 500);
  }
  function adjust(step) {
    advanceTemperature();
    target = Math.max(18, Math.min(26, target + step));
    refresh();
  }
  cooler.onclick = () => adjust(-1);
  warmer.onclick = () => adjust(1);
  boost.onclick = () => {
    advanceTemperature();
    boosted = !boosted;
    refresh();
  };

  const checks = ['Checking hatch seal…', 'Checking cabin sensors…', 'Checking air supply…', 'Checking power bus…'];
  run.onclick = () => {
    run.disabled = true;
    let index = 0;
    function next() {
      if (index < checks.length) {
        result.textContent = checks[index++];
        scanTimer = setTimeout(next, 550);
      } else {
        result.textContent = '4 checks passed';
        run.textContent = 'Run again';
        run.disabled = false;
      }
    }
    next();
  };

  return function setVisible(value) {
    visible = value;
    if (visible) {
      refresh();
    } else {
      clearTimeout(tick);
      if (run.disabled) {
        clearTimeout(scanTimer);
        run.disabled = false;
        run.textContent = 'Run check';
        result.textContent = 'Hull sealed · Bilge dry';
      }
    }
  };
}
