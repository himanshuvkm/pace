// Shared with the EAS pre-install check. Keep this free of package dependencies.
function releaseOrigin(value) {
  let url;
  try {
    url = new URL(value?.trim());
  } catch {
    throw new Error('Set EXPO_PUBLIC_API_URL to the deployed HTTPS API origin.');
  }
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash ||
      /(^|\.)localhost\.?$|^127\.|^0\.0\.0\.0$|^\[::1\]$/i.test(url.hostname)) {
    throw new Error('EXPO_PUBLIC_API_URL must be a non-local HTTPS origin without credentials or paths.');
  }
  return url.origin;
}

module.exports = { releaseOrigin };
