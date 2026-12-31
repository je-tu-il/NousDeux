import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relativePath) => readFile(resolve(root, relativePath), 'utf8');

test('app.json has clean UTF-8 strings, iOS privacyManifests, and blocks SYSTEM_ALERT_WINDOW', async () => {
  const raw = await read('app.json');
  assert.ok(!raw.includes('\uFFFD'), 'app.json must not contain any corrupted U+FFFD replacement characters');

  const appJson = JSON.parse(raw);
  const manifest = appJson.expo.ios.privacyManifests;
  assert.ok(manifest, 'app.json must declare ios.privacyManifests');
  assert.equal(manifest.NSPrivacyTracking, false);
  assert.deepEqual(manifest.NSPrivacyCollectedDataTypes, []);
  const udEntry = manifest.NSPrivacyAccessedAPITypes.find(
    (entry) => entry.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryUserDefaults'
  );
  assert.ok(udEntry, 'Must declare UserDefaults accessed API category');
  assert.ok(udEntry.NSPrivacyAccessedAPITypeReasons.includes('CA92.1'));
  assert.ok(udEntry.NSPrivacyAccessedAPITypeReasons.includes('1C8F.1'));

  assert.ok(
    appJson.expo.android.blockedPermissions.includes('android.permission.SYSTEM_ALERT_WINDOW'),
    'android.blockedPermissions must block SYSTEM_ALERT_WINDOW'
  );
});

test('assets/images/icon.png is a 1024x1024 24-bit RGB PNG with no alpha channel (ITMS-90717)', async () => {
  const buf = await readFile(resolve(root, 'assets/images/icon.png'));
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf.readUInt8(24);
  const colorType = buf.readUInt8(25);
  assert.equal(width, 1024);
  assert.equal(height, 1024);
  assert.equal(bitDepth, 8);
  assert.equal(colorType, 2, 'PNG colorType must be 2 (Truecolor RGB without alpha)');
});

test('AdMob configuration enforces production compliance, separated unit IDs, and no cold-launch interstitials', async () => {
  const adsSrc = await read('src/constants/ads.ts');
  const launchSrc = await read('src/components/AppLaunchAd.tsx');
  const bannerSrc = await read('src/components/GoogleAdBanner.tsx');
  const rewardedSrc = await read('src/components/RewardedAdButton.tsx');

  assert.match(adsSrc, /fallbackToTestAdsOnFail:\s*!IS_PRODUCTION/);
  assert.match(adsSrc, /allowColdLaunchInterstitial:\s*false/);
  assert.match(adsSrc, /canFallbackToTestAds/);
  assert.doesNotMatch(adsSrc, /interstitialIos:\s*['"]ca-app-pub-3211840066693840\/4223368307['"]/);
  assert.doesNotMatch(adsSrc, /interstitialAndroid:\s*['"]ca-app-pub-3211840066693840\/3237675418['"]/);

  assert.match(launchSrc, /isPremium/);
  assert.match(launchSrc, /canFallbackToTestAds/);
  assert.match(launchSrc, /allowColdLaunchInterstitial/);
  assert.match(bannerSrc, /isPremium/);
  assert.match(bannerSrc, /canFallbackToTestAds/);
  assert.match(rewardedSrc, /canFallbackToTestAds/);
});

test('NousDeux+ IAP service and Settings integration declare product IDs and restorePurchases', async () => {
  const purchasesSrc = await read('src/services/purchases.ts');
  const settingsSrc = await read('src/app/settings.tsx');

  assert.match(purchasesSrc, /com\.pixelthings\.nousdeuxapp\.plus\.monthly/);
  assert.match(purchasesSrc, /com\.pixelthings\.nousdeuxapp\.plus\.yearly/);
  assert.match(purchasesSrc, /export async function restorePurchases/);
  assert.match(purchasesSrc, /export async function purchaseSubscription/);
  assert.match(settingsSrc, /Restaurer les achats/);
  assert.match(settingsSrc, /NousDeux\+/);
});
