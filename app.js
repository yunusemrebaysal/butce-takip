/* ============================================================
   APP.JS — Bütçe Takip Uygulaması
   ============================================================ */

/* ---- STATE ---- */
let currentView = 'dashboard';
let currentYear, currentMonth;

// Modal state
let addState    = { type: 'gider', categoryId: null, sourceId: null, amount: '', date: '', note: '' };
let catState    = { name: '', icon: '💸', color: '#EF4444', type: 'hafta_ici', amount: '' };
let srcState    = { name: '', icon: '💰', color: '#10B981', expectedAmount: '', expectedDay: '' };
let offState    = { startDate: '', endDate: '', reason: '' };
let editCatId   = null;
let editSrcId   = null;
let armedDeleteKey = null;
let armedDeleteTimer = null;
let modalAlert = { type: '', text: '' };
let cloudModalState = { tab: 'login', email: '', password: '', loading: false };

/* ---- CONSTANTS ---- */
const MONTHS = ['','Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
                'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

const CAT_ICONS = ['💸','🍽️','🚌','🎮','📱','🏠','☕','🛒','🎵','✈️','💊','📚',
                   '👕','🎁','⚽','🎬','🍕','🚗','💼','🏋️','🎯','📦','🧴','🍺',
                   '💻','🎭','🏖️','🐕','🧃','🎪','📺','🛵','🏪','💈','🎨'];

const SRC_ICONS = ['💰','🏦','👨‍👩‍👧','👪','💼','🎓','🏛️','📈','💳','🎁',
                   '🤝','⭐','🌟','💡','🏢','📱','🎮','🎵','🍽️','🚀'];

const COLORS = ['#EF4444','#F97316','#F59E0B','#10B981','#14B8A6',
                '#3B82F6','#6366F1','#8B5CF6','#EC4899','#8E8E93'];

/* ---- UTILS ---- */
function fmt(n) {
  if (n == null || isNaN(n)) return '0 ₺';
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(Math.abs(n)) + ' ₺';
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}
function pad(n) { return String(n).padStart(2, '0'); }

function h(str) {
  return String(str ?? '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function relDate(dateStr) {
  const d   = new Date(dateStr + 'T00:00:00');
  const now = new Date(); now.setHours(0,0,0,0);
  const tgt = new Date(dateStr + 'T00:00:00'); tgt.setHours(0,0,0,0);
  const diff = Math.round((tgt - now) / 86400000);
  if (diff === 0) return 'Bugün';
  if (diff === -1) return 'Dün';
  return `${d.getDate()} ${MONTHS[d.getMonth()+1].slice(0,3)}`;
}

function fullDate(dateStr) {
  const d    = new Date(dateStr + 'T00:00:00');
  const days = ['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
  const now  = new Date(); now.setHours(0,0,0,0);
  const tgt  = new Date(dateStr + 'T00:00:00'); tgt.setHours(0,0,0,0);
  const diff = Math.round((tgt - now) / 86400000);
  const day  = days[d.getDay()];
  if (diff === 0) return `Bugün — ${day}`;
  if (diff === -1) return `Dün — ${day}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()+1]} — ${day}`;
}

function formatShortDate(dateStr) {
  const { y, m, d } = parseDateParts(dateStr);
  if (!y || !m || !d) return dateStr;
  return `${d} ${MONTHS[m].slice(0, 3)}`;
}

function formatDateRange(startDate, endDate) {
  if (!endDate || startDate === endDate) return formatShortDate(startDate);
  return `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`;
}

function formatWeekdayLabel(details) {
  const { baseWeekdays, offWeekdaysCount, manualAdjustment, effectiveWeekdays } = details;
  const parts = [];
  if (offWeekdaysCount > 0) parts.push(`-${offWeekdaysCount} izin`);
  if (manualAdjustment !== 0) parts.push(`${manualAdjustment > 0 ? '+' : ''}${manualAdjustment} manuel`);
  if (parts.length === 0) return `📅 ${effectiveWeekdays} hafta içi günü ✎`;
  return `📅 ${effectiveWeekdays} aktif gün (${baseWeekdays}, ${parts.join(', ')}) ✎`;
}

/* ---- NAVIGATION ---- */
function navigate(view) {
  currentView = view;
  document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  render();
}

function prevMonth() {
  if (currentMonth === 1) { currentMonth = 12; currentYear--; }
  else currentMonth--;
  render();
}

function nextMonth() {
  if (currentMonth === 12) { currentMonth = 1; currentYear++; }
  else currentMonth++;
  render();
}

/* ---- MAIN RENDER ---- */
function render() {
  const app = document.getElementById('app');
  const fns = { dashboard: renderDashboard, transactions: renderTransactions, stats: renderStats, budget: renderBudget };
  app.innerHTML = (fns[currentView] || renderDashboard)();
  app.scrollTop = 0;
}

/* ---- TX ITEM ---- */
function txMeta(tx) {
  const cats = getCategories(), srcs = getIncomeSources();
  if (tx.type === 'gelir') {
    const s = tx.sourceId ? srcs.find(x => x.id === tx.sourceId) : null;
    return { icon: s?.icon || '💰', name: s?.name || tx.sourceName || 'Gelir', color: s?.color || '#10B981' };
  }
  const c = tx.categoryId ? cats.find(x => x.id === tx.categoryId) : null;
  return { icon: c?.icon || '💸', name: c?.name || tx.categoryName || 'Gider', color: c?.color || '#EF4444' };
}

function armOrRunDelete(key, onConfirm, modalRerender = null) {
  if (armedDeleteKey === key) {
    clearTimeout(armedDeleteTimer);
    armedDeleteKey = null;
    onConfirm();
    return;
  }
  clearTimeout(armedDeleteTimer);
  armedDeleteKey = key;
  armedDeleteTimer = setTimeout(() => {
    armedDeleteKey = null;
    if (modalRerender) modalRerender();
    else render();
  }, 3500);
  if (modalRerender) modalRerender();
  else render();
}

function renderModalAlert() {
  if (!modalAlert.text) return '';
  return `<div class="modal-alert ${modalAlert.type || 'error'}">${h(modalAlert.text)}</div>`;
}

function renderCloudPill() {
  if (typeof getCloudStatus !== 'function') return '';
  const st = getCloudStatus();
  let dotCls = '';
  let label = 'Bulut: Giriş Yap';
  if (st.user) {
    if (st.status === 'syncing') { dotCls = 'syncing'; label = 'Eşitleniyor...'; }
    else if (st.status === 'offline') { dotCls = 'offline'; label = st.pendingCount ? `Çevrimdışı (${st.pendingCount})` : 'Çevrimdışı'; }
    else if (st.status === 'error') { dotCls = 'error'; label = 'Senkron Hatası'; }
    else { dotCls = 'synced'; label = 'Bulut Bağlı'; }
  }
  return `
    <div class="cloud-bar">
      <button class="cloud-pill" onclick="openCloudModal()">
        <span class="cloud-dot ${dotCls}"></span>
        <span>${label}</span>
      </button>
    </div>`;
}

function renderTxItem(tx) {
  const { icon, name, color } = txMeta(tx);
  const sign  = tx.type === 'gelir' ? '+' : '-';
  const cls   = tx.type === 'gelir' ? 'green' : 'red';
  const armed = armedDeleteKey === `tx:${tx.id}`;
  return `
    <div class="tx-item" onclick="showTxDetail('${h(tx.id)}')">
      <div class="tx-icon" style="background:${color}22;color:${color}">${icon}</div>
      <div class="tx-info">
        <div class="tx-name">${h(name)}</div>
        <div class="tx-meta">${relDate(tx.date)}${tx.note ? ` · ${h(tx.note)}` : ''}</div>
      </div>
      <div class="tx-right">
        <div class="tx-amount ${cls}">${sign}${fmt(tx.amount)}</div>
        <button class="tx-del-btn ${armed ? 'armed' : ''}"
                onclick="event.stopPropagation(); handleTxRowDelete('${h(tx.id)}')"
                aria-label="İşlemi sil">${armed ? 'Sil?' : '🗑️'}</button>
      </div>
    </div>`;
}

function handleTxRowDelete(id) {
  armOrRunDelete(`tx:${id}`, () => {
    deleteTransaction(id);
    render();
  });
}

/* ============================================================
   DASHBOARD
   ============================================================ */
function renderDashboard() {
  const { txs, totalGelir, totalGider, net, estimated, weekdays, weekdayDetails } = calcMonthStats(currentYear, currentMonth);
  const cls     = net >= 0 ? 'positive' : 'negative';
  const netSign = net < 0 ? '-' : '';
  const recent  = [...txs].sort((a,b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0,6);

  return `
    <div class="view">
      ${renderCloudPill()}
      <div class="month-selector">
        <button class="month-btn" onclick="prevMonth()">‹</button>
        <div class="month-title">
          <span class="month-name">${MONTHS[currentMonth]} ${currentYear}</span>
          <button class="month-sub-btn" onclick="openWeekdayModal()">${formatWeekdayLabel(weekdayDetails)}</button>
        </div>
        <button class="month-btn" onclick="nextMonth()">›</button>
      </div>

      <div class="card main-card ${cls}">
        <div class="main-card-label">Net Durum</div>
        <div class="main-card-amount">${netSign}${fmt(net)}</div>
        <div class="main-card-row">
          <div class="main-card-sub"><span class="dot green"></span>Gelir: ${fmt(totalGelir)}</div>
          <div class="main-card-sub"><span class="dot red"></span>Gider: ${fmt(totalGider)}</div>
        </div>
      </div>

      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-icon" style="background:rgba(16,185,129,.12)">💰</div>
          <div class="stat-info">
            <div class="stat-value green">${fmt(totalGelir)}</div>
            <div class="stat-label">Alınan Gelir</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon" style="background:rgba(239,68,68,.12)">💸</div>
          <div class="stat-info">
            <div class="stat-value red">${fmt(totalGider)}</div>
            <div class="stat-label">Harcama</div>
          </div>
        </div>
      </div>

      ${estimated > 0 ? `
      <div class="card">
        <div class="budget-card-header">
          <span class="budget-card-title">Tahmini Aylık Bütçe</span>
          <span class="budget-card-sub">${weekdays} aktif hafta içi gün × günlük giderler${weekdayDetails.offWeekdaysCount > 0 ? ` (${weekdayDetails.offWeekdaysCount} gün izin düşüldü)` : ''}</span>
        </div>
        <div class="budget-amounts">
          <span class="budget-spent">${fmt(totalGider)}</span>
          <span class="budget-estimated">/ ${fmt(estimated)} tahmini</span>
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill ${totalGider > estimated ? 'over' : ''}"
               style="width:${Math.min((totalGider/estimated)*100,100).toFixed(1)}%"></div>
        </div>
      </div>
      ` : `
      <div class="card hint-link">
        ⚙️ <a onclick="navigate('budget')">Bütçe kategorilerini ayarla</a> — hafta içi gün sayısına göre otomatik hesaplanır
      </div>
      `}

      ${recent.length > 0 ? `
        <div class="section-header">
          <span>Son İşlemler</span>
          <button class="see-all" onclick="navigate('transactions')">Tümü →</button>
        </div>
        <div class="card" style="padding:0 20px">
          <div class="tx-list">${recent.map(renderTxItem).join('')}</div>
        </div>
      ` : `
        <div class="empty-state">
          <div class="empty-icon">📭</div>
          <div class="empty-title">Henüz işlem yok</div>
          <div class="empty-sub">Aşağıdaki <strong>+</strong> butonuna basarak<br>gelir veya gider ekle</div>
        </div>
      `}
    </div>`;
}

/* ============================================================
   TRANSACTIONS
   ============================================================ */
function renderTransactions() {
  const { txs, totalGelir, totalGider } = calcMonthStats(currentYear, currentMonth);
  const sorted = [...txs].sort((a,b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  const grouped = {};
  sorted.forEach(tx => { (grouped[tx.date] = grouped[tx.date] || []).push(tx); });
  const dates = Object.keys(grouped).sort((a,b) => b.localeCompare(a));

  return `
    <div class="view">
      <div class="view-header">
        <div class="month-selector compact">
          <button class="month-btn" onclick="prevMonth()">‹</button>
          <span>${MONTHS[currentMonth]} ${currentYear}</span>
          <button class="month-btn" onclick="nextMonth()">›</button>
        </div>
        <div class="tx-summary">
          <span class="green">+${fmt(totalGelir)}</span>
          <span class="tx-summary-sep">|</span>
          <span class="red">-${fmt(totalGider)}</span>
        </div>
      </div>

      ${dates.length === 0 ? `
        <div class="empty-state">
          <div class="empty-icon">📭</div>
          <div class="empty-title">Bu ayda işlem yok</div>
          <div class="empty-sub">+ butonuna basarak işlem ekle</div>
        </div>
      ` : dates.map(date => `
        <div class="tx-group">
          <div class="tx-date-header">${fullDate(date)}</div>
          <div class="card" style="padding:0 20px">
            <div class="tx-list">${grouped[date].map(renderTxItem).join('')}</div>
          </div>
        </div>
      `).join('')}
    </div>`;
}

/* ============================================================
   STATS
   ============================================================ */
function renderStats() {
  const { txs, totalGelir, totalGider, estimated, weekdays, weekdayDetails, breakdown } = calcMonthStats(currentYear, currentMonth);
  const net = totalGelir - totalGider;
  const cats = getCategories();

  const catTotals = {};
  txs.filter(t => t.type === 'gider').forEach(tx => {
    catTotals[tx.categoryId || '__o'] = (catTotals[tx.categoryId || '__o'] || 0) + tx.amount;
  });

  const catRows = cats
    .map(c => ({ ...c, actual: catTotals[c.id] || 0 }))
    .filter(c => c.actual > 0)
    .sort((a,b) => b.actual - a.actual);

  const maxActual = catRows[0]?.actual || 1;

  const budgetRows = breakdown.filter(c => c.monthlyAmount > 0);

  return `
    <div class="view">
      <div class="view-header">
        <div class="month-selector compact">
          <button class="month-btn" onclick="prevMonth()">‹</button>
          <span>${MONTHS[currentMonth]} ${currentYear}</span>
          <button class="month-btn" onclick="nextMonth()">›</button>
        </div>
      </div>

      <div class="stats-summary">
        <div class="summary-item">
          <div class="summary-value green">${fmt(totalGelir)}</div>
          <div class="summary-label">Gelir</div>
        </div>
        <div class="summary-divider"></div>
        <div class="summary-item">
          <div class="summary-value red">${fmt(totalGider)}</div>
          <div class="summary-label">Gider</div>
        </div>
        <div class="summary-divider"></div>
        <div class="summary-item">
          <div class="summary-value ${net >= 0 ? 'green' : 'red'}">${net < 0 ? '-' : ''}${fmt(net)}</div>
          <div class="summary-label">Net</div>
        </div>
      </div>

      <div class="card">
        <div class="info-row"><span>📅 Takvim hafta içi</span><strong>${weekdayDetails.baseWeekdays} gün</strong></div>
        ${weekdayDetails.offWeekdaysCount > 0 ? `
          <div class="info-row"><span>🏖️ İzin / Tatil düşülen</span><strong style="color:var(--yellow)">−${weekdayDetails.offWeekdaysCount} gün</strong></div>
        ` : ''}
        ${weekdayDetails.manualAdjustment !== 0 ? `
          <div class="info-row"><span>🎛️ Manuel düzeltme</span><strong>${weekdayDetails.manualAdjustment > 0 ? '+' : ''}${weekdayDetails.manualAdjustment} gün</strong></div>
        ` : ''}
        <div class="info-row">
          <span>✅ Aktif okul/harcama günü</span>
          <button class="month-sub-btn" style="margin:0" onclick="openWeekdayModal()">${weekdays} gün ✎</button>
        </div>
        <div class="info-row"><span>📊 Tahmini toplam gider</span><strong class="red">${fmt(estimated)}</strong></div>
        <div class="info-row"><span>💸 Gerçek harcama</span><strong class="red">${fmt(totalGider)}</strong></div>
        <div class="info-row"><span>💡 Fark (tahmin − gerçek)</span>
          <strong class="${estimated - totalGider >= 0 ? 'green' : 'red'}">
            ${estimated - totalGider >= 0 ? '+' : '-'}${fmt(Math.abs(estimated - totalGider))}
          </strong>
        </div>
      </div>

      ${catRows.length > 0 ? `
        <div class="section-header"><span>Harcama Dağılımı</span></div>
        <div class="card">
          ${catRows.map(c => `
            <div class="cat-breakdown-item">
              <div class="cat-breakdown-top">
                <div class="cat-breakdown-name"><span>${c.icon}</span><span>${h(c.name)}</span></div>
                <div class="cat-breakdown-amount" style="color:${c.color}">${fmt(c.actual)}</div>
              </div>
              <div class="progress-bar-bg slim">
                <div class="progress-bar-fill" style="width:${((c.actual/maxActual)*100).toFixed(1)}%;background:${c.color}"></div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${budgetRows.length > 0 ? `
        <div class="section-header"><span>Bütçe Karşılaştırması</span></div>
        <div class="card">
          ${budgetRows.map(c => {
            const actual = catTotals[c.id] || 0;
            const pct    = c.monthlyAmount > 0 ? Math.min((actual/c.monthlyAmount)*100, 100) : 0;
            const over   = actual > c.monthlyAmount;
            return `
              <div class="budget-compare-item">
                <div class="budget-compare-top">
                  <div class="budget-compare-name">${c.icon} ${h(c.name)}</div>
                  <div class="budget-compare-amounts">
                    <span class="${over ? 'red' : ''}">${fmt(actual)}</span>
                    <span class="text-dim">/ ${fmt(c.monthlyAmount)}</span>
                  </div>
                </div>
                <div class="progress-bar-bg slim">
                  <div class="progress-bar-fill ${over ? 'over' : ''}"
                       style="width:${pct.toFixed(1)}%;background:${c.color}"></div>
                </div>
              </div>`;
          }).join('')}
        </div>
      ` : ''}
    </div>`;
}

/* ============================================================
   BUDGET SETTINGS
   ============================================================ */
function renderBudget() {
  const cats  = getCategories();
  const srcs  = getIncomeSources();
  const details = getWeekdaysDetails(currentYear, currentMonth);
  const wd    = details.effectiveWeekdays;

  const totalExpected  = srcs.reduce((s,x) => s + (x.expectedAmount || 0), 0);
  const totalEstimated = cats.reduce((s,c) =>
    s + (c.type === 'hafta_ici' ? (c.amount||0)*wd : (c.amount||0)), 0);

  const st = typeof getCloudStatus === 'function' ? getCloudStatus() : { user: null, status: 'local' };

  return `
    <div class="view">
      <div class="view-title">Bütçe Ayarları</div>

      <!-- BULUT SENKRONİZASYONU -->
      <div class="section-header">
        <span>☁️ PC ↔ Telefon Senkronizasyonu</span>
        <button class="btn-add-sm" onclick="openCloudModal()">${st.user ? 'Yönet' : 'Giriş Yap'}</button>
      </div>
      <div class="card">
        <div class="budget-item" style="padding:0;border:none;cursor:pointer" onclick="openCloudModal()">
          <div class="budget-item-left">
            <div class="budget-item-icon" style="background:var(--accent-bg);color:var(--accent)">☁️</div>
            <div class="budget-item-info">
              <div class="budget-item-name">${st.user ? h(st.user.email) : 'Bulut Hesabı Bağlı Değil'}</div>
              <div class="budget-item-sub">
                ${st.user
                  ? (st.status === 'synced' ? '🟢 Eşitlendi · PC ve telefon bağlı'
                     : st.status === 'syncing' ? '🔄 Senkronize ediliyor...'
                     : st.status === 'offline' ? `🟠 Çevrimdışı (${st.pendingCount} bekleyen değişiklik)`
                     : '🔴 Bağlantı hatası — dokun ve kontrol et')
                  : 'Giriş yap — verilerin PC ve iPhone arasında otomatik eşlensin'}
              </div>
            </div>
          </div>
          <span style="color:var(--text2);font-size:18px">›</span>
        </div>
      </div>

      <div class="month-selector compact" style="padding-top:4px">
        <button class="month-btn" onclick="prevMonth()">‹</button>
        <span>${MONTHS[currentMonth]} ${currentYear}</span>
        <button class="month-btn" onclick="nextMonth()">›</button>
      </div>

      <!-- HAFTA İÇİ GÜN & İZİN / TATİL TAKİBİ -->
      <div class="section-header">
        <span>📅 Hafta İçi Gün & İzinler</span>
        <button class="btn-add-sm" onclick="openWeekdayModal()">+ İzin / Tatil</button>
      </div>
      <div class="card weekday-summary-card">
        <div class="weekday-summary-top">
          <div>
            <div style="font-size:15px;font-weight:700">${wd} aktif hafta içi günü</div>
            <div class="weekday-summary-pills" style="margin-top:6px">
              <span class="weekday-pill">Takvim: ${details.baseWeekdays}</span>
              ${details.offWeekdaysCount > 0 ? `<span class="weekday-pill" style="color:var(--yellow)">İzin: −${details.offWeekdaysCount}</span>` : ''}
              ${details.manualAdjustment !== 0 ? `<span class="weekday-pill">Manuel: ${details.manualAdjustment > 0 ? '+' : ''}${details.manualAdjustment}</span>` : ''}
            </div>
          </div>
          <div class="stepper-box">
            <button class="stepper-btn" onclick="adjustMonthDays(-1)" aria-label="1 gün azalt">−</button>
            <span class="stepper-val">${details.manualAdjustment > 0 ? '+' : ''}${details.manualAdjustment}</span>
            <button class="stepper-btn" onclick="adjustMonthDays(1)" aria-label="1 gün artır">+</button>
          </div>
        </div>
        ${details.monthOffDays.length > 0 ? `
          <div style="margin-top:10px;border-top:1px solid var(--card-border);padding-top:10px">
            ${details.monthOffDays.map(o => `
              <div class="budget-item" style="padding:8px 0">
                <div class="budget-item-left">
                  <div class="budget-item-icon" style="width:36px;height:36px;font-size:16px;background:rgba(245,158,11,.14);color:var(--yellow)">🏖️</div>
                  <div class="budget-item-info">
                    <div class="budget-item-name" style="font-size:14px">${h(o.reason)}</div>
                    <div class="budget-item-sub">${formatDateRange(o.startDate, o.endDate)} · <span class="offday-badge">−${o.deductedWeekdays} hafta içi</span></div>
                  </div>
                </div>
                <button class="icon-btn" onclick="removeOffDay('${h(o.id)}')">🗑️</button>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="helper-text" style="margin-top:4px">Resmi tatil, sınav veya aile evi izin tarihlerini girerek giderleri otomatik düşürebilirsin.</div>
        `}
      </div>

      <!-- GELİR KAYNAKLARI -->
      <div class="section-header">
        <span>💰 Gelir Kaynakları</span>
        <button class="btn-add-sm" onclick="openAddSourceModal()">+ Ekle</button>
      </div>
      <div class="card">
        ${srcs.length === 0 ? `<div class="empty-mini">Henüz gelir kaynağı eklenmedi</div>` : ''}
        ${srcs.map(s => `
          <div class="budget-item">
            <div class="budget-item-left">
              <div class="budget-item-icon" style="background:${s.color||'#10B981'}22;color:${s.color||'#10B981'}">${s.icon||'💰'}</div>
              <div class="budget-item-info">
                <div class="budget-item-name">${h(s.name)}</div>
                <div class="budget-item-sub">
                  ${s.expectedAmount ? fmt(s.expectedAmount) + ' beklenen' : 'Tutar belirsiz'}
                  ${s.expectedDay ? ` · Ayın ${s.expectedDay}.` : ''}
                </div>
              </div>
            </div>
            <div class="budget-item-actions">
              <button class="icon-btn" onclick="openEditSourceModal('${s.id}')">✏️</button>
              <button class="icon-btn ${armedDeleteKey === 'src:' + s.id ? 'armed' : ''}"
                      onclick="confirmDeleteSrc('${s.id}')">${armedDeleteKey === 'src:' + s.id ? 'Sil?' : '🗑️'}</button>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- GİDER KATEGORİLERİ -->
      <div class="section-header">
        <span>💸 Gider Kategorileri</span>
        <button class="btn-add-sm" onclick="openAddCategoryModal()">+ Ekle</button>
      </div>
      <div class="card">
        ${cats.length === 0 ? `<div class="empty-mini">Henüz kategori eklenmedi</div>` : ''}
        ${cats.map(c => {
          const ma = c.type === 'hafta_ici' ? (c.amount||0)*wd : (c.amount||0);
          return `
            <div class="budget-item">
              <div class="budget-item-left">
                <div class="budget-item-icon" style="background:${c.color}22;color:${c.color}">${c.icon}</div>
                <div class="budget-item-info">
                  <div class="budget-item-name">${h(c.name)}</div>
                  <div class="budget-item-sub">
                    ${c.type === 'hafta_ici'
                      ? `${fmt(c.amount||0)}/gün × ${wd} gün = <strong>${fmt(ma)}</strong>/ay`
                      : `Sabit: <strong>${fmt(ma)}</strong>/ay`}
                  </div>
                </div>
              </div>
              <div class="budget-item-actions">
                <button class="icon-btn" onclick="openEditCategoryModal('${c.id}')">✏️</button>
                <button class="icon-btn ${armedDeleteKey === 'cat:' + c.id ? 'armed' : ''}"
                        onclick="confirmDeleteCat('${c.id}')">${armedDeleteKey === 'cat:' + c.id ? 'Sil?' : '🗑️'}</button>
              </div>
            </div>`;
        }).join('')}
      </div>

      <!-- ÖZET -->
      <div class="card">
        <div class="total-row"><span>Beklenen Gelir</span><strong class="green">${fmt(totalExpected)}</strong></div>
        <div class="total-row"><span>Tahmini Gider</span><strong class="red">${fmt(totalEstimated)}</strong></div>
        <div class="total-row total-net">
          <span>Tahmini Net</span>
          <span class="${totalExpected - totalEstimated >= 0 ? 'green' : 'red'}">
            ${totalExpected - totalEstimated >= 0 ? '+' : '-'}${fmt(Math.abs(totalExpected - totalEstimated))}
          </span>
        </div>
      </div>
    </div>`;
}

/* ============================================================
   MODAL: ADD TRANSACTION
   ============================================================ */
function openAddModal(defaultType = 'gider') {
  modalAlert = { type: '', text: '' };
  addState = { type: defaultType, categoryId: null, sourceId: null, amount: '', date: todayStr(), note: '' };
  const srcs = getIncomeSources();
  if (defaultType === 'gelir' && srcs.length === 0) addState.sourceId = '__other__';
  showModal('add-modal', renderAddModal());
}

function renderAddModal() {
  const cats = getCategories(), srcs = getIncomeSources();
  const isGelir = addState.type === 'gelir';

  return `
    <div class="modal-handle"></div>
    <div class="modal-header">
      <span class="modal-title">İşlem Ekle</span>
      <button class="modal-close" onclick="closeModals()">✕</button>
    </div>
    <div class="modal-body">
      <div class="type-toggle">
        <button class="type-toggle-btn ${!isGelir ? 'active gider' : ''}" onclick="switchAddType('gider')">💸 Gider</button>
        <button class="type-toggle-btn ${isGelir ? 'active gelir' : ''}" onclick="switchAddType('gelir')">💰 Gelir</button>
      </div>

      <div class="form-group">
        <label class="form-label">Tutar</label>
        <input type="number" id="tx-amount" class="form-input amount-input"
               placeholder="0" min="0" inputmode="decimal" value="${h(addState.amount)}" />
      </div>

      ${!isGelir ? `
        <div class="form-group">
          <label class="form-label">Kategori</label>
          <div class="cat-grid">
            ${cats.length === 0 ? `
              <div style="grid-column:1/-1;text-align:center;padding:16px;font-size:13px;color:var(--text2)">
                Önce ⚙️ Bütçe'de kategori oluştur
              </div>` : ''}
            ${cats.map(c => `
              <div class="cat-grid-item ${addState.categoryId === c.id ? 'selected' : ''}"
                   onclick="pickCategory('${c.id}')"
                   style="${addState.categoryId === c.id ? `border-color:${c.color};background:${c.color}22` : ''}">
                <span class="cat-grid-icon">${c.icon}</span>
                <span class="cat-grid-name">${h(c.name)}</span>
              </div>`).join('')}
          </div>
        </div>
      ` : `
        <div class="form-group">
          <label class="form-label">Kaynak</label>
          <div class="source-grid">
            ${srcs.map(s => `
              <div class="source-item ${addState.sourceId === s.id ? 'selected' : ''}"
                   onclick="pickSource('${s.id}')">
                <div class="source-item-icon" style="background:${s.color||'#10B981'}22;color:${s.color||'#10B981'}">${s.icon||'💰'}</div>
                <div>
                  <div class="source-item-name">${h(s.name)}</div>
                  ${s.expectedAmount ? `<div class="source-item-amount">Beklenen: ${fmt(s.expectedAmount)}</div>` : ''}
                </div>
              </div>`).join('')}
            <div class="source-item ${addState.sourceId === '__other__' ? 'selected' : ''}"
                 onclick="pickSource('__other__')">
              <div class="source-item-icon" style="background:rgba(142,142,147,.15);color:#8E8E93">📦</div>
              <div class="source-item-name">Diğer / Serbest</div>
            </div>
          </div>
          ${addState.sourceId === '__other__' ? `
            <input type="text" id="tx-src-name" class="form-input" style="margin-top:8px"
                   placeholder="Kaynak adı (opsiyonel)" value="${h(addState.srcName||'')}" />` : ''}
        </div>
      `}

      <div class="form-group">
        <label class="form-label">Tarih</label>
        <input type="date" id="tx-date" class="form-input" value="${h(addState.date)}" />
      </div>

      <div class="form-group">
        <label class="form-label">Not (opsiyonel)</label>
        <input type="text" id="tx-note" class="form-input" placeholder="Kısa açıklama..."
               value="${h(addState.note)}" />
      </div>

      ${renderModalAlert()}

      <button class="btn-primary ${isGelir ? 'gelir-btn' : 'gider-btn'}" onclick="saveTransaction()">
        ${isGelir ? '💰 Geliri Kaydet' : '💸 Gideri Kaydet'}
      </button>
    </div>`;
}

function syncAddFields() {
  addState.amount   = document.getElementById('tx-amount')?.value || addState.amount;
  addState.date     = document.getElementById('tx-date')?.value   || addState.date;
  addState.note     = document.getElementById('tx-note')?.value   || addState.note;
  addState.srcName  = document.getElementById('tx-src-name')?.value || addState.srcName;
}

function switchAddType(type) {
  syncAddFields();
  addState.type = type;
  addState.categoryId = null;
  addState.sourceId = null;
  if (type === 'gelir' && getIncomeSources().length === 0) addState.sourceId = '__other__';
  updateModal('add-modal', renderAddModal());
}

function pickCategory(id) {
  syncAddFields();
  addState.categoryId = addState.categoryId === id ? null : id;
  updateModal('add-modal', renderAddModal());
  setTimeout(() => document.getElementById('tx-amount')?.focus(), 50);
}

function pickSource(id) {
  syncAddFields();
  addState.sourceId = id;
  updateModal('add-modal', renderAddModal());
}

function saveTransaction() {
  syncAddFields();
  const amount = parseFloat(document.getElementById('tx-amount')?.value);
  if (!amount || amount <= 0) {
    modalAlert = { type: 'error', text: 'Lütfen geçerli bir tutar girin.' };
    updateModal('add-modal', renderAddModal());
    return;
  }

  const date  = document.getElementById('tx-date')?.value || todayStr();
  const note  = document.getElementById('tx-note')?.value?.trim() || '';
  const tx    = { type: addState.type, amount, date, note };

  if (addState.type === 'gider') {
    if (addState.categoryId) tx.categoryId = addState.categoryId;
  } else {
    if (addState.sourceId && addState.sourceId !== '__other__') {
      tx.sourceId = addState.sourceId;
    } else {
      const n = document.getElementById('tx-src-name')?.value?.trim();
      if (n) tx.sourceName = n;
    }
  }

  addTransaction(tx);
  closeModals();
  render();
}

/* ============================================================
   MODAL: TRANSACTION DETAIL
   ============================================================ */
function renderTxDetailModal(tx) {
  const { icon, name, color } = txMeta(tx);
  const sign  = tx.type === 'gelir' ? '+' : '-';
  const cls   = tx.type === 'gelir' ? 'green' : 'red';
  const armed = armedDeleteKey === `modal-tx:${tx.id}`;

  return `
    <div class="modal-handle"></div>
    <div class="modal-header">
      <span class="modal-title">İşlem Detayı</span>
      <button class="modal-close" onclick="closeModals()">✕</button>
    </div>
    <div class="modal-body">
      <div class="tx-detail-center">
        <div class="tx-detail-icon" style="background:${color}22;color:${color}">${icon}</div>
        <div class="tx-detail-name">${h(name)}</div>
        <div class="tx-detail-amount ${cls}">${sign}${fmt(tx.amount)}</div>
      </div>
      <div class="card" style="margin-bottom:16px">
        <div class="info-row"><span>📅 Tarih</span><strong>${fullDate(tx.date)}</strong></div>
        ${tx.note ? `<div class="info-row"><span>📝 Not</span><strong>${h(tx.note)}</strong></div>` : ''}
        <div class="info-row"><span>🏷️ Tür</span><strong>${tx.type === 'gelir' ? '💰 Gelir' : '💸 Gider'}</strong></div>
      </div>
      <button class="btn-danger ${armed ? 'armed' : ''}" onclick="deleteTx('${h(tx.id)}')">
        ${armed ? '⚠️ Silmeyi Onayla (Tekrar Bas)' : '🗑️ Bu İşlemi Sil'}
      </button>
      <button class="btn-secondary" onclick="closeModals()">İptal</button>
    </div>`;
}

function showTxDetail(id) {
  const tx = getTransactions().find(t => t.id === id);
  if (!tx) return;
  showModal('edit-modal', renderTxDetailModal(tx));
}

function deleteTx(id) {
  armOrRunDelete(
    `modal-tx:${id}`,
    () => {
      deleteTransaction(id);
      closeModals();
      render();
    },
    () => {
      const tx = getTransactions().find(t => t.id === id);
      if (tx) updateModal('edit-modal', renderTxDetailModal(tx));
    }
  );
}

/* ============================================================
   MODAL: CATEGORY
   ============================================================ */
function openAddCategoryModal() {
  editCatId = null;
  catState  = { name: '', icon: '💸', color: '#EF4444', type: 'hafta_ici', amount: '' };
  showModal('edit-modal', renderCatModal());
}

function openEditCategoryModal(id) {
  const c = getCategories().find(x => x.id === id);
  if (!c) return;
  editCatId = id;
  catState  = { name: c.name, icon: c.icon, color: c.color, type: c.type, amount: String(c.amount || '') };
  showModal('edit-modal', renderCatModal());
}

function renderCatModal() {
  const wd = getWeekdaysInMonth(currentYear, currentMonth);
  const previewMonthly = catState.type === 'hafta_ici'
    ? (parseFloat(catState.amount)||0) * wd
    : (parseFloat(catState.amount)||0);

  return `
    <div class="modal-handle"></div>
    <div class="modal-header">
      <span class="modal-title">${editCatId ? 'Kategori Düzenle' : 'Kategori Ekle'}</span>
      <button class="modal-close" onclick="closeModals()">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label class="form-label">Ad</label>
        <input type="text" id="cat-name" class="form-input" placeholder="Kategori adı"
               value="${h(catState.name)}" />
      </div>
      <div class="form-group">
        <label class="form-label">İkon</label>
        <div class="icon-picker">
          ${CAT_ICONS.map(ic => `
            <div class="icon-option ${catState.icon === ic ? 'selected' : ''}"
                 onclick="setCatProp('icon','${ic}')">${ic}</div>`).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Renk</label>
        <div class="color-picker">
          ${COLORS.map(c => `
            <div class="color-option ${catState.color === c ? 'selected' : ''}"
                 style="background:${c}" onclick="setCatProp('color','${c}')"></div>`).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Gider Tipi</label>
        <div class="type-selector">
          <button class="type-selector-btn ${catState.type === 'hafta_ici' ? 'selected' : ''}"
                  onclick="setCatProp('type','hafta_ici')">
            📅 Hafta İçi<small>₺ / gün × hafta içi gün sayısı</small>
          </button>
          <button class="type-selector-btn ${catState.type === 'sabit' ? 'selected' : ''}"
                  onclick="setCatProp('type','sabit')">
            📌 Sabit Aylık<small>Her ay aynı tutar</small>
          </button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">
          ${catState.type === 'hafta_ici' ? 'Günlük Tutar (₺ / gün)' : 'Aylık Sabit Tutar (₺ / ay)'}
        </label>
        <input type="number" id="cat-amount" class="form-input" inputmode="decimal"
               placeholder="${catState.type === 'hafta_ici' ? 'örn: 125' : 'örn: 450'}"
               value="${h(catState.amount)}" />
        ${catState.type === 'hafta_ici' && catState.amount ? `
          <div class="helper-text">
            Bu ay: ${fmt(parseFloat(catState.amount)||0)} × ${wd} gün = <strong>${fmt(previewMonthly)}</strong>
          </div>` : ''}
      </div>
      ${renderModalAlert()}
      <button class="btn-primary" onclick="saveCatModal()">
        ${editCatId ? '✓ Değişiklikleri Kaydet' : '+ Kategori Ekle'}
      </button>
      ${editCatId ? `<button class="btn-danger ${armedDeleteKey === 'modal-cat:' + editCatId ? 'armed' : ''}" onclick="confirmDeleteCat('${editCatId}', true)">${armedDeleteKey === 'modal-cat:' + editCatId ? '⚠️ Silmeyi Onayla (Tekrar Bas)' : '🗑️ Sil'}</button>` : ''}
      <button class="btn-secondary" onclick="closeModals()">İptal</button>
    </div>`;
}

function syncCatFields() {
  catState.name   = document.getElementById('cat-name')?.value   ?? catState.name;
  catState.amount = document.getElementById('cat-amount')?.value ?? catState.amount;
}

function setCatProp(key, val) {
  syncCatFields();
  catState[key] = val;
  const modal = document.getElementById('edit-modal');
  const scroll = modal.scrollTop;
  updateModal('edit-modal', renderCatModal());
  requestAnimationFrame(() => { modal.scrollTop = scroll; });
}

function saveCatModal() {
  syncCatFields();
  const name   = document.getElementById('cat-name')?.value?.trim();
  const amount = parseFloat(document.getElementById('cat-amount')?.value) || 0;
  if (!name) {
    modalAlert = { type: 'error', text: 'Kategori adı girin.' };
    updateModal('edit-modal', renderCatModal());
    return;
  }

  const data = { name, icon: catState.icon, color: catState.color, type: catState.type, amount };
  if (editCatId) updateCategory(editCatId, data); else addCategory(data);
  editCatId = null;
  closeModals();
  render();
}

function confirmDeleteCat(id, inModal = false) {
  const key = inModal ? `modal-cat:${id}` : `cat:${id}`;
  armOrRunDelete(
    key,
    () => {
      deleteCategory(id);
      if (inModal) closeModals();
      render();
    },
    inModal ? () => updateModal('edit-modal', renderCatModal()) : null
  );
}

/* ============================================================
   MODAL: INCOME SOURCE
   ============================================================ */
function openAddSourceModal() {
  editSrcId = null;
  srcState  = { name: '', icon: '💰', color: '#10B981', expectedAmount: '', expectedDay: '' };
  showModal('edit-modal', renderSrcModal());
}

function openEditSourceModal(id) {
  const s = getIncomeSources().find(x => x.id === id);
  if (!s) return;
  editSrcId = id;
  srcState  = { name: s.name, icon: s.icon||'💰', color: s.color||'#10B981',
                expectedAmount: String(s.expectedAmount||''), expectedDay: String(s.expectedDay||'') };
  showModal('edit-modal', renderSrcModal());
}

function renderSrcModal() {
  return `
    <div class="modal-handle"></div>
    <div class="modal-header">
      <span class="modal-title">${editSrcId ? 'Kaynak Düzenle' : 'Gelir Kaynağı Ekle'}</span>
      <button class="modal-close" onclick="closeModals()">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label class="form-label">Ad</label>
        <input type="text" id="src-name" class="form-input" placeholder="örn: KYK, Aile, Staj"
               value="${h(srcState.name)}" />
      </div>
      <div class="form-group">
        <label class="form-label">İkon</label>
        <div class="icon-picker">
          ${SRC_ICONS.map(ic => `
            <div class="icon-option ${srcState.icon === ic ? 'selected' : ''}"
                 onclick="setSrcProp('icon','${ic}')">${ic}</div>`).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Renk</label>
        <div class="color-picker">
          ${COLORS.map(c => `
            <div class="color-option ${srcState.color === c ? 'selected' : ''}"
                 style="background:${c}" onclick="setSrcProp('color','${c}')"></div>`).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Beklenen Aylık Tutar (₺)</label>
        <input type="number" id="src-amount" class="form-input" inputmode="decimal"
               placeholder="örn: 4000" value="${h(srcState.expectedAmount)}" />
      </div>
      <div class="form-group">
        <label class="form-label">Beklenen Gün (opsiyonel)</label>
        <input type="number" id="src-day" class="form-input" inputmode="numeric"
               placeholder="Ayın kaçında gelir? örn: 10" min="1" max="31"
               value="${h(srcState.expectedDay)}" />
      </div>
      ${renderModalAlert()}
      <button class="btn-primary gelir-btn" onclick="saveSrcModal()">
        ${editSrcId ? '✓ Değişiklikleri Kaydet' : '+ Kaynak Ekle'}
      </button>
      ${editSrcId ? `<button class="btn-danger ${armedDeleteKey === 'modal-src:' + editSrcId ? 'armed' : ''}" onclick="confirmDeleteSrc('${editSrcId}', true)">${armedDeleteKey === 'modal-src:' + editSrcId ? '⚠️ Silmeyi Onayla (Tekrar Bas)' : '🗑️ Sil'}</button>` : ''}
      <button class="btn-secondary" onclick="closeModals()">İptal</button>
    </div>`;
}

function syncSrcFields() {
  srcState.name           = document.getElementById('src-name')?.value   ?? srcState.name;
  srcState.expectedAmount = document.getElementById('src-amount')?.value ?? srcState.expectedAmount;
  srcState.expectedDay    = document.getElementById('src-day')?.value    ?? srcState.expectedDay;
}

function setSrcProp(key, val) {
  syncSrcFields();
  srcState[key] = val;
  const modal  = document.getElementById('edit-modal');
  const scroll = modal.scrollTop;
  updateModal('edit-modal', renderSrcModal());
  requestAnimationFrame(() => { modal.scrollTop = scroll; });
}

function saveSrcModal() {
  syncSrcFields();
  const name   = document.getElementById('src-name')?.value?.trim();
  const amount = parseFloat(document.getElementById('src-amount')?.value) || 0;
  const day    = parseInt(document.getElementById('src-day')?.value) || null;
  if (!name) {
    modalAlert = { type: 'error', text: 'Kaynak adı girin.' };
    updateModal('edit-modal', renderSrcModal());
    return;
  }

  const data = { name, icon: srcState.icon, color: srcState.color, expectedAmount: amount, expectedDay: day };
  if (editSrcId) updateIncomeSource(editSrcId, data); else addIncomeSource(data);
  editSrcId = null;
  closeModals();
  render();
}

function confirmDeleteSrc(id, inModal = false) {
  const key = inModal ? `modal-src:${id}` : `src:${id}`;
  armOrRunDelete(
    key,
    () => {
      deleteIncomeSource(id);
      if (inModal) closeModals();
      render();
    },
    inModal ? () => updateModal('edit-modal', renderSrcModal()) : null
  );
}

/* ============================================================
   MODAL: WEEKDAY ADJUSTMENTS & LEAVE/HOLIDAY DATES
   ============================================================ */
function defaultMonthDateStr() {
  const now = new Date();
  if (now.getFullYear() === currentYear && now.getMonth() + 1 === currentMonth) {
    return todayStr();
  }
  return toDateStr(currentYear, currentMonth, 1);
}

function openWeekdayModal() {
  const def = defaultMonthDateStr();
  offState = { startDate: def, endDate: def, reason: '' };
  showModal('edit-modal', renderWeekdayModal());
}

function renderWeekdayModal() {
  const details = getWeekdaysDetails(currentYear, currentMonth);
  const previewDays = countWeekdaysInRange(offState.startDate, offState.endDate);
  const reasons = ['Resmi Tatil', 'Aile Evi', 'Sınav Haftası', 'Okul Yok'];

  return `
    <div class="modal-handle"></div>
    <div class="modal-header">
      <span class="modal-title">${MONTHS[currentMonth]} ${currentYear} · Gün Ayarı</span>
      <button class="modal-close" onclick="closeModals()">✕</button>
    </div>
    <div class="modal-body">
      <div class="card" style="margin-bottom:16px">
        <div class="info-row"><span>📅 Takvimdeki hafta içi</span><strong>${details.baseWeekdays} gün</strong></div>
        <div class="info-row"><span>🏖️ İzin / Tatil düşülen</span><strong style="color:var(--yellow)">−${details.offWeekdaysCount} gün</strong></div>
        <div class="info-row">
          <span>🎛️ Manuel ± düzeltme</span>
          <div class="stepper-box">
            <button class="stepper-btn" onclick="adjustMonthDays(-1, true)">−</button>
            <span class="stepper-val">${details.manualAdjustment > 0 ? '+' : ''}${details.manualAdjustment}</span>
            <button class="stepper-btn" onclick="adjustMonthDays(1, true)">+</button>
          </div>
        </div>
        <div class="info-row">
          <span>✅ Hesaplanan aktif gün</span>
          <strong style="color:var(--accent);font-size:16px">${details.effectiveWeekdays} gün</strong>
        </div>
      </div>

      <div class="section-header" style="padding-left:0"><span>➕ İzin / Tatil Tarihi Ekle</span></div>
      <div class="chip-row">
        ${reasons.map(r => `
          <button type="button" class="chip-btn ${offState.reason === r ? 'active' : ''}"
                  onclick="pickOffReason('${h(r)}')">${h(r)}</button>
        `).join('')}
      </div>

      <div class="form-group date-row">
        <div>
          <label class="form-label">Başlangıç</label>
          <input type="date" id="off-start" class="form-input" value="${h(offState.startDate)}"
                 onchange="onOffDateChange(true)" />
        </div>
        <div>
          <label class="form-label">Bitiş</label>
          <input type="date" id="off-end" class="form-input" value="${h(offState.endDate)}"
                 onchange="onOffDateChange(false)" />
        </div>
      </div>

      <div class="helper-text" style="margin:-6px 0 12px">
        ${previewDays > 0
          ? `Bu aralıkta <strong>${previewDays} hafta içi günü</strong> düşülecek (hafta sonları sayılmaz).`
          : 'Seçilen aralık hafta sonuna denk geliyor (hafta içi düşülmez).'}
      </div>

      <div class="form-group">
        <label class="form-label">Açıklama (opsiyonel)</label>
        <input type="text" id="off-reason" class="form-input" placeholder="örn: Resmi tatil, yurttan izin..."
               value="${h(offState.reason)}" />
      </div>

      ${renderModalAlert()}
      <button class="btn-primary" onclick="saveOffDay()">📅 İzin / Tatil Ekle</button>

      ${details.monthOffDays.length > 0 ? `
        <div class="section-header" style="padding:18px 0 8px"><span>Bu Aydaki İzin / Tatiller</span></div>
        <div class="card" style="margin-bottom:8px">
          ${details.monthOffDays.map(o => `
            <div class="budget-item">
              <div class="budget-item-left">
                <div class="budget-item-icon" style="background:rgba(245,158,11,.14);color:var(--yellow)">🏖️</div>
                <div class="budget-item-info">
                  <div class="budget-item-name">${h(o.reason)}</div>
                  <div class="budget-item-sub">${formatDateRange(o.startDate, o.endDate)} · <span class="offday-badge">−${o.deductedWeekdays} hafta içi</span></div>
                </div>
              </div>
              <button class="icon-btn" onclick="removeOffDay('${h(o.id)}', true)">🗑️</button>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <button class="btn-secondary" onclick="closeModals()">Kapat</button>
    </div>`;
}

function syncOffFields() {
  offState.startDate = document.getElementById('off-start')?.value || offState.startDate;
  offState.endDate   = document.getElementById('off-end')?.value   || offState.endDate;
  offState.reason    = document.getElementById('off-reason')?.value ?? offState.reason;
}

function onOffDateChange(startChanged) {
  syncOffFields();
  if (startChanged && (!offState.endDate || offState.endDate < offState.startDate)) {
    offState.endDate = offState.startDate;
  } else if (!startChanged && offState.endDate && offState.endDate < offState.startDate) {
    offState.startDate = offState.endDate;
  }
  updateModal('edit-modal', renderWeekdayModal());
}

function pickOffReason(reason) {
  syncOffFields();
  offState.reason = offState.reason === reason ? '' : reason;
  updateModal('edit-modal', renderWeekdayModal());
}

function saveOffDay() {
  syncOffFields();
  if (!offState.startDate) {
    modalAlert = { type: 'error', text: 'Başlangıç tarihi seçin.' };
    updateModal('edit-modal', renderWeekdayModal());
    return;
  }
  modalAlert = { type: '', text: '' };
  addOffDay({
    startDate: offState.startDate,
    endDate: offState.endDate || offState.startDate,
    reason: offState.reason,
  });
  const def = defaultMonthDateStr();
  offState = { startDate: def, endDate: def, reason: '' };
  updateModal('edit-modal', renderWeekdayModal());
  render();
}

function removeOffDay(id, keepModal = false) {
  deleteOffDay(id);
  if (keepModal) updateModal('edit-modal', renderWeekdayModal());
  render();
}

function adjustMonthDays(delta, keepModal = false) {
  const cur = getMonthAdjustment(currentYear, currentMonth);
  setMonthAdjustment(currentYear, currentMonth, cur + delta);
  if (keepModal) updateModal('edit-modal', renderWeekdayModal());
  render();
}

/* ============================================================
   MODAL: CLOUD SYNC & AUTH
   ============================================================ */
function openCloudModal() {
  modalAlert = { type: '', text: '' };
  cloudModalState.loading = false;
  showModal('edit-modal', renderCloudModal());
}

function renderCloudModal() {
  const st = typeof getCloudStatus === 'function' ? getCloudStatus() : { available: false, user: null };

  if (st.user) {
    const armedOut = armedDeleteKey === 'cloud-signout';
    const syncText = st.lastSyncAt
      ? new Date(st.lastSyncAt).toLocaleString('tr-TR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
      : 'Henüz yok';

    return `
      <div class="modal-handle"></div>
      <div class="modal-header">
        <span class="modal-title">☁️ Bulut Senkronizasyonu</span>
        <button class="modal-close" onclick="closeModals()">✕</button>
      </div>
      <div class="modal-body">
        ${renderModalAlert()}
        <div class="card" style="margin-bottom:16px">
          <div class="info-row"><span>👤 Hesap</span><strong>${h(st.user.email)}</strong></div>
          <div class="info-row">
            <span>📡 Durum</span>
            <strong>${st.status === 'synced' ? '🟢 Bağlı' : st.status === 'syncing' ? '🔄 Eşitleniyor' : st.status === 'offline' ? '🟠 Çevrimdışı' : '🔴 Hata'}</strong>
          </div>
          <div class="info-row"><span>🕒 Son eşitleme</span><strong>${syncText}</strong></div>
          ${st.pendingCount > 0 ? `<div class="info-row"><span>⏳ Bekleyen işlem</span><strong>${st.pendingCount}</strong></div>` : ''}
          ${st.lastError ? `<div class="info-row"><span>⚠️ Detay</span><strong class="red">${h(st.lastError)}</strong></div>` : ''}
        </div>

        <button class="btn-primary" onclick="doCloudSyncNow()" ${cloudModalState.loading ? 'disabled' : ''}>
          ${cloudModalState.loading ? 'Eşitleniyor...' : '🔄 Şimdi Eşitle'}
        </button>
        <button class="btn-secondary" onclick="doCloudPushNow()" ${cloudModalState.loading ? 'disabled' : ''}>
          📤 Bu Cihazdaki Veriyi Buluta Yaz
        </button>
        <button class="btn-danger ${armedOut ? 'armed' : ''}" onclick="doCloudSignOut()">
          ${armedOut ? '⚠️ Çıkışı Onayla (Yerel önbellek temizlenir)' : '🚪 Çıkış Yap'}
        </button>
        <button class="btn-secondary" onclick="closeModals()">Kapat</button>
      </div>`;
  }

  const isLogin = cloudModalState.tab === 'login';
  return `
    <div class="modal-handle"></div>
    <div class="modal-header">
      <span class="modal-title">☁️ PC ↔ Telefon Bağla</span>
      <button class="modal-close" onclick="closeModals()">✕</button>
    </div>
    <div class="modal-body">
      <div class="type-toggle">
        <button class="type-toggle-btn ${isLogin ? 'active gelir' : ''}" onclick="switchCloudTab('login')">Giriş Yap</button>
        <button class="type-toggle-btn ${!isLogin ? 'active gelir' : ''}" onclick="switchCloudTab('signup')">Kayıt Ol</button>
      </div>

      <p class="helper-text" style="margin:-6px 0 14px;line-height:1.5">
        PC ve iPhone'da aynı hesapla giriş yaptığında tüm gelir, gider, kategori ve izin tarihlerin otomatik eşitlenir.
      </p>

      ${renderModalAlert()}

      <div class="form-group">
        <label class="form-label">E-posta</label>
        <input type="email" id="cloud-email" class="form-input" placeholder="ornek@mail.com"
               autocomplete="email" value="${h(cloudModalState.email)}" />
      </div>

      <div class="form-group">
        <label class="form-label">Şifre</label>
        <input type="password" id="cloud-pass" class="form-input" placeholder="En az 6 karakter"
               autocomplete="${isLogin ? 'current-password' : 'new-password'}"
               value="${h(cloudModalState.password)}" />
      </div>

      <button class="btn-primary" onclick="submitCloudAuth()" ${cloudModalState.loading ? 'disabled' : ''}>
        ${cloudModalState.loading ? 'Lütfen bekle...' : (isLogin ? '🔓 Giriş Yap ve Eşitle' : '✨ Hesap Oluştur')}
      </button>
      <button class="btn-secondary" onclick="closeModals()">Şimdilik Yerel Devam Et</button>
    </div>`;
}

function syncCloudFields() {
  cloudModalState.email    = document.getElementById('cloud-email')?.value ?? cloudModalState.email;
  cloudModalState.password = document.getElementById('cloud-pass')?.value  ?? cloudModalState.password;
}

function switchCloudTab(tab) {
  syncCloudFields();
  modalAlert = { type: '', text: '' };
  cloudModalState.tab = tab;
  updateModal('edit-modal', renderCloudModal());
}

async function submitCloudAuth() {
  syncCloudFields();
  const email = cloudModalState.email.trim();
  const pass  = cloudModalState.password;

  if (!email || !email.includes('@')) {
    modalAlert = { type: 'error', text: 'Geçerli bir e-posta adresi girin.' };
    updateModal('edit-modal', renderCloudModal());
    return;
  }
  if (!pass || pass.length < 6) {
    modalAlert = { type: 'error', text: 'Şifre en az 6 karakter olmalı.' };
    updateModal('edit-modal', renderCloudModal());
    return;
  }

  cloudModalState.loading = true;
  modalAlert = { type: '', text: '' };
  updateModal('edit-modal', renderCloudModal());

  const res = cloudModalState.tab === 'login'
    ? await cloudSignIn(email, pass)
    : await cloudSignUp(email, pass);

  cloudModalState.loading = false;

  if (res.error) {
    modalAlert = { type: 'error', text: res.error };
    updateModal('edit-modal', renderCloudModal());
    return;
  }

  if (res.needsConfirmation) {
    cloudModalState.tab = 'login';
    modalAlert = {
      type: 'success',
      text: 'Kayıt oluşturuldu! E-postana gelen onay bağlantısına tıkladıktan sonra Giriş Yap butonuna bas.'
    };
    updateModal('edit-modal', renderCloudModal());
    return;
  }

  cloudModalState.password = '';
  closeModals();
  render();
}

async function doCloudSyncNow() {
  cloudModalState.loading = true;
  updateModal('edit-modal', renderCloudModal());
  await syncWithCloud();
  cloudModalState.loading = false;
  modalAlert = { type: 'success', text: 'Senkronizasyon tamamlandı.' };
  if (!document.getElementById('edit-modal').classList.contains('hidden')) {
    updateModal('edit-modal', renderCloudModal());
  }
  render();
}

async function doCloudPushNow() {
  cloudModalState.loading = true;
  updateModal('edit-modal', renderCloudModal());
  await cloudPushLocalNow();
  cloudModalState.loading = false;
  modalAlert = { type: 'success', text: 'Bu cihazdaki veriler buluta aktarıldı.' };
  if (!document.getElementById('edit-modal').classList.contains('hidden')) {
    updateModal('edit-modal', renderCloudModal());
  }
  render();
}

function doCloudSignOut() {
  armOrRunDelete(
    'cloud-signout',
    async () => {
      await cloudSignOut();
      closeModals();
      render();
    },
    () => updateModal('edit-modal', renderCloudModal())
  );
}

/* ============================================================
   MODAL HELPERS
   ============================================================ */
function showModal(id, html) {
  document.getElementById('overlay').classList.remove('hidden');
  const m = document.getElementById(id);
  m.innerHTML = html;
  m.classList.remove('hidden');
}

function updateModal(id, html) {
  const m = document.getElementById(id);
  m.innerHTML = html;
}

function closeModals() {
  document.getElementById('overlay').classList.add('hidden');
  ['add-modal','edit-modal'].forEach(id => {
    const m = document.getElementById(id);
    m.classList.add('hidden');
    m.innerHTML = '';
  });
  editCatId = null;
  editSrcId = null;
  modalAlert = { type: '', text: '' };
}

/* ============================================================
   INIT
   ============================================================ */
function init() {
  const now   = new Date();
  currentYear = now.getFullYear();
  currentMonth = now.getMonth() + 1;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  navigate('dashboard');

  if (typeof initCloudSync === 'function') {
    initCloudSync(() => {
      const overlayHidden = document.getElementById('overlay')?.classList.contains('hidden');
      if (overlayHidden) render();
    });
  }
}

document.addEventListener('DOMContentLoaded', init);
