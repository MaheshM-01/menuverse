/**
 * KOT Multi-Language Internationalization (i18n) Engine
 * Designed for Diverse Kitchen Staff: English, Tamil (தமிழ்), Hindi (हिन्दी).
 * Part of 4D MenuKit Release 2 (Intelligence & Scale).
 */

export type LanguageCode = 'en' | 'ta' | 'hi';

export interface Translations {
  // Navigation & Headers
  kds_title: string;
  expo_title: string;
  station: string;
  table: string;
  ticket: string;
  all_stations: string;
  active_tickets: string;
  queue_depth: string;
  priority_normal: string;
  priority_rush: string;
  priority_vip: string;

  // Ticket Status
  status_queued: string;
  status_in_progress: string;
  status_ready: string;
  status_bumped: string;
  status_cancelled: string;
  allergen_alert: string;

  // Chef Actions
  btn_start_prep: string;
  btn_mark_ready: string;
  btn_bump_ticket: string;
  btn_recall: string;
  btn_eighty_six: string;
  btn_hold: string;
  btn_fire: string;

  // Alerts & Timing
  target_prep: string;
  delayed: string;
  elapsed: string;
  mins: string;
  seconds: string;
  on_time: string;
  overdue: string;

  // Offline Sync
  status_online: string;
  status_offline: string;
  status_syncing: string;
  queued_actions: string;

  // Stations
  station_grill: string;
  station_tandoor: string;
  station_curry: string;
  station_beverage: string;
  station_dessert: string;
  station_expo: string;
}

export const DICTIONARY: Record<LanguageCode, Translations> = {
  en: {
    kds_title: 'Kitchen Display System (KDS)',
    expo_title: 'Expo Master Pass',
    station: 'Station',
    table: 'Table',
    ticket: 'Ticket',
    all_stations: 'All Stations',
    active_tickets: 'Active Tickets',
    queue_depth: 'Queue Depth',
    priority_normal: 'Normal',
    priority_rush: 'RUSH',
    priority_vip: 'VIP',

    status_queued: 'Queued',
    status_in_progress: 'In Progress',
    status_ready: 'Ready',
    status_bumped: 'Bumped',
    status_cancelled: 'Cancelled',
    allergen_alert: 'Allergen Alert',

    btn_start_prep: 'Start Prep',
    btn_mark_ready: 'Mark Ready',
    btn_bump_ticket: 'Bump Ticket',
    btn_recall: 'Recall',
    btn_eighty_six: '86 Out of Stock',
    btn_hold: 'Hold',
    btn_fire: 'Fire',

    target_prep: 'Target Prep',
    delayed: 'Delayed',
    elapsed: 'Elapsed',
    mins: 'm',
    seconds: 's',
    on_time: 'On Track',
    overdue: 'Overdue',

    status_online: 'Online',
    status_offline: 'Offline Mode',
    status_syncing: 'Syncing...',
    queued_actions: 'Queued Actions',

    station_grill: 'Grill & Fryer',
    station_tandoor: 'Tandoor & Bread',
    station_curry: 'Curry & Gravy',
    station_beverage: 'Beverage & Bar',
    station_dessert: 'Dessert & Cold',
    station_expo: 'Expo Master Pass',
  },
  ta: {
    kds_title: 'சமையலறை காட்சி திரை (KDS)',
    expo_title: 'எக்ஸ்போ மாஸ்டர் பாஸ்',
    station: 'பிரிவு',
    table: 'மேஜை',
    ticket: 'சீட்டு',
    all_stations: 'அனைத்து பிரிவுகள்',
    active_tickets: 'செயலில் உள்ள சீட்டுகள்',
    queue_depth: 'வரிசை அளவு',
    priority_normal: 'சாதாரணம்',
    priority_rush: 'அவசரம்',
    priority_vip: 'வி.ஐ.பி',

    status_queued: 'வரிசையில்',
    status_in_progress: 'சமைக்கப்படுகிறது',
    status_ready: 'தயார்',
    status_bumped: 'முடிக்கப்பட்டது',
    status_cancelled: 'ரத்து',
    allergen_alert: 'ஒவ்வாமை எச்சரிக்கை',

    btn_start_prep: 'சமையல் தொடங்கு',
    btn_mark_ready: 'தயார் செய்',
    btn_bump_ticket: 'டிக்கெட் முடி',
    btn_recall: 'மீட்டெடு',
    btn_eighty_six: '86 கையிருப்பு இல்லை',
    btn_hold: 'நிறுத்து',
    btn_fire: 'உடனே செய்',

    target_prep: 'இலக்கு நேரம்',
    delayed: 'தாமதம்',
    elapsed: 'கடந்த நேரம்',
    mins: 'நி',
    seconds: 'வி',
    on_time: 'நேரத்தில்',
    overdue: 'தாமதமானது',

    status_online: 'இணைப்பில் உள்ளது',
    status_offline: 'ஆஃப்லைன் முறை',
    status_syncing: 'ஒத்திசைவு நடக்கிறது...',
    queued_actions: 'காத்திருக்கும் செயல்கள்',

    station_grill: 'கிரில் & பொரிப்பகம்',
    station_tandoor: 'தந்தூரி & ரொட்டி',
    station_curry: 'குழம்பு & கிரேவி',
    station_beverage: 'பானங்கள் & பார்',
    station_dessert: 'இனிப்புகள்',
    station_expo: 'எக்ஸ்போ மாஸ்டர் பாஸ்',
  },
  hi: {
    kds_title: 'रसोई डिस्प्ले सिस्टम (KDS)',
    expo_title: 'एक्सपो मास्टर पास',
    station: 'स्टेशन',
    table: 'मेज',
    ticket: 'पर्ची',
    all_stations: 'सभी स्टेशन',
    active_tickets: 'सक्रिय पर्चियां',
    queue_depth: 'कतार की गहराई',
    priority_normal: 'सामान्य',
    priority_rush: 'जल्दी',
    priority_vip: 'वीआईपी',

    status_queued: 'कतार में',
    status_in_progress: 'तैयार हो रहा है',
    status_ready: 'तैयार है',
    status_bumped: 'भेज दिया',
    status_cancelled: 'रद्द',
    allergen_alert: 'एलर्जी चेतावनी',

    btn_start_prep: 'तैयारी शुरू करें',
    btn_mark_ready: 'तैयार मार्क करें',
    btn_bump_ticket: 'टिकट हटाएं',
    btn_recall: 'वापस लाएं',
    btn_eighty_six: '86 स्टॉक समाप्त',
    btn_hold: 'रोकें',
    btn_fire: 'फायर करें',

    target_prep: 'लक्षित समय',
    delayed: 'विलंब',
    elapsed: 'बीता समय',
    mins: 'मि',
    seconds: 'से',
    on_time: 'सही समय',
    overdue: 'देरी हो गई',

    status_online: 'ऑनलाइन',
    status_offline: 'ऑफ़लाइन मोड',
    status_syncing: 'सिंक हो रहा है...',
    queued_actions: 'कतारबद्ध क्रियाएं',

    station_grill: 'ग्रिल और फ्रायर',
    station_tandoor: 'तंदूर और रोटी',
    station_curry: 'करी और ग्रेवी',
    station_beverage: 'पेय और बार',
    station_dessert: 'मिठाई और कोल्ड',
    station_expo: 'एक्सपो मास्टर पास',
  },
};

class KOTI18n {
  private currentLang: LanguageCode = 'en';
  private listeners: Array<(lang: LanguageCode) => void> = [];

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('kot_language') as LanguageCode;
      if (saved && (saved === 'en' || saved === 'ta' || saved === 'hi')) {
        this.currentLang = saved;
      }
    }
  }

  public getLanguage(): LanguageCode {
    return this.currentLang;
  }

  public setLanguage(lang: LanguageCode) {
    this.currentLang = lang;
    if (typeof window !== 'undefined') {
      localStorage.setItem('kot_language', lang);
    }
    this.listeners.forEach((l) => l(lang));
  }

  public subscribe(callback: (lang: LanguageCode) => void): () => void {
    this.listeners.push(callback);
    callback(this.currentLang);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  public t(key: keyof Translations): string {
    return DICTIONARY[this.currentLang][key] || DICTIONARY['en'][key] || key;
  }

  public getStationName(stationKey: string): string {
    const key = stationKey.toLowerCase();
    if (key.includes('grill') || key.includes('fryer')) return this.t('station_grill');
    if (key.includes('tandoor') || key.includes('bread')) return this.t('station_tandoor');
    if (key.includes('curry') || key.includes('gravy')) return this.t('station_curry');
    if (key.includes('beverage') || key.includes('bar')) return this.t('station_beverage');
    if (key.includes('dessert') || key.includes('cold')) return this.t('station_dessert');
    if (key.includes('expo')) return this.t('station_expo');
    return stationKey;
  }
}

export const kotI18n = new KOTI18n();
export default kotI18n;
