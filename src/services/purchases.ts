/**
 * purchases.ts — Service d'abonnements & achats intégrés NousDeux+
 *
 * Architecture prête pour StoreKit 2 (iOS), Google Play Billing (Android) et RevenueCat.
 * - Produits déclarés pour App Store Connect & Google Play Console :
 *   - com.pixelthings.nousdeuxapp.plus.monthly (2,99 € / mois)
 *   - com.pixelthings.nousdeuxapp.plus.yearly  (19,99 € / an)
 * - Gère la persistance locale de l'entitlement, la restauration des achats (`restorePurchases`),
 *   et la synchronisation avec le store Zustand (`useOnboardingStore.isPremium`).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { useOnboardingStore } from '../store/onboardingStore';

export const NOUSDEUX_PLUS_ENTITLEMENT_ID = 'nousdeux_plus';

export type NousDeuxPlanId =
  | 'com.pixelthings.nousdeuxapp.plus.monthly'
  | 'com.pixelthings.nousdeuxapp.plus.yearly';

export interface SubscriptionProduct {
  id: NousDeuxPlanId;
  title: string;
  priceLabel: string;
  priceAmount: number;
  currency: 'EUR';
  billingPeriod: 'monthly' | 'yearly';
  periodLabel: string;
  badge?: string;
  description: string;
}

export const NOUSDEUX_PLUS_PRODUCTS: readonly SubscriptionProduct[] = [
  {
    id: 'com.pixelthings.nousdeuxapp.plus.monthly',
    title: 'NousDeux+ Mensuel',
    priceLabel: '2,99 €',
    priceAmount: 2.99,
    currency: 'EUR',
    billingPeriod: 'monthly',
    periodLabel: '/ mois',
    description: 'Sans publicité, pétales bonus et thèmes exclusifs. Annulable à tout moment.',
  },
  {
    id: 'com.pixelthings.nousdeuxapp.plus.yearly',
    title: 'NousDeux+ Annuel',
    priceLabel: '19,99 €',
    priceAmount: 19.99,
    currency: 'EUR',
    billingPeriod: 'yearly',
    periodLabel: '/ an',
    badge: 'Économise 44 %',
    description: 'Soit 1,67 € / mois. Tous les avantages NousDeux+ pendant 12 mois.',
  },
] as const;

export const NOUSDEUX_PLUS_BENEFITS: readonly string[] = [
  'Aucune bannière ni publicité interstitielle',
  'Accès prioritaire aux thèmes, bordures et widgets premium',
  'Soutien direct au développement indépendant de NousDeux',
] as const;

/** Mentions obligatoires Apple Guideline 3.1.2 & Google Play Subscriptions */
export const SUBSCRIPTION_AUTO_RENEW_TERMS =
  "Le paiement est débité sur votre compte Apple ID ou Google Play dès la confirmation de l'achat. " +
  "L'abonnement est renouvelé automatiquement sauf annulation au moins 24 heures avant la fin de la période en cours. " +
  "Vous pouvez gérer ou annuler votre abonnement à tout moment dans les réglages de votre compte App Store ou Google Play.";

export interface PurchaseEntitlement {
  isPremium: boolean;
  productId: NousDeuxPlanId | null;
  expiresAt: string | null;
  source: 'storekit' | 'play_billing' | 'revenuecat' | 'sandbox' | 'none';
  updatedAt: string;
}

export interface PurchaseActionResult {
  success: boolean;
  cancelled?: boolean;
  entitlement: PurchaseEntitlement;
  message: string;
}

const ENTITLEMENT_STORAGE_KEY = 'nousdeux_plus_entitlement_v1';

const EMPTY_ENTITLEMENT: PurchaseEntitlement = {
  isPremium: false,
  productId: null,
  expiresAt: null,
  source: 'none',
  updatedAt: new Date(0).toISOString(),
};

function isProductionEnv(): boolean {
  return process.env.EXPO_PUBLIC_APP_ENV === 'production';
}

function getRevenueCatApiKey(): string {
  if (Platform.OS === 'ios') {
    return process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || '';
  }
  if (Platform.OS === 'android') {
    return process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY || '';
  }
  return '';
}

function tryLoadRevenueCat(): any | null {
  if (Platform.OS === 'web') return null;
  try {
    // Chargement optionnel pour rester compatible sans dépendance native obligatoire en dev/web
    const modName = 'react-native-purchases';
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(modName);
    return mod?.default ?? mod ?? null;
  } catch {
    return null;
  }
}

let rcConfigured = false;

async function ensureBillingConfigured(appUserId?: string | null): Promise<any | null> {
  const Purchases = tryLoadRevenueCat();
  const apiKey = getRevenueCatApiKey();
  if (!Purchases || !apiKey) return null;

  if (!rcConfigured) {
    Purchases.configure({ apiKey, appUserID: appUserId || undefined });
    rcConfigured = true;
  } else if (appUserId && typeof Purchases.logIn === 'function') {
    await Purchases.logIn(appUserId).catch(() => {});
  }
  return Purchases;
}

function isEntitlementStillActive(entitlement: PurchaseEntitlement): boolean {
  if (!entitlement.isPremium) return false;
  if (!entitlement.expiresAt) return true;
  const expiresMs = Date.parse(entitlement.expiresAt);
  if (Number.isNaN(expiresMs)) return true;
  return expiresMs > Date.now();
}

function syncStoreState(entitlement: PurchaseEntitlement): void {
  const active = isEntitlementStillActive(entitlement);
  useOnboardingStore
    .getState()
    .setPremiumStatus(active, active ? entitlement.productId : null, active ? entitlement.expiresAt : null);
}

async function persistEntitlement(entitlement: PurchaseEntitlement): Promise<void> {
  try {
    await AsyncStorage.setItem(ENTITLEMENT_STORAGE_KEY, JSON.stringify(entitlement));
  } catch {
    // Non bloquant si stockage indisponible
  }
  syncStoreState(entitlement);
}

export async function getStoredEntitlement(): Promise<PurchaseEntitlement> {
  try {
    const raw = await AsyncStorage.getItem(ENTITLEMENT_STORAGE_KEY);
    if (!raw) {
      syncStoreState(EMPTY_ENTITLEMENT);
      return EMPTY_ENTITLEMENT;
    }
    const parsed = JSON.parse(raw) as PurchaseEntitlement;
    if (!isEntitlementStillActive(parsed)) {
      const expired: PurchaseEntitlement = {
        ...EMPTY_ENTITLEMENT,
        updatedAt: new Date().toISOString(),
      };
      await persistEntitlement(expired);
      return expired;
    }
    syncStoreState(parsed);
    return parsed;
  } catch {
    syncStoreState(EMPTY_ENTITLEMENT);
    return EMPTY_ENTITLEMENT;
  }
}

export async function syncEntitlementWithStore(appUserId?: string | null): Promise<PurchaseEntitlement> {
  const Purchases = await ensureBillingConfigured(appUserId);
  if (Purchases && typeof Purchases.getCustomerInfo === 'function') {
    try {
      const info = await Purchases.getCustomerInfo();
      const activeEnt = info?.entitlements?.active?.[NOUSDEUX_PLUS_ENTITLEMENT_ID];
      const entitlement: PurchaseEntitlement = activeEnt
        ? {
            isPremium: true,
            productId: (activeEnt.productIdentifier as NousDeuxPlanId) || 'com.pixelthings.nousdeuxapp.plus.monthly',
            expiresAt: activeEnt.expirationDate ?? null,
            source: 'revenuecat',
            updatedAt: new Date().toISOString(),
          }
        : { ...EMPTY_ENTITLEMENT, updatedAt: new Date().toISOString() };
      await persistEntitlement(entitlement);
      return entitlement;
    } catch {
      // Fallback sur le cache local vérifié
    }
  }
  return getStoredEntitlement();
}

export async function purchaseSubscription(
  productId: NousDeuxPlanId,
  appUserId?: string | null
): Promise<PurchaseActionResult> {
  const product = NOUSDEUX_PLUS_PRODUCTS.find((p) => p.id === productId);
  if (!product) {
    const current = await getStoredEntitlement();
    return {
      success: false,
      entitlement: current,
      message: 'Offre introuvable.',
    };
  }

  // 1. Flux natif StoreKit 2 / Google Play Billing via RevenueCat si configuré
  const Purchases = await ensureBillingConfigured(appUserId);
  if (Purchases && typeof Purchases.purchaseProduct === 'function') {
    try {
      const result = await Purchases.purchaseProduct(productId);
      const activeEnt = result?.customerInfo?.entitlements?.active?.[NOUSDEUX_PLUS_ENTITLEMENT_ID];
      if (activeEnt) {
        const entitlement: PurchaseEntitlement = {
          isPremium: true,
          productId,
          expiresAt: activeEnt.expirationDate ?? null,
          source: Platform.OS === 'ios' ? 'storekit' : 'play_billing',
          updatedAt: new Date().toISOString(),
        };
        await persistEntitlement(entitlement);
        return {
          success: true,
          entitlement,
          message: `Bienvenue dans ${product.title} ! Les publicités sont désactivées.`,
        };
      }
    } catch (err: any) {
      if (err?.userCancelled) {
        const current = await getStoredEntitlement();
        return {
          success: false,
          cancelled: true,
          entitlement: current,
          message: 'Achat annulé.',
        };
      }
      const current = await getStoredEntitlement();
      return {
        success: false,
        entitlement: current,
        message: err?.message || "Impossible de finaliser l'achat via le store.",
      };
    }
  }

  // 2. Hors build store natif configuré :
  // - En production, ne jamais simuler un achat payant sans reçu StoreKit / Play Billing.
  if (isProductionEnv()) {
    const current = await getStoredEntitlement();
    return {
      success: false,
      entitlement: current,
      message:
        Platform.OS === 'web'
          ? "Les abonnements NousDeux+ sont disponibles sur l'application iOS (App Store) et Android (Google Play)."
          : "Le service de facturation du store est temporairement indisponible. Réessaie dans quelques instants.",
    };
  }

  // - En environnement de développement / sandbox : activation locale pour tester le parcours UI & masquage pub
  const durationDays = product.billingPeriod === 'yearly' ? 365 : 30;
  const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
  const sandboxEntitlement: PurchaseEntitlement = {
    isPremium: true,
    productId,
    expiresAt,
    source: 'sandbox',
    updatedAt: new Date().toISOString(),
  };
  await persistEntitlement(sandboxEntitlement);
  return {
    success: true,
    entitlement: sandboxEntitlement,
    message: `${product.title} activé (mode test local). Les publicités sont maintenant masquées.`,
  };
}

export async function restorePurchases(appUserId?: string | null): Promise<PurchaseActionResult> {
  const Purchases = await ensureBillingConfigured(appUserId);
  if (Purchases && typeof Purchases.restorePurchases === 'function') {
    try {
      const info = await Purchases.restorePurchases();
      const activeEnt = info?.entitlements?.active?.[NOUSDEUX_PLUS_ENTITLEMENT_ID];
      if (activeEnt) {
        const entitlement: PurchaseEntitlement = {
          isPremium: true,
          productId: (activeEnt.productIdentifier as NousDeuxPlanId) || 'com.pixelthings.nousdeuxapp.plus.monthly',
          expiresAt: activeEnt.expirationDate ?? null,
          source: 'revenuecat',
          updatedAt: new Date().toISOString(),
        };
        await persistEntitlement(entitlement);
        return {
          success: true,
          entitlement,
          message: 'Votre abonnement NousDeux+ a bien été restauré !',
        };
      }
      const empty: PurchaseEntitlement = { ...EMPTY_ENTITLEMENT, updatedAt: new Date().toISOString() };
      await persistEntitlement(empty);
      return {
        success: false,
        entitlement: empty,
        message: 'Aucun abonnement NousDeux+ actif trouvé pour ce compte.',
      };
    } catch (err: any) {
      const current = await getStoredEntitlement();
      return {
        success: false,
        entitlement: current,
        message: err?.message || 'Impossible de restaurer les achats pour le moment.',
      };
    }
  }

  const stored = await getStoredEntitlement();
  if (stored.isPremium) {
    return {
      success: true,
      entitlement: stored,
      message: 'Votre abonnement NousDeux+ est déjà actif sur cet appareil.',
    };
  }
  return {
    success: false,
    entitlement: stored,
    message: 'Aucun abonnement NousDeux+ actif trouvé sur ce compte.',
  };
}

export async function clearLocalEntitlement(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ENTITLEMENT_STORAGE_KEY);
  } catch {}
  syncStoreState(EMPTY_ENTITLEMENT);
}

export function getManageSubscriptionUrl(): string {
  if (Platform.OS === 'ios') {
    return 'https://apps.apple.com/account/subscriptions';
  }
  return 'https://play.google.com/store/account/subscriptions';
}
