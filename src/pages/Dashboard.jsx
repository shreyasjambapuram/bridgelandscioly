import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { db, isConfigValid } from '../lib/firebase';
import { doc, getDoc } from 'firebase/firestore';

// Inline tier logic (kept minimal to avoid circular import)
const TIERS = [
  { name: 'Unranked', min: 0, cls: 'unranked', icon: '—' },
  { name: 'Bronze I', min: 20, cls: 'bronze', icon: '🥉' },
  { name: 'Bronze II', min: 40, cls: 'bronze', icon: '🥉' },
  { name: 'Bronze III', min: 60, cls: 'bronze', icon: '🥉' },
  { name: 'Silver I', min: 90, cls: 'silver', icon: '🥈' },
  { name: 'Silver II', min: 120, cls: 'silver', icon: '🥈' },
  { name: 'Silver III', min: 150, cls: 'silver', icon: '🥈' },
  { name: 'Gold I', min: 175, cls: 'gold', icon: '🥇' },
  { name: 'Gold II', min: 200, cls: 'gold', icon: '🥇' },
  { name: 'Gold III', min: 225, cls: 'gold', icon: '🥇' },
  { name: 'Diamond I', min: 275, cls: 'diamond', icon: '💎' },
  { name: 'Diamond II', min: 350, cls: 'diamond', icon: '💎' },
  { name: 'Diamond III', min: 500, cls: 'diamond', icon: '💎' },
];

function getTier(pts) {
  let t = TIERS[0];
  for (const tier of TIERS) if (pts >= tier.min) t = tier;
  return t;
}

const TIER_BG = { unranked: '#E5E7EB', bronze: '#fef3c7', silver: '#e2e8f0', gold: '#fef08a', diamond: '#dbeafe' };
const TIER_FG = { unranked: '#6B7280', bronze: '#92400e', silver: '#334155', gold: '#854d0e', diamond: '#1e40af' };

export default function Dashboard() {
  const { sNumber } = useAuth();
  const [points, setPoints] = useState(null);

  useEffect(() => {
    if (!sNumber) return;
    (async () => {
      try {
        if (isConfigValid && db) {
          const snap = await getDoc(doc(db, 'member_points', sNumber));
          setPoints(snap.exists() ? snap.data().totalPoints || 0 : 0);
        } else {
          const stored = localStorage.getItem(`scioly_points_${sNumber}`);
          setPoints(stored ? JSON.parse(stored).totalPoints || 0 : 0);
        }
      } catch {
        setPoints(0);
      }
    })();
  }, [sNumber]);

  const tier = points !== null ? getTier(points) : null;

  return (
    <div>
      <div className="page-header">
        <h1>Bridgeland High School SciOly</h1>
        <p>Welcome to the Science Olympiad Portal. Here is your overview.</p>
      </div>

      {/* Points Summary Card */}
      {tier && (
        <Link to="/points" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="points-dash-card" style={{ marginBottom: '2.5rem', cursor: 'pointer', transition: 'transform 0.2s' }}
               onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.02)'}
               onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
          >
            <div className="points-dash-tier-icon" style={{ background: TIER_BG[tier.cls], color: TIER_FG[tier.cls] }}>
              {tier.icon}
            </div>
            <div className="points-dash-info">
              <div className="points-dash-label">Your Tier</div>
              <div className="points-dash-value">{tier.name}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="points-dash-label">Points</div>
              <div className="points-dash-value">{points}</div>
            </div>
          </div>
        </Link>
      )}

      <div className="section">
        <div className="section-title">Quick Actions</div>
        <div className="quick-actions">
          <Link to="/calendar" className="quick-action"><span className="qa-icon"></span>Calendar</Link>
          <Link to="/signups" className="quick-action"><span className="qa-icon"></span>SignUp Hub</Link>
          <Link to="/deadlines" className="quick-action"><span className="qa-icon"></span>Deadlines</Link>
          <Link to="/notes" className="quick-action"><span className="qa-icon"></span>Note Archive</Link>
          <Link to="/practice-tests" className="quick-action"><span className="qa-icon"></span>Past Competitions</Link>
          <Link to="/guide" className="quick-action"><span className="qa-icon"></span>Freshman Guide</Link>
        </div>
      </div>
    </div>
  );
}
