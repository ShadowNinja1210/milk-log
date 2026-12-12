import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const en = {
  appName: 'Milk Log',
  signInGoogle: 'Sign in with Google (milkman)',
  haveCode: 'I have an invite code',
  codePlaceholder: 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX',
  enterCode: 'Enter your invite code',
  continue: 'Continue',
  signOut: 'Sign out',
  language: 'हिन्दी',
  invalidCode: 'Code not valid or expired. Ask your milkman for a new one.',
  tooManyAttempts: 'Too many wrong attempts. Please wait 15 minutes.',
  alreadyLinked: 'This account is already linked.',
  genericError: 'Something went wrong. Please try again.',
  noAccess: 'This account has no access yet',
  noAccessHelp: 'Ask your milkman for an invite code, or sign in as the milkman.',
  today: 'Today',
  customers: 'Customers',
  generateList: 'Create list from daily orders',
  generated: 'Added {n} deliveries',
  approveAll: 'Approve all',
  notReviewed: 'Not reviewed',
  approved: 'Approved',
  editedByCustomer: 'Changed by customer',
  autoLogged: 'Auto',
  noDeliveries: 'No deliveries for this day yet.',
  total: 'Total',
  history: 'History',
  changedAt: 'Changed',
  by: 'by',
  addCustomer: 'Add customer',
  name: 'Name',
  flatNo: 'Flat / house / plot no.',
  phone: 'Phone (optional)',
  save: 'Save',
  cancel: 'Cancel',
  search: 'Search name or flat',
  dailyOrder: 'Daily order',
  inviteCode: 'Invite code',
  makeInvite: 'Create invite code',
  inviteShown: 'Share this once. It works one time and expires in 48 hours.',
  copy: 'Copy',
  copied: 'Copied',
  duplicateCustomer: 'A customer with this name and flat already exists.',
  products: 'Products',
  upcoming: 'Upcoming deliveries',
  cutoffPassed: 'Closed',
  changeBefore: 'Change before {t}',
  myDailyOrder: 'My daily order',
  offline: 'Offline — changes will sync when you are back online',
  pending: 'Waiting to sync',
  loading: 'Loading…',
  retry: 'Retry',
  litres: 'L',
  qtyUnit: '{q} {u}',
  noProducts: 'No products yet.',
  noCustomers: 'No customers yet.',
  routeOrder: 'Route order',
  settings: 'Settings',
  signOutWarn: 'After signing out you will need a new invite code from your milkman to log in again.',
} as const;

export type TKey = keyof typeof en;

const hi: Record<TKey, string> = {
  appName: 'मिल्क लॉग',
  signInGoogle: 'Google से साइन इन करें (दूधवाला)',
  haveCode: 'मेरे पास इनवाइट कोड है',
  codePlaceholder: 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX',
  enterCode: 'अपना इनवाइट कोड डालें',
  continue: 'आगे बढ़ें',
  signOut: 'साइन आउट',
  language: 'English',
  invalidCode: 'कोड गलत है या समाप्त हो गया है। दूधवाले से नया कोड मांगें।',
  tooManyAttempts: 'बहुत ज़्यादा गलत कोशिशें। कृपया 15 मिनट बाद कोशिश करें।',
  alreadyLinked: 'यह अकाउंट पहले से जुड़ा हुआ है।',
  genericError: 'कुछ गड़बड़ हो गई। कृपया दोबारा कोशिश करें।',
  noAccess: 'इस अकाउंट को अभी एक्सेस नहीं मिला है',
  noAccessHelp: 'दूधवाले से इनवाइट कोड मांगें, या दूधवाले के रूप में साइन इन करें।',
  today: 'आज',
  customers: 'ग्राहक',
  generateList: 'रोज़ के ऑर्डर से लिस्ट बनाएँ',
  generated: '{n} डिलीवरी जोड़ी गईं',
  approveAll: 'सब मंज़ूर करें',
  notReviewed: 'जाँच बाकी',
  approved: 'मंज़ूर',
  editedByCustomer: 'ग्राहक ने बदला',
  autoLogged: 'ऑटो',
  noDeliveries: 'इस दिन की कोई डिलीवरी नहीं है।',
  total: 'कुल',
  history: 'इतिहास',
  changedAt: 'बदला',
  by: 'द्वारा',
  addCustomer: 'ग्राहक जोड़ें',
  name: 'नाम',
  flatNo: 'फ्लैट / मकान / प्लॉट नं.',
  phone: 'फ़ोन (वैकल्पिक)',
  save: 'सहेजें',
  cancel: 'रद्द करें',
  search: 'नाम या फ्लैट खोजें',
  dailyOrder: 'रोज़ का ऑर्डर',
  inviteCode: 'इनवाइट कोड',
  makeInvite: 'इनवाइट कोड बनाएँ',
  inviteShown: 'इसे एक बार ही शेयर करें। यह एक बार चलेगा और 48 घंटे में समाप्त हो जाएगा।',
  copy: 'कॉपी',
  copied: 'कॉपी हो गया',
  duplicateCustomer: 'इस नाम और फ्लैट का ग्राहक पहले से है।',
  products: 'प्रोडक्ट',
  upcoming: 'आने वाली डिलीवरी',
  cutoffPassed: 'बंद',
  changeBefore: '{t} से पहले बदलें',
  myDailyOrder: 'मेरा रोज़ का ऑर्डर',
  offline: 'ऑफ़लाइन — इंटरनेट आने पर बदलाव सिंक होंगे',
  pending: 'सिंक होना बाकी',
  loading: 'लोड हो रहा है…',
  retry: 'दोबारा कोशिश करें',
  litres: 'लीटर',
  qtyUnit: '{q} {u}',
  noProducts: 'अभी कोई प्रोडक्ट नहीं है।',
  noCustomers: 'अभी कोई ग्राहक नहीं है।',
  routeOrder: 'रूट क्रम',
  settings: 'सेटिंग्स',
  signOutWarn: 'साइन आउट के बाद दोबारा लॉगिन करने के लिए दूधवाले से नया इनवाइट कोड लेना पड़ेगा।',
};

export type Lang = 'en' | 'hi';
const dict: Record<Lang, Record<TKey, string>> = { en, hi };

type Ctx = { lang: Lang; setLang: (l: Lang) => void; toggle: () => void; t: (k: TKey, vars?: Record<string, string | number>) => string };
const I18nContext = createContext<Ctx | null>(null);
const STORE_KEY = 'milklog.lang';

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('hi');

  useEffect(() => {
    AsyncStorage.getItem(STORE_KEY).then((v) => { if (v === 'en' || v === 'hi') setLangState(v); }).catch(() => {});
  }, []);

  const setLang = useCallback((l: Lang) => { setLangState(l); AsyncStorage.setItem(STORE_KEY, l).catch(() => {}); }, []);
  const toggle = useCallback(() => setLang(lang === 'hi' ? 'en' : 'hi'), [lang, setLang]);
  const t = useCallback((k: TKey, vars?: Record<string, string | number>) => {
    let s = dict[lang][k] ?? en[k];
    if (vars) for (const [name, val] of Object.entries(vars)) s = s.replace(`{${name}}`, String(val));
    return s;
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, toggle, t }), [lang, setLang, toggle, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(I18nContext);
  if (!c) throw new Error('I18nProvider missing');
  return c;
}
