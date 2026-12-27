// Legacy endpoint: the generated static version is the single source of truth.
module.exports = function handler(request, response) {
  response.setHeader('Vary', 'Accept');
  response.redirect(308, '/index.md');
};
