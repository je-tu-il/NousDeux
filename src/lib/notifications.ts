import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { useOnboardingStore } from '@/store/onboardingStore';
import { syncWidgetData } from './widgets';

export const NOTIFICATION_KEYS = [
  'daily-question',
  'daily-wheel',
  'daily-quest',
  'daily-streak',
  'solo-invite',
  'solo-questions',
  'solo-profile',
] as const;

export const KEY_WHEEL_CLAIMED_DATE = '@nousdeux_wheel_claimed_date';
export const KEY_QUESTION_ANSWERED_DATE = '@nousdeux_question_answered_date';
export const KEY_BOTH_ANSWERED_DATE = '@nousdeux_both_answered_date';
export const KEY_PARTNER_NOTIFIED_DATE = '@nousdeux_partner_answered_notified_date';
export const BACKGROUND_PARTNER_SYNC_TASK = 'nousdeux-background-partner-sync';

// Verrous synchrones en mémoire pour empêcher les doublons concurrents
// (ex: _layout + dashboard + Daylink + AppState + push distant simultanés).
const notifiedPartnerDates = new Set<string>();
const pendingPartnerNotifyLocks = new Map<string, Promise<boolean>>();
let activePartnerSyncPromise: Promise<boolean> | null = null;

function isPartnerAnsweredNotificationPayload(content: any): boolean {
  const data = content?.data as Record<string, any> | undefined;
  const title = typeof content?.title === 'string' ? content.title : '';
  return data?.type === 'partner-answered' || title.includes('Ton amour a répondu');
}

/**
 * Marque la notification de réponse partenaire comme déjà traitée pour une date donnée
 * (synchrone en mémoire + persisté dans AsyncStorage).
 */
export async function markPartnerAnsweredNotified(dateKey: string = getLocalDateKey()): Promise<void> {
  notifiedPartnerDates.add(dateKey);
  try {
    await AsyncStorage.setItem(KEY_PARTNER_NOTIFIED_DATE, dateKey);
  } catch {}
}

/**
 * Vérifie si une notification (push distant ou locale) "Ton amour a répondu" a déjà
 * été reçue/affichée/ouverte aujourd'hui pour éviter tout doublon local après un push.
 */
async function hasPartnerNotificationAlreadyDelivered(dateKey: string): Promise<boolean> {
  if (notifiedPartnerDates.has(dateKey)) return true;

  try {
    const stored = await AsyncStorage.getItem(KEY_PARTNER_NOTIFIED_DATE);
    if (stored === dateKey) {
      notifiedPartnerDates.add(dateKey);
      return true;
    }
  } catch {}

  if (Platform.OS === 'web') return false;

  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    const alreadyPresented = presented.some((n) => {
      if (!isPartnerAnsweredNotificationPayload(n.request?.content)) return false;
      const payloadDate = (n.request?.content?.data as any)?.dateKey;
      if (typeof payloadDate === 'string') return payloadDate === dateKey;
      if (typeof n.date === 'number') {
        const ms = n.date < 1e12 ? n.date * 1000 : n.date;
        const d = new Date(ms);
        const notifKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return notifKey === dateKey;
      }
      return true;
    });
    if (alreadyPresented) {
      await markPartnerAnsweredNotified(dateKey);
      return true;
    }
  } catch {}

  try {
    const lastResponse = await Notifications.getLastNotificationResponseAsync();
    const lastNotif = lastResponse?.notification;
    if (lastNotif && isPartnerAnsweredNotificationPayload(lastNotif.request?.content)) {
      const payloadDate = (lastNotif.request?.content?.data as any)?.dateKey;
      if (payloadDate === dateKey) {
        await markPartnerAnsweredNotified(dateKey);
        return true;
      }
      if (!payloadDate && typeof lastNotif.date === 'number') {
        const ms = lastNotif.date < 1e12 ? lastNotif.date * 1000 : lastNotif.date;
        const d = new Date(ms);
        const notifKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (notifKey === dateKey) {
          await markPartnerAnsweredNotified(dateKey);
          return true;
        }
      }
    }
  } catch {}

  return false;
}

/**
 * Écoute les pushs reçus/ouverts afin d'enregistrer immédiatement qu'une alerte
 * "Ton amour a répondu" a déjà été délivrée aujourd'hui.
 */
export function registerPartnerNotificationListeners(): () => void {
  if (Platform.OS === 'web') return () => {};
  const recordIfPartnerAnswer = (notification: Notifications.Notification | undefined) => {
    if (!notification) return;
    const content = notification.request?.content;
    if (!isPartnerAnsweredNotificationPayload(content)) return;
    const payloadDate = (content?.data as any)?.dateKey;
    const dateKey = typeof payloadDate === 'string' ? payloadDate : getLocalDateKey();
    void markPartnerAnsweredNotified(dateKey);
  };

  const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
    recordIfPartnerAnswer(notification);
  });
  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    recordIfPartnerAnswer(response.notification);
  });

  return () => {
    receivedSub.remove();
    responseSub.remove();
  };
}

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const content = notification?.request?.content;
    if (isPartnerAnsweredNotificationPayload(content)) {
      const payloadDate = (content?.data as any)?.dateKey;
      const dateKey = typeof payloadDate === 'string' ? payloadDate : getLocalDateKey();
      void markPartnerAnsweredNotified(dateKey);
    }
    return {
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    };
  },
});

export function getLocalDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function configureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('daily-reminders', {
    name: 'Rappels NousDeux',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 200],
    lightColor: '#FF9A8B',
  });
  await Notifications.setNotificationChannelAsync('partner-alerts', {
    name: 'Réponses Partenaire',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#FF4B2B',
    sound: 'default',
  });
}

/**
 * Enregistre et persiste le token de notification push Expo pour l'utilisateur
 */
export async function registerPushTokenForUser(userId: string): Promise<string | null> {
  if (Platform.OS === 'web' || !userId) return null;
  try {
    const current = await Notifications.getPermissionsAsync();
    let granted = current.granted;
    if (!granted) {
      const requested = await Notifications.requestPermissionsAsync();
      granted = requested.granted;
    }
    if (!granted) return null;

    await configureAndroidChannel();

    const tokenResponse = await Notifications.getExpoPushTokenAsync({
      projectId: 'eb65fdb1-87cc-4806-bcf1-7eddb1372f3b',
    });
    const token = tokenResponse.data;
    if (token) {
      await updateDoc(doc(db, 'users', userId), {
        expoPushToken: token,
      }).catch(() => {});
      return token;
    }
  } catch (err) {
    // Expected on sideloaded iOS without APNs entitlement
    console.warn('[Notifications] registerPushToken info (sideloaded iOS uses background fetch fallback):', err);
  }
  return null;
}

/**
 * Envoie une notification push au partenaire quand l'utilisateur répond à la question du jour
 */
export async function sendPartnerAnswerPush(partnerUid: string, userPseudo: string): Promise<void> {
  if (!partnerUid) return;
  try {
    const partnerDoc = await getDoc(doc(db, 'users', partnerUid));
    if (!partnerDoc.exists()) return;
    const token = partnerDoc.data()?.expoPushToken as string | undefined;
    if (!token) return;

    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: token,
        sound: 'default',
        title: '💌 Ton amour a répondu !',
        body: `${userPseudo || 'Ton partenaire'} vient de répondre à la question du jour ! Découvre sa réponse ✨`,
        channelId: 'partner-alerts',
        data: {
          url: '/dashboard',
          type: 'partner-answered',
          dateKey: getLocalDateKey(),
        },
      }),
    });
    const result = await response.json();
    if (!response.ok || result.data?.status !== 'ok') {
      const code = result.data?.details?.error ?? result.errors?.[0]?.code ?? response.status;
      console.warn('[Notifications] Partner push rejected:', code);
    }
  } catch (err) {
    console.warn('[Notifications] sendPartnerAnswerPush error:', err);
  }
}

/**
 * Déclenche une notification locale immédiate quand la réponse du partenaire est détectée,
 * avec verrou synchrone, vérification des pushs déjà reçus et identifiant unique par jour
 * afin d'empêcher tout doublon (2-3 notifications d'un coup).
 */
export async function triggerPartnerAnsweredNotification(
  partnerPseudo: string,
  dateKey: string = getLocalDateKey(),
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (notifiedPartnerDates.has(dateKey)) return false;

  const existingLock = pendingPartnerNotifyLocks.get(dateKey);
  if (existingLock) return existingLock;

  const task = (async (): Promise<boolean> => {
    try {
      const alreadyDelivered = await hasPartnerNotificationAlreadyDelivered(dateKey);
      if (alreadyDelivered) return false;

      // Marquer immédiatement en mémoire et en stockage avant de planifier la notif
      await markPartnerAnsweredNotified(dateKey);

      await configureAndroidChannel();
      await Notifications.scheduleNotificationAsync({
        identifier: `nousdeux-partner-answered-${dateKey}`,
        content: {
          title: '💌 Ton amour a répondu !',
          body: `${partnerPseudo || 'Ton partenaire'} vient de répondre à la question du jour ! Découvre sa réponse ✨`,
          data: {
            url: '/dashboard',
            type: 'partner-answered',
            dateKey,
          },
          sound: 'default',
          channelId: 'partner-alerts',
        } as any,
        trigger: null,
      });
      return true;
    } catch (err) {
      console.warn('[Notifications] triggerPartnerAnsweredNotification error:', err);
      return false;
    } finally {
      pendingPartnerNotifyLocks.delete(dateKey);
    }
  })();

  pendingPartnerNotifyLocks.set(dateKey, task);
  return task;
}

// ─────────────────────────────────────────────────────────────────────────────
// État dynamique du jour : roulette & question du jour
// ─────────────────────────────────────────────────────────────────────────────

export async function isRouletteClaimedToday(uid?: string): Promise<boolean> {
  try {
    const today = getLocalDateKey();
    const stored = await AsyncStorage.getItem(KEY_WHEEL_CLAIMED_DATE);
    if (stored === today) return true;

    const userUid = uid || useOnboardingStore.getState().uid;
    const partnerUid = useOnboardingStore.getState().partnerUid;
    if (userUid && partnerUid) {
      const cId = [userUid, partnerUid].sort().join('_');
      const { getCachedWallet, getWallet } = await import('./economy');
      const wallet = getCachedWallet(cId) || await getWallet(cId).catch(() => null);
      if (wallet?.dailyClaims?.[userUid] === today) {
        await AsyncStorage.setItem(KEY_WHEEL_CLAIMED_DATE, today);
        return true;
      }
    }
  } catch {}
  return false;
}

export async function markRouletteClaimedToday(uid?: string): Promise<void> {
  try {
    const today = getLocalDateKey();
    await AsyncStorage.setItem(KEY_WHEEL_CLAIMED_DATE, today);
    await cancelRouletteReminder();
  } catch {}
}

export async function isQuestionAnsweredToday(uid?: string): Promise<boolean> {
  try {
    const today = getLocalDateKey();
    const stored = await AsyncStorage.getItem(KEY_QUESTION_ANSWERED_DATE);
    if (stored === today) return true;
  } catch {}
  return false;
}

export async function markQuestionAnsweredToday(uid?: string, slotKey?: string): Promise<void> {
  try {
    const key = slotKey || getLocalDateKey();
    await AsyncStorage.setItem(KEY_QUESTION_ANSWERED_DATE, key);
    await cancelDailyQuestionReminder();
  } catch {}
}

export async function isBothAnsweredToday(): Promise<boolean> {
  try {
    const today = getLocalDateKey();
    const stored = await AsyncStorage.getItem(KEY_BOTH_ANSWERED_DATE);
    if (stored === today) return true;
  } catch {}
  return false;
}

export async function markBothAnsweredToday(slotKey?: string): Promise<void> {
  try {
    const key = slotKey || getLocalDateKey();
    await AsyncStorage.setItem(KEY_BOTH_ANSWERED_DATE, key);
    await cancelStreakReminder();
  } catch {}
}

export async function cancelRouletteReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notif of scheduled) {
      if (notif.identifier.startsWith('nousdeux-daily-wheel-today') || notif.identifier === 'nousdeux-daily-wheel') {
        await Notifications.cancelScheduledNotificationAsync(notif.identifier);
      }
    }
  } catch {}
}

export async function cancelDailyQuestionReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notif of scheduled) {
      if (notif.identifier.startsWith('nousdeux-daily-question-today') || notif.identifier === 'nousdeux-daily-question') {
        await Notifications.cancelScheduledNotificationAsync(notif.identifier);
      }
    }
  } catch {}
}

export async function cancelStreakReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notif of scheduled) {
      if (notif.identifier.startsWith('nousdeux-daily-streak-today') || notif.identifier === 'nousdeux-daily-streak') {
        await Notifications.cancelScheduledNotificationAsync(notif.identifier);
      }
    }
  } catch {}
}

/**
 * Planification intelligente et adaptative des rappels :
 * - Ne rappelle PAS la roulette si elle a déjà été tournée aujourd'hui.
 * - Ne rappelle PAS la question du jour si elle a déjà été répondue aujourd'hui.
 * - Ne rappelle PAS la flamme si les deux ont déjà validé la journée.
 * - Planifie les prochains jours pour garantir les rappels quotidiens sans doublon passé.
 */
export async function scheduleDailyReminders(): Promise<void> {
  if (Platform.OS === 'web') return;

  const current = await Notifications.getPermissionsAsync();
  const permissions = current.granted
    ? current
    : await Notifications.requestPermissionsAsync();
  if (!permissions.granted) return;

  await configureAndroidChannel();

  // Annuler les notifications planifiées antérieures de NousDeux
  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const notif of existing) {
      if (notif.identifier.startsWith('nousdeux-')) {
        await Notifications.cancelScheduledNotificationAsync(notif.identifier);
      }
    }
  } catch {}

  const store = useOnboardingStore.getState();
  const isCouple = Boolean(store.isSynced && store.partnerUid);

  const wheelDone = await isRouletteClaimedToday(store.uid ?? undefined);
  const questionDone = await isQuestionAnsweredToday(store.uid ?? undefined);
  const bothDone = await isBothAnsweredToday();

  const now = new Date();
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();

  const reminders = isCouple
    ? [
        {
          key: 'daily-question',
          hour: 19,
          minute: 0,
          title: 'Question du jour 💖',
          body: 'Votre question en amoureux vous attend. Répondez ensemble pour faire grandir votre flamme !',
          alreadyDoneToday: questionDone,
        },
        {
          key: 'daily-wheel',
          hour: 20,
          minute: 0,
          title: 'Roue de la complicité 🎡',
          body: 'Faites tourner la roue pour remporter des pétales et des gages mignons ou coquins !',
          alreadyDoneToday: wheelDone,
        },
        {
          key: 'daily-quest',
          hour: 21,
          minute: 0,
          title: 'Quête en duo 🏆',
          body: 'Une récompense vous attend peut-être dans vos défis de couple.',
          alreadyDoneToday: false,
        },
        {
          key: 'daily-streak',
          hour: 22,
          minute: 0,
          title: 'Attention à votre flamme 🔥',
          body: 'Pensez à répondre avant minuit pour conserver votre série de jours consécutifs !',
          alreadyDoneToday: bothDone,
        },
      ]
    : [
        {
          key: 'solo-invite',
          hour: 18,
          minute: 0,
          title: 'Invitez votre moitié 💌',
          body: 'Partagez votre code NousDeux pour débloquer les questions du jour et la roue de la complicité !',
          alreadyDoneToday: false,
        },
        {
          key: 'solo-questions',
          hour: 20,
          minute: 0,
          title: 'Questions à volonté 💭',
          body: 'Explorez nos centaines de questions pour découvrir des thèmes profonds ou amusants.',
          alreadyDoneToday: false,
        },
        {
          key: 'solo-profile',
          hour: 21,
          minute: 0,
          title: 'Personnalisez votre profil 🌸',
          body: 'Choisissez votre avatar et vos cosmétiques en attendant de synchroniser votre moitié !',
          alreadyDoneToday: false,
        },
      ];

  for (const reminder of reminders) {
    // 1. Aujourd'hui (Jour 0) : programmer UNIQUEMENT si non encore réalisé ET que l'heure n'est pas passée
    const isPastToday = currentHour > reminder.hour || (currentHour === reminder.hour && currentMinute >= reminder.minute);
    if (!reminder.alreadyDoneToday && !isPastToday) {
      const todayTarget = new Date();
      todayTarget.setHours(reminder.hour, reminder.minute, 0, 0);

      await Notifications.scheduleNotificationAsync({
        identifier: `nousdeux-${reminder.key}-today`,
        content: {
          title: reminder.title,
          body: reminder.body,
          data: { url: '/dashboard', reminder: reminder.key },
          sound: 'default',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: todayTarget,
          channelId: 'daily-reminders',
        } as any,
      }).catch(() => {});
    }

    // 2. Jours futurs (J+1 à J+7) : planifier à l'avance pour assurer les notifications même sans ouverture quotidienne
    for (let dayOffset = 1; dayOffset <= 7; dayOffset++) {
      const futureDate = new Date();
      futureDate.setDate(now.getDate() + dayOffset);
      futureDate.setHours(reminder.hour, reminder.minute, 0, 0);

      await Notifications.scheduleNotificationAsync({
        identifier: `nousdeux-${reminder.key}-day-${dayOffset}`,
        content: {
          title: reminder.title,
          body: reminder.body,
          data: { url: '/dashboard', reminder: reminder.key },
          sound: 'default',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: futureDate,
          channelId: 'daily-reminders',
        } as any,
      }).catch(() => {});
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Vérification active et tâche en arrière-plan pour le partenaire
// ─────────────────────────────────────────────────────────────────────────────

export async function checkPartnerAnswerAndSync(): Promise<boolean> {
  if (activePartnerSyncPromise) {
    return activePartnerSyncPromise;
  }

  activePartnerSyncPromise = (async (): Promise<boolean> => {
    const store = useOnboardingStore.getState();
    const myUid = store.uid;
    const partnerUid = store.partnerUid;
    const partnerPseudo = store.partnerPseudo || 'Ton amour';

    if (!myUid || !partnerUid) return false;
    const coupleId = [myUid, partnerUid].sort().join('_');

    const today = getLocalDateKey();
    try {
      const pAns = await getDoc(doc(db, 'couples', coupleId, 'daily', today, 'answers', partnerUid));
      if (pAns.exists()) {
        await triggerPartnerAnsweredNotification(partnerPseudo, today);
        await syncWidgetData({ partnerAnswered: true });

        const myAns = await getDoc(doc(db, 'couples', coupleId, 'daily', today, 'answers', myUid));
        if (myAns.exists()) {
          await markBothAnsweredToday(today);
          await syncWidgetData({ bothAnswered: true });
        }
        return true;
      }
    } catch (err) {
      console.warn('[Notifications] checkPartnerAnswerAndSync error:', err);
    }
    return false;
  })().finally(() => {
    activePartnerSyncPromise = null;
  });

  return activePartnerSyncPromise;
}

// Enregistrement de la tâche en arrière-plan (Background Fetch)
if (Platform.OS !== 'web') {
  try {
    TaskManager.defineTask(BACKGROUND_PARTNER_SYNC_TASK, async () => {
      try {
        const foundNewAnswer = await checkPartnerAnswerAndSync();
        return foundNewAnswer
          ? BackgroundFetch.BackgroundFetchResult.NewData
          : BackgroundFetch.BackgroundFetchResult.NoData;
      } catch (err) {
        return BackgroundFetch.BackgroundFetchResult.Failed;
      }
    });
  } catch (e) {
    console.warn('[Notifications] TaskManager defineTask warning:', e);
  }
}

export async function initBackgroundSync(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_PARTNER_SYNC_TASK);
    if (!isRegistered) {
      await BackgroundFetch.registerTaskAsync(BACKGROUND_PARTNER_SYNC_TASK, {
        minimumInterval: 15 * 60, // 15 minutes minimum
        stopOnTerminate: false,
        startOnBoot: true,
      });
    }
  } catch (e) {
    console.warn('[Notifications] initBackgroundSync error:', e);
  }
}
