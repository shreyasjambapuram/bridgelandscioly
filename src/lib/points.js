// Tier ladder and point values, shared by the member view, the dashboard card
// and the admin console so the three can never disagree.

export const TIERS = [
  { name: 'Unranked', min: 0, className: 'unranked' },
  { name: 'Bronze I', min: 20, className: 'bronze' },
  { name: 'Bronze II', min: 40, className: 'bronze' },
  { name: 'Bronze III', min: 60, className: 'bronze' },
  { name: 'Silver I', min: 90, className: 'silver' },
  { name: 'Silver II', min: 120, className: 'silver' },
  { name: 'Silver III', min: 150, className: 'silver' },
  { name: 'Gold I', min: 175, className: 'gold' },
  { name: 'Gold II', min: 200, className: 'gold' },
  { name: 'Gold III', min: 225, className: 'gold' },
  { name: 'Diamond I', min: 275, className: 'diamond' },
  { name: 'Diamond II', min: 350, className: 'diamond' },
  { name: 'Diamond III', min: 500, className: 'diamond' },
];

export const TIER_ICONS = { unranked: '—', bronze: '🥉', silver: '🥈', gold: '🥇', diamond: '💎' };

export const TIER_BG = {
  unranked: '#E5E7EB', bronze: '#fef3c7', silver: '#e2e8f0', gold: '#fef08a', diamond: '#dbeafe',
};
export const TIER_FG = {
  unranked: '#6B7280', bronze: '#92400e', silver: '#334155', gold: '#854d0e', diamond: '#1e40af',
};

export function getTier(points) {
  let tier = TIERS[0];
  for (const t of TIERS) {
    if (points >= t.min) tier = t;
  }
  return tier;
}

export function getNextTier(points) {
  for (const t of TIERS) {
    if (points < t.min) return t;
  }
  return null; // max tier
}

export const POINT_CATEGORIES = [
  { group: 'Study & Teaching', items: [
    { label: '1 Hour of Study', points: 2 },
    { label: '1 Hour Teaching', points: 4 },
    { label: 'Scioly Questions (per 100)', points: 1 },
  ]},
  { group: 'In-Person Competition', items: [
    { label: 'In-Person — Top 10', points: 7 },
    { label: 'In-Person — Top 5', points: 15 },
    { label: 'In-Person — Top 3', points: 20 },
    { label: 'In-Person — Top 1', points: 30 },
  ]},
  { group: 'Satellite / Practice Test', items: [
    { label: 'Satellite — Top 10', points: 3 },
    { label: 'Satellite — Top 5', points: 6 },
    { label: 'Satellite — Top 3', points: 9 },
    { label: 'Satellite — Top 1', points: 15 },
  ]},
];

export const ALL_ACTIVITIES = POINT_CATEGORIES.flatMap((c) => c.items);

/** A member's total always derives from their transaction history. */
export function totalFromHistory(history) {
  return (Array.isArray(history) ? history : []).reduce(
    (sum, h) => sum + (Number(h.points) || 0),
    0
  );
}
