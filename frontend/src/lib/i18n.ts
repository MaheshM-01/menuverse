/**
 * i18n Engine — Lightweight multi-language support.
 * Supports English, Tamil, Hindi with auto-detect from browser locale.
 * ISOLATED MODULE — does not modify any existing files.
 */

export type SupportedLocale = "en" | "ta" | "hi";

interface Translations {
  [key: string]: string;
}

// Translation dictionaries
const translations: Record<SupportedLocale, Translations> = {
  en: {
    // Landing
    "welcome": "Welcome",
    "good_morning": "Good Morning",
    "good_afternoon": "Good Afternoon",
    "good_evening": "Good Evening",
    "good_night": "Good Night",
    "select_mode": "Select mode to begin",
    "dine_in": "Dine-In",
    "takeaway": "Takeaway",
    "pre_book": "Pre-Book",
    "your_name": "Your Name",
    "phone_optional": "Phone (optional)",
    "start_ordering": "Start Ordering",

    // Menu
    "search_dishes": "Search dishes, ingredients...",
    "all": "All",
    "add": "Add",
    "added": "Added!",
    "view_3d": "3D View",
    "veg": "Veg",
    "non_veg": "Non-Veg",
    "spicy": "Spicy",
    "mild": "Mild",
    "high_protein": "High Protein",

    // Cart
    "cart": "Cart",
    "place_order": "Place Order",
    "your_order": "Your Order",
    "total": "Total",
    "empty_cart": "Your cart is empty",

    // Orders
    "orders": "Orders",
    "order_placed": "Order Placed",
    "preparing": "Preparing",
    "served": "Served",

    // Pay
    "pay": "Pay",
    "payment": "Payment",
    "cash": "Cash",
    "upi": "UPI",

    // Review
    "review": "Review",
    "rate_experience": "Rate your experience",
    "submit_review": "Submit Review",

    // Common
    "menu": "Menu",
    "loading": "Loading...",
    "error": "Something went wrong",
    "retry": "Try Again",
    "logout": "End Session",
  },

  ta: {
    // Landing
    "welcome": "வரவேற்கிறோம்",
    "good_morning": "காலை வணக்கம்",
    "good_afternoon": "மதிய வணக்கம்",
    "good_evening": "மாலை வணக்கம்",
    "good_night": "இரவு வணக்கம்",
    "select_mode": "தொடங்க ஒரு முறையைத் தேர்ந்தெடுக்கவும்",
    "dine_in": "உள்ளே சாப்பிட",
    "takeaway": "பார்சல்",
    "pre_book": "முன்பதிவு",
    "your_name": "உங்கள் பெயர்",
    "phone_optional": "தொலைபேசி (விருப்பம்)",
    "start_ordering": "ஆர்டர் செய்யுங்கள்",

    // Menu
    "search_dishes": "உணவுகளைத் தேடுங்கள்...",
    "all": "அனைத்தும்",
    "add": "சேர்",
    "added": "சேர்க்கப்பட்டது!",
    "view_3d": "3D பார்வை",
    "veg": "சைவம்",
    "non_veg": "அசைவம்",
    "spicy": "காரம்",
    "mild": "மைல்ட்",
    "high_protein": "அதிக புரதம்",

    // Cart
    "cart": "கார்ட்",
    "place_order": "ஆர்டர் செய்",
    "your_order": "உங்கள் ஆர்டர்",
    "total": "மொத்தம்",
    "empty_cart": "கார்ட் காலியாக உள்ளது",

    // Orders
    "orders": "ஆர்டர்கள்",
    "order_placed": "ஆர்டர் செய்யப்பட்டது",
    "preparing": "தயாரிக்கிறது",
    "served": "பரிமாறப்பட்டது",

    // Pay
    "pay": "பணம் செலுத்து",
    "payment": "கட்டணம்",
    "cash": "பணம்",
    "upi": "UPI",

    // Review
    "review": "மதிப்பாய்வு",
    "rate_experience": "உங்கள் அனுபவத்தை மதிப்பிடுங்கள்",
    "submit_review": "மதிப்பாய்வு அனுப்பு",

    // Common
    "menu": "மெனு",
    "loading": "ஏற்றுகிறது...",
    "error": "ஏதோ தவறு ஏற்பட்டது",
    "retry": "மீண்டும் முயற்சி",
    "logout": "அமர்வை முடி",
  },

  hi: {
    // Landing
    "welcome": "स्वागत है",
    "good_morning": "सुप्रभात",
    "good_afternoon": "नमस्कार",
    "good_evening": "शुभ संध्या",
    "good_night": "शुभ रात्रि",
    "select_mode": "शुरू करने के लिए एक मोड चुनें",
    "dine_in": "डाइन-इन",
    "takeaway": "टेकअवे",
    "pre_book": "प्री-बुक",
    "your_name": "आपका नाम",
    "phone_optional": "फ़ोन (वैकल्पिक)",
    "start_ordering": "ऑर्डर करना शुरू करें",

    // Menu
    "search_dishes": "व्यंजन खोजें...",
    "all": "सभी",
    "add": "जोड़ें",
    "added": "जोड़ा गया!",
    "view_3d": "3D दृश्य",
    "veg": "शाकाहारी",
    "non_veg": "मांसाहारी",
    "spicy": "तीखा",
    "mild": "हल्का",
    "high_protein": "उच्च प्रोटीन",

    // Cart
    "cart": "कार्ट",
    "place_order": "ऑर्डर करें",
    "your_order": "आपका ऑर्डर",
    "total": "कुल",
    "empty_cart": "कार्ट खाली है",

    // Orders
    "orders": "ऑर्डर",
    "order_placed": "ऑर्डर दिया गया",
    "preparing": "तैयार हो रहा है",
    "served": "परोसा गया",

    // Pay
    "pay": "भुगतान",
    "payment": "भुगतान",
    "cash": "नकद",
    "upi": "UPI",

    // Review
    "review": "समीक्षा",
    "rate_experience": "अपने अनुभव को रेट करें",
    "submit_review": "समीक्षा सबमिट करें",

    // Common
    "menu": "मेनू",
    "loading": "लोड हो रहा है...",
    "error": "कुछ गलत हो गया",
    "retry": "पुनः प्रयास करें",
    "logout": "सत्र समाप्त करें",
  },
};

// Get/Set locale from localStorage
const LOCALE_KEY = "menukit_locale";

export function getLocale(): SupportedLocale {
  try {
    const stored = localStorage.getItem(LOCALE_KEY) as SupportedLocale;
    if (stored && translations[stored]) return stored;
  } catch {}

  // Auto-detect from browser
  const browserLang = navigator.language.split("-")[0].toLowerCase();
  if (browserLang === "ta") return "ta";
  if (browserLang === "hi") return "hi";
  return "en";
}

export function setLocale(locale: SupportedLocale): void {
  try {
    localStorage.setItem(LOCALE_KEY, locale);
  } catch {}
}

/**
 * Translate a key to the current locale.
 */
export function t(key: string, locale?: SupportedLocale): string {
  const lang = locale || getLocale();
  return translations[lang]?.[key] || translations.en[key] || key;
}

/**
 * Get all available locales with display names.
 */
export function getAvailableLocales(): { code: SupportedLocale; name: string; flag: string }[] {
  return [
    { code: "en", name: "English", flag: "🇬🇧" },
    { code: "ta", name: "தமிழ்", flag: "🇮🇳" },
    { code: "hi", name: "हिन्दी", flag: "🇮🇳" },
  ];
}
