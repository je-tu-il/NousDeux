import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { CheckCircle2, Film, Sparkles } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GOOGLE_ADS_CONFIG, canFallbackToTestAds, getRewardedAdUnitId } from '../constants/ads';
import { Colors } from '../constants/Colors';
import { awardBonusPetals } from '../lib/economy';
import { useOnboardingStore } from '../store/onboardingStore';

interface RewardedAdButtonProps {
  coupleId?: string | null;
  onRewardEarned?: (petals: number) => void;
  style?: any;
}

function getTodayKey(coupleId: string): string {
  const d = new Date();
  const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `rewarded_ads_${coupleId}_${dateStr}`;
}

export default function RewardedAdButton({ coupleId, onRewardEarned, style }: RewardedAdButtonProps) {
  const store = useOnboardingStore();
  const isDarkMode = store.isDarkMode;
  const theme = isDarkMode ? Colors.dark : Colors.light;

  const effectiveCoupleId = coupleId || (store.isSynced && store.partnerUid && store.uid ? [store.uid, store.partnerUid].sort().join('_') : (store.uid ? `${store.uid}_solo` : null));

  const [isLoading, setIsLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalStep, setModalStep] = useState<'watching' | 'success'>('watching');
  const [dailyWatches, setDailyWatches] = useState(0);
  const isProcessingRef = React.useRef(false);

  useEffect(() => {
    if (!effectiveCoupleId) return;
    const key = getTodayKey(effectiveCoupleId);
    AsyncStorage.getItem(key)
      .then((val) => {
        setDailyWatches(val ? parseInt(val, 10) : 0);
      })
      .catch(() => {});
  }, [effectiveCoupleId]);

  if (!GOOGLE_ADS_CONFIG.enabled || !effectiveCoupleId) {
    return null;
  }

  const maxVideos = GOOGLE_ADS_CONFIG.maxDailyRewardedVideos;
  const isLimitReached = dailyWatches >= maxVideos;

  const recordSuccess = async () => {
    if (dailyWatches >= maxVideos) {
      return;
    }
    const petals = GOOGLE_ADS_CONFIG.rewardPetalsAmount;
    try {
      await awardBonusPetals(effectiveCoupleId, petals);
      if (onRewardEarned) onRewardEarned(petals);

      const nextCount = dailyWatches + 1;
      setDailyWatches(nextCount);
      await AsyncStorage.setItem(getTodayKey(effectiveCoupleId), String(nextCount));
    } catch (e) {
      console.error('Error recording ad reward:', e);
    }
    setModalStep('success');
  };

  const handlePress = async () => {
    if (isLoading || isLimitReached || dailyWatches >= maxVideos || isProcessingRef.current) {
      return;
    }
    isProcessingRef.current = true;
    setIsLoading(true);

    // Tentative chargement natif Mobile (AdMob Rewarded)
    let RewardedAd: any = null;
    let RewardedAdEventType: any = null;
    let AdEventType: any = null;
    try {
      const mobileAds = require('react-native-google-mobile-ads');
      RewardedAd = mobileAds.RewardedAd;
      RewardedAdEventType = mobileAds.RewardedAdEventType;
      AdEventType = mobileAds.AdEventType;
    } catch {
      RewardedAd = null;
    }

    if (RewardedAd && RewardedAdEventType) {
      let adTimeout: any = null;
      let hasTriedFallback = false;

      const primaryUnitId = getRewardedAdUnitId();
      const testUnitId = Platform.OS === 'ios'
        ? GOOGLE_ADS_CONFIG.admob.test.rewardedIos
        : GOOGLE_ADS_CONFIG.admob.test.rewardedAndroid;

      // AdEventType.ERROR (ou RewardedAdEventType.ERROR en compatibilité)
      const errorEvent = AdEventType?.ERROR ?? (RewardedAdEventType as any)?.ERROR ?? 'error';
      const closedEvent = AdEventType?.CLOSED ?? 'closed';

      const loadAndShowRewarded = (unitId: string) => {
        try {
          const rewarded = RewardedAd.createForAdRequest(unitId, {
            requestNonPersonalizedAdsOnly: true,
          });

          // Timeout de sécurité : si la pub ne charge pas en 10s, avertir sans créditer
          adTimeout = setTimeout(() => {
            if (canFallbackToTestAds() && !hasTriedFallback && unitId !== testUnitId) {
              hasTriedFallback = true;
              loadAndShowRewarded(testUnitId);
              return;
            }
            setIsLoading(false);
            isProcessingRef.current = false;
            alert("Le chargement de l'annonce a pris trop de temps. Vérifie ta connexion et réessaie.");
          }, 10000);

          rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
            if (adTimeout) clearTimeout(adTimeout);
            setIsLoading(false);
            rewarded.show();
          });

          rewarded.addAdEventListener(errorEvent, (err: any) => {
            if (adTimeout) clearTimeout(adTimeout);
            console.warn('AdMob rewarded ad error with unitId', unitId, err);
            if (canFallbackToTestAds() && !hasTriedFallback && unitId !== testUnitId) {
              hasTriedFallback = true;
              loadAndShowRewarded(testUnitId);
            } else {
              setIsLoading(false);
              isProcessingRef.current = false;
              alert("Impossible de charger la publicité pour le moment. Réessaie dans quelques instants.");
            }
          });

          rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, async () => {
            // Uniquement crédité si la publicité a été réellement visionnée
            await recordSuccess();
            setModalVisible(true);
            isProcessingRef.current = false;
          });

          rewarded.addAdEventListener(closedEvent, () => {
            setIsLoading(false);
            isProcessingRef.current = false;
          });

          rewarded.load();
        } catch (err) {
          if (adTimeout) clearTimeout(adTimeout);
          console.warn('Native rewarded ad exception:', err);
          if (canFallbackToTestAds() && !hasTriedFallback && unitId !== testUnitId) {
            hasTriedFallback = true;
            loadAndShowRewarded(testUnitId);
          } else {
            setIsLoading(false);
            isProcessingRef.current = false;
            alert("Impossible de charger la publicité. Réessaie plus tard.");
          }
        }
      };

      loadAndShowRewarded(primaryUnitId);
      return;
    }

    // Hors environnement mobile natif (ex: Web)
    setIsLoading(false);
    isProcessingRef.current = false;
    alert("Les vidéos publicitaires avec récompense sont disponibles sur l'application mobile.");
  };

  return (
    <>
      <Pressable
        style={({ pressed }) => [
          styles.cardContainer,
          { opacity: pressed || isLoading ? 0.85 : isLimitReached ? 0.6 : 1 },
          style,
        ]}
        onPress={handlePress}
        disabled={isLoading || isLimitReached}
        pointerEvents={isLoading || isLimitReached ? 'none' : 'auto'}
        accessibilityState={{ disabled: isLoading || isLimitReached }}
      >
        <LinearGradient
          colors={isDarkMode ? ['#3D1E2A', '#24141E'] : ['#FFF5F5', '#FFE8EC']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.gradient, { borderColor: isDarkMode ? 'rgba(255,106,136,0.3)' : 'rgba(255,106,136,0.2)' }]}
        >
          <View style={styles.iconCircle}>
            <Film color="#FF6A88" size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.title, { color: theme.text }]}>
                {isLimitReached
                  ? `Limite du jour atteinte (${maxVideos}/${maxVideos})`
                  : `Pétales gratuits (${dailyWatches}/${maxVideos})`}
              </Text>
              {!isLimitReached && <Sparkles color="#F59E0B" size={14} />}
            </View>
            <Text style={[styles.subtitle, { color: theme.text, opacity: 0.65 }]}>
              {isLimitReached
                ? 'Reviens demain pour gagner plus de pétales !'
                : 'Regarder une courte vidéo sponsorisée'}
            </Text>
          </View>
          <View style={[styles.rewardBadge, isLimitReached && { backgroundColor: isDarkMode ? '#554449' : '#D1D5DB' }]}>
            {isLoading ? (
              <ActivityIndicator color="white" size="small" />
            ) : isLimitReached ? (
              <Text style={styles.rewardText}>Max</Text>
            ) : (
              <Text style={styles.rewardText}>+{GOOGLE_ADS_CONFIG.rewardPetalsAmount} 🌸</Text>
            )}
          </View>
        </LinearGradient>
      </Pressable>

      {/* Modal de visionnage / succès */}
      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.card, borderColor: 'rgba(255,106,136,0.25)' }]}>
            {modalStep === 'watching' ? (
              <View style={{ alignItems: 'center', padding: 10 }}>
                <ActivityIndicator size="large" color="#FF6A88" style={{ marginBottom: 16 }} />
                <Text style={[styles.modalTitle, { color: theme.text }]}>Lecture de l’annonce...</Text>
                <Text style={[styles.modalDesc, { color: theme.text, opacity: 0.7 }]}>
                  Merci de soutenir l’application !
                </Text>
              </View>
            ) : (
              <View style={{ alignItems: 'center', padding: 10 }}>
                <CheckCircle2 color="#22c55e" size={48} style={{ marginBottom: 12 }} />
                <Text style={[styles.modalTitle, { color: theme.text }]}>Félicitations !</Text>
                <Text style={[styles.modalDesc, { color: theme.text, opacity: 0.85, marginBottom: 8 }]}>
                  Vous avez gagné <Text style={{ fontWeight: 'bold', color: '#FF6A88' }}>+{GOOGLE_ADS_CONFIG.rewardPetalsAmount} pétales 🌸</Text> pour votre couple !
                </Text>
                <Text style={[styles.counterNotice, { color: theme.text, opacity: 0.6, marginBottom: 16 }]}>
                  Vidéos utilisées aujourd’hui : {dailyWatches} / {maxVideos}
                </Text>
                <Pressable
                  style={styles.confirmBtn}
                  onPress={() => setModalVisible(false)}
                >
                  <Text style={styles.confirmBtnText}>Super ! Merci 💖</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  gradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,106,136,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  rewardBadge: {
    backgroundColor: '#FF6A88',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    minWidth: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#FF6A88',
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  modalDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  counterNotice: {
    fontSize: 12,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  confirmBtn: {
    backgroundColor: '#FF6A88',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 16,
    width: '100%',
    alignItems: 'center',
  },
  confirmBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '700',
  },
});
