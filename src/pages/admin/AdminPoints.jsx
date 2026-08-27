import { useCallback, useEffect, useState } from 'react';
import {
  listMemberTotals,
  listRoster,
  readMember,
  saveMemberName,
  addTransaction,
  updateTransaction,
  deleteTransaction,
} from '../../lib/backend';
import SyncStatus from '../../components/SyncStatus';
import { TIER_ICONS, getTier, getNextTier, ALL_ACTIVITIES } from '../../lib/points';
import { normalizeSNumber, isValidSNumber } from '../../utils/helpers';

export default function AdminPoints() {
  const [tab, setTab] = useState('manage'); // 'manage' | 'leaderboard'
  const [totals, setTotals] = useState([]);
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);

  // ── Manage Tab State ──
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMember, setSelectedMember] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState({
    activity: '',
    customReason: '',
    customPoints: '',
    date: new Date().toISOString().split('T')[0],
  });
  // Edits are keyed by the transaction's own id, not its position in an array,
  // so a concurrent insert can't make an edit land on the wrong row.
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({ reason: '', points: '' });

  const [notice, setNotice] = useState(null); // { kind: 'ok'|'error', text }
  const [saving, setSaving] = useState(false);

  const refreshTotals = useCallback(async () => {
    const result = await listMemberTotals();
    setTotals(result.data);
    return result;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [totalsRes, rosterRes] = await Promise.all([listMemberTotals(), listRoster()]);
      if (cancelled) return;
      setTotals(totalsRes.data);
      setRoster(rosterRes.data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Re-reads the member so the panel always shows what the database holds. */
  const reloadSelected = useCallback(async (sNumber) => {
    const result = await readMember(sNumber);
    if (result.data) setSelectedMember(result.data);
    return result;
  }, []);

  const loadMember = useCallback(async (value) => {
    const normalized = normalizeSNumber(value);
    if (!isValidSNumber(normalized)) {
      setNotice({ kind: 'error', text: 'Invalid Student ID. Must be 6 or 7 digits.' });
      return;
    }
    setNotice(null);
    setEditingId(null);

    const result = await readMember(normalized);
    if (result.error && !result.data) {
      setNotice({ kind: 'error', text: result.error });
      return;
    }
    setSelectedMember(
      result.data || { sNumber: normalized, name: '', position: 'Member', onRoster: false, history: [], totalPoints: 0 }
    );
  }, []);

  // ── Add Points ──
  const handleAddPoints = async (e) => {
    e.preventDefault();
    if (!selectedMember || saving) return;

    let reason;
    let points;
    if (addForm.activity === 'custom') {
      reason = addForm.customReason.trim();
      points = Number(addForm.customPoints);
    } else {
      const found = ALL_ACTIVITIES.find((a) => a.label === addForm.activity);
      if (!found) {
        setNotice({ kind: 'error', text: 'Pick an activity before saving.' });
        return;
      }
      reason = found.label;
      points = found.points;
    }

    if (!reason) {
      setNotice({ kind: 'error', text: 'Enter a reason for the points.' });
      return;
    }
    if (!Number.isFinite(points)) {
      setNotice({ kind: 'error', text: 'Points must be a number (for example 5 or -3).' });
      return;
    }

    setSaving(true);
    const result = await addTransaction(selectedMember.sNumber, { date: addForm.date, reason, points });
    setSaving(false);

    if (result.error) {
      setNotice({ kind: 'error', text: `Save failed. ${result.error}` });
      return;
    }

    setNotice({ kind: 'ok', text: `Added ${points} pts.` });
    setShowAddForm(false);
    setAddForm({
      activity: '',
      customReason: '',
      customPoints: '',
      date: new Date().toISOString().split('T')[0],
    });
    await reloadSelected(selectedMember.sNumber);
    refreshTotals();
  };

  // ── Edit Transaction ──
  const handleEditSave = async (transactionId) => {
    if (!selectedMember || saving) return;

    const reason = editDraft.reason.trim();
    const points = Number(editDraft.points);
    if (!reason) {
      setNotice({ kind: 'error', text: 'Activity cannot be empty.' });
      return;
    }
    if (!Number.isFinite(points)) {
      setNotice({ kind: 'error', text: 'Points must be a number.' });
      return;
    }

    setSaving(true);
    const result = await updateTransaction(transactionId, { reason, points });
    setSaving(false);

    if (result.error) {
      setNotice({ kind: 'error', text: `Save failed. ${result.error}` });
      return;
    }

    setNotice({ kind: 'ok', text: 'Transaction updated.' });
    setEditingId(null);
    await reloadSelected(selectedMember.sNumber);
    refreshTotals();
  };

  // ── Delete Transaction ──
  const handleDeleteTransaction = async (transactionId) => {
    if (!selectedMember || saving) return;
    if (!window.confirm('Delete this transaction?')) return;

    setSaving(true);
    const result = await deleteTransaction(transactionId);
    setSaving(false);

    if (!result.ok) {
      setNotice({ kind: 'error', text: `Delete failed. ${result.error}` });
      return;
    }

    setNotice({ kind: 'ok', text: 'Transaction deleted.' });
    if (editingId === transactionId) setEditingId(null);
    await reloadSelected(selectedMember.sNumber);
    refreshTotals();
  };

  // ── Update Name (on blur, only when it actually changed) ──
  const [nameAtFocus, setNameAtFocus] = useState('');
  const handleNameUpdate = async (newName) => {
    if (!selectedMember) return;
    const trimmed = newName.trim();
    if (trimmed === nameAtFocus.trim()) return;

    const result = await saveMemberName(selectedMember.sNumber, trimmed);
    if (!result.ok) {
      setNotice({ kind: 'error', text: `Could not save the name. ${result.error}` });
      return;
    }
    setNotice({ kind: 'ok', text: 'Name saved.' });
    setSelectedMember({ ...selectedMember, name: trimmed, onRoster: true });
    refreshTotals();
  };

  const filteredRoster =
    searchQuery.trim().length > 1 && !selectedMember
      ? roster
          .filter(
            (s) =>
              s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
              s.sNumber.includes(normalizeSNumber(searchQuery))
          )
          .slice(0, 5)
      : [];

  const noticeStyle = {
    ok: { bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.45)' },
    error: { bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.45)' },
  };

  return (
    <div>
      <div className="page-header">
        <h1>Manage Points</h1>
        <p>Add, edit, or remove points for any member.</p>
      </div>

      <SyncStatus />

      {notice && (
        <div
          role="status"
          style={{
            padding: '0.75rem 1rem',
            marginBottom: '1.25rem',
            borderRadius: 'var(--radius-md, 8px)',
            background: noticeStyle[notice.kind].bg,
            border: `1px solid ${noticeStyle[notice.kind].border}`,
            fontSize: '0.88rem',
            display: 'flex',
            justifyContent: 'space-between',
            gap: '1rem',
            alignItems: 'flex-start',
          }}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '1rem', lineHeight: 1 }}
          >
            ×
          </button>
        </div>
      )}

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
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    loadMember(searchQuery);
                  }
                }}
                style={{ width: '100%' }}
              />
              {filteredRoster.length > 0 && (
                <div
                  style={{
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
                    overflowY: 'auto',
                  }}
                >
                  {filteredRoster.map((student) => (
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
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--color-text)' }}>
                        {student.name}
                      </div>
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

          {/* Quick-pick from members who already have points */}
          {!selectedMember && (
            <div className="section">
              <div className="section-title">Members With Points</div>
              {loading ? (
                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>Loading…</div>
              ) : totals.length === 0 ? (
                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
                  No point records yet. Search for a member above to create one.
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {totals.map((m) => (
                    <button
                      key={m.sNumber}
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setSearchQuery(m.sNumber);
                        loadMember(m.sNumber);
                      }}
                    >
                      {m.name || `S${m.sNumber}`} — {m.totalPoints} pts
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Selected Member Panel */}
          {selectedMember && (
            <div>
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
                      onFocus={(e) => setNameAtFocus(e.target.value)}
                      onChange={(e) => setSelectedMember({ ...selectedMember, name: e.target.value })}
                      onBlur={(e) => handleNameUpdate(e.target.value)}
                      style={{ maxWidth: '280px', padding: '0.5rem 0.75rem' }}
                    />
                    <span className={`tier-badge tier-${getTier(selectedMember.totalPoints || 0).className}`}>
                      {TIER_ICONS[getTier(selectedMember.totalPoints || 0).className]}{' '}
                      {getTier(selectedMember.totalPoints || 0).name}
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
                    <button className="btn btn-primary btn-sm" disabled={saving} onClick={() => setShowAddForm(true)}>
                      + Add Points
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setSelectedMember(null);
                        setSearchQuery('');
                        setEditingId(null);
                      }}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>

              {/* Transaction History */}
              <div className="section">
                <div className="section-title">Transaction History</div>
                {selectedMember.history.length === 0 ? (
                  <div className="glass-card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-text-muted)' }}>
                    No transactions yet.
                  </div>
                ) : (
                  <div className="table-container">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Activity</th>
                          <th>Points</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...selectedMember.history].reverse().map((entry) => {
                          const isEditing = editingId === entry.id;
                          return (
                            <tr key={entry.id}>
                              <td>{entry.date}</td>
                              <td>
                                {isEditing ? (
                                  <input
                                    className="form-input"
                                    value={editDraft.reason}
                                    onChange={(e) => setEditDraft({ ...editDraft, reason: e.target.value })}
                                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.9rem' }}
                                  />
                                ) : (
                                  entry.reason
                                )}
                              </td>
                              <td>
                                {isEditing ? (
                                  <input
                                    className="form-input"
                                    type="number"
                                    value={editDraft.points}
                                    onChange={(e) => setEditDraft({ ...editDraft, points: e.target.value })}
                                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.9rem', width: '80px' }}
                                  />
                                ) : (
                                  <span className={entry.points >= 0 ? 'transaction-positive' : 'transaction-negative'}>
                                    {entry.points >= 0 ? '+' : ''}
                                    {entry.points}
                                  </span>
                                )}
                              </td>
                              <td>
                                {isEditing ? (
                                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button className="btn btn-primary btn-sm" disabled={saving} onClick={() => handleEditSave(entry.id)}>
                                      {saving ? 'Saving…' : 'Save'}
                                    </button>
                                    <button className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => {
                                        setEditingId(entry.id);
                                        setEditDraft({ reason: entry.reason, points: String(entry.points) });
                                      }}
                                    >
                                      Edit
                                    </button>
                                    <button className="btn btn-danger btn-sm" disabled={saving} onClick={() => handleDeleteTransaction(entry.id)}>
                                      Del
                                    </button>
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
              <div className="modal" onClick={(e) => e.stopPropagation()}>
                <h2>Add Points</h2>
                <form onSubmit={handleAddPoints}>
                  <div className="form-group">
                    <label className="form-label">Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={addForm.date}
                      onChange={(e) => setAddForm({ ...addForm, date: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Activity</label>
                    <select
                      className="form-select"
                      value={addForm.activity}
                      onChange={(e) => setAddForm({ ...addForm, activity: e.target.value })}
                      required
                    >
                      <option value="">Select an activity...</option>
                      {ALL_ACTIVITIES.map((a) => (
                        <option key={a.label} value={a.label}>
                          {a.label} (+{a.points})
                        </option>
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
                          onChange={(e) => setAddForm({ ...addForm, customReason: e.target.value })}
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
                          onChange={(e) => setAddForm({ ...addForm, customPoints: e.target.value })}
                          required
                        />
                      </div>
                    </div>
                  )}
                  <div className="modal-actions">
                    <button type="button" className="btn btn-secondary" onClick={() => setShowAddForm(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                      {saving ? 'Saving…' : 'Add Points'}
                    </button>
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
          {totals.length === 0 ? (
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
                  {totals.map((m, i) => {
                    const tier = getTier(m.totalPoints);
                    const rankClass = i === 0 ? 'top-1' : i === 1 ? 'top-2' : i === 2 ? 'top-3' : 'default';
                    return (
                      <tr
                        key={m.sNumber}
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          setTab('manage');
                          setSearchQuery(m.sNumber);
                          loadMember(m.sNumber);
                        }}
                      >
                        <td>
                          <span className={`leaderboard-rank ${rankClass}`}>{i + 1}</span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{m.name || '—'}</td>
                        <td>S{m.sNumber}</td>
                        <td style={{ fontWeight: 700 }}>{m.totalPoints}</td>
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
