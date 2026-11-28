// Home and Map are two framings of one terrain. The other modes occupy separate pages.
export function createViewTransitions(glass) {
  const navigation = glass.querySelector('.navigation-view');
  const pages = [navigation, navigation, ...glass.querySelectorAll('.panel.mode-page')];
  const style = getComputedStyle(glass);
  const timing = {
    duration: parseFloat(style.getPropertyValue('--view-duration')),
    easing: style.getPropertyValue('--view-ease').trim(),
  };
  let animations = [];
  function finish() {
    for (const animation of animations) animation.cancel();
    animations = [];
    glass.querySelector('.is-leaving')?.classList.remove('is-leaving');
  }

  function select(previous, next, motion) {
    const from = pages[previous], to = pages[next];
    const interrupted = animations.length > 0;
    finish();
    if (to === navigation) {
      navigation.classList.toggle('is-setting-map', from !== navigation || !motion);
      navigation.dataset.mapView = next === 0 ? 'home' : 'map';
      if (navigation.classList.contains('is-setting-map')) {
        navigation.getBoundingClientRect();
        navigation.classList.remove('is-setting-map');
      }
    }
    if (from === to) return;
    from?.classList.remove('is-current');
    to.classList.add('is-current');
    if (!from || !motion) return;

    from.classList.add('is-leaving');
    const adjacent = Math.abs(next - previous) === 1;
    if (adjacent && !interrupted) {
      const pair = Math.min(next, previous);
      const axis = pair === 2 ? 'Y' : 'X';
      // Cameras enter from port, systems from below and the manipulator from starboard.
      const sign = Math.sign(next - previous) * (pair === 1 ? -1 : 1);
      const translate = (percent) => ({ transform: 'translate' + axis + '(' + percent + '%)' });
      animations = [
        from.animate([translate(0), translate(-sign * 100)], timing),
        to.animate([translate(sign * 100), translate(0)], timing),
      ];
    } else {
      animations = [to.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, duration: 140 })];
    }
    const last = animations[animations.length - 1];
    last.onfinish = () => {
      if (animations.includes(last)) finish();
    };
  }
  return { select, finish };
}
