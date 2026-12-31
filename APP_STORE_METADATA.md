# NousDeux — App Store & Google Play Submission Metadata

**Bundle ID (iOS):** `com.pixelthings.nousdeuxapp`  
**Package Name (Android):** `com.pixelthings.nousdeux`  
**Version:** `1.0.2`  
**Primary Category:** Lifestyle (Secondary: Social Networking)  
**Age Rating:** 12+ (Infrequent/Mild Mature/Suggestive Themes — relationship prompts)  
**Support Email:** `nousdeux.contact.app@gmail.com`

---

## 1. App Store & Google Play Listing — Français (FR)

### Titre (30 car. max)
`NousDeux — Couple & Questions`

### Sous-titre iOS (30 car. max)
`1 question/jour, flamme & jeux`

### Description courte Google Play (80 car. max)
`Le rituel quotidien des couples : question du jour, flamme, widgets et mini-jeux.`

### Texte promotionnel iOS (170 car. max)
`Nouveau : widgets iOS & Android en direct sur ton écran d'accueil + abonnement NousDeux+ sans publicité !`

### Description complète (FR)
Renforcez votre complicité chaque jour en 2 minutes avec **NousDeux**, l'application pensée pour les couples — à distance ou sous le même toit.

**1 question par jour, 2 réponses à découvrir ensemble**
Chaque matin, une nouvelle question sur l'amour, vos souvenirs, vos rêves ou vos petits secrets. La réponse de ton/ta partenaire ne se dévoile qu'une fois que vous avez tous les deux répondu !

**Entretenez votre flamme quotidienne**
- Série de jours ensemble (streak) et calendrier de couple
- Widgets en direct sur votre écran d'accueil iOS & Android (Question du Jour + Flamme & Série)
- Rappels doux pour ne jamais briser votre flamme

**Mini-jeux, quêtes et personnalisation**
- Questions illimitées par thématique (Amour, Fun, Profond, Souvenirs, Pimenté)
- Pile ou Face & défis à deux
- Gagnez des pétales en complétant vos quêtes pour débloquer fonds, bordures et thèmes
- Chat privé chiffré réservé à votre couple

**NousDeux+ (Abonnement optionnel)**
- **2,99 € / mois** (`com.pixelthings.nousdeuxapp.plus.monthly`) ou **19,99 € / an** (`com.pixelthings.nousdeuxapp.plus.yearly`)
- Suppression complète des bannières et annonces interstitielles
- Accès prioritaire aux thèmes, bordures et widgets premium
- Paiement débité via Apple ID / Google Play ; renouvellement automatique annulable 24h avant échéance dans les réglages du store.

**Respect de votre vie privée**
- Connexion sécurisée Apple / Google / Email
- Suppression complète et immédiate du compte et des données depuis les Paramètres (conforme RGPD & Apple 5.1.1(v))

### Mots-clés App Store FR (100 car. max)
`couple,questions,amour,relation,distance,widget,flamme,jeu couple,complicite,partenaire,quiz,duo`

---

## 2. App Store & Google Play Listing — English (EN)

### Title (30 chars max)
`NousDeux — Couple Questions`

### iOS Subtitle (30 chars max)
`Daily prompts, streak & widget`

### Google Play Short Description (80 chars max)
`Daily couple questions, love streak widgets, private chat & mini-games for two.`

### iOS Promotional Text (170 chars max)
`New: live iOS & Android home screen widgets + ad-free NousDeux+ subscription!`

### Full Description (EN)
Build a deeper connection in just 2 minutes a day with **NousDeux**, the daily ritual app crafted for couples — whether long-distance or living together.

**One Daily Question, Revealed Together**
Every day brings a fresh conversation starter covering love, memories, dreams, and fun scenarios. Your partner's answer stays hidden until both of you reply!

**Keep Your Love Flame Alive**
- Daily streak counter and relationship milestones
- Live Home Screen Widgets on iOS & Android (Daily Question + Flame Streak)
- Gentle daily reminders so you never lose your streak

**Quests, Games & Customization**
- Unlimited themed question decks (Love, Fun, Deep, Memories, Spicy)
- Couple quests and petal rewards to unlock custom backgrounds and borders
- Private encrypted couple chat

**NousDeux+ (Optional Subscription)**
- **€2.99 / month** (`com.pixelthings.nousdeuxapp.plus.monthly`) or **€19.99 / year** (`com.pixelthings.nousdeuxapp.plus.yearly`)
- 100% ad-free experience (no banners or interstitials)
- Priority access to premium themes, borders, and widgets
- Auto-renewable via Apple ID / Google Play; cancel anytime at least 24 hours before renewal in store account settings.

**Privacy First**
- Secure Sign in with Apple / Google / Email
- Full one-tap account & data deletion inside Settings

### App Store Keywords EN (100 chars max)
`couple,questions,relationship,love,long distance,widget,streak,date,partner,daily,quiz,games,duo`

---

## 3. Privacy Nutrition Labels (App Store) & Data Safety (Google Play)

### Apple App Privacy (`PrivacyInfo.xcprivacy` / `ios.privacyManifests`)
- **NSPrivacyTracking:** `false` (no cross-app tracking when `requestNonPersonalizedAdsOnly: true`)
- **NSPrivacyAccessedAPITypes:** `NSPrivacyAccessedAPICategoryUserDefaults` (`CA92.1`, `1C8F.1` — App Group shared widget storage + local preferences)
- **Export Compliance:** `ITSAppUsesNonExemptEncryption = false` (standard HTTPS/TLS + Apple/Android OS crypto only)

### Data Linked to User
| Data Type | Purpose | Shared with 3rd Parties? |
| --- | --- | --- |
| Email Address / User ID (Firebase Auth) | App Functionality (Account & Couple Sync) | No |
| User Content (Answers, Chat, Profile Photo) | App Functionality | No |
| Diagnostics / Crash Logs (optional) | App Functionality | No |

### Data Not Linked to User
| Data Type | Purpose |
| --- | --- |
| Advertising Data (AdMob, non-personalized by default) | Third-Party Advertising (free tier only; disabled for NousDeux+) |

### Google Play Data Safety Checklist
- Data encrypted in transit: **Yes (HTTPS/TLS)**
- Users can request data deletion: **Yes** (In-app Settings → Zone Danger → Supprimer le compte + email `nousdeux.contact.app@gmail.com`)
- Account deletion removes Firebase Auth user, Firestore user profile, pairing code, and couple sub-collections.

---

## 4. AdMob & In-App Purchase (IAP) Production Setup Guide

### Required EAS / CI Production Environment Variables
```bash
EXPO_PUBLIC_APP_ENV=production
ADMOB_ANDROID_APP_ID=ca-app-pub-3211840066693840~<ANDROID_APP_ID>
ADMOB_IOS_APP_ID=ca-app-pub-3211840066693840~<IOS_APP_ID>
EXPO_PUBLIC_ADMOB_BANNER_IOS=ca-app-pub-3211840066693840/9565168205
EXPO_PUBLIC_ADMOB_REWARDED_IOS=ca-app-pub-3211840066693840/4223368307
EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS=ca-app-pub-3211840066693840/<DEDICATED_INTERSTITIAL_IOS_ID>
EXPO_PUBLIC_ADMOB_BANNER_ANDROID=ca-app-pub-3211840066693840/4550757080
EXPO_PUBLIC_ADMOB_REWARDED_ANDROID=ca-app-pub-3211840066693840/3237675418
EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID=ca-app-pub-3211840066693840/<DEDICATED_INTERSTITIAL_ANDROID_ID>
EXPO_PUBLIC_REVENUECAT_IOS_KEY=<REVENUECAT_PUBLIC_APPLE_SDK_KEY>
EXPO_PUBLIC_REVENUECAT_ANDROID_KEY=<REVENUECAT_PUBLIC_GOOGLE_SDK_KEY>
```

### App Store Connect & Google Play Console IAP Products
Create an Auto-Renewable Subscription Group **`NousDeux+`** with entitlement `nousdeux_plus`:
1. `com.pixelthings.nousdeuxapp.plus.monthly` — **2,99 € / month**
2. `com.pixelthings.nousdeuxapp.plus.yearly` — **19,99 € / year**

### AdMob Policy Safeguards Implemented
- Production builds strictly disable Google Test Ad fallback (`fallbackToTestAdsOnFail: false` when `EXPO_PUBLIC_APP_ENV === 'production'`).
- Interstitial unit IDs are separated from Rewarded unit IDs (no cross-format reuse).
- Interstitial ads never fire on cold app launch (`allowColdLaunchInterstitial: false`, gated behind session threshold & explicit transition + suppressed for `isPremium`).

---

## 5. App Review Demo Account & Testing Notes

> **Important:** Create two dedicated review accounts in Firebase Auth (already paired together) before submitting to App Store Connect / Google Play Console and paste their credentials in the Review Notes field (never commit real passwords to Git).

- **Reviewer Account A (Partner 1):** `review.partner1@nousdeux.app` / *(set in App Store Connect Review Notes)*
- **Reviewer Account B (Partner 2):** `review.partner2@nousdeux.app` / *(set in App Store Connect Review Notes)*
- **Test Walkthrough for Reviewers:**
  1. Sign in with Apple, Google, or the reviewer email above.
  2. Answer today's Question of the Day on the Dashboard to see the reveal flow and streak update.
  3. Open **Boutique** to view cosmetic unlocks and opt-in rewarded ad button.
  4. Open **Paramètres** to inspect profile editing, dark mode, home screen widgets guide, **NousDeux+** subscription options, **Restaurer les achats**, Terms/Privacy links, and **Supprimer le compte**.

---

## 6. Paid Acquisition Hooks (TikTok / Meta / Apple Search Ads)

### TikTok / Reels Hooks (FR)
1. **POV Complicité :** *"On a testé l'app qui bloque la réponse de ton/ta partenaire tant que tu n'as pas répondu… sa réponse à la question du jour m'a choqué 😭❤️"*
2. **Couple à distance :** *"Comment on garde notre flamme à 400 km de distance en 2 minutes par jour (le widget sur l'écran d'accueil change tout) 🔥📱"*
3. **Soirée chill :** *"Arrêtez de scroller chacun de votre côté : 1 question par jour sur NousDeux et on finit par parler jusqu'à 2h du mat."*

### Meta Ads Angles (FR & EN)
- **Angle 1 (Widget Visual):** Split-screen iPhone Lock/Home Screen showing live partner question widget → CTA *"Télécharger gratuitement"*.
- **Angle 2 (Streak Challenge):** *"Capables de tenir une flamme de 30 jours à deux ? 🔥"*
- **ASA Exact Keywords:** `app couple`, `questions couple`, `widget couple`, `couple app`, `daily couple questions`, `paired alternative`.
