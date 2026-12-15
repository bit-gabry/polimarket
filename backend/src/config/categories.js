// Market categories: same list as the drafts_category CHECK constraint
// (db/migrations/…_add-draft-category.sql) and frontend/src/config/categories.js.
export const MARKET_CATEGORIES = Object.freeze([
  'studio',
  'mensa',
  'trasporti',
  'residenze',
  'biblioteca',
  'eventi',
]);

export const DEFAULT_CATEGORY = 'studio';

export const isMarketCategory = (value) => MARKET_CATEGORIES.includes(value);
