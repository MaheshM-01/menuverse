/**
 * SearchAutoComplete — Dropdown auto-complete for menu search.
 * Shows fuzzy suggestions + popular searches.
 * ISOLATED COMPONENT — Does NOT modify MenuPage internals.
 */

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, TrendingUp, Clock, X } from "lucide-react";
import {
  getSearchSuggestions,
  getPopularSearches,
  trackSearch,
} from "../lib/fuzzy-search";
import type { DishResponse } from "../lib/types";

interface SearchAutoCompleteProps {
  allDishes: DishResponse[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onDishSelect?: (dishId: string) => void;
}

export default function SearchAutoComplete({
  allDishes,
  searchQuery,
  onSearchChange,
  onDishSelect,
}: SearchAutoCompleteProps) {
  const [showDropdown, setShowDropdown] = useState(false);
  const [suggestions, setSuggestions] = useState<
    { name: string; id: string; score: number }[]
  >([]);
  const [popularSearches, setPopularSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPopularSearches(getPopularSearches(5));
  }, []);

  useEffect(() => {
    if (searchQuery.length >= 2) {
      const results = getSearchSuggestions(searchQuery, allDishes, 6);
      setSuggestions(results);
      setShowDropdown(results.length > 0);
    } else if (searchQuery.length === 0 && showDropdown) {
      setSuggestions([]);
    }
  }, [searchQuery, allDishes]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelectSuggestion = (name: string, id: string) => {
    onSearchChange(name);
    trackSearch(name);
    setShowDropdown(false);
    onDishSelect?.(id);
  };

  const handleClear = () => {
    onSearchChange("");
    setShowDropdown(false);
    inputRef.current?.focus();
  };

  const handleFocus = () => {
    if (searchQuery.length >= 2 && suggestions.length > 0) {
      setShowDropdown(true);
    } else if (searchQuery.length === 0 && popularSearches.length > 0) {
      setShowDropdown(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setShowDropdown(false);
    }
    if (e.key === "Enter" && searchQuery.trim()) {
      trackSearch(searchQuery.trim());
      setShowDropdown(false);
    }
  };

  return (
    <div className="relative flex-1">
      {/* Search Input */}
      <Search
        size={18}
        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
      />
      <input
        ref={inputRef}
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        placeholder="Search dishes, ingredients..."
        className="w-full pl-10 pr-10 py-2.5 rounded-xl glass border border-white/10 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-purple-500/50"
      />

      {/* Clear Button */}
      {searchQuery && (
        <button
          onClick={handleClear}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-white cursor-pointer"
        >
          <X size={16} />
        </button>
      )}

      {/* Auto-Complete Dropdown */}
      <AnimatePresence>
        {showDropdown && (
          <motion.div
            ref={dropdownRef}
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className="absolute top-full left-0 right-0 mt-2 glass rounded-xl border border-white/10 shadow-2xl z-50 overflow-hidden max-h-72 overflow-y-auto"
          >
            {/* Fuzzy Suggestions */}
            {suggestions.length > 0 && (
              <div className="p-2">
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => handleSelectSuggestion(s.name, s.id)}
                    className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-white/5 flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <Search size={14} className="text-purple-400 flex-shrink-0" />
                    <span className="text-sm text-white font-medium truncate">
                      {s.name}
                    </span>
                    <span className="text-[10px] text-gray-500 ml-auto flex-shrink-0">
                      {Math.round((1 - s.score) * 100)}% match
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Popular Searches (when no query) */}
            {searchQuery.length === 0 && popularSearches.length > 0 && (
              <div className="p-2">
                <p className="px-3 py-1.5 text-[10px] text-gray-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
                  <TrendingUp size={12} /> Popular Searches
                </p>
                {popularSearches.map((term) => (
                  <button
                    key={term}
                    onClick={() => {
                      onSearchChange(term);
                      setShowDropdown(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/5 flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <Clock size={14} className="text-amber-400 flex-shrink-0" />
                    <span className="text-sm text-gray-300 capitalize">{term}</span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
