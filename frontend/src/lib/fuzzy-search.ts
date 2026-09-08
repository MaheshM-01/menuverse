/**
 * Fuzzy Search Engine — Powered by Fuse.js
 * Used by MenuPage for intelligent dish search with typo tolerance.
 */

import Fuse, { type IFuseOptions } from "fuse.js";
import type { DishResponse } from "./types";

// Fuse.js configuration for food menu searching
const FUSE_OPTIONS: IFuseOptions<DishResponse> = {
  keys: [
    { name: "name", weight: 0.6 },
    { name: "description", weight: 0.25 },
    { name: "ingredients_text", weight: 0.15 },
  ],
  threshold: 0.35, // Fuzzy tolerance (0 = exact, 1 = match anything)
  distance: 100,
  minMatchCharLength: 2,
  includeScore: true,
  shouldSort: true,
};

let fuseInstance: Fuse<DishResponse> | null = null;

/**
 * Build or rebuild the Fuse index from dish list.
 */
export function buildSearchIndex(dishes: DishResponse[]): void {
  fuseInstance = new Fuse(dishes, FUSE_OPTIONS);
}

/**
 * Search dishes using fuzzy matching.
 * Returns filtered + sorted dish list.
 */
export function fuzzySearchDishes(
  query: string,
  allDishes: DishResponse[]
): DishResponse[] {
  if (!query.trim()) return allDishes;

  // Rebuild index if not built yet
  if (!fuseInstance) {
    buildSearchIndex(allDishes);
  }

  const results = fuseInstance!.search(query.trim());
  return results.map((r) => r.item);
}

/**
 * Get auto-complete suggestions (top N matches).
 */
export function getSearchSuggestions(
  query: string,
  allDishes: DishResponse[],
  limit: number = 5
): { name: string; id: string; score: number }[] {
  if (!query.trim() || query.length < 2) return [];

  if (!fuseInstance) {
    buildSearchIndex(allDishes);
  }

  const results = fuseInstance!.search(query.trim(), { limit });
  return results.map((r) => ({
    name: r.item.name,
    id: r.item.id,
    score: r.score ?? 0,
  }));
}

// Popular search terms (client-side tracking)
const POPULAR_KEY = "menukit_popular_searches";

export function trackSearch(query: string): void {
  try {
    const stored = JSON.parse(localStorage.getItem(POPULAR_KEY) || "{}");
    stored[query.toLowerCase()] = (stored[query.toLowerCase()] || 0) + 1;
    localStorage.setItem(POPULAR_KEY, JSON.stringify(stored));
  } catch {
    // Ignore storage errors
  }
}

export function getPopularSearches(limit: number = 5): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(POPULAR_KEY) || "{}");
    return Object.entries(stored)
      .sort((a, b) => (b[1] as number) - (a[1] as number))
      .slice(0, limit)
      .map(([term]) => term);
  } catch {
    return [];
  }
}
