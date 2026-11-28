import { mountFeedCapture } from './camera-capture.js';

export function createCameraArray(array, status) {
  const feeds = [...array.querySelectorAll('.camera-feed')];
  const captures = new Map(feeds.map((feed) => [feed, mountFeedCapture({
    image: feed.querySelector('img'),
    label: feed.dataset.feedName,
    controls: feed.querySelector('.capture-controls'),
    status,
  })]));
  let focused;

  function select(selected) {
    const previous = focused;
    focused = selected;
    array.classList.toggle('is-focused', Boolean(selected));
    for (const feed of feeds) {
      const expanded = feed === selected;
      const toggle = feed.querySelector('.feed-toggle');
      const name = feed.dataset.feedName;
      feed.hidden = Boolean(selected && !expanded);
      if (feed.hidden) captures.get(feed).stop();
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', expanded ? 'Back to camera array' : 'Enlarge ' + name + ' feed');
    }
    (selected || previous)?.querySelector('.feed-toggle').focus({ preventScroll: true });
  }

  array.addEventListener('click', (event) => {
    const toggle = event.target.closest('.feed-toggle');
    if (toggle) select(focused ? null : toggle.closest('.camera-feed'));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && focused) {
      event.preventDefault();
      select(null);
    }
  });

  return {
    leave() {
      for (const capture of captures.values()) capture.stop();
      // Leaving via the dock must keep keyboard focus on its selected button.
      focused = null;
      select(null);
    },
  };
}
