import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Heart, X } from 'lucide-react-native';
import { GOOGLE_ADS_CONFIG, canFallbackToTestAds, getInterstitialAdUnitId } from '../constants/ads';
import { useSegments } from 'expo-router';
import { Colors } from '../constants/Colors';
import { useOnboardingStore } from '../store/onboardingStore';

// Flag en mémoire de session : évite tout déclenchement multiple
let hasShownLaunchAdThisSession = false;
const SESSION_COUNT_KEY = 'nousdeux_ad_session_count_v1';

interface AppLaunchAdProps {
  /** Déclenchement autorisé uniquement après une interaction explicite (jamais au cold launch) */
  enabled?: boolean;
}

export default function AppLaunchAd({ enabled = false }: AppLaunchAdProps) {
  const store = useOnboardingStore();
  const segments = useSegments();
  const isDarkMode = store.isDarkMode;
  const isPremium = store.isPremium;
  const theme = isDarkMode ? Colors.dark : Colors.light;

  // Pas de pub si abonné NousDeux+ ou si toujours en cours d'onboarding
  const isOnboarding = segments[0] === 'onboarding';
  const isSyncComplete = Boolean(
    store.uid &&
    store.pseudo &&
    store.age &&
    !isOnboarding
  );

  const [visible, setVisible] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(3);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    // Conformité AdMob :
    // 1. Jamais de pub pour les abonnés NousDeux+ (`isPremium`)
    // 2. Jamais d'interstitiel immédiat au lancement à froid (`allowColdLaunchInterstitial: false` + `enabled` requis)
    // 3. Jamais pendant l'onboarding ou avant synchronisation complète
    if (
      isPremium ||
      !GOOGLE_ADS_CONFIG.enabled ||
      !GOOGLE_ADS_CONFIG.enableAppLaunchAd ||
      hasShownLaunchAdThisSession ||
      !isSyncComplete
    ) {
      return;
    }

    if (!GOOGLE_ADS_CONFIG.allowColdLaunchInterstitial && !enabled) {
      // Incrémente simplement le compteur de sessions sans afficher d'interstitiel au démarrage à froid
      AsyncStorage.getItem(SESSION_COUNT_KEY)
        .then((raw) => {
          const next = (parseInt(raw || '0', 10) || 0) + 1;
          return AsyncStorage.setItem(SESSION_COUNT_KEY, String(next));
        })
        .catch(() => {});
      return;
    }

    let delayTimer: ReturnType<typeof setTimeout> | null = null;
    let countdownInterval: ReturnType<typeof setInterval> | null = null;

    const runGatedInterstitial = async () => {
      try {
        const rawCount = await AsyncStorage.getItem(SESSION_COUNT_KEY);
        const sessionCount = parseInt(rawCount || '0', 10) || 0;
        if (sessionCount < GOOGLE_ADS_CONFIG.appLaunchAdMinSessions) {
          return;
        }
      } catch {
        return;
      }

      if (!mountedRef.current || hasShownLaunchAdThisSession || useOnboardingStore.getState().isPremium) {
        return;
      }

      const primaryUnitId = getInterstitialAdUnitId();
      if (!primaryUnitId) {
        // Aucun Unit ID interstitiel dédié configuré en production : ne rien afficher
        return;
      }

      hasShownLaunchAdThisSession = true;

      // Tentative de chargement interstitiel natif (AdMob Mobile)
      let InterstitialAd: any = null;
      let AdEventType: any = null;
      try {
        const mobileAds = require('react-native-google-mobile-ads');
        InterstitialAd = mobileAds.InterstitialAd;
        AdEventType = mobileAds.AdEventType;
      } catch {
        InterstitialAd = null;
      }

      if (InterstitialAd && AdEventType) {
        const testUnitId = Platform.OS === 'ios'
          ? GOOGLE_ADS_CONFIG.admob.test.interstitialIos
          : GOOGLE_ADS_CONFIG.admob.test.interstitialAndroid;

        const loadAndShowInterstitial = (unitId: string, isFallback: boolean) => {
          try {
            const interstitial = InterstitialAd.createForAdRequest(unitId, {
              requestNonPersonalizedAdsOnly: true,
            });

            interstitial.addAdEventListener(AdEventType.LOADED, () => {
              if (!useOnboardingStore.getState().isPremium) {
                interstitial.show();
              }
            });

            interstitial.addAdEventListener(AdEventType.ERROR, (err: any) => {
              console.warn('Native interstitial ad error with unitId', unitId, err);
              if (canFallbackToTestAds() && !isFallback && unitId !== testUnitId) {
                loadAndShowInterstitial(testUnitId, true);
              }
            });

            interstitial.load();
          } catch (err) {
            console.warn('Native interstitial ad load failed:', err);
            if (canFallbackToTestAds() && !isFallback && unitId !== testUnitId) {
              loadAndShowInterstitial(testUnitId, true);
            }
          }
        };

        loadAndShowInterstitial(primaryUnitId, false);
        return;
      }

      // Affichage court uniquement en mode test/dev explicite
      if (!GOOGLE_ADS_CONFIG.isTestMode) {
        return;
      }

      setVisible(true);
      countdownInterval = setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            if (countdownInterval) clearInterval(countdownInterval);
            setVisible(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    };

    delayTimer = setTimeout(() => {
      void runGatedInterstitial();
    }, GOOGLE_ADS_CONFIG.appLaunchAdDelayMs);

    return () => {
      if (delayTimer) clearTimeout(delayTimer);
      if (countdownInterval) clearInterval(countdownInterval);
    };
  }, [enabled, isPremium, isSyncComplete]);

  if (isOnboarding || !isSyncComplete) return null;
  if (isPremium || !visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: 'rgba(255,106,136,0.3)' }]}>
          {secondsLeft <= 0 && (
            <Pressable style={styles.closeBtn} onPress={() => setVisible(false)}>
              <X color={theme.text} size={20} />
            </Pressable>
          )}

          <View style={styles.iconWrap}>
            <Heart color="#FF6A88" size={32} fill="#FF6A88" />
          </View>

          <Text style={[styles.title, { color: theme.text }]}>NousDeux</Text>
          <Text style={[styles.subtitle, { color: theme.text, opacity: 0.7 }]}>
            Annonce sponsorisée
          </Text>

          <View style={styles.adBox}>
            <View style={styles.adTag}>
              <Text style={styles.adTagText}>PUBLICITÉ GOOGLE</Text>
            </View>
            <ActivityIndicator size="small" color="#FF6A88" style={{ marginVertical: 8 }} />
            <Text style={{ fontSize: 11, color: theme.text, opacity: 0.5, fontStyle: 'italic' }}>
              Format interstitiel de transition
            </Text>
          </View>

          <Pressable
            style={[styles.actionBtn, secondsLeft > 0 && { opacity: 0.6 }]}
            onPress={() => {
              if (secondsLeft <= 0) setVisible(false);
            }}
            disabled={secondsLeft > 0}
            pointerEvents={secondsLeft > 0 ? 'none' : 'auto'}
            accessibilityState={{ disabled: secondsLeft > 0 }}
          >
            <Text style={styles.actionBtnText}>
              {secondsLeft > 0 ? `Passer (${secondsLeft}s)` : 'Continuer'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 9999,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#FF6A88',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
    position: 'relative',
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    padding: 6,
    zIndex: 10,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,106,136,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  adBox: {
    width: '100%',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    borderStyle: 'solid',
    backgroundColor: 'rgba(0,0,0,0.02)',
    alignItems: 'center',
    marginBottom: 16,
  },
  adTag: {
    backgroundColor: 'rgba(255,106,136,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  adTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FF6A88',
  },
  actionBtn: {
    backgroundColor: '#FF6A88',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 16,
    width: '100%',
    alignItems: 'center',
  },
  actionBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '700',
  },
});
