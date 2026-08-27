import { useState, useEffect } from 'react';
import { useAuth } from '../context/useAuth';
import { readMember } from '../lib/backend';
import SyncStatus from '../components/SyncStatus';
import {
  TIERS,
  TIER_ICONS,
  getTier,
  getNextTier,
  POINT_CATEGORIES,
  totalFromHistory,
} from '../lib/points';


export default function PointsDisplay() {
  const { sNumber } = useAuth();
  const [memberData, setMemberData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = sNumber ? await readMember(sNumber) : { data: null };
      if (cancelled) return;
      setMemberData(result.data || { totalPoints: 0, history: [] });
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [sNumber]);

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

  const history = Array.isArray(memberData?.history) ? memberData.history : [];
  const totalPoints = totalFromHistory(history);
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

      <SyncStatus />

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
                  <tr key={entry.id ?? i}>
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

