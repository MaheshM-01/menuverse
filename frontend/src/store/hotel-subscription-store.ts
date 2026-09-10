import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface FeatureModule {
  id: string;
  name: string;
  description: string;
  iconName: string;
  requiredTier: "FREE" | "PRO" | "ENTERPRISE";
  monthlyPriceINR: number;
  benefits: string[];
}

export const HOTEL_MODULE_CATALOG: Record<string, FeatureModule> = {
  floor: {
    id: "floor",
    name: "Interactive Floor Plan",
    description: "Live table status, guest seating & real-time occupancy map",
    iconName: "LayoutGrid",
    requiredTier: "FREE",
    monthlyPriceINR: 0,
    benefits: ["Real-time table occupancy tracking", "Custom floor layout designer", "Multi-section floor support"],
  },
  kitchen: {
    id: "kitchen",
    name: "Kitchen Display System (KDS)",
    description: "Digital chef kanban board & station order routing",
    iconName: "ChefHat",
    requiredTier: "PRO",
    monthlyPriceINR: 999,
    benefits: ["Real-time order ticket sync", "Station-wise ticket routing", "Prep time analytics & learning"],
  },
  payments: {
    id: "payments",
    name: "Billing & Payment Engine",
    description: "GST tax engine, UPI QR generation & 3-way bill splitting",
    iconName: "CreditCard",
    requiredTier: "PRO",
    monthlyPriceINR: 1499,
    benefits: ["Instant dynamic UPI QR code generation", "Automatic CGST/SGST calculation", "Thermal POS receipt printing & SendGrid email receipts"],
  },
  menu: {
    id: "menu",
    name: "Menu Manager",
    description: "Digital dish catalog, 3D model generator & category sorting",
    iconName: "UtensilsCrossed",
    requiredTier: "FREE",
    monthlyPriceINR: 0,
    benefits: ["NVIDIA TRELLIS 3D/AR model generation", "Nutritional & dietary tag management", "Live stock availability toggle"],
  },
  analytics: {
    id: "analytics",
    name: "AI Analytics & Forecasting",
    description: "ML demand forecasting, wait-time predictor & revenue insights",
    iconName: "BarChart3",
    requiredTier: "ENTERPRISE",
    monthlyPriceINR: 2499,
    benefits: ["ML demand forecasting engine", "Dish popularity & waste prediction", "Peak hour traffic & CLV insights"],
  },
  customers: {
    id: "customers",
    name: "Customer CRM & Loyalty",
    description: "Customer profiles, visit history & automated retention messaging",
    iconName: "Users",
    requiredTier: "PRO",
    monthlyPriceINR: 999,
    benefits: ["Customer dining preferences & allergies", "Automated re-engagement SMS", "VIP customer tagging"],
  },
  qr: {
    id: "qr",
    name: "QR Codes & Table Ordering",
    description: "Table QR generator & contactless digital menu scanning",
    iconName: "QrCode",
    requiredTier: "FREE",
    monthlyPriceINR: 0,
    benefits: ["High-res printable table QR codes", "Contactless guest ordering", "Custom brand color QR styling"],
  },
  recipes: {
    id: "recipes",
    name: "Recipe & BOM Management",
    description: "Yield-aware recipe costing, Mandi OCR invoice sync & daily expense ledger",
    iconName: "BookOpen",
    requiredTier: "PRO",
    monthlyPriceINR: 1299,
    benefits: [
      "Yield-aware recipe Bill of Materials",
      "Zero-cost client-side Mandi OCR parser",
      "Automated 86'd dish lock on zero stock",
      "Daily Mandi expense & kitchen margin ledger",
    ],
  },
  offers: {
    id: "offers",
    name: "VIP Offers & Promotions",
    description: "Custom discount campaigns, QR promos & seasonal offer banners",
    iconName: "Tag",
    requiredTier: "PRO",
    monthlyPriceINR: 799,
    benefits: ["Dynamic promo code engine", "Time-based happy hour discounts", "Guest QR popup banners"],
  },
};

interface HotelSubscriptionState {
  activePlan: "FREE" | "PRO" | "ENTERPRISE";
  subscribedAddons: string[];
  enabledFeatures: Record<string, boolean>;
  modalFeature: FeatureModule | null;
  
  // Selectors & Actions
  isSubscribed: (featureId: string) => boolean;
  isEnabled: (featureId: string) => boolean;
  toggleFeature: (featureId: string) => { success: boolean; requiresSubscription?: boolean };
  subscribeToFeature: (featureId: string) => void;
  upgradePlan: (plan: "PRO" | "ENTERPRISE") => void;
  openSubscribeModal: (feature: FeatureModule) => void;
  closeSubscribeModal: () => void;
}

export const useHotelSubscriptionStore = create<HotelSubscriptionState>()(
  persist(
    (set, get) => ({
      activePlan: "PRO",
      subscribedAddons: ["floor", "kitchen", "payments", "menu", "recipes", "customers", "qr", "offers"],
      enabledFeatures: {
        floor: true,
        kitchen: true,
        payments: true,
        menu: true,
        recipes: true,
        analytics: false,
        customers: true,
        qr: true,
        offers: true,
      },
      modalFeature: null,

      isSubscribed: (featureId: string) => {
        const state = get();
        const moduleConfig = HOTEL_MODULE_CATALOG[featureId];
        if (!moduleConfig) return true;

        if (moduleConfig.requiredTier === "FREE") return true;
        if (state.activePlan === "ENTERPRISE") return true;
        if (state.activePlan === "PRO" && moduleConfig.requiredTier === "PRO") return true;

        return state.subscribedAddons.includes(featureId);
      },

      isEnabled: (featureId: string) => {
        const state = get();
        if (!state.isSubscribed(featureId)) return false;
        // If not explicitly disabled (false), default to true
        return state.enabledFeatures[featureId] ?? true;
      },

      toggleFeature: (featureId: string) => {
        const state = get();
        const moduleConfig = HOTEL_MODULE_CATALOG[featureId];
        const currentlyEnabled = state.enabledFeatures[featureId] ?? false;

        // Turning OFF is always allowed if currently enabled
        if (currentlyEnabled) {
          set((prev) => ({
            enabledFeatures: {
              ...prev.enabledFeatures,
              [featureId]: false,
            },
          }));
          return { success: true };
        }

        // Turning ON requires subscription check
        if (!state.isSubscribed(featureId)) {
          if (moduleConfig) {
            get().openSubscribeModal(moduleConfig);
          }
          return { success: false, requiresSubscription: true };
        }

        // Subscribed -> turn ON
        set((prev) => ({
          enabledFeatures: {
            ...prev.enabledFeatures,
            [featureId]: true,
          },
        }));
        return { success: true };
      },

      subscribeToFeature: (featureId: string) => {
        set((state) => ({
          subscribedAddons: state.subscribedAddons.includes(featureId)
            ? state.subscribedAddons
            : [...state.subscribedAddons, featureId],
          enabledFeatures: {
            ...state.enabledFeatures,
            [featureId]: true,
          },
          modalFeature: null,
        }));
      },

      upgradePlan: (plan: "PRO" | "ENTERPRISE") => {
        set((state) => {
          const newAddons = [...state.subscribedAddons];
          const newEnabled = { ...state.enabledFeatures };

          Object.values(HOTEL_MODULE_CATALOG).forEach((mod) => {
            if (
              plan === "ENTERPRISE" ||
              (plan === "PRO" && mod.requiredTier !== "ENTERPRISE")
            ) {
              if (!newAddons.includes(mod.id)) newAddons.push(mod.id);
              newEnabled[mod.id] = true;
            }
          });

          return {
            activePlan: plan,
            subscribedAddons: newAddons,
            enabledFeatures: newEnabled,
            modalFeature: null,
          };
        });
      },

      openSubscribeModal: (feature: FeatureModule) => {
        set({ modalFeature: feature });
      },

      closeSubscribeModal: () => {
        set({ modalFeature: null });
      },
    }),
    {
      name: "hotel-subscription-storage",
    }
  )
);
