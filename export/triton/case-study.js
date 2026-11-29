const prototypeFigure = document.querySelector('.triton-prototype');
const prototypeFrame = prototypeFigure.querySelector('.project-video');

// Reserve the expanded frame in the article so the caption and footer stay put.
// Scale the preview as one surface, including the live cockpit inside it.
function sizePreview() {
  prototypeFigure.style.setProperty('--preview-scale', prototypeFigure.clientWidth / prototypeFrame.clientWidth);
}
sizePreview();
prototypeFigure.dataset.preview = '';
const previewSize = new ResizeObserver(sizePreview);
previewSize.observe(prototypeFigure);
previewSize.observe(prototypeFrame);

const arrival = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  delete prototypeFigure.dataset.preview;
  arrival.disconnect();
  previewSize.disconnect();
}, { rootMargin: '0px 0px -45% 0px' });
arrival.observe(prototypeFigure);
