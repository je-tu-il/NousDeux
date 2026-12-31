/**
 * ads.ts — Configuration Google Ads (Google AdMob pour Mobile & Google AdSense pour Web)
 *
 * Conformité AdMob / App Store / Google Play :
 * - En production (`EXPO_PUBLIC_APP_ENV === 'production'`), `isTestMode` et `fallbackToTestAdsOnFail`
 *   sont strictement désactivés : aucune annonce de test Google n'est jamais diffusée en production.
 * - Les unités Interstitielles et Récompensées sont strictement séparées (jamais le même Unit ID).
 * - Les interstitielles ne se déclenchent jamais immédiatement au lancement à froid (`allowColdLaunchInterstitial: false`).
 */

import { Platform } from 'react-native';

const IS_PRODUCTION = process.env.EXPO_PUBLIC_APP_ENV === 'production';

export const GOOGLE_ADS_CONFIG = {
  // Activer ou désactiver globalement l'affichage des publicités
  enabled: true,

  // Mode test (strictement false en production)
  isTestMode: !IS_PRODUCTION,

  // Limite quotidienne de vidéos pour obtenir des pétales gratuits (4 max)
  maxDailyRewardedVideos: 4,

  // Récompense en pétales offerte pour chaque vidéo
  rewardPetalsAmount: 15,

  // Pub interstitielle différée (jamais au cold launch : soumise au seuil de sessions & délai)
  enableAppLaunchAd: true,

  // Politique AdMob : interdit d'afficher un interstitiel dès l'ouverture à froid
  allowColdLaunchInterstitial: false,

  // Seuil minimal de sessions complètes et délai après interaction avant interstitiel
  appLaunchAdMinSessions: 3,
  appLaunchAdDelayMs: 45000,

  // Bannières publicitaires en bas de page (masquées automatiquement pour NousDeux+)
  enableBannerAds: true,

  // Ne JAMAIS basculer sur les annonces de test Google en production (politique AdMob)
  fallbackToTestAdsOnFail: !IS_PRODUCTION,

  // --- GOOGLE ADMOB (Application Android & iOS) ---
  admob: {
    // Identifiants réels de production (formats strictement séparés)
    production: {
      bannerIos: process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS || 'ca-app-pub-3211840066693840/9565168205',
      rewardedIos: process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS || 'ca-app-pub-3211840066693840/4223368307',
      // ID interstitiel iOS dédié (distinct de rewardedIos — à renseigner via EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS)
      interstitialIos: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS || '',

      bannerAndroid: process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID || 'ca-app-pub-3211840066693840/4550757080',
      rewardedAndroid: process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID || 'ca-app-pub-3211840066693840/3237675418',
      // ID interstitiel Android dédié (distinct de rewardedAndroid — à renseigner via EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID)
      interstitialAndroid: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID || '',
    },

    // Identifiants officiels de test Google (uniquement en mode dev/test)
    test: {
      bannerAndroid: 'ca-app-pub-3940256099942544/6300978111',
      bannerIos: 'ca-app-pub-3940256099942544/2934735716',
      rewardedAndroid: 'ca-app-pub-3940256099942544/5224354917',
      rewardedIos: 'ca-app-pub-3940256099942544/1712485313',
      interstitialAndroid: 'ca-app-pub-3940256099942544/1033173712',
      interstitialIos: 'ca-app-pub-3940256099942544/4411468910',
      appOpenAndroid: 'ca-app-pub-3940256099942544/9257395921',
      appOpenIos: 'ca-app-pub-3940256099942544/5575463023',
    },
  },

  // --- GOOGLE ADSENSE (Version Web) ---
  adsense: {
    // Identifiant éditeur AdSense du compte utilisateur
    publisherId: 'ca-pub-3211840066693840',
    // Identifiant du bloc d'annonces de votre site web
    slotId: process.env.EXPO_PUBLIC_ADSENSE_SLOT_ID || '1234567890',
  },
};

/** Autorise le fallback vers les annonces de test UNIQUEMENT hors production */
export function canFallbackToTestAds(): boolean {
  return Boolean(GOOGLE_ADS_CONFIG.isTestMode && GOOGLE_ADS_CONFIG.fallbackToTestAdsOnFail);
}

/** Renvoie l'ID d'unité publicitaire de bannière adapté à la plateforme active */
export function getBannerAdUnitId(): string {
  const units = GOOGLE_ADS_CONFIG.isTestMode
    ? GOOGLE_ADS_CONFIG.admob.test
    : GOOGLE_ADS_CONFIG.admob.production;

  if (Platform.OS === 'ios') {
    return units.bannerIos;
  }
  return units.bannerAndroid;
}

/** Renvoie l'ID d'unité publicitaire de vidéo récompensée adapté à la plateforme active */
export function getRewardedAdUnitId(): string {
  const units = GOOGLE_ADS_CONFIG.isTestMode
    ? GOOGLE_ADS_CONFIG.admob.test
    : GOOGLE_ADS_CONFIG.admob.production;

  if (Platform.OS === 'ios') {
    return units.rewardedIos;
  }
  return units.rewardedAndroid;
}

/** Renvoie l'ID d'unité publicitaire interstitielle dédié (vide si non configuré en production) */
export function getInterstitialAdUnitId(): string {
  const units = GOOGLE_ADS_CONFIG.isTestMode
    ? GOOGLE_ADS_CONFIG.admob.test
    : GOOGLE_ADS_CONFIG.admob.production;

  if (Platform.OS === 'ios') {
    return units.interstitialIos;
  }
  return units.interstitialAndroid;
}
