/**
 * notifications.js — Render động trang Thông báo Kết quả Ghép nối (notifications.html)
 * Dành cho người dùng đã ĐĂNG TIN BÁO MẤT — xem kết quả ghép nối AI & trạng thái xử lý
 *
 * Sections:
 *   1. #lost-items-matched-container  — Những món đồ thất lạc của tôi (có kết quả ghép nối ≥ 0.90)
 *   2. #in-progress-container         — Những món đồ đang xử lý (trạng thái TT_03: Đang xác minh)
 *   3. #completed-items-container     — Những món đồ đã nhận lại (trạng thái TT_04: Đã trao trả)
 */

const API_BASE = 'http://localhost:3000';

/* ─────────────────────────── Helpers ─────────────────────────── */

function notif_getCurrentUserId() {
    if (typeof window.getCurrentUserId === 'function') {
        return window.getCurrentUserId() || null;
    }
    try {
        const user = JSON.parse(localStorage.getItem('currentUser') || '{}');
        return user.ND_id || user.mssv || null;
    } catch {
        return null;
    }
}

function notif_escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function notif_formatTimeAgo(timestamp) {
    if (!timestamp) return '';
    const diff = Date.now() - Number(timestamp);
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Vừa xong';
    if (mins < 60) return `${mins} phút trước`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} giờ trước`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} ngày trước`;
    const weeks = Math.floor(days / 7);
    if (weeks < 5) return `${weeks} tuần trước`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} tháng trước`;
    return `${Math.floor(months / 12)} năm trước`;
}

function notif_getFullImageUrl(url) {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

/* ─────────────────────── Section 1: Ghép nối ─────────────────────── */

function renderLostItemCard(item) {
    const imgUrl = notif_getFullImageUrl(item.imageUrl);
    const imgHtml = imgUrl
        ? `<img class="w-full h-full object-cover" alt="${notif_escapeHtml(item.title)}" src="${imgUrl}" onerror="this.style.display='none'" />`
        : `<div class="w-full h-full flex items-center justify-center"><span class="material-symbols-outlined text-4xl text-stone-400">image_not_supported</span></div>`;

    const badgeHtml = item.matchCount > 0
        ? `<div class="absolute top-3 right-3 w-7 h-7 rounded-full bg-[#ba1a1a] text-white font-bold text-xs flex items-center justify-center shadow-md">${item.matchCount}</div>`
        : '';

    return `
    <article
      class="relative bg-white rounded-2xl border border-[#E6E4DE] shadow-[0_2px_8px_rgba(0,0,0,0.06)] overflow-hidden h-full flex flex-col justify-between hover:shadow-[0_12px_32px_rgba(0,0,0,0.12)] hover:scale-[1.02] transition-all duration-300 ease-out cursor-pointer"
      onclick="window.location.href='match-detail.html?bmId=${notif_escapeHtml(item.bmId)}'">
      <div>
        <div class="relative h-32 w-full overflow-hidden bg-stone-800">
          ${imgHtml}
          <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"></div>
        </div>
        ${badgeHtml}
        <div class="px-5 pb-4">
          <div class="w-12 h-12 rounded-full border-2 border-white bg-[#f6f3f2] shadow-sm -mt-6 ml-1 z-10 flex items-center justify-center text-[#1f3227] relative">
            <span class="material-symbols-outlined text-xl">manage_search</span>
          </div>
          <div class="mt-3">
            <h2 class="text-base font-bold text-[#1b1c1c] line-clamp-2 min-h-[2.75rem]">${notif_escapeHtml(item.title)}</h2>
            <p class="mt-1 text-sm font-medium text-[#1f3227] flex items-center gap-1.5">
              <span class="material-symbols-outlined text-sm">hub</span>
              Có ${item.matchCount} kết quả ghép nối mới
            </p>
            <p class="mt-1 text-xs text-[#777771]">${notif_formatTimeAgo(item.postedAt)}</p>
          </div>
        </div>
      </div>
      <div>
        <div class="border-t border-[#E6E4DE]"></div>
        <div class="px-5 py-3 flex items-center justify-between text-[#777771]">
          <div class="flex items-center gap-2.5">
            <span class="text-xs text-warm-gray font-medium">Đang tìm kiếm</span>
            <div class="w-[1px] h-3.5 bg-[#E6E4DE]"></div>
            <div class="action-buttons-group">
              <button type="button"
                class="action-pill-btn edit-pill-btn"
                onclick="event.stopPropagation(); window.location.href='post-lost.html?mode=edit&id=${notif_escapeHtml(item.bmId)}';"
                title="Chỉnh sửa bài đăng">
                <span class="material-symbols-outlined text-[17px]">edit</span>
                <span class="action-pill-label">Chỉnh sửa</span>
              </button>
              <button type="button"
                class="action-pill-btn delete-pill-btn"
                onclick="event.stopPropagation(); notif_confirmDeleteLostItem('${notif_escapeHtml(item.bmId)}', this)"
                title="Xóa thông báo">
                <span class="material-symbols-outlined text-[17px]">delete</span>
                <span class="action-pill-label">Xóa thông báo</span>
              </button>
            </div>
          </div>
          <div>
            <a href="match-detail.html?bmId=${notif_escapeHtml(item.bmId)}"
              class="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1f3227] hover:text-[#2a3a31] transition-colors py-1"
              onclick="event.stopPropagation()">
              <span class="text-[13px] font-semibold">Xem chi tiết</span>
              <span class="material-symbols-outlined text-sm">arrow_forward</span>
            </a>
          </div>
        </div>
      </div>
    </article>`;
}

async function notif_confirmDeleteLostItem(bmId, btn) {
    if (typeof window.showConfirmModal !== 'function') {
        if (typeof showToast === 'function') {
            showToast('Không thể mở hộp thoại xác nhận xóa.', 'warning');
        }
        return;
    }
    const confirmed = await window.showConfirmModal({
        title: 'Xác nhận xóa',
        message: 'Bạn có chắc muốn xóa thông báo báo mất này khỏi danh sách không?',
        type: 'warning',
        confirmText: 'Xóa',
        cancelText: 'Hủy'
    });
    if (!confirmed) return;

    const card = btn && btn.closest ? btn.closest('article') : null;
    if (card) {
        card.style.transition = 'opacity 0.3s, transform 0.3s';
        card.style.opacity = '0';
        card.style.transform = 'scale(0.95)';
        setTimeout(() => card.remove(), 300);
    }
}
window.notif_confirmDeleteLostItem = notif_confirmDeleteLostItem;

async function loadLostItemMatches(ndId) {
    const container = document.getElementById('lost-items-matched-container');
    if (!container) return;

    // Hiện skeleton loading
    container.innerHTML = `
      <div class="col-span-full flex items-center justify-center py-12 gap-3 text-[#777771]">
        <span class="material-symbols-outlined text-3xl animate-spin">progress_activity</span>
        <span class="text-sm">Đang tải kết quả ghép nối...</span>
      </div>`;

    if (!ndId) {
        container.innerHTML = `
          <div class="col-span-full p-10 text-center text-sm text-[#777771]">
            Vui lòng đăng nhập để xem kết quả ghép nối của bạn.
          </div>`;
        return;
    }

    try {
        const url = `${API_BASE}/api/verification-requests/matches?ndId=${encodeURIComponent(ndId)}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success || !Array.isArray(json.data)) {
            throw new Error(json.message || 'Phản hồi kết quả ghép nối không hợp lệ.');
        }
        const items = Array.isArray(json.data) ? json.data : [];

        if (items.length === 0) {
            container.innerHTML = `
              <div class="col-span-full p-10 text-center text-sm text-[#777771]">
                <span class="material-symbols-outlined text-4xl block mb-2">manage_search</span>
                Bạn chưa có bài đăng báo mất nào hoặc hệ thống chưa tìm thấy kết quả ghép nối phù hợp.
              </div>`;
            return;
        }

        container.innerHTML = items.map(renderLostItemCard).join('');
    } catch (err) {
        console.error('[notifications.js] loadLostItemMatches error:', err);
        container.innerHTML = `
          <div class="col-span-full p-8 text-center text-sm text-rose-600 bg-rose-50 rounded-xl border border-rose-200">
            <span class="material-symbols-outlined text-3xl block mb-2">error</span>
            Không thể tải dữ liệu. Hãy kiểm tra kết nối hoặc thử lại sau.
          </div>`;
    }
}

/* ─────────────────────── Section 2: Đang xử lý ─────────────────────── */

function renderInProgressCard(item) {
    const imgUrl = notif_getFullImageUrl(item.imageUrl);
    const imgHtml = imgUrl
        ? `<img class="w-full h-full object-cover" alt="${notif_escapeHtml(item.title)}" src="${notif_escapeHtml(imgUrl)}" onerror="this.style.display='none'" />`
        : `<div class="w-full h-full flex items-center justify-center"><span class="material-symbols-outlined text-4xl text-stone-400">image_not_supported</span></div>`;

    const rawId = String(item.bnId || item.id || Date.now());
    const cardId = `inprog-${notif_escapeHtml(rawId)}`;
    const title = notif_escapeHtml(item.title || 'Món đồ đang xác minh');
    const bnId = notif_escapeHtml(rawId);
    const imgSafe = notif_escapeHtml(imgUrl || '');

    const myConfirmed = Boolean(item.myConfirmed ?? item.requesterConfirmed);
    const partnerConfirmed = Boolean(item.partnerConfirmed ?? item.ownerConfirmed);
    const finder = item.finder || {};
    const finderName = finder.name || 'Người nhặt được đồ';
    const finderContact = finder.phone || finder.email || '';
    const finderContactText = finderContact
        ? (finderContact.includes('@') ? ` • Email: ${finderContact}` : ` • SĐT: ${finderContact}`)
        : '';

    const partnerStatusPill = (!myConfirmed && partnerConfirmed)
        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
             <span class="material-symbols-outlined text-[13px]">check_circle</span>
             Đối phương đã xác nhận
           </span>`
        : (myConfirmed && !partnerConfirmed)
            ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                 <span class="material-symbols-outlined text-[13px]">hourglass_top</span>
                 Bạn đã xác nhận
               </span>`
            : '';

    const statusDescription = myConfirmed && !partnerConfirmed
        ? 'Bạn đã xác nhận đã nhận lại đồ. Đang chờ người nhặt xác nhận hoàn tất.'
        : (!myConfirmed && partnerConfirmed)
            ? 'Người nhặt đã xác nhận trao trả. Vui lòng bấm Xác nhận nếu bạn đã nhận lại đồ.'
            : 'Đang trong giai đoạn xác minh và chuẩn bị trao trả';

    const confirmButtonMarkup = (myConfirmed && !partnerConfirmed)
        ? `<button type="button" disabled
            class="flex-1 px-4 py-2.5 rounded-xl bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed">
            <span class="material-symbols-outlined text-[16px]">hourglass_top</span>
            <span>Đã xác nhận • Chờ đối phương</span>
          </button>`
        : `<button type="button"
            data-action="confirm-handover"
            data-card-id="${cardId}"
            data-title="${title}"
            data-photo="${imgSafe}"
            data-bn-id="${bnId}"
            class="flex-1 px-4 py-2.5 rounded-xl bg-[#35483d] hover:bg-[#28372e] text-white text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer">
            <span class="material-symbols-outlined text-[16px]">verified</span>
            <span>Xác nhận</span>
          </button>`;

    return `
    <article id="${cardId}"
      class="relative bg-white dark:bg-[#18191c] rounded-2xl border border-[#e7e1df] dark:border-stone-800 shadow-[0_2px_8px_rgba(0,0,0,0.06)] overflow-hidden h-full flex flex-col justify-between hover:shadow-[0_12px_32px_rgba(0,0,0,0.12)] hover:scale-[1.02] transition-all duration-300 ease-out">
      <div>
        <div class="relative h-32 w-full overflow-hidden bg-stone-800">
          ${imgHtml}
          <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"></div>
        </div>
        <div class="px-5 pb-4">
          <div class="w-12 h-12 rounded-full border-2 border-white dark:border-stone-800 bg-[#f6f3f2] dark:bg-stone-800 shadow-sm -mt-6 ml-1 z-10 flex items-center justify-center text-[#1f3227] dark:text-emerald-400 relative">
            <span class="material-symbols-outlined text-xl">handshake</span>
          </div>
          <div class="mt-3 space-y-1.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                  Đang xác minh
                </span>
                ${partnerStatusPill}
              </div>
              ${item.postedAt ? `<span class="text-[11px] text-[#777771]">${notif_escapeHtml(notif_formatTimeAgo(item.postedAt))}</span>` : ''}
            </div>
            <h3 class="text-base font-bold text-[#1b1c1c] dark:text-white line-clamp-2 min-h-[2.75rem]">${title}</h3>
            <p class="text-xs text-[#797675] dark:text-stone-400">
              <strong class="text-[#1b1c1c] dark:text-stone-200">Người nhặt:</strong> ${notif_escapeHtml(finderName)}${notif_escapeHtml(finderContactText)}
            </p>
            <p class="mt-1 text-xs text-[#777771] dark:text-stone-400 flex items-start gap-1.5">
              <span class="material-symbols-outlined text-[15px] text-[#777771] shrink-0 mt-0.5">schedule</span>
              <span>${statusDescription}${item.locationText ? ` (${notif_escapeHtml(item.locationText)})` : ''}</span>
            </p>
          </div>
        </div>
      </div>
      <div>
        <div class="border-t border-[#E6E4DE] dark:border-stone-800"></div>
        <div class="p-4 flex items-center justify-between gap-2.5">
          <button type="button"
            data-action="cancel-handover"
            data-card-id="${cardId}"
            data-title="${title}"
            data-bn-id="${bnId}"
            class="px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-[#4a4746] dark:text-stone-300 transition-colors flex items-center gap-1 cursor-pointer">
            <span class="material-symbols-outlined text-[16px]">close</span>
            <span>Hủy</span>
          </button>
          ${confirmButtonMarkup}
        </div>
      </div>
    </article>`;
}

async function notif_fetchOverviewData(ndId) {
    const url = `${API_BASE}/api/verification-requests/overview?ndId=${encodeURIComponent(ndId)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.success || !json.data) {
        throw new Error(json.message || 'Phản hồi dữ liệu tổng quan không hợp lệ.');
    }
    return json.data || {};
}

async function loadInProgressItems(ndId, prefetchedData = null) {
    const container = document.getElementById('in-progress-container');
    if (!container) return;

    if (container.dataset.actionsBound !== 'true') {
        container.dataset.actionsBound = 'true';
        container.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            const action = btn.dataset.action;
            const cardId = btn.dataset.cardId || '';
            const title = btn.dataset.title || '';
            const bnId = btn.dataset.bnId || '';
            if (action === 'cancel-handover') {
                notif_openCancelHandover(cardId, title, bnId);
            } else if (action === 'confirm-handover') {
                notif_confirmHandoverSuccess(cardId, title, btn.dataset.photo || '', bnId, btn);
            }
        });
    }

    container.replaceChildren();

    if (!ndId) {
        container.innerHTML = '<div class="col-span-full p-6 text-center text-xs text-[#777771] bg-white dark:bg-[#18191c] rounded-xl border border-stone-200 dark:border-stone-800">Vui lòng đăng nhập để xem thông tin.</div>';
        return;
    }

    try {
        const data = prefetchedData || await notif_fetchOverviewData(ndId);
        const verifyingItems = Array.isArray(data.requesterInProgressItems) ? data.requesterInProgressItems : [];

        if (verifyingItems.length === 0) {
            container.innerHTML = `
              <div class="col-span-1 md:col-span-2 lg:col-span-3 p-6 text-center text-xs text-[#777771] bg-white dark:bg-[#18191c] rounded-xl border border-stone-200 dark:border-stone-800">
                Hiện không có món đồ nào đang trong quá trình trao trả.
              </div>`;
            return;
        }

        container.innerHTML = verifyingItems.map(item => renderInProgressCard(item)).join('');
    } catch (err) {
        console.error('[notifications.js] loadInProgressItems error:', err);
        container.innerHTML = `
          <div class="col-span-1 md:col-span-2 lg:col-span-3 p-6 text-center text-xs text-rose-600 bg-rose-50 rounded-xl border border-rose-200">
            Không thể tải dữ liệu. Hãy kiểm tra kết nối hoặc thử lại sau.
          </div>`;
    }
}

/* ─────────────────────── Section 3: Đã nhận lại ─────────────────────── */

function renderCompletedCard(item, uniqueKey) {
    const imgUrl = notif_getFullImageUrl(item.imageUrl);
    const imgHtml = imgUrl
        ? `<img class="w-full h-full object-cover" alt="${notif_escapeHtml(item.title)}" src="${notif_escapeHtml(imgUrl)}" onerror="this.style.display='none'" />`
        : `<div class="w-full h-full flex items-center justify-center"><span class="material-symbols-outlined text-4xl text-stone-400">image_not_supported</span></div>`;

    const uid = `notif-done-${uniqueKey}`;
    const bnId = String(item.bnId || item.id || '');
    const bnIdAttr = notif_escapeHtml(bnId);
    const title = notif_escapeHtml(item.title || 'Món đồ đã nhận lại');
    const locationText = notif_escapeHtml(item.locationText || item.storage || '');
    const timeText = item.completedAt ? notif_formatTimeAgo(item.completedAt) : (item.postedAt ? notif_formatTimeAgo(item.postedAt) : '');
    const existingThankYou = typeof item.thankYouMessage === 'string' ? item.thankYouMessage.trim() : '';
    const canSendThankYou = Boolean(bnId && item.canSendThankYou !== false);

    let thankSectionMarkup = '';
    if (existingThankYou) {
        const thankTimeText = item.thankYouAt ? notif_formatTimeAgo(item.thankYouAt) : 'Đã gửi';
        thankSectionMarkup = `
      <div id="thank-section-${uid}" data-bn-id="${bnIdAttr}"
        class="border-t border-[#E6E4DE] dark:border-stone-800 p-4 bg-[#fcfbfa] dark:bg-stone-900/40"
        onclick="event.stopPropagation()">
        <div class="py-2.5 px-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1 text-xs text-emerald-800 dark:text-emerald-300">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 font-medium">
              <span class="material-symbols-outlined text-[16px] text-emerald-600">check_circle</span>
              <span>Đã gửi lời cảm ơn ấm áp đến bạn nhặt được đồ! ❤️</span>
            </span>
            <span class="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono shrink-0">${notif_escapeHtml(thankTimeText)}</span>
          </div>
          <p class="text-[11px] italic text-stone-700 dark:text-stone-300 pl-6">"${notif_escapeHtml(existingThankYou)}"</p>
        </div>
      </div>`;
    } else if (canSendThankYou) {
        thankSectionMarkup = `
      <div id="thank-section-${uid}" data-bn-id="${bnIdAttr}"
        class="border-t border-[#E6E4DE] dark:border-stone-800 p-4 bg-[#fcfbfa] dark:bg-stone-900/40"
        onclick="event.stopPropagation()">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs font-bold text-[#1f3227] dark:text-emerald-400 flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[16px] text-rose-500">favorite</span>
            <span>Gửi lời cảm ơn đến người nhặt:</span>
          </span>
        </div>
        <div class="space-y-2">
          <select data-searchable="false"
            onchange="handleSelectPredefinedThanks(this, 'thank-input-${uid}')"
            class="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-[#1b1c1c] dark:text-white outline-none focus:border-[#35483d]">
            <option value="">-- Chọn nhanh lời cảm ơn mẫu --</option>
            <option value="Cảm ơn bạn rất nhiều vì đã nhặt được và trao trả lại cho mình! Chúc bạn luôn may mắn và học tốt!">Cảm ơn bạn rất nhiều vì đã nhặt được và trao trả lại cho mình!</option>
            <option value="Biết ơn tấm lòng tốt của bạn thật nhiều! Mình rất vui vì đã nhận lại được món đồ.">Biết ơn tấm lòng tốt của bạn thật nhiều!</option>
            <option value="Cảm ơn bạn và hệ thống CTU Lost & Found đã kết nối trao trả thành công! Chúc bạn một ngày tốt lành!">Cảm ơn bạn và CTU Lost & Found đã hỗ trợ trao trả!</option>
            <option value="Món đồ này có ý nghĩa rất lớn với mình, chân thành cảm ơn bạn nhiều lắm!">Món đồ này có ý nghĩa rất lớn với mình, chân thành cảm ơn bạn!</option>
          </select>
          <div class="flex items-center gap-1.5">
            <input type="text" id="thank-input-${uid}" data-bn-id="${bnIdAttr}"
              placeholder="Hoặc tự nhập lời cảm ơn tại đây..."
              class="flex-1 px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-xs bg-white dark:bg-stone-800 text-[#1b1c1c] dark:text-white outline-none focus:border-[#35483d]"
              onkeydown="if(event.key==='Enter') sendThankYou('thank-input-${uid}', 'thank-section-${uid}')" />
            <button type="button"
              onclick="sendThankYou('thank-input-${uid}', 'thank-section-${uid}')"
              class="px-3.5 py-2 rounded-lg bg-[#35483d] hover:bg-[#28372e] text-white text-xs font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs">
              <span class="material-symbols-outlined text-[15px]">send</span>
              <span>Gửi</span>
            </button>
          </div>
        </div>
      </div>`;
    } else {
        thankSectionMarkup = `
      <div id="thank-section-${uid}"
        class="border-t border-[#E6E4DE] dark:border-stone-800 p-4 bg-[#fcfbfa] dark:bg-stone-900/40">
        <p class="text-xs text-[#777771] dark:text-stone-400 flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[15px] text-emerald-600">task_alt</span>
          <span>Tin báo mất đã được đánh dấu tìm thấy trên hệ thống.</span>
        </p>
      </div>`;
    }

    return `
    <article
      class="relative bg-white dark:bg-[#18191c] rounded-2xl border border-[#E6E4DE] dark:border-stone-800 shadow-[0_2px_8px_rgba(0,0,0,0.06)] overflow-visible h-full flex flex-col justify-between hover:shadow-[0_12px_32px_rgba(0,0,0,0.12)] transition-all duration-300 ease-out cursor-default completed-item-card">
      <div>
        <div class="relative h-32 w-full overflow-hidden rounded-t-2xl bg-stone-800">
          ${imgHtml}
          <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"></div>
        </div>
        <div class="px-5 pb-4">
          <div class="w-12 h-12 rounded-full border-2 border-white bg-emerald-50 shadow-sm -mt-6 ml-1 z-10 flex items-center justify-center text-emerald-700 relative">
            <span class="material-symbols-outlined text-xl">verified</span>
          </div>
          <div class="mt-3">
            <h2 class="text-base font-bold text-[#1b1c1c] dark:text-white line-clamp-2 min-h-[2.75rem]">${title}</h2>
            <p class="mt-1 text-sm font-medium text-emerald-700 flex items-center gap-1.5">
              <span class="material-symbols-outlined text-sm">verified</span>
              Đã nhận lại${locationText ? ` tại ${locationText}` : ' từ bạn nhặt được'}
            </p>
            ${timeText ? `<p class="mt-1 text-xs text-[#777771]">Hoàn tất ${timeText}</p>` : ''}
          </div>
        </div>
      </div>

      ${thankSectionMarkup}

      <div>
        <div class="border-t border-[#E6E4DE] dark:border-stone-800"></div>
        <div class="px-5 py-3 flex items-center justify-between text-[#777771] min-h-[48px]">
          <span class="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded font-semibold">Đã nhận lại</span>
        </div>
      </div>
    </article>`;
}

async function loadCompletedItems(ndId, prefetchedData = null) {
    const container = document.getElementById('completed-items-container');
    if (!container) return;
    container.replaceChildren();

    if (!ndId) {
        container.innerHTML = '<div class="col-span-full p-6 text-center text-xs text-[#777771] bg-white dark:bg-[#18191c] rounded-xl border border-stone-200 dark:border-stone-800">Vui lòng đăng nhập để xem thông tin.</div>';
        return;
    }

    try {
        const data = prefetchedData || await notif_fetchOverviewData(ndId);
        const completedItems = Array.isArray(data.recoveredLostItems)
            ? data.recoveredLostItems
            : (Array.isArray(data.requesterCompletedItems) ? data.requesterCompletedItems : []);

        if (completedItems.length === 0) {
            container.innerHTML = `
              <div class="col-span-full p-6 text-center text-xs text-[#777771] bg-white dark:bg-[#18191c] rounded-xl border border-stone-200 dark:border-stone-800">
                Chưa có món đồ nào được xác nhận đã nhận lại.
              </div>`;
            return;
        }

        const fragment = document.createDocumentFragment();
        completedItems.forEach((item, idx) => {
            const div = document.createElement('div');
            div.innerHTML = renderCompletedCard(item, `api-${idx}-${item.bnId || item.id || idx}`);
            if (div.firstElementChild) fragment.appendChild(div.firstElementChild);
        });
        container.replaceChildren(fragment);
    } catch (err) {
        console.error('[notifications.js] loadCompletedItems error:', err);
        container.innerHTML = `
          <div class="col-span-full p-6 text-center text-xs text-rose-600 bg-rose-50 rounded-xl border border-rose-200">
            Không thể tải dữ liệu. Hãy kiểm tra kết nối hoặc thử lại sau.
          </div>`;
    }
}

/* ─────────────────────── Hủy / Xác nhận trao trả ─────────────────────── */

// Các hàm này gọi lại modal có sẵn trong notifications.html
function notif_openCancelHandover(cardId, itemTitle, bnId) {
    const modal = document.getElementById('modal-cancel-handover');
    if (modal) {
        modal.dataset.bnId = bnId || '';
        modal.dataset.cardId = cardId || '';
    }
    if (typeof openCancelHandoverModal === 'function') {
        openCancelHandoverModal(cardId, itemTitle, bnId);
    }
}
window.notif_openCancelHandover = notif_openCancelHandover;

async function notif_confirmHandoverSuccess(cardId, itemTitle, photoUrl, bnId, triggerBtn) {
    const ndId = notif_getCurrentUserId();
    if (!ndId || !bnId) {
        if (typeof window.showAlertModal === 'function') {
            await window.showAlertModal({
                title: 'Thiếu thông tin',
                message: 'Vui lòng đăng nhập để xác nhận đã nhận lại món đồ.',
                type: 'warning'
            });
        }
        return;
    }

    if (triggerBtn) triggerBtn.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/api/verification-requests/confirm-handover`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bnId, ndId })
        });
        const result = await res.json().catch(() => ({}));

        if (!res.ok || !result.success) {
            if (typeof window.showAlertModal === 'function') {
                await window.showAlertModal({
                    title: 'Không thể xác nhận',
                    message: result.message || 'Không thể xác nhận trao trả.',
                    type: 'error'
                });
            } else if (typeof showToast === 'function') {
                showToast(result.message || 'Không thể xác nhận trao trả.', 'error');
            }
            if (triggerBtn) triggerBtn.disabled = false;
            return;
        }

        const isCompleted = Boolean(result.data && result.data.completed);
        if (typeof showToast === 'function') {
            if (isCompleted) {
                showToast('Xác nhận thành công! Hai bên đã hoàn tất trao trả trên hệ thống.', 'success');
            } else {
                showToast(result.message || 'Đã ghi nhận xác nhận của bạn! Đang chờ người nhặt xác nhận hoàn tất.', 'success');
            }
        }

        await initNotificationsPage();
    } catch (err) {
        console.error('[notifications.js] confirm-handover API error:', err);
        if (typeof window.showAlertModal === 'function') {
            await window.showAlertModal({
                title: 'Lỗi mạng',
                message: 'Không thể kết nối đến máy chủ để xác nhận trao trả.',
                type: 'error'
            });
        } else if (typeof showToast === 'function') {
            showToast('Không thể kết nối đến máy chủ.', 'error');
        }
        if (triggerBtn) triggerBtn.disabled = false;
    }
}
window.notif_confirmHandoverSuccess = notif_confirmHandoverSuccess;

/* ─────────────────────── Init Page ─────────────────────── */

async function initNotificationsPage() {
    if (!window.location.pathname.includes('notifications.html')) return;

    const ndId = notif_getCurrentUserId();
    const overviewPromise = ndId
        ? notif_fetchOverviewData(ndId).catch(err => ({ __error: err }))
        : Promise.resolve(null);

    const [, overviewResult] = await Promise.all([
        loadLostItemMatches(ndId),
        overviewPromise
    ]);

    if (overviewResult && overviewResult.__error) {
        console.error('[notifications.js] overview fetch error:', overviewResult.__error);
        const errHtml = '<div class="col-span-full p-6 text-center text-xs text-rose-600 bg-rose-50 rounded-xl border border-rose-200">Không thể tải dữ liệu. Hãy kiểm tra kết nối hoặc thử lại sau.</div>';
        const inprog = document.getElementById('in-progress-container');
        const completed = document.getElementById('completed-items-container');
        if (inprog) inprog.innerHTML = errHtml;
        if (completed) completed.innerHTML = errHtml;
        return;
    }

    await Promise.all([
        loadInProgressItems(ndId, overviewResult),
        loadCompletedItems(ndId, overviewResult)
    ]);
}
window.initNotificationsPage = initNotificationsPage;

document.addEventListener('DOMContentLoaded', () => {
    initNotificationsPage();
});
