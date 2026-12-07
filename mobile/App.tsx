import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';
import {
  endConnection,
  finishTransaction,
  getAvailablePurchases,
  getSubscriptions,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestSubscription,
  type Purchase,
  type PurchaseError,
  type Subscription,
} from 'react-native-iap';

const WEBAPP_URL =
  process.env.EXPO_PUBLIC_WEBAPP_URL || 'https://fluxfox-web.vercel.app';

const IOS_SAFARI_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

const WEBVIEW_USER_AGENT = `${
  Platform.OS === 'ios' ? IOS_SAFARI_USER_AGENT : ANDROID_CHROME_USER_AGENT
} FluxFoxMobileApp`;

const APPLE_SUBSCRIPTION_SKUS: Record<'monthly' | 'annual', string> = {
  monthly: 'com.fluxfox.app.subscription.monthly',
  annual: 'com.fluxfox.app.subscription.annual',
};

const DISABLE_ZOOM_SCRIPT = `
  (function () {
    const meta = document.createElement('meta');
    meta.name = 'viewport';
    meta.content =
      'width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no';
    document.getElementsByTagName('head')[0].appendChild(meta);
  })();
  document.documentElement.style.overflowX = 'hidden'; document.documentElement.style.maxWidth = '100vw'; if (document.body) { document.body.style.overflowX = 'hidden'; document.body.style.maxWidth = '100vw'; }
true;
`;

interface PurchaseBridgeMessage {
  type: 'PURCHASE';
  plan: 'monthly' | 'annual';
  supabaseAccessToken: string;
}

function isPurchaseBridgeMessage(value: unknown): value is PurchaseBridgeMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { type?: unknown }).type === 'PURCHASE' &&
    ((value as { plan?: unknown }).plan === 'monthly' ||
      (value as { plan?: unknown }).plan === 'annual') &&
    typeof (value as { supabaseAccessToken?: unknown }).supabaseAccessToken === 'string'
  );
}

async function withRetry<T>(
  label: string,
  task: () => Promise<T>,
  isUsable: (result: T) => boolean = () => true,
  attempts = 3,
  delayMs = 800
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const result = await task();
      if (isUsable(result)) return result;
      lastError = new Error(`${label} returned no products (attempt ${attempt}/${attempts}).`);
    } catch (err) {
      lastError = err;
    }
    if (attempt < attempts) {
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`${label} failed.`);
}

function postResultToWebView(webViewRef: React.RefObject<WebView | null>, payload: unknown) {
  const script = `
    (function () {
      window.postMessage(${JSON.stringify(JSON.stringify(payload))}, '*');
    })();
    true;
  `;
  webViewRef.current?.injectJavaScript(script);
}

type ActiveTab = 'console' | 'diagnostics' | 'membership';

export default function App() {
  const webViewRef = useRef<WebView>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('console');
  const [verifyingReceipt, setVerifyingReceipt] = useState(false);
  const [restoringPurchases, setRestoringPurchases] = useState(false);
  const [storeProducts, setStoreProducts] = useState<Subscription[]>([]);
  const [testPhoneInput, setTestPhoneInput] = useState('');
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [pingLatencyMs, setPingLatencyMs] = useState<number | null>(null);
  const [pingStatus, setPingStatus] = useState<'idle' | 'checking' | 'online' | 'degraded'>('idle');
  const [shiftNotes, setShiftNotes] = useState<string[]>([]);
  const [newRuleText, setNewRuleText] = useState('');
  const [ruleInputFocused, setRuleInputFocused] = useState(false);

  const pendingPlanRef = useRef<{ plan: 'monthly' | 'annual'; supabaseAccessToken: string } | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        await initConnection();
        const products = await withRetry(
          'getSubscriptions',
          () => getSubscriptions({ skus: Object.values(APPLE_SUBSCRIPTION_SKUS) }),
          (items) => Array.isArray(items) && items.length > 0
        );
        if (!cancelled) {
          setStoreProducts(products);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('[FluxFox IAP] StoreKit init note:', err);
        }
      }
    })();

    return () => {
      cancelled = true;
      endConnection();
    };
  }, []);

  const runLiveDiagnostics = useCallback(async () => {
    Vibration.vibrate(15);
    setPingStatus('checking');
    const started = Date.now();
    try {
      const res = await fetch(`${WEBAPP_URL}/login`, { method: 'HEAD' });
      const elapsed = Date.now() - started;
      setPingLatencyMs(elapsed);
      setPingStatus(res.ok ? 'online' : 'degraded');
    } catch {
      setPingLatencyMs(null);
      setPingStatus('degraded');
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'diagnostics' && pingStatus === 'idle') {
      void runLiveDiagnostics();
    }
  }, [activeTab, pingStatus, runLiveDiagnostics]);

  const verifyReceiptWithBackend = useCallback(
    async (purchase: Purchase, supabaseAccessToken: string, plan: 'monthly' | 'annual') => {
      setVerifyingReceipt(true);
      try {
        const response = await fetch(`${WEBAPP_URL}/api/apple/verify-receipt`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${supabaseAccessToken}`,
          },
          body: JSON.stringify({
            receiptData: purchase.transactionReceipt,
            productId: purchase.productId,
            plan,
          }),
        });

        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        if (!response.ok) {
          throw new Error(data?.error || 'Apple receipt verification failed.');
        }

        await finishTransaction({ purchase });
        postResultToWebView(webViewRef, {
          type: 'PURCHASE_RESULT',
          success: true,
          plan,
          receiptData: purchase.transactionReceipt,
          productId: purchase.productId,
        });
        setActiveTab('console');
        Alert.alert('Subscription Active', 'Your FluxFox receptionist membership is now active.');
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to verify your Apple purchase.';
        postResultToWebView(webViewRef, { type: 'PURCHASE_RESULT', success: false, error: message });
        Alert.alert('Purchase Verification Failed', message);
      } finally {
        setVerifyingReceipt(false);
      }
    },
    []
  );

  useEffect(() => {
    const updatedSub = purchaseUpdatedListener(async (purchase: Purchase) => {
      const pending = pendingPlanRef.current;
      if (!pending) return;
      pendingPlanRef.current = null;
      await verifyReceiptWithBackend(purchase, pending.supabaseAccessToken, pending.plan);
    });

    const errorSub = purchaseErrorListener((error: PurchaseError) => {
      pendingPlanRef.current = null;
      setVerifyingReceipt(false);
      postResultToWebView(webViewRef, { type: 'PURCHASE_RESULT', success: false, error: error.message });
      Alert.alert('Purchase Cancelled', error.message);
    });

    return () => {
      updatedSub.remove();
      errorSub.remove();
    };
  }, [verifyReceiptWithBackend]);

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }

    if (!isPurchaseBridgeMessage(parsed)) return;

    const sku = APPLE_SUBSCRIPTION_SKUS[parsed.plan];
    pendingPlanRef.current = { plan: parsed.plan, supabaseAccessToken: parsed.supabaseAccessToken };

    (async () => {
      try {
        await withRetry(
          'getSubscriptions',
          () => getSubscriptions({ skus: [sku] }),
          (products) => Array.isArray(products) && products.length > 0
        );
        await requestSubscription({ sku });
      } catch (err) {
        pendingPlanRef.current = null;
        const message = err instanceof Error ? err.message : 'Failed to start the Apple purchase flow.';
        postResultToWebView(webViewRef, { type: 'PURCHASE_RESULT', success: false, error: message });
        Alert.alert('Purchase Failed', message);
      }
    })();
  }, []);

  const handleDialReceptionist = useCallback(async () => {
    Vibration.vibrate(20);
    const cleaned = testPhoneInput.replace(/[^+0-9]/g, '');
    if (cleaned.length < 10) {
      Alert.alert(
        'Enter Your Provisioned FluxFox Line',
        'Paste your provisioned FluxFox Twilio phone number above to place a live test call from your iPhone.'
      );
      return;
    }
    const telUrl = `tel:${cleaned}`;
    const supported = await Linking.canOpenURL(telUrl);
    if (supported) {
      await Linking.openURL(telUrl);
    } else {
      Alert.alert('Dialer Unavailable', `Call ${cleaned} from a cellular device to test your live receptionist.`);
    }
  }, [testPhoneInput]);

  const handleShareLineCard = useCallback(async () => {
    Vibration.vibrate(15);
    const cleaned = testPhoneInput.trim() || 'our 24/7 FluxFox Receptionist Line';
    await Share.share({
      message: `Need an appointment fast? Call ${cleaned} — our 24/7 FluxFox AI Receptionist books directly onto our live schedule.`,
    });
  }, [testPhoneInput]);

  const handleNativeDirectSubscribe = useCallback(async (plan: 'monthly' | 'annual') => {
    Vibration.vibrate(20);
    const sku = APPLE_SUBSCRIPTION_SKUS[plan];
    pendingPlanRef.current = { plan, supabaseAccessToken: 'cookie_session' };
    try {
      await withRetry(
        'getSubscriptions',
        () => getSubscriptions({ skus: [sku] }),
        (products) => Array.isArray(products) && products.length > 0
      );
      await requestSubscription({ sku });
    } catch (err) {
      pendingPlanRef.current = null;
      const message = err instanceof Error ? err.message : 'Unable to connect to Apple StoreKit Sandbox.';
      Alert.alert('Apple StoreKit Notice', message);
    }
  }, []);

  const handleRestorePurchases = useCallback(async () => {
    Vibration.vibrate(20);
    setRestoringPurchases(true);
    try {
      const purchases = await getAvailablePurchases();
      if (purchases.length > 0) {
        setActiveTab('console');
        webViewRef.current?.reload();
        Alert.alert(
          'Apple Purchases Found',
          `Detected ${purchases.length} StoreKit subscription record(s). Sign in on the Operator Console to sync your active entitlement.`
        );
      } else {
        Alert.alert('No Previous Purchases', 'No active FluxFox subscriptions were found on this Apple ID.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to query Apple StoreKit.';
      Alert.alert('Restore Error', msg);
    } finally {
      setRestoringPurchases(false);
    }
  }, []);

  const handleAddDispatchNote = useCallback(() => {
    const trimmed = newRuleText.trim();
    if (!trimmed) return;
    Vibration.vibrate(15);
    setShiftNotes((prev) => [trimmed, ...prev]);
    setNewRuleText('');
  }, [newRuleText]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" />

        {/* Native Tactical Top Command Header */}
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <View style={styles.angryPulseDot} />
            <Text style={styles.brandTitle}>FLUXFOX COMMAND</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                Vibration.vibrate(10);
                setActiveTab('console');
                webViewRef.current?.reload();
              }}
              style={({ pressed }) => [styles.reloadChip, pressed && styles.reloadChipPressed]}
            >
              <Text style={styles.reloadChipText}>SYNC</Text>
            </Pressable>
          </View>
        </View>

        {/* Keep WebView mounted so session state is never lost when switching native iOS tabs */}
        <View style={[styles.webviewContainer, activeTab !== 'console' && styles.hiddenPane]}>
          <WebView
            ref={webViewRef}
            source={{ uri: WEBAPP_URL }}
            style={styles.webview}
            contentMode="mobile"
            scalesPageToFit={false}
            injectedJavaScript={DISABLE_ZOOM_SCRIPT}
            onMessage={handleWebViewMessage}
            userAgent={WEBVIEW_USER_AGENT}
            applicationNameForUserAgent="FluxFoxMobileApp"
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            startInLoadingState
            allowsBackForwardNavigationGestures
            decelerationRate="normal"
            originWhitelist={['https://*']}
            setSupportMultipleWindows={false}
          />
        </View>

        {/* Native Tab 2: Live Telephony Diagnostics & Quick-Test Dialer */}
        {activeTab === 'diagnostics' && (
          <ScrollView style={styles.nativePane} contentContainerStyle={styles.nativePaneContent}>
            <View style={styles.heroCard}>
              <Text style={styles.kickerText}>NATIVE TELEPHONY & CALENDAR ENGINE</Text>
              <Text style={styles.cardHeading}>Live Receptionist Line Tester</Text>
              <Text style={styles.cardBody}>
                Verify Vapi voice-webhook latency, dial your provisioned Twilio receptionist number directly from iOS, or share your booking number with customers.
              </Text>

              <View style={styles.telemetryRow}>
                <View style={styles.telemetryBox}>
                  <Text style={styles.telemetryLabel}>DISPATCH GATEWAY</Text>
                  <Text
                    style={[
                      styles.telemetryValue,
                      pingStatus === 'online' ? styles.textEmerald : styles.textAngryRed,
                    ]}
                  >
                    {pingStatus === 'checking'
                      ? 'PROBING...'
                      : pingStatus === 'online'
                      ? 'ARMED • LIVE'
                      : 'STANDBY'}
                  </Text>
                </View>
                <View style={styles.telemetryBox}>
                  <Text style={styles.telemetryLabel}>ROUND-TRIP PING</Text>
                  <Text style={styles.telemetryValue}>
                    {pingLatencyMs !== null ? `${pingLatencyMs} ms` : '--'}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={runLiveDiagnostics}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.secondaryBtnText}>RUN LIVE WEBHOOK HEALTH CHECK</Text>
              </Pressable>
            </View>

            <View style={styles.heroCard}>
              <Text style={styles.kickerText}>DIRECT PSTN CALL TEST</Text>
              <Text style={styles.cardHeading}>Dial Your AI Receptionist</Text>
              <TextInput
                value={testPhoneInput}
                onChangeText={setTestPhoneInput}
                onFocus={() => setPhoneFocused(true)}
                onBlur={() => setPhoneFocused(false)}
                placeholder="+1 (555) 234-5678"
                placeholderTextColor="#71717a"
                keyboardType="phone-pad"
                style={[styles.angryInput, phoneFocused && styles.angryInputFocused]}
              />

              <View style={styles.buttonRow}>
                <Pressable
                  onPress={handleDialReceptionist}
                  style={({ pressed }) => [styles.primaryAngryBtn, { flex: 1 }, pressed && styles.btnPressed]}
                >
                  <Text style={styles.primaryAngryBtnText}>CALL RECEPTIONIST</Text>
                </Pressable>
                <Pressable
                  onPress={handleShareLineCard}
                  style={({ pressed }) => [styles.secondaryBtn, styles.shareBtnWidth, pressed && styles.btnPressed]}
                >
                  <Text style={styles.secondaryBtnText}>SHARE</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.heroCard}>
              <Text style={styles.kickerText}>LOCAL OPERATOR SHIFT CHECKLIST</Text>
              <Text style={styles.cardHeading}>Field Dispatch Guardrails</Text>
              <View style={styles.ruleInputRow}>
                <TextInput
                  value={newRuleText}
                  onChangeText={setNewRuleText}
                  onFocus={() => setRuleInputFocused(true)}
                  onBlur={() => setRuleInputFocused(false)}
                  placeholder="Add shift note (e.g. Emergency fee after 6 PM)..."
                  placeholderTextColor="#71717a"
                  style={[styles.angryInput, { flex: 1, marginBottom: 0 }, ruleInputFocused && styles.angryInputFocused]}
                />
                <Pressable
                  onPress={handleAddDispatchNote}
                  style={({ pressed }) => [styles.addRuleBtn, pressed && styles.btnPressed]}
                >
                  <Text style={styles.primaryAngryBtnText}>ADD</Text>
                </Pressable>
              </View>
              {shiftNotes.map((note, idx) => (
                <View key={`${note}-${idx}`} style={styles.noteItem}>
                  <View style={styles.noteBullet} />
                  <Text style={styles.noteText}>{note}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        )}

        {/* Native Tab 3: Apple StoreKit Membership & Receipt Management */}
        {activeTab === 'membership' && (
          <ScrollView style={styles.nativePane} contentContainerStyle={styles.nativePaneContent}>
            <View style={styles.heroCard}>
              <Text style={styles.kickerText}>APPLE STOREKIT ENTITLEMENT</Text>
              <Text style={styles.cardHeading}>Operator Subscription & Billing</Text>
              <Text style={styles.cardBody}>
                Subscriptions purchased on iOS are billed securely through your Apple ID via StoreKit and verified directly against FluxFox's server receipt validator.
              </Text>

              {storeProducts.length > 0 ? (
                storeProducts.map((prod) => (
                  <View key={prod.productId} style={styles.skuCard}>
                    <Text style={styles.skuTitle}>{prod.title || prod.productId}</Text>
                    <Text style={styles.skuSub}>{prod.description || '24/7 Autonomous AI Phone Receptionist & Calendar Sync'}</Text>
                  </View>
                ))
              ) : (
                <View style={styles.skuCard}>
                  <Text style={styles.skuTitle}>FluxFox Pro Operator (Monthly & Annual)</Text>
                  <Text style={styles.skuSub}>
                    Includes dedicated Twilio business phone number, 24/7 Vapi neural voice answering, and live Google Calendar booking.
                  </Text>
                </View>
              )}

              <Pressable
                onPress={() => void handleNativeDirectSubscribe('monthly')}
                style={({ pressed }) => [styles.primaryAngryBtn, { marginBottom: 10 }, pressed && styles.btnPressed]}
              >
                <Text style={styles.primaryAngryBtnText}>START 7-DAY FREE TRIAL • MONTHLY PLAN (IAP)</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleNativeDirectSubscribe('annual')}
                style={({ pressed }) => [
                  styles.primaryAngryBtn,
                  { marginBottom: 10, backgroundColor: '#b45309', borderColor: '#fbbf24' },
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.primaryAngryBtnText}>START 7-DAY FREE TRIAL • ANNUAL PLAN (SAVE 20%)</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  Vibration.vibrate(15);
                  setActiveTab('console');
                  webViewRef.current?.injectJavaScript("window.location.href = '/dashboard#billing'; true;");
                }}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.secondaryBtnText}>VIEW BILLING SECTION IN OPERATOR CONSOLE</Text>
              </Pressable>

              <Pressable
                onPress={handleRestorePurchases}
                disabled={restoringPurchases}
                style={({ pressed }) => [styles.secondaryBtn, { marginTop: 10 }, pressed && styles.btnPressed]}
              >
                <Text style={styles.secondaryBtnText}>
                  {restoringPurchases ? 'QUERYING APPLE STOREKIT...' : 'RESTORE APPLE ID PURCHASES'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  Vibration.vibrate(20);
                  setActiveTab('console');
                  webViewRef.current?.injectJavaScript(`window.location.href = '${WEBAPP_URL}/account/delete'; true;`);
                }}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { marginTop: 10, borderColor: '#dc2626', backgroundColor: 'rgba(239, 68, 68, 0.1)' },
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: '#fca5a5' }]}>
                  DELETE FLUXFOX ACCOUNT & ERASE DATA
                </Text>
              </Pressable>

              <Pressable
                onPress={() => Linking.openURL('https://apps.apple.com/account/subscriptions')}
                style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.linkText}>Manage Subscriptions in iOS Settings →</Text>
              </Pressable>
            </View>

            <View style={styles.legalLinksRow}>
              <Pressable onPress={() => Linking.openURL(`${WEBAPP_URL}/privacy`)}>
                <Text style={styles.legalLink}>Privacy Policy</Text>
              </Pressable>
              <Text style={styles.legalDivider}>•</Text>
              <Pressable onPress={() => Linking.openURL(`${WEBAPP_URL}/terms`)}>
                <Text style={styles.legalLink}>Terms of Use (EULA)</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}

        {/* Native Receipt Verification Overlay */}
        {verifyingReceipt && (
          <View style={styles.verifyingOverlay}>
            <ActivityIndicator size="large" color="#ef4444" />
            <Text style={styles.verifyingText}>VERIFYING APPLE STOREKIT RECEIPT...</Text>
          </View>
        )}

        {/* Native iOS Bottom Navigation Tab Bar */}
        <View style={styles.bottomTabBar}>
          <Pressable
            onPress={() => {
              Vibration.vibrate(10);
              setActiveTab('console');
            }}
            style={[styles.tabButton, activeTab === 'console' && styles.tabButtonActive]}
          >
            <Text style={[styles.tabLabel, activeTab === 'console' && styles.tabLabelActive]}>
              CONSOLE
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              Vibration.vibrate(10);
              setActiveTab('diagnostics');
            }}
            style={[styles.tabButton, activeTab === 'diagnostics' && styles.tabButtonActive]}
          >
            <Text style={[styles.tabLabel, activeTab === 'diagnostics' && styles.tabLabelActive]}>
              LINE TESTER
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              Vibration.vibrate(10);
              setActiveTab('membership');
            }}
            style={[styles.tabButton, activeTab === 'membership' && styles.tabButtonActive]}
          >
            <Text style={[styles.tabLabel, activeTab === 'membership' && styles.tabLabelActive]}>
              MEMBERSHIP
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const ZINC_950 = '#09090b';
const ANGRY_RED = '#ef4444';

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: ZINC_950,
  },
  topBar: {
    height: 46,
    backgroundColor: '#0c0c0f',
    borderBottomWidth: 1,
    borderBottomColor: '#27272a',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  angryPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: ANGRY_RED,
  },
  brandTitle: {
    color: '#fafafa',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reloadChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#dc2626',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
  },
  reloadChipPressed: {
    backgroundColor: 'rgba(239, 68, 68, 0.28)',
  },
  reloadChipText: {
    color: '#fca5a5',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  webviewContainer: {
    flex: 1,
    backgroundColor: ZINC_950,
  },
  hiddenPane: {
    display: 'none',
  },
  webview: {
    flex: 1,
    backgroundColor: ZINC_950,
  },
  nativePane: {
    flex: 1,
    backgroundColor: ZINC_950,
  },
  nativePaneContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  heroCard: {
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: '#27272a',
    borderRadius: 14,
    padding: 16,
  },
  kickerText: {
    color: ANGRY_RED,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 4,
  },
  cardHeading: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  cardBody: {
    color: '#a1a1aa',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  telemetryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  telemetryBox: {
    flex: 1,
    backgroundColor: '#09090b',
    borderWidth: 1,
    borderColor: '#27272a',
    borderRadius: 10,
    padding: 12,
  },
  telemetryLabel: {
    color: '#71717a',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  telemetryValue: {
    color: '#f4f4f5',
    fontSize: 14,
    fontWeight: '900',
  },
  textEmerald: {
    color: '#34d399',
  },
  textAngryRed: {
    color: ANGRY_RED,
  },
  angryInput: {
    backgroundColor: '#09090b',
    borderWidth: 2,
    borderColor: '#27272a',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 12,
  },
  angryInputFocused: {
    borderColor: ANGRY_RED,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryAngryBtn: {
    backgroundColor: '#dc2626',
    borderWidth: 1,
    borderColor: '#f87171',
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryAngryBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  secondaryBtn: {
    backgroundColor: '#18181b',
    borderWidth: 1,
    borderColor: '#3f3f46',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnWidth: {
    paddingHorizontal: 18,
  },
  secondaryBtnText: {
    color: '#e4e4e7',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  btnPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  ruleInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 12,
  },
  addRuleBtn: {
    backgroundColor: '#dc2626',
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  noteItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#1f1f23',
  },
  noteBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: ANGRY_RED,
  },
  noteText: {
    color: '#d4d4d8',
    fontSize: 13,
    flex: 1,
  },
  skuCard: {
    backgroundColor: '#09090b',
    borderWidth: 1,
    borderColor: '#27272a',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  skuTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  skuSub: {
    color: '#a1a1aa',
    fontSize: 12,
    lineHeight: 17,
  },
  linkRow: {
    marginTop: 14,
    alignItems: 'center',
  },
  linkText: {
    color: '#f87171',
    fontSize: 12,
    fontWeight: '700',
  },
  legalLinksRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  legalLink: {
    color: '#71717a',
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  legalDivider: {
    color: '#52525b',
  },
  verifyingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(9, 9, 11, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  verifyingText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  bottomTabBar: {
    flexDirection: 'row',
    backgroundColor: '#0c0c0f',
    borderTopWidth: 1,
    borderTopColor: '#27272a',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabButtonActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderColor: ANGRY_RED,
  },
  tabLabel: {
    color: '#71717a',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  tabLabelActive: {
    color: '#ffffff',
  },
});
