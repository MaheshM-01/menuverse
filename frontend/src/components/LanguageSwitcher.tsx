/**
 * LanguageSwitcher — Dropdown for changing app language.
 * ISOLATED COMPONENT — Placed in TenantCustomerLayout header.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Globe } from "lucide-react";
import {
  getLocale,
  setLocale,
  getAvailableLocales,
  type SupportedLocale,
} from "../lib/i18n";

interface LanguageSwitcherProps {
  onLocaleChange?: (locale: SupportedLocale) => void;
}

export default function LanguageSwitcher({ onLocaleChange }: LanguageSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentLocale, setCurrentLocale] = useState<SupportedLocale>(getLocale());
  const locales = getAvailableLocales();
  const current = locales.find((l) => l.code === currentLocale);

  const handleSelect = (code: SupportedLocale) => {
    setLocale(code);
    setCurrentLocale(code);
    setIsOpen(false);
    onLocaleChange?.(code);
    // Reload to apply translations
    window.location.reload();
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-white/5 text-[var(--color-text-muted)] cursor-pointer transition-colors"
        title="Change Language"
      >
        <Globe size={16} />
        <span className="text-xs font-medium">{current?.flag}</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-1 glass rounded-xl border border-white/10 shadow-2xl z-50 overflow-hidden min-w-[140px]"
          >
            {locales.map((locale) => (
              <button
                key={locale.code}
                onClick={() => handleSelect(locale.code)}
                className={`w-full text-left px-3 py-2.5 text-xs flex items-center gap-2.5 cursor-pointer transition-colors ${
                  currentLocale === locale.code
                    ? "bg-purple-500/15 text-purple-300 font-semibold"
                    : "text-gray-300 hover:bg-white/5"
                }`}
              >
                <span className="text-base">{locale.flag}</span>
                <span>{locale.name}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
