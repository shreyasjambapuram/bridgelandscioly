import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { readMember } from '../lib/backend';
import { getTier, TIER_ICONS, TIER_BG, TIER_FG, totalFromHistory } from '../lib/points';


export default function Dashboard() {
  const { sNumber } = useAuth();
  const [points, setPoints] = useState(null);

  useEffect(() => {
    if (!sNumber) return;
    let cancelled = false;
    (async () => {
      const result = await readMember(sNumber);
      if (cancelled) return;
      setPoints(totalFromHistory(result.data?.history));
    })();
    return () => { cancelled = true; };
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
            <div className="points-dash-tier-icon" style={{ background: TIER_BG[tier.className], color: TIER_FG[tier.className] }}>
              {TIER_ICONS[tier.className]}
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
