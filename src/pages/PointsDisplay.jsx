import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db, isConfigValid } from '../lib/firebase';
import { collection, getDocs, doc, setDoc, getDoc } from 'firebase/firestore';

// ── Tier Definitions ──
const TIERS = [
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

const TIER_ICONS = { unranked: '—', bronze: '🥉', silver: '🥈', gold: '🥇', diamond: '💎' };

function getTier(points) {
  let tier = TIERS[0];
  for (const t of TIERS) {
    if (points >= t.min) tier = t;
  }
  return tier;
}

function getNextTier(points) {
  for (const t of TIERS) {
    if (points < t.min) return t;
  }
  return null; // max tier
}

// ── Point Categories ──
const POINT_CATEGORIES = [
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

const ALL_ACTIVITIES = POINT_CATEGORIES.flatMap(c => c.items);

export default function PointsDisplay() {
  const { sNumber } = useAuth();
  const [memberData, setMemberData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!sNumber) { setLoading(false); return; }
    fetchMemberPoints();
  }, [sNumber]);

  const fetchMemberPoints = async () => {
    try {
      if (isConfigValid && db) {
        const docRef = doc(db, 'member_points', sNumber);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setMemberData(docSnap.data());
        } else {
          setMemberData({ totalPoints: 0, history: [] });
        }
      } else {
        // localStorage fallback
        const stored = localStorage.getItem(`scioly_points_${sNumber}`);
        if (stored) {
          setMemberData(JSON.parse(stored));
        } else {
          setMemberData({ totalPoints: 0, history: [] });
        }
      }
    } catch (err) {
      console.error('Error fetching points:', err);
      setMemberData({ totalPoints: 0, history: [] });
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <div>
        <div className="page-header">
          <h1>My Points</h1>
          <p>Loading your progress...</p>
        </div>
      </div>
    );
  }

  const totalPoints = memberData?.totalPoints || 0;
  const history = memberData?.history || [];
  const currentTier = getTier(totalPoints);
  const nextTier = getNextTier(totalPoints);

  // Progress calculation
  const prevTierMin = currentTier.min;
  const nextTierMin = nextTier ? nextTier.min : currentTier.min;
  const progressPercent = nextTier
    ? Math.min(100, ((totalPoints - prevTierMin) / (nextTierMin - prevTierMin)) * 100)
    : 100;

  return (
    <div>
      <div className="page-header">
        <h1>My Points</h1>
        <p>Track your Science Olympiad rewards and tier progress.</p>
      </div>

      {/* ── Hero Card ── */}
      <div className="points-hero">
        <div className="points-hero-left">
          <div className="points-hero-value">{totalPoints}</div>
          <div className="points-hero-label">Total Points</div>
        </div>
        <div className="points-hero-right">
          <div className="points-tier-name" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span className={`tier-badge tier-${currentTier.className}`}>
              {TIER_ICONS[currentTier.className]} {currentTier.name}
            </span>
          </div>
          <div className="points-next-tier">
            {nextTier
              ? `${nextTier.min - totalPoints} more points to reach ${nextTier.name}`
              : "🎉 You've reached the highest tier!"}
          </div>
          <div className="tier-progress">
            <div className="tier-progress-bar">
              <div
                className={`tier-progress-fill ${currentTier.className}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="tier-progress-labels">
              <span>{currentTier.name} ({prevTierMin})</span>
              <span>{nextTier ? `${nextTier.name} (${nextTierMin})` : 'MAX'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Tier Roadmap ── */}
      <div className="section">
        <div className="section-title">Tier Roadmap</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          {TIERS.filter(t => t.name !== 'Unranked').map(t => (
            <div
              key={t.name}
              className={`tier-badge tier-${t.className}`}
              style={{
                opacity: totalPoints >= t.min ? 1 : 0.4,
                transition: 'opacity 0.3s',
              }}
            >
              {TIER_ICONS[t.className]} {t.name} — {t.min} pts
            </div>
          ))}
        </div>
      </div>

      {/* ── Point History ── */}
      <div className="section">
        <div className="section-title">Point History</div>
        {history.length === 0 ? (
          <div className="glass-card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-text-muted)' }}>
            No points recorded yet. Ask an officer to log your activities!
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Date</th><th>Activity</th><th>Points</th>
                </tr>
              </thead>
              <tbody>
                {[...history].reverse().map((entry, i) => (
                  <tr key={i}>
                    <td>{entry.date}</td>
                    <td>{entry.reason}</td>
                    <td className={entry.points >= 0 ? 'transaction-positive' : 'transaction-negative'}>
                      {entry.points >= 0 ? '+' : ''}{entry.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── How to Earn Points ── */}
      <div className="section">
        <div className="section-title">How to Earn Points</div>
        <div className="points-categories">
          {POINT_CATEGORIES.map(cat => (
            <div className="points-category-card" key={cat.group}>
              <h3>{cat.group}</h3>
              {cat.items.map(item => (
                <div className="points-category-item" key={item.label}>
                  <span>{item.label}</span>
                  <span>+{item.points}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Export shared constants for use in AdminPoints
export { TIERS, TIER_ICONS, getTier, getNextTier, POINT_CATEGORIES, ALL_ACTIVITIES };
