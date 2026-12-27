const { releaseOrigin } = require('../src/api/release-url');

async function checkReleaseApi(value, request = fetch) {
  const origin = releaseOrigin(value);
  const response = await request(origin + '/ready', {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  const result = response.ok && await response.json();
  if (result?.status !== 'ready' || result.db?.ok !== true || result.db.mode === 'memory') {
    throw new Error('Production API or persistent database is not ready.');
  }
}

if (require.main === module &&
    (!process.argv.includes('--eas') || process.env.EAS_BUILD_PROFILE === 'production')) {
  checkReleaseApi(process.env.EXPO_PUBLIC_API_URL).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { checkReleaseApi };
