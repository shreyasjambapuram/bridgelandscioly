import { useEffect, useState } from 'react';
import { MODE, subscribeStatus, retryConnection, getStatus } from '../lib/backend';

/**
 * Explains, in place, why the portal cannot reach the database. Without this a
 * failed save looked identical to a successful one.
 */
export default function SyncStatus({ compact = false }) {
  const [{ mode, lastError }, setStatus] = useState(getStatus);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => subscribeStatus(setStatus), []);

  if (mode !== MODE.OFFLINE || !lastError || dismissed) return null;

  return (
    <div
      role="status"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.75rem',
        padding: compact ? '0.7rem 0.9rem' : '1rem 1.15rem',
        marginBottom: '1.5rem',
        background: 'rgba(245, 158, 11, 0.12)',
        border: '1px solid rgba(245, 158, 11, 0.45)',
        borderRadius: 'var(--radius-md, 8px)',
        color: 'var(--color-text, #e5e7eb)',
        fontSize: compact ? '0.82rem' : '0.88rem',
        lineHeight: 1.5,
      }}
    >
      <span style={{ fontSize: '1.1rem', lineHeight: 1.2 }} aria-hidden="true">⚠️</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: 'block', marginBottom: '0.25rem' }}>
          Not connected to the database — changes are not being saved
        </strong>
        <span style={{ color: 'var(--color-text-secondary, #9ca3af)' }}>{lastError}</span>
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.7rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              retryConnection();
              window.location.reload();
            }}
          >
            Retry connection
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDismissed(true)}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
