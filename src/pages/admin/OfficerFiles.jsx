import { useCallback, useEffect, useState } from 'react';
import { listFiles, uploadFile, deleteFile } from '../../lib/backend';
import SyncStatus from '../../components/SyncStatus';

const MAX_BYTES = 10 * 1024 * 1024;

export default function OfficerFiles() {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const result = await listFiles();
    return result;
  }, []);

  const refresh = useCallback(async () => {
    const result = await load();
    setFiles(result.data);
    setError(result.error || '');
    setLoading(false);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await load();
      if (cancelled) return;
      setFiles(result.data);
      setError(result.error || '');
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const handleFileUpload = async (e) => {
    const input = e.target;
    const file = input.files[0];
    if (!file) return;

    if (file.size > MAX_BYTES) {
      setError('File size must be less than 10MB.');
      input.value = '';
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setError('');
    setNotice('');

    const result = await uploadFile(file, setUploadProgress);

    setUploading(false);
    setUploadProgress(0);
    input.value = '';

    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice(`Uploaded "${file.name}".`);
    await refresh();
  };

  const handleDelete = async (id, storagePath) => {
    if (!window.confirm('Are you sure you want to delete this file?')) return;

    setError('');
    setNotice('');
    const result = await deleteFile(id, storagePath);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setNotice('File deleted.');
  };

  const formatSize = (bytes) => {
    if (!bytes || bytes <= 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <h1 className="page-title">Officer Files</h1>
        <p className="page-subtitle">Manage and share important documents for officers.</p>
      </div>

      <SyncStatus />

      <div className="card" style={{ marginBottom: '2rem' }}>
        <h2 style={{ marginBottom: '1rem', fontSize: '1.25rem', fontWeight: '600' }}>Upload New File</h2>
        {error && (
          <div role="alert" style={{ marginBottom: '1rem', padding: '0.75rem 1rem', borderRadius: '6px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.45)', fontSize: '0.85rem' }}>
            {error}
          </div>
        )}
        {notice && (
          <div role="status" style={{ marginBottom: '1rem', padding: '0.75rem 1rem', borderRadius: '6px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.45)', fontSize: '0.85rem' }}>
            {notice}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'flex-start' }}>
          <input
            type="file"
            id="file-upload"
            onChange={handleFileUpload}
            disabled={uploading}
            style={{
              padding: '0.5rem',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              width: '100%',
              maxWidth: '400px',
            }}
          />

          {uploading && (
            <div style={{ width: '100%', maxWidth: '400px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                <span>Uploading…</span>
                <span>{Math.round(uploadProgress)}%</span>
              </div>
              <div style={{ height: '8px', background: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    background: 'var(--primary-color)',
                    width: `${uploadProgress}%`,
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div
        className="files-grid"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.5rem' }}
      >
        {files.length === 0 && !uploading && (
          <div className="empty-state" style={{ gridColumn: '1 / -1', padding: '3rem', textAlign: 'center', background: 'var(--card-bg)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <p style={{ color: 'var(--text-secondary)' }}>
              {loading ? 'Loading files…' : 'No files have been uploaded yet.'}
            </p>
          </div>
        )}

        {files.map((file) => (
          <div key={file.id} className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div style={{ flex: 1, marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                <div
                  style={{
                    width: '40px', height: '40px',
                    background: 'rgba(59, 130, 246, 0.1)',
                    color: 'var(--primary-color)',
                    borderRadius: '8px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 'bold', fontSize: '1.2rem',
                  }}
                >
                  📄
                </div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '600', margin: 0, wordBreak: 'break-all' }}>
                  {file.name}
                </h3>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', margin: 0 }}>
                {formatSize(file.size)} •{' '}
                {file.createdAt ? new Date(file.createdAt).toLocaleDateString() : 'Just now'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
              <a
                href={file.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ flex: 1, textAlign: 'center', textDecoration: 'none', padding: '0.5rem', borderRadius: '6px', fontSize: '0.875rem' }}
              >
                Download
              </a>
              <button
                onClick={() => handleDelete(file.id, file.storagePath)}
                className="btn"
                style={{ flex: 1, padding: '0.5rem', borderRadius: '6px', fontSize: '0.875rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none' }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
