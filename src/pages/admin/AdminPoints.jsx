import { useState, useEffect } from 'react';
import { db, isConfigValid } from '../../lib/firebase';
import { collection, getDocs, doc, setDoc, getDoc, deleteDoc } from 'firebase/firestore';
import { TIERS, TIER_ICONS, getTier, getNextTier, ALL_ACTIVITIES } from '../PointsDisplay';
import csvText from '../../assets/S numbers - Science Olympiad.csv?raw';

// Parse CSV text to get approved student details
const parsedRoster = {};
const rosterList = [];
try {
  // Split lines, skip header Sponsor Name and Column Header
  const lines = csvText.split(/\r?\n/).slice(2);
  for (const line of lines) {
    if (!line) continue;
    const parts = line.split(',');
    if (parts.length >= 3) {
      const studentId = parts[0].trim();
      const lastName = parts[1].trim();
      const firstName = parts[2].trim();
      const position = parts[3] ? parts[3].trim() : 'Member';
      if (studentId) {
        const studentInfo = {
          sNumber: studentId,
          name: `${firstName} ${lastName}`,
          position
        };
        parsedRoster[studentId] = studentInfo;
        rosterList.push(studentInfo);
      }
    }
  }
  rosterList.sort((a, b) => a.name.localeCompare(b.name));
} catch (e) {
  console.error("Error parsing roster CSV in AdminPoints:", e);
}

export default function AdminPoints() {
  const [tab, setTab] = useState('manage'); // 'manage' | 'leaderboard'
  const [allMembers, setAllMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  // ── Manage Tab State ──
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMember, setSelectedMember] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState({ activity: '', customReason: '', customPoints: '', date: new Date().toISOString().split('T')[0] });
  const [editIndex, setEditIndex] = useState(null);

  useEffect(() => { fetchAllMembers(); }, []);

  // ── Data Fetching ──
  const fetchAllMembers = async () => {
    try {
      if (isConfigValid && db) {
        const querySnapshot = await getDocs(collection(db, 'member_points'));
        const members = querySnapshot.docs.map(d => ({ sNumber: d.id, ...d.data() }));
        setAllMembers(members);
      } else {
        // Scan localStorage for all point records
        const members = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key.startsWith('scioly_points_')) {
            const sNum = key.replace('scioly_points_', '');
            members.push({ sNumber: sNum, ...JSON.parse(localStorage.getItem(key)) });
          }
        }
        setAllMembers(members);
      }
    } catch (err) {
      console.error('Error fetching members:', err);
    }
    setLoading(false);
  };

  const saveMemberData = async (sNum, data) => {
    try {
      if (isConfigValid && db) {
        await setDoc(doc(db, 'member_points', sNum), data);
      } else {
        localStorage.setItem(`scioly_points_${sNum}`, JSON.stringify(data));
      }
    } catch (err) {
      console.error('Error saving member data:', err);
    }
  };

  const loadMember = async (sNum) => {
    const normalized = sNum.toLowerCase().replace('s', '');
    if (!/^\d{6,7}$/.test(normalized)) {
      alert("Invalid Student ID format. Must be 6 or 7 digits.");
      return;
    }
    const rosterInfo = parsedRoster[normalized];
    try {
      let data = null;
      if (isConfigValid && db) {
        const docSnap = await getDoc(doc(db, 'member_points', normalized));
        if (docSnap.exists()) data = docSnap.data();
      } else {
        const stored = localStorage.getItem(`scioly_points_${normalized}`);
        if (stored) data = JSON.parse(stored);
      }
      if (!data) {
        data = { name: rosterInfo ? rosterInfo.name : '', totalPoints: 0, history: [] };
      } else if (!data.name && rosterInfo) {
        data.name = rosterInfo.name;
      }
      setSelectedMember({ sNumber: normalized, ...data });
    } catch (err) {
      console.error('Error loading member:', err);
      setSelectedMember({ sNumber: normalized, name: rosterInfo ? rosterInfo.name : '', totalPoints: 0, history: [] });
    }
  };

  // ── Add Points ──
  const handleAddPoints = async (e) => {
    e.preventDefault();
    if (!selectedMember) return;

    let reason, points;
    if (addForm.activity === 'custom') {
      reason = addForm.customReason;
      points = parseInt(addForm.customPoints, 10);
    } else {
      const found = ALL_ACTIVITIES.find(a => a.label === addForm.activity);
      reason = found.label;
      points = found.points;
    }

    if (!reason || isNaN(points)) return;

    const newEntry = { date: addForm.date, reason, points };
    const updatedHistory = [...(selectedMember.history || []), newEntry];
    const updatedTotal = updatedHistory.reduce((sum, h) => sum + h.points, 0);
    const updatedData = {
      name: selectedMember.name || '',
      totalPoints: updatedTotal,
      history: updatedHistory,
    };

    await saveMemberData(selectedMember.sNumber, updatedData);
    setSelectedMember({ sNumber: selectedMember.sNumber, ...updatedData });
    setShowAddForm(false);
    setAddForm({ activity: '', customReason: '', customPoints: '', date: new Date().toISOString().split('T')[0] });
    // Refresh leaderboard data
    fetchAllMembers();
  };

  // ── Edit Transaction ──
  const handleEditSave = async (index, newReason, newPoints) => {
    if (!selectedMember) return;
    const updatedHistory = [...selectedMember.history];
    updatedHistory[index] = { ...updatedHistory[index], reason: newReason, points: parseInt(newPoints, 10) };
    const updatedTotal = updatedHistory.reduce((sum, h) => sum + h.points, 0);
    const updatedData = { name: selectedMember.name || '', totalPoints: updatedTotal, history: updatedHistory };
    await saveMemberData(selectedMember.sNumber, updatedData);
    setSelectedMember({ sNumber: selectedMember.sNumber, ...updatedData });
    setEditIndex(null);
    fetchAllMembers();
  };

  // ── Delete Transaction ──
  const handleDeleteTransaction = async (index) => {
    if (!selectedMember || !window.confirm('Delete this transaction?')) return;
    const updatedHistory = selectedMember.history.filter((_, i) => i !== index);
    const updatedTotal = updatedHistory.reduce((sum, h) => sum + h.points, 0);
    const updatedData = { name: selectedMember.name || '', totalPoints: updatedTotal, history: updatedHistory };
    await saveMemberData(selectedMember.sNumber, updatedData);
    setSelectedMember({ sNumber: selectedMember.sNumber, ...updatedData });
    fetchAllMembers();
  };

  // ── Update Name ──
  const handleNameUpdate = async (newName) => {
    if (!selectedMember) return;
    const updatedData = { ...selectedMember, name: newName };
    delete updatedData.sNumber;
    await saveMemberData(selectedMember.sNumber, updatedData);
    setSelectedMember({ ...selectedMember, name: newName });
    fetchAllMembers();
  };

  // ── Leaderboard ──
  const sortedMembers = [...allMembers].sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));

  const filteredRoster = searchQuery.trim().length > 1 && !selectedMember
    ? rosterList.filter(s => 
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
        s.sNumber.includes(searchQuery)
      ).slice(0, 5)
    : [];

  return (
    <div>
      <div className="page-header">
        <h1>Manage Points</h1>
        <p>Add, edit, or remove points for any member.</p>
      </div>

      {/* Tab Switcher */}
      <div className="tab-switcher">
        <button className={`tab-btn ${tab === 'manage' ? 'active' : ''}`} onClick={() => setTab('manage')}>
          Manage Member
        </button>
        <button className={`tab-btn ${tab === 'leaderboard' ? 'active' : ''}`} onClick={() => setTab('leaderboard')}>
          Leaderboard
        </button>
      </div>

      {/* ════════════ MANAGE TAB ════════════ */}
      {tab === 'manage' && (
        <div>
          {/* Search */}
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div style={{ position: 'relative', width: '100%', maxWidth: '300px' }}>
              <input
                className="form-input"
                placeholder="Search by name or S-number..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ width: '100%' }}
              />
              {filteredRoster.length > 0 && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius)',
                  marginTop: '0.25rem',
                  zIndex: 10,
                  boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
                  maxHeight: '200px',
                  overflowY: 'auto'
                }}>
                  {filteredRoster.map(student => (
                    <div
                      key={student.sNumber}
                      onClick={() => {
                        setSearchQuery(student.sNumber);
                        loadMember(student.sNumber);
                      }}
                      style={{
                        padding: '0.75rem 1rem',
                        cursor: 'pointer',
                        borderBottom: '1px solid var(--border-color)',
                        transition: 'background 0.2s',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--color-text)' }}>{student.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        S{student.sNumber} • {student.position}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button className="btn btn-primary" onClick={() => loadMember(searchQuery)}>
              Load Member
            </button>
          </div>

          {/* Quick-pick from existing members */}
          {allMembers.length > 0 && !selectedMember && (
            <div className="section">
              <div className="section-title">Existing Members</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {allMembers.map(m => (
                  <button
                    key={m.sNumber}
                    className="btn btn-secondary btn-sm"
                    onClick={() => { setSearchQuery(m.sNumber); loadMember(m.sNumber); }}
                  >
                    {m.name || `S${m.sNumber}`} — {m.totalPoints || 0} pts
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Member Panel */}
          {selectedMember && (
            <div>
              {/* Member Header */}
              <div className="points-hero" style={{ marginBottom: '1.5rem' }}>
                <div className="points-hero-left">
                  <div className="points-hero-value">{selectedMember.totalPoints || 0}</div>
                  <div className="points-hero-label">S{selectedMember.sNumber}</div>
                </div>
                <div className="points-hero-right">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.5rem' }}>
                    <input
                      className="form-input"
                      placeholder="Student Name"
                      value={selectedMember.name || ''}
                      onChange={e => setSelectedMember({ ...selectedMember, name: e.target.value })}
                      onBlur={e => handleNameUpdate(e.target.value)}
                      style={{ maxWidth: '280px', padding: '0.5rem 0.75rem' }}
                    />
                    <span className={`tier-badge tier-${getTier(selectedMember.totalPoints || 0).className}`}>
                      {TIER_ICONS[getTier(selectedMember.totalPoints || 0).className]} {getTier(selectedMember.totalPoints || 0).name}
                    </span>
                  </div>
                  {(() => {
                    const nt = getNextTier(selectedMember.totalPoints || 0);
                    return nt ? (
                      <div className="points-next-tier">
                        {nt.min - (selectedMember.totalPoints || 0)} pts to {nt.name}
                      </div>
                    ) : (
                      <div className="points-next-tier">🎉 Highest tier reached!</div>
                    );
                  })()}
                  <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button className="btn btn-primary btn-sm" onClick={() => setShowAddForm(true)}>
                      + Add Points
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => { setSelectedMember(null); setSearchQuery(''); }}>
                      Close
                    </button>
                  </div>
                </div>
              </div>

              {/* Transaction History */}
              <div className="section">
                <div className="section-title">Transaction History</div>
                {(!selectedMember.history || selectedMember.history.length === 0) ? (
                  <div className="glass-card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-text-muted)' }}>
                    No transactions yet.
                  </div>
                ) : (
                  <div className="table-container">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th><th>Activity</th><th>Points</th><th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...selectedMember.history].reverse().map((entry, reverseIdx) => {
                          const realIdx = selectedMember.history.length - 1 - reverseIdx;
                          const isEditing = editIndex === realIdx;
                          return (
                            <tr key={reverseIdx}>
                              <td>{entry.date}</td>
                              <td>
                                {isEditing ? (
                                  <input
                                    className="form-input"
                                    defaultValue={entry.reason}
                                    id={`edit-reason-${realIdx}`}
                                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.9rem' }}
                                  />
                                ) : entry.reason}
                              </td>
                              <td>
                                {isEditing ? (
                                  <input
                                    className="form-input"
                                    type="number"
                                    defaultValue={entry.points}
                                    id={`edit-points-${realIdx}`}
                                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.9rem', width: '80px' }}
                                  />
                                ) : (
                                  <span className={entry.points >= 0 ? 'transaction-positive' : 'transaction-negative'}>
                                    {entry.points >= 0 ? '+' : ''}{entry.points}
                                  </span>
                                )}
                              </td>
                              <td>
                                {isEditing ? (
                                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button
                                      className="btn btn-primary btn-sm"
                                      onClick={() => {
                                        const r = document.getElementById(`edit-reason-${realIdx}`).value;
                                        const p = document.getElementById(`edit-points-${realIdx}`).value;
                                        handleEditSave(realIdx, r, p);
                                      }}
                                    >Save</button>
                                    <button className="btn btn-secondary btn-sm" onClick={() => setEditIndex(null)}>Cancel</button>
                                  </div>
                                ) : (
                                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button className="btn btn-secondary btn-sm" onClick={() => setEditIndex(realIdx)}>Edit</button>
                                    <button className="btn btn-danger btn-sm" onClick={() => handleDeleteTransaction(realIdx)}>Del</button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Add Points Modal */}
          {showAddForm && (
            <div className="modal-backdrop" onClick={() => setShowAddForm(false)}>
              <div className="modal" onClick={e => e.stopPropagation()}>
                <h2>Add Points</h2>
                <form onSubmit={handleAddPoints}>
                  <div className="form-group">
                    <label className="form-label">Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={addForm.date}
                      onChange={e => setAddForm({ ...addForm, date: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Activity</label>
                    <select
                      className="form-select"
                      value={addForm.activity}
                      onChange={e => setAddForm({ ...addForm, activity: e.target.value })}
                      required
                    >
                      <option value="">Select an activity...</option>
                      {ALL_ACTIVITIES.map(a => (
                        <option key={a.label} value={a.label}>{a.label} (+{a.points})</option>
                      ))}
                      <option value="custom">Custom...</option>
                    </select>
                  </div>
                  {addForm.activity === 'custom' && (
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Reason</label>
                        <input
                          className="form-input"
                          placeholder="e.g. Fundraising"
                          value={addForm.customReason}
                          onChange={e => setAddForm({ ...addForm, customReason: e.target.value })}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Points (+/-)</label>
                        <input
                          className="form-input"
                          type="number"
                          placeholder="e.g. 5 or -3"
                          value={addForm.customPoints}
                          onChange={e => setAddForm({ ...addForm, customPoints: e.target.value })}
                          required
                        />
                      </div>
                    </div>
                  )}
                  <div className="modal-actions">
                    <button type="button" className="btn btn-secondary" onClick={() => setShowAddForm(false)}>Cancel</button>
                    <button type="submit" className="btn btn-primary">Add Points</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════ LEADERBOARD TAB ════════════ */}
      {tab === 'leaderboard' && (
        <div>
          {sortedMembers.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--color-text-muted)' }}>
              No members have points yet. Use the Manage tab to add points.
            </div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: '60px' }}>Rank</th>
                    <th>Member</th>
                    <th>S-Number</th>
                    <th>Points</th>
                    <th>Tier</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedMembers.map((m, i) => {
                    const tier = getTier(m.totalPoints || 0);
                    const rankClass = i === 0 ? 'top-1' : i === 1 ? 'top-2' : i === 2 ? 'top-3' : 'default';
                    return (
                      <tr
                        key={m.sNumber}
                        style={{ cursor: 'pointer' }}
                        onClick={() => { setTab('manage'); setSearchQuery(m.sNumber); loadMember(m.sNumber); }}
                      >
                        <td>
                          <span className={`leaderboard-rank ${rankClass}`}>{i + 1}</span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{m.name || '—'}</td>
                        <td>S{m.sNumber}</td>
                        <td style={{ fontWeight: 700 }}>{m.totalPoints || 0}</td>
                        <td>
                          <span className={`tier-badge tier-${tier.className}`} style={{ fontSize: '0.75rem', padding: '0.3rem 0.75rem' }}>
                            {TIER_ICONS[tier.className]} {tier.name}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
