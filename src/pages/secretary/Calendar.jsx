import { useState } from 'react';
import { useDatabase } from '../../hooks/useDatabase';
import SyncStatus from '../../components/SyncStatus';
import { formatDate } from '../../utils/helpers';
import { useAuth } from '../../context/useAuth';

export default function Calendar() {
  const { isAdmin } = useAuth();
  const { data: meetings, add, update, remove, saveError } = useDatabase('meeting_links');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ date: '', title: '', slidesUrl: '', minutesUrl: '' });

  const handleSave = async (e) => {
    e.preventDefault();
    // `id` is stripped by the backend before the write, so pass the form as-is.
    const formData = form;
    const result = editingId ? await update(editingId, formData) : await add(formData);
    // Nothing could be persisted anywhere — keep the dialog open so the entry isn't lost.
    if (!result || !result.data) return;
    setForm({ date: '', title: '', slidesUrl: '', minutesUrl: '' });
    setEditingId(null);
    setShowForm(false);
  };

  const handleEdit = (meeting) => {
    // Spread over the blank template so a record missing a field
    // (older rows) can't turn a controlled input into an uncontrolled one.
    setForm({ date: '', title: '', slidesUrl: '', minutesUrl: '', ...meeting });
    setEditingId(meeting.id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this meeting link?')) return;
    await remove(id);
  };

  const handleAddClick = () => {
    setForm({ date: '', title: '', slidesUrl: '', minutesUrl: '' });
    setEditingId(null);
    setShowForm(true);
  };

  return (
    <div>
      <div className="page-header">
        <h1>Master Calendar</h1>
        <p>Central view of all meetings, tournaments, and social events.</p>
      </div>

      <SyncStatus />
      {saveError && (
        <div role="alert" style={{ padding: '0.75rem 1rem', marginBottom: '1.25rem', borderRadius: 'var(--radius-md, 8px)', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.45)', fontSize: '0.85rem' }}>
          {saveError}
        </div>
      )}
      <div className="glass-card" style={{ marginBottom: '2rem', padding: 0, overflow: 'hidden', borderRadius: 'var(--radius-lg)' }}>
        <iframe
          src="https://calendar.google.com/calendar/embed?src=21bf5582734dd1d8d14ff704c3a0ab483f28930dd5186eb6ee9accfc3d65b57c%40group.calendar.google.com&ctz=America%2FChicago&bgcolor=%230a0e1a&color=%2300b4d8"
          style={{ width: '100%', height: '500px', border: 'none' }}
          title="Team Calendar"
        />
      </div>

      <div className="section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div className="section-title" style={{ margin: 0 }}>Meeting Resources</div>
          {isAdmin && <button className="btn btn-primary" onClick={handleAddClick}>+ Add Link</button>}
        </div>

        {meetings.length === 0 ? (
          <div className="empty-state glass-card"><div className="empty-icon"></div><p>No meeting links yet.</p></div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Date</th><th>Meeting</th><th>Slides</th><th>Minutes</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {[...meetings].reverse().map(m => (
                  <tr key={m.id}>
                    <td>{formatDate(m.date)}</td>
                    <td style={{ fontWeight: 500, color: 'var(--color-text)' }}>{m.title}</td>
                    <td>{m.slidesUrl ? <a href={m.slidesUrl} target="_blank" rel="noreferrer">Open Slides</a> : '—'}</td>
                    <td>{m.minutesUrl ? <a href={m.minutesUrl} target="_blank" rel="noreferrer">Open Minutes</a> : '—'}</td>
                    {isAdmin && (
                      <td>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button className="btn btn-icon btn-sm" onClick={() => handleEdit(m)} title="Edit">Edit</button>
                          <button className="btn btn-icon btn-danger btn-sm" onClick={() => handleDelete(m.id)} title="Delete">Del</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>{editingId ? 'Edit' : 'Add'} Meeting Link</h2>
            <form onSubmit={handleSave}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Date</label>
                  <input type="date" className="form-input" required value={form.date} onChange={e => setForm({...form, date: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Meeting Title</label>
                  <input className="form-input" required value={form.title} onChange={e => setForm({...form, title: e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Slides URL</label>
                <input className="form-input" value={form.slidesUrl} onChange={e => setForm({...form, slidesUrl: e.target.value})} placeholder="https://..." />
              </div>
              <div className="form-group">
                <label className="form-label">Minutes URL</label>
                <input className="form-input" value={form.minutesUrl} onChange={e => setForm({...form, minutesUrl: e.target.value})} placeholder="https://..." />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
