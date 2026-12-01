/* ============================================================
   DB.JS — LocalStorage Data Layer
   ============================================================ */

const DB_KEY = 'butce_v1';

function getDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return makeDefaultDB();
    const parsed = JSON.parse(raw);
    return {
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      incomeSources: Array.isArray(parsed.incomeSources) ? parsed.incomeSources : [],
      offDays: Array.isArray(parsed.offDays) ? parsed.offDays : [],
      monthAdjustments: parsed.monthAdjustments && typeof parsed.monthAdjustments === 'object' ? parsed.monthAdjustments : {},
    };
  } catch { return makeDefaultDB(); }
}

function makeDefaultDB() {
  return {
    transactions: [],
    categories: [],
    incomeSources: [],
    offDays: [],
    monthAdjustments: {},
  };
}

function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---- TRANSACTIONS ---- */
function getTransactions() {
  return getDB().transactions;
}

function getTransactionsByMonth(year, month) {
  return getTransactions().filter(tx => {
    const d = new Date(tx.date + 'T00:00:00');
    return d.getFullYear() === year && d.getMonth() + 1 === month;
  });
}

function addTransaction(tx) {
  const db = getDB();
  tx.id = newId();
  tx.createdAt = new Date().toISOString();
  db.transactions.unshift(tx);
  saveDB(db);
  syncMutation('upsert', 'transactions', txToRow(tx));
  return tx;
}

function deleteTransaction(id) {
  const db = getDB();
  db.transactions = db.transactions.filter(t => t.id !== id);
  saveDB(db);
  syncMutation('delete', 'transactions', null, { id });
}

/* ---- CATEGORIES ---- */
function getCategories() {
  return getDB().categories;
}

function addCategory(cat) {
  const db = getDB();
  cat.id = newId();
  cat.createdAt = new Date().toISOString();
  db.categories.push(cat);
  saveDB(db);
  syncMutation('upsert', 'categories', catToRow(cat));
  return cat;
}

function updateCategory(id, data) {
  const db = getDB();
  const i = db.categories.findIndex(c => c.id === id);
  if (i !== -1) {
    db.categories[i] = { ...db.categories[i], ...data };
    saveDB(db);
    syncMutation('upsert', 'categories', catToRow(db.categories[i]));
  }
}

function deleteCategory(id) {
  const db = getDB();
  db.categories = db.categories.filter(c => c.id !== id);
  saveDB(db);
  syncMutation('delete', 'categories', null, { id });
}

/* ---- INCOME SOURCES ---- */
function getIncomeSources() {
  return getDB().incomeSources;
}

function addIncomeSource(src) {
  const db = getDB();
  src.id = newId();
  src.createdAt = new Date().toISOString();
  db.incomeSources.push(src);
  saveDB(db);
  syncMutation('upsert', 'income_sources', srcToRow(src));
  return src;
}

function updateIncomeSource(id, data) {
  const db = getDB();
  const i = db.incomeSources.findIndex(s => s.id === id);
  if (i !== -1) {
    db.incomeSources[i] = { ...db.incomeSources[i], ...data };
    saveDB(db);
    syncMutation('upsert', 'income_sources', srcToRow(db.incomeSources[i]));
  }
}

function deleteIncomeSource(id) {
  const db = getDB();
  db.incomeSources = db.incomeSources.filter(s => s.id !== id);
  saveDB(db);
  syncMutation('delete', 'income_sources', null, { id });
}

/* ---- OFF DAYS & WEEKDAY ADJUSTMENTS ---- */
function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function toDateStr(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDateParts(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return { y, m, d };
}

function getOffDays() {
  return getDB().offDays;
}

function addOffDay(entry) {
  const db = getDB();
  let start = entry.startDate;
  let end = entry.endDate || entry.startDate;
  if (end < start) [start, end] = [end, start];
  const item = {
    id: newId(),
    startDate: start,
    endDate: end,
    reason: (entry.reason || '').trim() || 'İzin / Tatil',
    createdAt: new Date().toISOString(),
  };
  db.offDays.push(item);
  db.offDays.sort((a, b) => a.startDate.localeCompare(b.startDate));
  saveDB(db);
  syncMutation('upsert', 'off_days', offToRow(item));
  return item;
}

function deleteOffDay(id) {
  const db = getDB();
  db.offDays = db.offDays.filter(o => o.id !== id);
  saveDB(db);
  syncMutation('delete', 'off_days', null, { id });
}

function getMonthAdjustment(year, month) {
  const db = getDB();
  return Number(db.monthAdjustments[monthKey(year, month)] || 0);
}

function setMonthAdjustment(year, month, value) {
  const db = getDB();
  const key = monthKey(year, month);
  if (!value) {
    delete db.monthAdjustments[key];
    saveDB(db);
    syncMutation('delete', 'month_adjustments', null, { month_key: key });
  } else {
    db.monthAdjustments[key] = value;
    saveDB(db);
    syncMutation('upsert', 'month_adjustments', {
      month_key: key,
      delta: Number(value),
      updated_at: new Date().toISOString(),
    });
  }
}

function countWeekdaysInRange(startDate, endDate, filterYear = null, filterMonth = null) {
  if (!startDate) return 0;
  let s = startDate;
  let e = endDate || startDate;
  if (e < s) [s, e] = [e, s];

  const sp = parseDateParts(s);
  const ep = parseDateParts(e);
  if (!sp.y || !sp.m || !sp.d || !ep.y || !ep.m || !ep.d) return 0;

  let cur = new Date(sp.y, sp.m - 1, sp.d);
  const last = new Date(ep.y, ep.m - 1, ep.d);
  let count = 0;

  while (cur <= last) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) {
      if (!filterYear || (cur.getFullYear() === filterYear && cur.getMonth() + 1 === filterMonth)) {
        count++;
      }
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

/* ---- CALCULATIONS ---- */

/**
 * Returns raw calendar weekdays (Mon–Fri) in a given month.
 */
function getBaseWeekdaysInMonth(year, month) {
  let count = 0;
  const days = new Date(year, month, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

/**
 * Detailed weekday calculation accounting for leave/holiday dates and manual ± adjustment.
 */
function getWeekdaysDetails(year, month) {
  const baseWeekdays = getBaseWeekdaysInMonth(year, month);
  const offDays = getOffDays();
  const days = new Date(year, month, 0).getDate();
  const monthStart = toDateStr(year, month, 1);
  const monthEnd = toDateStr(year, month, days);

  const offWeekdayDates = new Set();
  for (let d = 1; d <= days; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow === 0 || dow === 6) continue;
    const ds = toDateStr(year, month, d);
    if (offDays.some(o => ds >= o.startDate && ds <= o.endDate)) {
      offWeekdayDates.add(ds);
    }
  }

  const monthOffDays = offDays
    .filter(o => o.endDate >= monthStart && o.startDate <= monthEnd)
    .map(o => ({
      ...o,
      deductedWeekdays: countWeekdaysInRange(o.startDate, o.endDate, year, month),
    }));

  const offWeekdaysCount = offWeekdayDates.size;
  const manualAdjustment = getMonthAdjustment(year, month);
  const effectiveWeekdays = Math.max(0, baseWeekdays - offWeekdaysCount + manualAdjustment);

  return {
    baseWeekdays,
    offWeekdaysCount,
    manualAdjustment,
    effectiveWeekdays,
    monthOffDays,
  };
}

/**
 * Returns effective active weekdays for a given month.
 */
function getWeekdaysInMonth(year, month) {
  return getWeekdaysDetails(year, month).effectiveWeekdays;
}

/**
 * Calculates estimated monthly budget based on:
 * - hafta_ici categories: amount/day × effective weekdays in month
 * - sabit categories: fixed monthly amount
 */
function calcMonthlyEstimate(year, month) {
  const weekdayDetails = getWeekdaysDetails(year, month);
  const weekdays = weekdayDetails.effectiveWeekdays;
  const categories = getCategories();
  let total = 0;
  const breakdown = categories.map(cat => {
    const monthly = cat.type === 'hafta_ici'
      ? (cat.amount || 0) * weekdays
      : (cat.amount || 0);
    total += monthly;
    return { ...cat, monthlyAmount: monthly };
  });
  return { total, weekdays, weekdayDetails, breakdown };
}

/**
 * Full month statistics combining actual transactions + estimates
 */
function calcMonthStats(year, month) {
  const txs = getTransactionsByMonth(year, month);
  const totalGelir = txs.filter(t => t.type === 'gelir').reduce((s, t) => s + t.amount, 0);
  const totalGider = txs.filter(t => t.type === 'gider').reduce((s, t) => s + t.amount, 0);
  const { total: estimated, weekdays, weekdayDetails, breakdown } = calcMonthlyEstimate(year, month);
  return { txs, totalGelir, totalGider, net: totalGelir - totalGider, estimated, weekdays, weekdayDetails, breakdown };
}

/* ============================================================
   CLOUD SYNC (SUPABASE AUTH + POSTGRES + REALTIME)
   ============================================================ */
const SUPABASE_URL = 'https://tsuxdtxperpzeyadparz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_SWThEdbkgdtwrR2wXIzerw___ApgXia';
const PENDING_KEY = 'butce_pending_v1';
const SYNC_META_KEY = 'butce_sync_meta_v1';

let sbClient = null;
let cloudUser = null;
let syncStatus = 'local'; // 'local' | 'syncing' | 'synced' | 'offline' | 'error'
let syncError = '';
let syncInFlight = null;
let realtimeChannel = null;
let realtimeDebounce = null;
let onCloudChangeCb = null;

function txToRow(tx) {
  return {
    id: tx.id,
    type: tx.type,
    amount: Number(tx.amount) || 0,
    date: tx.date,
    note: tx.note || '',
    category_id: tx.categoryId || null,
    category_name: tx.categoryName || null,
    source_id: tx.sourceId || null,
    source_name: tx.sourceName || null,
    created_at: tx.createdAt || new Date().toISOString(),
  };
}

function rowToTx(r) {
  const tx = {
    id: r.id,
    type: r.type,
    amount: Number(r.amount) || 0,
    date: r.date,
    note: r.note || '',
    createdAt: r.created_at,
  };
  if (r.category_id) tx.categoryId = r.category_id;
  if (r.category_name) tx.categoryName = r.category_name;
  if (r.source_id) tx.sourceId = r.source_id;
  if (r.source_name) tx.sourceName = r.source_name;
  return tx;
}

function catToRow(c) {
  return {
    id: c.id,
    name: c.name,
    icon: c.icon || '💸',
    color: c.color || '#EF4444',
    type: c.type || 'hafta_ici',
    amount: Number(c.amount) || 0,
    created_at: c.createdAt || new Date().toISOString(),
  };
}

function rowToCat(r) {
  return {
    id: r.id,
    name: r.name,
    icon: r.icon || '💸',
    color: r.color || '#EF4444',
    type: r.type || 'hafta_ici',
    amount: Number(r.amount) || 0,
    createdAt: r.created_at,
  };
}

function srcToRow(s) {
  return {
    id: s.id,
    name: s.name,
    icon: s.icon || '💰',
    color: s.color || '#10B981',
    expected_amount: Number(s.expectedAmount) || 0,
    expected_day: s.expectedDay ? Number(s.expectedDay) : null,
    created_at: s.createdAt || new Date().toISOString(),
  };
}

function rowToSrc(r) {
  return {
    id: r.id,
    name: r.name,
    icon: r.icon || '💰',
    color: r.color || '#10B981',
    expectedAmount: Number(r.expected_amount) || 0,
    expectedDay: r.expected_day ? Number(r.expected_day) : null,
    createdAt: r.created_at,
  };
}

function offToRow(o) {
  return {
    id: o.id,
    start_date: o.startDate,
    end_date: o.endDate || o.startDate,
    reason: o.reason || 'İzin / Tatil',
    created_at: o.createdAt || new Date().toISOString(),
  };
}

function rowToOff(r) {
  return {
    id: r.id,
    startDate: r.start_date,
    endDate: r.end_date,
    reason: r.reason || 'İzin / Tatil',
    createdAt: r.created_at,
  };
}

function getPendingOps() {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

function savePendingOps(ops) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(ops));
}

function getSyncMeta() {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function saveSyncMeta(meta) {
  localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
}

function notifyCloudChange() {
  if (typeof onCloudChangeCb === 'function') {
    onCloudChangeCb();
  }
}

function syncMutation(opType, table, row = null, match = null) {
  if (typeof window === 'undefined' || !cloudUser) return;
  const ops = getPendingOps();
  ops.push({ id: newId(), opType, table, row, match });
  savePendingOps(ops);
  flushPendingOps();
}

async function flushPendingOps() {
  if (!sbClient || !cloudUser) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    syncStatus = 'offline';
    notifyCloudChange();
    return false;
  }

  let ops = getPendingOps();
  if (ops.length === 0) return true;

  syncStatus = 'syncing';
  syncError = '';
  notifyCloudChange();

  while (ops.length > 0) {
    const op = ops[0];
    try {
      let res;
      if (op.opType === 'upsert') {
        res = await sbClient.from(op.table).upsert({ ...op.row, user_id: cloudUser.id });
      } else {
        let q = sbClient.from(op.table).delete().eq('user_id', cloudUser.id);
        for (const [k, v] of Object.entries(op.match || {})) {
          q = q.eq(k, v);
        }
        res = await q;
      }
      if (res.error) throw res.error;
      ops.shift();
      savePendingOps(ops);
    } catch (err) {
      syncStatus = (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'error';
      syncError = err?.message || 'Senkronizasyon hatası';
      notifyCloudChange();
      return false;
    }
  }

  const meta = getSyncMeta();
  meta.userId = cloudUser.id;
  meta.lastSyncAt = new Date().toISOString();
  saveSyncMeta(meta);
  syncStatus = 'synced';
  syncError = '';
  notifyCloudChange();
  return true;
}

async function pushLocalSnapshotToCloud(userId) {
  const db = getDB();
  const tasks = [];
  if (db.categories.length) {
    tasks.push(sbClient.from('categories').upsert(db.categories.map(c => ({ ...catToRow(c), user_id: userId }))));
  }
  if (db.incomeSources.length) {
    tasks.push(sbClient.from('income_sources').upsert(db.incomeSources.map(s => ({ ...srcToRow(s), user_id: userId }))));
  }
  if (db.transactions.length) {
    tasks.push(sbClient.from('transactions').upsert(db.transactions.map(t => ({ ...txToRow(t), user_id: userId }))));
  }
  if (db.offDays.length) {
    tasks.push(sbClient.from('off_days').upsert(db.offDays.map(o => ({ ...offToRow(o), user_id: userId }))));
  }
  const adjRows = Object.entries(db.monthAdjustments || {})
    .filter(([, delta]) => Number(delta) !== 0)
    .map(([month_key, delta]) => ({
      user_id: userId,
      month_key,
      delta: Number(delta),
      updated_at: new Date().toISOString(),
    }));
  if (adjRows.length) {
    tasks.push(sbClient.from('month_adjustments').upsert(adjRows));
  }

  const results = await Promise.all(tasks);
  for (const r of results) {
    if (r.error) throw r.error;
  }
}

async function syncWithCloud() {
  if (!sbClient || !cloudUser) return;
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      syncStatus = 'offline';
      notifyCloudChange();
      return;
    }

    syncStatus = 'syncing';
    syncError = '';
    notifyCloudChange();

    try {
      const meta = getSyncMeta();
      if (!meta.userId) {
        await pushLocalSnapshotToCloud(cloudUser.id);
        saveSyncMeta({ ...meta, userId: cloudUser.id });
      } else if (meta.userId !== cloudUser.id) {
        savePendingOps([]);
        saveDB(makeDefaultDB());
        saveSyncMeta({ userId: cloudUser.id });
      }

      const flushed = await flushPendingOps();
      if (!flushed) return;

      const uid = cloudUser.id;
      const [catsRes, srcsRes, txsRes, offRes, adjRes] = await Promise.all([
        sbClient.from('categories').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
        sbClient.from('income_sources').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
        sbClient.from('transactions').select('*').eq('user_id', uid).order('date', { ascending: false }).order('created_at', { ascending: false }),
        sbClient.from('off_days').select('*').eq('user_id', uid).order('start_date', { ascending: true }),
        sbClient.from('month_adjustments').select('*').eq('user_id', uid),
      ]);

      for (const r of [catsRes, srcsRes, txsRes, offRes, adjRes]) {
        if (r.error) throw r.error;
      }

      const monthAdjustments = {};
      for (const r of (adjRes.data || [])) {
        if (Number(r.delta) !== 0) monthAdjustments[r.month_key] = Number(r.delta);
      }

      const merged = {
        categories: (catsRes.data || []).map(rowToCat),
        incomeSources: (srcsRes.data || []).map(rowToSrc),
        transactions: (txsRes.data || []).map(rowToTx),
        offDays: (offRes.data || []).map(rowToOff),
        monthAdjustments,
      };

      saveDB(merged);
      saveSyncMeta({ userId: uid, lastSyncAt: new Date().toISOString() });
      syncStatus = 'synced';
      syncError = '';
      notifyCloudChange();
    } catch (err) {
      syncStatus = (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'error';
      syncError = err?.message || 'Senkronizasyon başarısız';
      notifyCloudChange();
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

function unsubscribeRealtime() {
  if (sbClient && realtimeChannel) {
    sbClient.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
}

function subscribeRealtime(userId) {
  unsubscribeRealtime();
  if (!sbClient || !userId) return;

  const scheduleSync = () => {
    clearTimeout(realtimeDebounce);
    realtimeDebounce = setTimeout(() => syncWithCloud(), 350);
  };

  const tables = ['categories', 'income_sources', 'transactions', 'off_days', 'month_adjustments'];
  let channel = sbClient.channel('butce-sync-' + userId);
  tables.forEach(table => {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` },
      scheduleSync
    );
  });
  realtimeChannel = channel.subscribe();
}

function handleCloudSession(session) {
  const nextUser = session?.user || null;
  const prevId = cloudUser?.id || null;
  const nextId = nextUser?.id || null;
  cloudUser = nextUser;

  if (!cloudUser) {
    unsubscribeRealtime();
    syncStatus = 'local';
    syncError = '';
    notifyCloudChange();
    return;
  }

  if (prevId !== nextId) {
    subscribeRealtime(nextId);
    syncWithCloud();
  }
}

async function initCloudSync(onChange) {
  onCloudChangeCb = onChange;
  if (typeof window === 'undefined' || !window.supabase?.createClient) {
    syncStatus = 'local';
    return;
  }

  sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  sbClient.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => handleCloudSession(session), 0);
  });

  window.addEventListener('online', () => {
    if (cloudUser) syncWithCloud();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && cloudUser) {
      syncWithCloud();
    }
  });

  try {
    const { data } = await sbClient.auth.getSession();
    handleCloudSession(data?.session || null);
  } catch {
    syncStatus = 'offline';
    notifyCloudChange();
  }
}

function translateAuthError(msg) {
  const m = String(msg || '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-posta veya şifre hatalı.';
  if (m.includes('email not confirmed')) return 'E-posta adresin henüz doğrulanmamış. Gelen kutundaki bağlantıya tıkla.';
  if (m.includes('user already registered')) return 'Bu e-posta adresi zaten kayıtlı. Giriş Yap sekmesini dene.';
  if (m.includes('at least 6 characters')) return 'Şifre en az 6 karakter olmalı.';
  if (m.includes('rate limit')) return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.';
  return msg || 'Bir hata oluştu.';
}

async function cloudSignIn(email, password) {
  if (!sbClient) return { error: 'İnternet bağlantısı olmadan giriş yapılamaz.' };
  const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
  if (error) return { error: translateAuthError(error.message) };
  handleCloudSession(data.session);
  return { user: data.user };
}

async function cloudSignUp(email, password) {
  if (!sbClient) return { error: 'İnternet bağlantısı olmadan kayıt yapılamaz.' };
  const redirectTo = typeof window !== 'undefined'
    ? (window.location.origin + window.location.pathname)
    : undefined;
  const { data, error } = await sbClient.auth.signUp({
    email,
    password,
    options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
  });
  if (error) return { error: translateAuthError(error.message) };
  if (data.session) {
    handleCloudSession(data.session);
    return { user: data.user, needsConfirmation: false };
  }
  return { user: data.user, needsConfirmation: true };
}

async function cloudSignOut() {
  unsubscribeRealtime();
  cloudUser = null;
  savePendingOps([]);
  saveSyncMeta({});
  saveDB(makeDefaultDB());
  syncStatus = 'local';
  syncError = '';
  if (sbClient) {
    try { await sbClient.auth.signOut(); } catch {}
  }
  notifyCloudChange();
}

async function cloudPushLocalNow() {
  if (!sbClient || !cloudUser) return;
  syncStatus = 'syncing';
  notifyCloudChange();
  try {
    await pushLocalSnapshotToCloud(cloudUser.id);
    await syncWithCloud();
  } catch (err) {
    syncStatus = 'error';
    syncError = err?.message || 'Gönderilemedi';
    notifyCloudChange();
  }
}

function getCloudStatus() {
  const meta = getSyncMeta();
  return {
    available: Boolean(sbClient),
    user: cloudUser,
    status: syncStatus,
    pendingCount: getPendingOps().length,
    lastSyncAt: meta.lastSyncAt || null,
    lastError: syncError,
  };
}
