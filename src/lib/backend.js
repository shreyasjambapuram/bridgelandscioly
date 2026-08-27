import { supabase, isConfigValid } from './supabase';

/**
 * Single persistence layer for the whole portal, backed by Supabase Postgres.
 *
 * Two guarantees for callers:
 *   1. A failure is always reported. Every mutation resolves to a result object
 *      carrying `error` (plain English) instead of throwing or silently
 *      succeeding, which is what made saves appear to work and then vanish.
 *   2. Reads are cached to localStorage, so a network blip renders the last
 *      known data rather than an empty page. Writes are NOT faked offline:
 *      rows carry server-generated ids and foreign keys, so inventing local
 *      ones would create rows that can never be reconciled. An unreachable
 *      server produces a visible error, not a phantom save.
 */

const CACHE_PREFIX = 'scioly_cache_';

export const MODE = {
  ONLINE: 'online',
  OFFLINE: 'offline',
  UNKNOWN: 'unknown',
};

let mode = isConfigValid ? MODE.UNKNOWN : MODE.OFFLINE;
let lastError = isConfigValid
  ? null
  : 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your .env file.';

const listeners = new Set();

function emit() {
  const snapshot = { mode, lastError };
  for (const fn of listeners) {
    try {
      fn(snapshot);
    } catch (err) {
      console.error('backend status listener failed:', err);
    }
  }
}

export function getStatus() {
  return { mode, lastError };
}

export function subscribeStatus(fn) {
  listeners.add(fn);
  fn({ mode, lastError });
  return () => listeners.delete(fn);
}

export function retryConnection() {
  if (!isConfigValid) return;
  mode = MODE.UNKNOWN;
  lastError = null;
  emit();
}

/** Turns a PostgREST / network error into something an officer can act on. */
export function describeError(err) {
  if (!err) return 'Unknown error.';

  // supabase-js surfaces fetch failures as a plain TypeError.
  if (err.name === 'TypeError' || /fetch|network/i.test(err.message || '')) {
    return 'Cannot reach the database. Check your internet connection, then use Retry.';
  }

  switch (err.code) {
    case '42501':
    case 'PGRST301':
      return 'The database rejected this request (row level security). Check the policies in supabase/migrations, or see SUPABASE_SETUP.md.';
    case '23505':
      return 'That record already exists.';
    case '23503':
      return 'That student is not on the roster, so points cannot be recorded for them.';
    case '23514':
      return `The database rejected this value: ${err.message || 'failed a validity check'}`;
    case '22P02':
      return 'One of the values is the wrong type (for example letters in a number field).';
    case 'PGRST116':
      return 'That record no longer exists — it may have been deleted by another officer.';
    default:
      return err.message ? `Database error: ${err.message}` : 'The database returned an unknown error.';
  }
}

function markOnline() {
  if (mode !== MODE.ONLINE || lastError !== null) {
    mode = MODE.ONLINE;
    lastError = null;
    emit();
  }
}

function markOffline(err) {
  const message = describeError(err);
  if (mode !== MODE.OFFLINE || lastError !== message) {
    mode = MODE.OFFLINE;
    lastError = message;
    emit();
  }
  return message;
}

/* ── Read cache ───────────────────────────────────────────────────────────── */

function cacheGet(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function cacheSet(key, value) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // A full or blocked localStorage only costs us the offline cache.
  }
}

/* ── Table configuration ──────────────────────────────────────────────────── */

/**
 * Maps the camelCase field names the UI already uses onto snake_case columns.
 * `pk` names the primary key when it is not `id`.
 */
const TABLES = {
  meeting_links: {
    table: 'meeting_links',
    orderBy: { column: 'meeting_date', ascending: true },
    fields: { date: 'meeting_date', title: 'title', slidesUrl: 'slides_url', minutesUrl: 'minutes_url' },
  },
  signup_links: {
    table: 'signup_links',
    orderBy: { column: 'event_date', ascending: false },
    fields: { title: 'title', category: 'category', url: 'url', date: 'event_date', status: 'status' },
  },
  deadlines: {
    table: 'deadlines',
    orderBy: { column: 'due_date', ascending: true },
    fields: { title: 'title', date: 'due_date', category: 'category', notes: 'notes' },
  },
  notes: {
    table: 'notes',
    orderBy: { column: 'created_at', ascending: true },
    fields: {
      title: 'title', event: 'event', season: 'season',
      author: 'author', description: 'description', url: 'url',
    },
  },
  practice_tests: {
    table: 'practice_tests',
    orderBy: { column: 'title', ascending: true },
    fields: { title: 'title', difficulty: 'difficulty', year: 'year', url: 'url' },
  },
  study_hours: {
    table: 'study_hours',
    orderBy: { column: 'logged_on', ascending: false },
    fields: {
      memberName: 'member_name', date: 'logged_on', duration: 'duration',
      event: 'event', notes: 'notes',
    },
  },
  members: {
    table: 'members',
    pk: 's_number',
    orderBy: { column: 'name', ascending: true },
    fields: { name: 'name', position: 'position', grade: 'grade', email: 'email', hours: 'baseline_hours' },
  },
};

function configFor(name) {
  const config = TABLES[name];
  if (!config) throw new Error(`Unknown collection "${name}"`);
  return config;
}

/** DB row -> the shape the pages already expect. */
function toApp(config, row) {
  const out = { id: String(row[config.pk || 'id']) };
  for (const [appKey, column] of Object.entries(config.fields)) {
    const value = row[column];
    // Pages treat these as strings; null would break date formatting and inputs.
    out[appKey] = value === null || value === undefined ? '' : value;
  }
  return out;
}

/** App object -> a DB row, dropping unknown keys and empty dates. */
function toRow(config, item) {
  const row = {};
  for (const [appKey, column] of Object.entries(config.fields)) {
    if (!(appKey in item)) continue;
    let value = item[appKey];
    if (value === '' && (column.endsWith('_date') || column.endsWith('_on'))) value = null;
    if (value === undefined) continue;
    row[column] = value;
  }
  return row;
}

/* ── Collection API ───────────────────────────────────────────────────────── */

export async function listCollection(name) {
  const config = configFor(name);

  if (isConfigValid) {
    const { data, error } = await supabase
      .from(config.table)
      .select('*')
      .order(config.orderBy.column, { ascending: config.orderBy.ascending, nullsFirst: false });

    if (!error) {
      markOnline();
      const items = data.map((row) => toApp(config, row));
      cacheSet(name, items);
      return { data: items, online: true, error: null };
    }
    console.error(`[backend] read "${name}" failed:`, error);
    markOffline(error);
  }

  return { data: cacheGet(name) || [], online: false, error: lastError };
}

export async function createItem(name, item) {
  const config = configFor(name);
  if (!isConfigValid) return { data: null, online: false, error: lastError };

  const { data, error } = await supabase
    .from(config.table)
    .insert(toRow(config, item))
    .select()
    .single();

  if (error) {
    console.error(`[backend] create in "${name}" failed:`, error);
    return { data: null, online: false, error: markOffline(error) };
  }
  markOnline();
  return { data: toApp(config, data), online: true, error: null };
}

export async function updateItem(name, id, updates) {
  const config = configFor(name);
  if (!isConfigValid) return { data: null, online: false, error: lastError };

  const { data, error } = await supabase
    .from(config.table)
    .update(toRow(config, updates))
    .eq(config.pk || 'id', id)
    .select()
    .single();

  if (error) {
    console.error(`[backend] update "${name}/${id}" failed:`, error);
    return { data: null, online: false, error: markOffline(error) };
  }
  markOnline();
  return { data: toApp(config, data), online: true, error: null };
}

export async function deleteItem(name, id) {
  const config = configFor(name);
  if (!isConfigValid) return { ok: false, online: false, error: lastError };

  const { error } = await supabase.from(config.table).delete().eq(config.pk || 'id', id);

  if (error) {
    console.error(`[backend] delete "${name}/${id}" failed:`, error);
    return { ok: false, online: false, error: markOffline(error) };
  }
  markOnline();
  return { ok: true, online: true, error: null };
}

/* ── Points ───────────────────────────────────────────────────────────────── */

/**
 * Points live in `point_transactions`, one row each, with totals derived by the
 * `member_totals` view. The old design stored a JSON array on the member and
 * rewrote all of it on every edit, so two officers grading at once silently
 * overwrote each other.
 */

const POINTS_CACHE = 'member_points_';

function normalizeTransaction(row) {
  return {
    id: row.id,
    date: row.occurred_on,
    reason: row.reason,
    points: row.points,
  };
}

/** Every member who has at least one transaction, ranked for the leaderboard. */
export async function listMemberTotals() {
  if (isConfigValid) {
    const { data, error } = await supabase
      .from('member_totals')
      .select('*')
      .gt('transaction_count', 0)
      .order('total_points', { ascending: false });

    if (!error) {
      markOnline();
      const items = data.map((r) => ({
        sNumber: r.s_number,
        name: r.name || '',
        position: r.position || 'Member',
        totalPoints: r.total_points,
        transactionCount: r.transaction_count,
      }));
      cacheSet('member_totals', items);
      return { data: items, online: true, error: null };
    }
    console.error('[backend] read member_totals failed:', error);
    markOffline(error);
  }
  return { data: cacheGet('member_totals') || [], online: false, error: lastError };
}

/** The whole roster, for the admin search box. */
export async function listRoster() {
  if (isConfigValid) {
    const { data, error } = await supabase
      .from('members')
      .select('s_number, name, position')
      .order('name', { ascending: true });

    if (!error) {
      markOnline();
      const items = data.map((r) => ({
        sNumber: r.s_number,
        name: r.name || '',
        position: r.position || 'Member',
      }));
      cacheSet('roster', items);
      return { data: items, online: true, error: null };
    }
    console.error('[backend] read roster failed:', error);
    markOffline(error);
  }
  return { data: cacheGet('roster') || [], online: false, error: lastError };
}

/** One member with their full ledger. */
export async function readMember(sNumber) {
  if (isConfigValid) {
    const [memberRes, txRes] = await Promise.all([
      supabase.from('members').select('s_number, name, position').eq('s_number', sNumber).maybeSingle(),
      supabase
        .from('point_transactions')
        .select('id, occurred_on, reason, points')
        .eq('s_number', sNumber)
        .order('occurred_on', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);

    const error = memberRes.error || txRes.error;
    if (!error) {
      markOnline();
      const history = (txRes.data || []).map(normalizeTransaction);
      const record = {
        sNumber,
        name: memberRes.data?.name || '',
        position: memberRes.data?.position || 'Member',
        onRoster: Boolean(memberRes.data),
        history,
        totalPoints: history.reduce((sum, h) => sum + (Number(h.points) || 0), 0),
      };
      cacheSet(POINTS_CACHE + sNumber, record);
      return { data: record, online: true, error: null };
    }
    console.error(`[backend] read member "${sNumber}" failed:`, error);
    markOffline(error);
  }

  return { data: cacheGet(POINTS_CACHE + sNumber), online: false, error: lastError };
}

/** Adds the member if they are not on the roster yet, then sets their name. */
export async function saveMemberName(sNumber, name) {
  if (!isConfigValid) return { ok: false, online: false, error: lastError };

  const { error } = await supabase
    .from('members')
    .upsert({ s_number: sNumber, name }, { onConflict: 's_number' });

  if (error) {
    console.error(`[backend] save member name "${sNumber}" failed:`, error);
    return { ok: false, online: false, error: markOffline(error) };
  }
  markOnline();
  return { ok: true, online: true, error: null };
}

export async function addTransaction(sNumber, { date, reason, points }) {
  if (!isConfigValid) return { data: null, online: false, error: lastError };

  // The FK requires the member row to exist; officers can grade someone who was
  // added to the club after the roster was last imported.
  const { error: memberError } = await supabase
    .from('members')
    .upsert({ s_number: sNumber }, { onConflict: 's_number', ignoreDuplicates: true });

  if (memberError) {
    console.error(`[backend] ensure member "${sNumber}" failed:`, memberError);
    return { data: null, online: false, error: markOffline(memberError) };
  }

  const { data, error } = await supabase
    .from('point_transactions')
    .insert({ s_number: sNumber, occurred_on: date || null, reason, points })
    .select('id, occurred_on, reason, points')
    .single();

  if (error) {
    console.error(`[backend] add transaction for "${sNumber}" failed:`, error);
    return { data: null, online: false, error: markOffline(error) };
  }
  markOnline();
  return { data: normalizeTransaction(data), online: true, error: null };
}

export async function updateTransaction(id, { date, reason, points }) {
  if (!isConfigValid) return { data: null, online: false, error: lastError };

  const patch = {};
  if (date !== undefined) patch.occurred_on = date || null;
  if (reason !== undefined) patch.reason = reason;
  if (points !== undefined) patch.points = points;

  const { data, error } = await supabase
    .from('point_transactions')
    .update(patch)
    .eq('id', id)
    .select('id, occurred_on, reason, points')
    .single();

  if (error) {
    console.error(`[backend] update transaction "${id}" failed:`, error);
    return { data: null, online: false, error: markOffline(error) };
  }
  markOnline();
  return { data: normalizeTransaction(data), online: true, error: null };
}

export async function deleteTransaction(id) {
  if (!isConfigValid) return { ok: false, online: false, error: lastError };

  const { error } = await supabase.from('point_transactions').delete().eq('id', id);

  if (error) {
    console.error(`[backend] delete transaction "${id}" failed:`, error);
    return { ok: false, online: false, error: markOffline(error) };
  }
  markOnline();
  return { ok: true, online: true, error: null };
}

/* ── Officer files (Storage) ──────────────────────────────────────────────── */

export const FILES_BUCKET = 'officer-files';

export async function listFiles() {
  if (!isConfigValid) return { data: [], online: false, error: lastError };

  const { data, error } = await supabase
    .from('officer_files')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[backend] list files failed:', error);
    return { data: [], online: false, error: markOffline(error) };
  }
  markOnline();
  return {
    data: data.map((row) => ({
      id: row.id,
      name: row.name,
      size: row.size,
      type: row.mime_type,
      storagePath: row.storage_path,
      createdAt: row.created_at,
      url: supabase.storage.from(FILES_BUCKET).getPublicUrl(row.storage_path).data.publicUrl,
    })),
    online: true,
    error: null,
  };
}

export async function uploadFile(file, onProgress) {
  if (!isConfigValid) return { data: null, online: false, error: lastError };

  const safeName = file.name.replace(/[^\w.-]+/g, '_');
  const storagePath = `${Date.now()}_${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(FILES_BUCKET)
    .upload(storagePath, file, { contentType: file.type || undefined, upsert: false });

  if (uploadError) {
    console.error('[backend] upload failed:', uploadError);
    return { data: null, online: false, error: describeStorageError(uploadError) };
  }
  onProgress?.(100);

  const { data, error } = await supabase
    .from('officer_files')
    .insert({
      name: file.name,
      size: file.size,
      mime_type: file.type || 'application/octet-stream',
      storage_path: storagePath,
    })
    .select()
    .single();

  if (error) {
    console.error('[backend] file record insert failed:', error);
    // Roll the blob back so the bucket does not collect files nothing points at.
    await supabase.storage.from(FILES_BUCKET).remove([storagePath]);
    return {
      data: null,
      online: false,
      error: `The file uploaded but its database record failed, so the upload was rolled back. ${describeError(error)}`,
    };
  }

  markOnline();
  return {
    data: {
      id: data.id,
      name: data.name,
      size: data.size,
      type: data.mime_type,
      storagePath: data.storage_path,
      createdAt: data.created_at,
      url: supabase.storage.from(FILES_BUCKET).getPublicUrl(data.storage_path).data.publicUrl,
    },
    online: true,
    error: null,
  };
}

export async function deleteFile(id, storagePath) {
  if (!isConfigValid) return { ok: false, online: false, error: lastError };

  if (storagePath) {
    const { error: storageError } = await supabase.storage.from(FILES_BUCKET).remove([storagePath]);
    // A missing object still means the end state we want, so keep going.
    if (storageError) console.error('[backend] storage delete failed:', storageError);
  }

  const { error } = await supabase.from('officer_files').delete().eq('id', id);
  if (error) {
    console.error('[backend] file record delete failed:', error);
    return { ok: false, online: false, error: markOffline(error) };
  }
  markOnline();
  return { ok: true, online: true, error: null };
}

function describeStorageError(err) {
  const message = err?.message || '';
  if (/exceeded the maximum allowed size|payload too large/i.test(message)) {
    return 'That file is larger than the 10 MB limit.';
  }
  if (/already exists/i.test(message)) {
    return 'A file with that name was just uploaded. Try again.';
  }
  if (/bucket.*not found/i.test(message)) {
    return 'The "officer-files" storage bucket is missing. See SUPABASE_SETUP.md.';
  }
  if (/row.level security|not authorized|403/i.test(message)) {
    return 'Storage rejected this upload (row level security). See SUPABASE_SETUP.md.';
  }
  return message ? `Upload failed: ${message}` : 'Upload failed for an unknown reason.';
}
