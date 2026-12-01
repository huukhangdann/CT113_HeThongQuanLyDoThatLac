const { saveRecord } = require('../../database/engine/write');
const { getLostLocation, getLostLocationText } = require('../utils/lostItemLocation');
const { isAdmin } = require('../utils/adminToken');
const {
    getRecordsDir,
    createError,
    findRecord,
    findUserEntry,
    findUserById
} = require('../utils/dbHelpers');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const ACTIVE_CLAIMABLE_STATUSES = new Set(['TT_01', 'TT_02']);
const PHONE_REGEX = /^[0-9]{10,11}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeBnId = rawBnId => {
    const clean = String(rawBnId || '').trim();
    return clean.startsWith('find-') ? clean.slice(5) : clean;
};

const resolveCanonicalUserId = (db, rawUserId) => {
    const clean = String(rawUserId || '').trim();
    if (!clean) return '';
    const user = findUserById(db, clean);
    return String(user?.ND_id || clean).trim();
};

const readPayload = reqBody => {
    if (!reqBody) return {};
    if (typeof reqBody.data === 'string') {
        try {
            const parsed = JSON.parse(reqBody.data);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (e) {
            throw createError(`Dữ liệu JSON không hợp lệ: ${e.message}`);
        }
    }
    return reqBody;
};

const saveOrThrow = (dataFolderPath, tableName, recordId, payload, db) => {
    if (!saveRecord(dataFolderPath, tableName, recordId, payload, db)) {
        throw createError(`Không thể lưu dữ liệu vào bảng ${tableName}.`, 500);
    }
};

const getFoundItemImages = (db, foundItem) => {
    const allImages = db.HinhAnh
        ? Object.values(db.HinhAnh).filter(h => h.BN_id === foundItem.BN_id || (foundItem.HA_id && h.HA_id === foundItem.HA_id))
        : [];
    const imageUrls = allImages.map(img => img.HA_URL).filter(Boolean);
    if (!imageUrls.length && foundItem.HA_id && db.HinhAnh && db.HinhAnh[foundItem.HA_id]?.HA_URL) {
        imageUrls.push(db.HinhAnh[foundItem.HA_id].HA_URL);
    }
    return [...new Set(imageUrls)];
};

const getFoundItemLocation = (db, foundItem) => {
    const loc = foundItem.DD_id ? findRecord(db.DiaDiem, foundItem.DD_id, 'DD_id') : null;
    const building = loc ? findRecord(db.Toa, loc.Toa_ID, 'Toa_ID') : null;
    const floor = loc ? findRecord(db.Tang, loc.Tang_id, 'Tang_id') : null;
    const room = loc ? findRecord(db.Phong, loc.Phong_id, 'Phong_id') : null;

    const fallbackParts = [
        building?.Toa_Ten || loc?.Toa_ID || '',
        floor ? (Number(floor.Tang) === 0 ? 'Tầng trệt' : `Tầng ${floor.Tang}`) : '',
        room?.Phong || ''
    ].filter(Boolean);

    return {
        loc,
        building,
        floor,
        room,
        locationText: String(loc?.DD_MoTa || fallbackParts.join(' - ') || 'Khu II - Đại học Cần Thơ').trim()
    };
};

const findAcceptedRequestForItem = (db, foundItem, allRequests = null) => {
    const requests = allRequests || Object.values(db.YeucauNhanDo || {});
    if (foundItem.BN_Accepted_YC_id) {
        const direct = requests.find(r => r.YC_id === foundItem.BN_Accepted_YC_id);
        if (direct) return direct;
    }
    return requests.find(r => r.BN_id === foundItem.BN_id && r.DuocChapNhan === true) || null;
};

const extractLostTitle = bm => {
    const rawDesc = String(bm?.BM_MoTa || '');
    const matchTitle = rawDesc.match(/(?:^| - )Tên đồ vật:\s*(.*?)(?= - |$)/i);
    if (matchTitle && matchTitle[1]) return matchTitle[1].trim();
    if (rawDesc) {
        const firstPart = rawDesc.split('-')[0].trim();
        return firstPart.length > 50 ? `${firstPart.slice(0, 50)}...` : firstPart;
    }
    return 'Món đồ thất lạc';
};

/**
 * Tự động chuyển các bài đăng ở trạng thái "Đang xác minh" (TT_03) quá 30 ngày sang "Đã được ẩn" (TT_05)
 */
const autoExpireVerificationStatus = (db, now = Date.now()) => {
    if (!db || !db.BaoNhat) return;
    const dataFolderPath = getRecordsDir(db);

    Object.values(db.BaoNhat).forEach(item => {
        if (item.TT_id === 'TT_03') {
            const verificationStartTime = Number(item.BN_ThoiGianXacMinh || item.BN_ThoiGianDang || 0);
            if (verificationStartTime > 0 && (now - verificationStartTime) >= THIRTY_DAYS_MS) {
                item.TT_id = 'TT_05';
                item.BN_ThoiGianAn = now;
                saveRecord(dataFolderPath, 'BaoNhat', item.BN_id, item, db);
                console.log(`[AutoExpire] Bài đăng ${item.BN_id} đã ở trạng thái "Đang xác minh" quá 30 ngày, tự động chuyển sang "Đã được ẩn" (TT_05).`);
            }
        }
    });
};

/**
 * Tạo yêu cầu xác minh nhận đồ
 */
const createVerificationRequest = (db, reqBody, reqFile) => {
    if (!db || !db.BaoNhat || !db.NguoiDung) {
        throw createError('Hệ thống cơ sở dữ liệu chưa sẵn sàng.', 500);
    }

    const dataFolderPath = getRecordsDir(db);
    const payload = readPayload(reqBody);

    const bnId = normalizeBnId(payload.bnId || payload.itemId || '');
    const answer = String(payload.answer || payload.CauTraLoiXacMinh || '').trim();
    const message = String(payload.message || payload.LoiNhan || '').trim();
    const rawContact = String(
        payload.contact || payload.phoneNumber || payload.phone || payload.SoDienThoai || payload.email || ''
    ).trim();
    const rawNdId = String(payload.ndId || payload.ND_id || '').trim();
    const rawBmId = String(payload.bmId || payload.BM_id || '').trim();

    if (!bnId) {
        throw createError('Vui lòng cung cấp mã bài đăng báo nhặt đồ.');
    }

    const foundItem = findRecord(db.BaoNhat, bnId, 'BN_id');
    if (!foundItem) {
        throw createError(`Không tìm thấy bài đăng báo nhặt với mã [${bnId}].`, 404);
    }

    if (!rawNdId) {
        throw createError('Vui lòng đăng nhập trước khi gửi yêu cầu xác minh.');
    }

    const requester = findUserById(db, rawNdId);
    if (!requester) {
        throw createError('Mã người dùng không tồn tại trong hệ thống.', 400);
    }

    const canonicalRequesterId = resolveCanonicalUserId(db, requester.ND_id || rawNdId);
    const canonicalOwnerId = resolveCanonicalUserId(db, foundItem.ND_id);

    if (canonicalOwnerId && canonicalRequesterId === canonicalOwnerId) {
        throw createError('Bạn không thể gửi yêu cầu xác minh cho bài đăng do chính mình tạo.', 403);
    }

    if (!ACTIVE_CLAIMABLE_STATUSES.has(String(foundItem.TT_id || '').trim().toUpperCase())) {
        throw createError('Bài đăng này hiện không còn tiếp nhận yêu cầu xác minh.');
    }

    const requestsTable = db.YeucauNhanDo || {};
    const hasActiveClaim = Object.values(requestsTable).some(req =>
        String(req.BN_id || '') === String(foundItem.BN_id)
        && resolveCanonicalUserId(db, req.ND_id) === canonicalRequesterId
        && (req.TrangThai === 'ChoXacNhan' || req.DuocChapNhan === true)
    );
    if (hasActiveClaim) {
        throw createError('Bạn đã gửi yêu cầu xác minh cho bài đăng này trước đó rồi.', 409);
    }

    if (!answer) {
        throw createError('Vui lòng nhập câu trả lời cho câu hỏi xác minh.');
    }

    const phoneCandidate = rawContact.replace(/\s+/g, '');
    const isPhone = PHONE_REGEX.test(phoneCandidate);
    const isEmail = EMAIL_REGEX.test(rawContact);
    if (!rawContact || (!isPhone && !isEmail)) {
        throw createError('Vui lòng nhập số điện thoại (10-11 chữ số) hoặc email liên hệ hợp lệ.');
    }
    const contactValue = isPhone ? phoneCandidate : rawContact;

    let linkedBmId = '';
    if (rawBmId && db.BaoMat) {
        const lostRecord = findRecord(db.BaoMat, rawBmId, 'BM_id');
        if (lostRecord && resolveCanonicalUserId(db, lostRecord.ND_id) === canonicalRequesterId) {
            linkedBmId = lostRecord.BM_id;
        }
    }

    const ycId = `YC_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let proofImageUrl = '';

    if (reqFile) {
        const haId = `HA_${ycId}`;
        const imageRecord = {
            HA_id: haId,
            HA_URL: `/uploads/${reqFile.filename}`,
            HA_Ten: reqFile.originalname,
            YC_id: ycId
        };
        saveOrThrow(dataFolderPath, 'HinhAnh', haId, imageRecord, db);
        proofImageUrl = `/uploads/${reqFile.filename}`;
    }

    const ycRecord = {
        YC_id: ycId,
        BN_id: foundItem.BN_id,
        ND_id: canonicalRequesterId,
        ...(linkedBmId ? { BM_id: linkedBmId } : {}),
        CauTraLoiXacMinh: answer,
        LoiNhan: message,
        SoDienThoai: contactValue,
        LienHe: contactValue,
        HinhAnhMinhChung: proofImageUrl,
        ThoiGianYeuCau: Date.now(),
        TrangThai: 'ChoXacNhan',
        DuocChapNhan: false
    };

    saveOrThrow(dataFolderPath, 'YeucauNhanDo', ycId, ycRecord, db);

    return {
        request: ycRecord,
        foundItem
    };
};

/**
 * Lấy danh sách các yêu cầu xác minh của một bài đăng báo nhặt
 */
const getRequestsByFoundItem = (db, rawBnId) => {
    if (!db || !db.BaoNhat) {
        throw createError('Hệ thống cơ sở dữ liệu chưa sẵn sàng.', 500);
    }

    const bnId = normalizeBnId(rawBnId);
    const foundItem = findRecord(db.BaoNhat, bnId, 'BN_id');
    if (!foundItem) {
        throw createError(`Không tìm thấy bài đăng báo nhặt với mã [${bnId}].`, 404);
    }

    const requestsTable = db.YeucauNhanDo || {};
    const requests = Object.values(requestsTable)
        .filter(req => req.BN_id === foundItem.BN_id)
        .sort((a, b) => (b.ThoiGianYeuCau || 0) - (a.ThoiGianYeuCau || 0))
        .map(req => {
            const user = findUserById(db, req.ND_id);
            const contact = String(req.LienHe || req.SoDienThoai || '');
            return {
                id: req.YC_id,
                bnId: req.BN_id,
                bmId: req.BM_id || '',
                studentId: req.ND_id,
                studentName: user?.ND_HoTen || 'Sinh viên',
                studentMssv: req.ND_id,
                answer: req.CauTraLoiXacMinh,
                message: req.LoiNhan || '',
                phone: contact,
                contact,
                email: user?.ND_email || (EMAIL_REGEX.test(contact) ? contact : ''),
                proofImage: req.HinhAnhMinhChung || '',
                requestedAt: req.ThoiGianYeuCau,
                isAccepted: Boolean(req.DuocChapNhan),
                status: req.TrangThai || (req.DuocChapNhan ? 'DaChapNhan' : 'ChoXacNhan')
            };
        });

    const imageUrls = getFoundItemImages(db, foundItem);
    const statusRecord = findRecord(db.TrangThaiBaoNhat, foundItem.TT_id, 'TT_id');
    const location = getFoundItemLocation(db, foundItem);

    return {
        foundItem: {
            id: foundItem.BN_id,
            ownerId: foundItem.ND_id || '',
            title: foundItem.BN_TieuDe,
            description: foundItem.BN_MoTa,
            question: foundItem.BN_CauHoiXacMinh,
            foundAt: foundItem.BN_ThoiGianNhat,
            postedAt: foundItem.BN_ThoiGianDang,
            storage: foundItem.BN_NoiLuuGiu,
            locationText: location.locationText,
            statusId: foundItem.TT_id,
            statusName: statusRecord?.TT_Ten || 'Đang giữ đồ',
            imageUrl: imageUrls[0] || '',
            thumbnails: imageUrls,
            hasMultipleImages: imageUrls.length > 1,
            acceptedYcId: foundItem.BN_Accepted_YC_id || '',
            ownerConfirmed: Boolean(foundItem.BN_OwnerConfirmed),
            requesterConfirmed: Boolean(foundItem.BN_RequesterConfirmed)
        },
        requests
    };
};

const formatOverviewItem = (db, item, allRequests, viewerRole = 'owner') => {
    const itemRequests = allRequests.filter(r => r.BN_id === item.BN_id);
    const imageUrls = getFoundItemImages(db, item);
    const statusRecord = findRecord(db.TrangThaiBaoNhat, item.TT_id, 'TT_id');
    const location = getFoundItemLocation(db, item);
    const acceptedReq = findAcceptedRequestForItem(db, item, itemRequests);
    const receiverId = item.BN_NguoiNhan_ND_id || acceptedReq?.ND_id || '';
    const receiver = receiverId ? findUserById(db, receiverId) : null;
    const owner = findUserById(db, item.ND_id);

    const ownerConfirmed = Boolean(item.BN_OwnerConfirmed);
    const requesterConfirmed = Boolean(item.BN_RequesterConfirmed);
    const isRequesterView = viewerRole === 'requester';
    const acceptedContact = String(acceptedReq?.LienHe || acceptedReq?.SoDienThoai || '');

    return {
        id: item.BN_id,
        bnId: item.BN_id,
        bmId: acceptedReq?.BM_id || '',
        ownerId: item.ND_id || '',
        viewerRole,
        title: item.BN_TieuDe,
        description: item.BN_MoTa,
        foundAt: item.BN_ThoiGianNhat,
        postedAt: item.BN_ThoiGianDang,
        verifiedAt: item.BN_ThoiGianXacMinh || null,
        completedAt: item.BN_ThoiGianTraoTra || null,
        storage: item.BN_NoiLuuGiu,
        locationText: location.locationText,
        buildingId: location.loc?.Toa_ID || '',
        statusId: item.TT_id,
        statusName: statusRecord?.TT_Ten || 'Sinh viên đang giữ',
        imageUrl: imageUrls[0] || '',
        imageUrls,
        requestCount: itemRequests.filter(r => !r.DuocChapNhan).length,
        totalRequests: itemRequests.length,
        ownerConfirmed,
        ownerConfirmedAt: item.BN_OwnerConfirmedAt || null,
        requesterConfirmed,
        requesterConfirmedAt: item.BN_RequesterConfirmedAt || null,
        myConfirmed: isRequesterView ? requesterConfirmed : ownerConfirmed,
        partnerConfirmed: isRequesterView ? ownerConfirmed : requesterConfirmed,
        thankYouMessage: item.BN_LoiCamOn || '',
        thankYouAt: item.BN_ThoiGianCamOn || null,
        canSendThankYou: Boolean(isRequesterView && item.TT_id === 'TT_04'),
        finder: {
            id: item.ND_id || '',
            name: item.BN_TenNguoiLienHe || owner?.ND_HoTen || 'Người nhặt',
            phone: item.BN_SDTLienHe || owner?.ND_SDT || '',
            email: item.BN_EmailLienHe || owner?.ND_email || ''
        },
        acceptedRequest: acceptedReq ? {
            id: acceptedReq.YC_id,
            studentId: acceptedReq.ND_id,
            studentName: receiver?.ND_HoTen || 'Sinh viên nhận lại',
            studentMssv: acceptedReq.ND_id,
            phone: acceptedContact,
            contact: acceptedContact,
            email: receiver?.ND_email || (EMAIL_REGEX.test(acceptedContact) ? acceptedContact : ''),
            message: acceptedReq.LoiNhan || '',
            requestedAt: acceptedReq.ThoiGianYeuCau
        } : (receiverId ? {
            id: item.BN_Accepted_YC_id || '',
            studentId: receiverId,
            studentName: receiver?.ND_HoTen || 'Sinh viên nhận lại',
            studentMssv: receiverId,
            phone: receiver?.ND_SDT || '',
            contact: receiver?.ND_SDT || receiver?.ND_email || '',
            email: receiver?.ND_email || '',
            message: '',
            requestedAt: item.BN_ThoiGianXacMinh || null
        } : null)
    };
};

/**
 * Lấy danh sách các bài đăng báo nhặt và yêu cầu của người dùng theo 4 phân đoạn + phía người nhận lại
 */
const getOwnerRequestsOverview = (db, ndId = null, now = Date.now()) => {
    if (!db || !db.BaoNhat) {
        throw createError('Hệ thống cơ sở dữ liệu chưa sẵn sàng.', 500);
    }

    // Tự động quét cập nhật các bài quá hạn 30 ngày ở trạng thái TT_03
    autoExpireVerificationStatus(db, now);

    const holdingItems = [];
    const inProgressItems = [];
    const completedItems = [];
    const expiredItems = [];
    const requesterInProgressItems = [];
    const requesterCompletedItems = [];
    const recoveredLostItems = [];

    const rawNdId = String(ndId || '').trim();
    if (!rawNdId) {
        return {
            holdingItems,
            inProgressItems,
            completedItems,
            expiredItems,
            requesterInProgressItems,
            requesterCompletedItems,
            recoveredLostItems
        };
    }

    const canonicalNdId = resolveCanonicalUserId(db, rawNdId);
    const allFoundItems = Object.values(db.BaoNhat);
    const allRequests = Object.values(db.YeucauNhanDo || {});

    allFoundItems.forEach(item => {
        const canonicalItemOwner = resolveCanonicalUserId(db, item.ND_id);
        const acceptedReq = findAcceptedRequestForItem(db, item, allRequests);
        const canonicalReceiver = resolveCanonicalUserId(db, item.BN_NguoiNhan_ND_id || acceptedReq?.ND_id);

        if (canonicalItemOwner === canonicalNdId) {
            const formattedItem = formatOverviewItem(db, item, allRequests, 'owner');
            if (item.TT_id === 'TT_03') {
                inProgressItems.push(formattedItem);
            } else if (item.TT_id === 'TT_04') {
                completedItems.push(formattedItem);
            } else if (item.TT_id === 'TT_05') {
                expiredItems.push(formattedItem);
            } else {
                holdingItems.push(formattedItem);
            }
        }

        if (canonicalReceiver && canonicalReceiver === canonicalNdId) {
            if (item.TT_id === 'TT_03') {
                requesterInProgressItems.push(formatOverviewItem(db, item, allRequests, 'requester'));
            } else if (item.TT_id === 'TT_04') {
                const completedEntry = formatOverviewItem(db, item, allRequests, 'requester');
                requesterCompletedItems.push(completedEntry);
                recoveredLostItems.push({
                    ...completedEntry,
                    source: 'found_handover'
                });
            }
        }
    });

    // Bổ sung các bài báo mất đã đánh dấu BM_TimThay === true chưa gắn vào requesterCompletedItems
    const coveredBnIds = new Set(requesterCompletedItems.map(item => item.id));
    const allMatches = Object.values(db.TuongThich || {});
    Object.values(db.BaoMat || {}).forEach(bm => {
        if (!bm.BM_TimThay || resolveCanonicalUserId(db, bm.ND_id) !== canonicalNdId) return;

        const matchedBnId = String(bm.BM_Matched_BN_id || '').trim();
        const isCovered = (matchedBnId && coveredBnIds.has(matchedBnId))
            || allMatches.some(tc => tc.BM_id === bm.BM_id && coveredBnIds.has(tc.BN_id));
        if (isCovered) return;

        const image = bm.HA_id && db.HinhAnh
            ? findRecord(db.HinhAnh, bm.HA_id, 'HA_id')
            : null;
        const lossLoc = getLostLocation(db, bm);
        const locationText = String(
            getLostLocationText(bm) || lossLoc?.DD_MoTa || 'Khu II - Đại học Cần Thơ'
        ).trim();

        recoveredLostItems.push({
            id: bm.BM_id,
            bmId: bm.BM_id,
            bnId: matchedBnId,
            viewerRole: 'requester',
            title: extractLostTitle(bm),
            description: bm.BM_MoTa || '',
            lostAt: bm.BM_ThoiGianMat || bm.BM_ThoiGianDang || 0,
            postedAt: bm.BM_ThoiGianDang || 0,
            completedAt: bm.BM_ThoiGianTimThay || bm.BM_ThoiGianDang || 0,
            locationText,
            buildingId: lossLoc?.Toa_ID || '',
            statusId: 'TT_04',
            statusName: 'Đã nhận lại',
            imageUrl: image?.HA_URL || '',
            imageUrls: image?.HA_URL ? [image.HA_URL] : [],
            ownerConfirmed: true,
            requesterConfirmed: true,
            myConfirmed: true,
            partnerConfirmed: true,
            thankYouMessage: '',
            thankYouAt: null,
            canSendThankYou: false,
            finder: null,
            source: 'lost_report'
        });
    });

    const sortNewest = (a, b) => Number(b.completedAt || b.verifiedAt || b.postedAt || 0)
        - Number(a.completedAt || a.verifiedAt || a.postedAt || 0);

    inProgressItems.sort(sortNewest);
    completedItems.sort(sortNewest);
    requesterInProgressItems.sort(sortNewest);
    requesterCompletedItems.sort(sortNewest);
    recoveredLostItems.sort(sortNewest);

    return {
        holdingItems,
        inProgressItems,
        completedItems,
        expiredItems,
        requesterInProgressItems,
        requesterCompletedItems,
        recoveredLostItems
    };
};

/**
 * Chấp nhận một yêu cầu xác minh:
 * - Cập nhật yêu cầu: DuocChapNhan = true
 * - Giữ nguyên các yêu cầu ChoXacNhan khác để người nhặt có thể chọn lại nếu hủy
 * - Cập nhật bài đăng: TT_id = 'TT_03' (Đang xác minh) và khởi tạo cờ xác nhận 2 chiều
 */
const acceptVerificationRequest = (db, ycId, rawBnId, ndId = null) => {
    if (!db || !db.BaoNhat || !db.YeucauNhanDo) {
        throw createError('Hệ thống cơ sở dữ liệu chưa sẵn sàng.', 500);
    }

    const dataFolderPath = getRecordsDir(db);
    const bnId = normalizeBnId(rawBnId);

    const request = findRecord(db.YeucauNhanDo, ycId, 'YC_id');
    if (!request) {
        throw createError(`Không tìm thấy yêu cầu xác minh với mã [${ycId}].`, 404);
    }

    const foundItem = findRecord(db.BaoNhat, bnId, 'BN_id');
    if (!foundItem) {
        throw createError(`Không tìm thấy bài đăng báo nhặt với mã [${bnId}].`, 404);
    }

    if (String(request.BN_id || '') !== String(foundItem.BN_id || '')) {
        throw createError('Yêu cầu xác minh không thuộc bài đăng báo nhặt này.');
    }

    const actorId = String(ndId || '').trim();
    if (actorId) {
        const canonicalActor = resolveCanonicalUserId(db, actorId);
        const canonicalOwner = resolveCanonicalUserId(db, foundItem.ND_id);
        if (canonicalOwner && canonicalActor !== canonicalOwner) {
            throw createError('Bạn không có quyền chấp nhận yêu cầu cho bài đăng này.', 403);
        }
    }

    if (!ACTIVE_CLAIMABLE_STATUSES.has(String(foundItem.TT_id || '').trim().toUpperCase())) {
        throw createError('Bài đăng hiện không ở trạng thái chờ xác minh để chấp nhận yêu cầu.');
    }

    if (request.TrangThai === 'DaHuy') {
        throw createError('Yêu cầu xác minh này đã bị hủy trước đó.');
    }

    const now = Date.now();

    // 1. Cập nhật yêu cầu này thành được chấp nhận (KHÔNG đổi các yêu cầu ChoXacNhan khác sang TuChoi)
    request.DuocChapNhan = true;
    request.TrangThai = 'DaChapNhan';
    request.ThoiGianChapNhan = now;
    saveOrThrow(dataFolderPath, 'YeucauNhanDo', request.YC_id, request, db);

    // 2. Cập nhật bài báo nhặt sang trạng thái "Đang xác minh" (TT_03) + khởi tạo xác nhận 2 chiều
    foundItem.BN_PreviousStatus = foundItem.TT_id;
    foundItem.TT_id = 'TT_03';
    foundItem.BN_ThoiGianXacMinh = now;
    foundItem.BN_Accepted_YC_id = request.YC_id;
    foundItem.BN_NguoiNhan_ND_id = request.ND_id;
    foundItem.BN_OwnerConfirmed = false;
    foundItem.BN_OwnerConfirmedAt = null;
    foundItem.BN_RequesterConfirmed = false;
    foundItem.BN_RequesterConfirmedAt = null;
    saveOrThrow(dataFolderPath, 'BaoNhat', foundItem.BN_id, foundItem, db);

    return {
        message: 'Đã chấp nhận yêu cầu xác minh thành công. Bài đăng đã chuyển sang trạng thái "Đang xác minh".',
        foundItem,
        request
    };
};

const markMatchingLostItemsFound = (db, recordsDir, foundItem, acceptedReq, canonicalRequesterId, now) => {
    if (!db.BaoMat) return;
    const targetBmIds = new Set();

    if (acceptedReq?.BM_id) {
        const linkedBm = findRecord(db.BaoMat, acceptedReq.BM_id, 'BM_id');
        if (linkedBm && resolveCanonicalUserId(db, linkedBm.ND_id) === canonicalRequesterId) {
            targetBmIds.add(linkedBm.BM_id);
        }
    }

    Object.values(db.TuongThich || {}).forEach(tc => {
        if (String(tc.BN_id || '') !== String(foundItem.BN_id) || Number(tc.DoTuongThich) < 0.90) return;
        const matchedBm = findRecord(db.BaoMat, tc.BM_id, 'BM_id');
        if (matchedBm && resolveCanonicalUserId(db, matchedBm.ND_id) === canonicalRequesterId) {
            targetBmIds.add(matchedBm.BM_id);
        }
    });

    targetBmIds.forEach(bmId => {
        const bmRecord = findRecord(db.BaoMat, bmId, 'BM_id');
        if (!bmRecord || bmRecord.BM_TimThay) return;
        bmRecord.BM_TimThay = true;
        bmRecord.BM_ThoiGianTimThay = now;
        bmRecord.BM_Matched_BN_id = foundItem.BN_id;
        saveOrThrow(recordsDir, 'BaoMat', bmRecord.BM_id, bmRecord, db);
    });
};

/**
 * Xác nhận hoàn tất trao trả 2 chiều:
 * - Cả chủ bài đăng (người giao) và người nhận đã được duyệt đều phải xác nhận
 * - Chỉ khi CẢ HAI xác nhận mới chuyển TT_04, đánh dấu BaoMat.BM_TimThay = true và cộng +1 điểm cho người nhặt
 */
const confirmHandover = (db, rawBnId, ndId) => {
    if (!db || !db.BaoNhat) {
        throw createError('Hệ thống cơ sở dữ liệu chưa sẵn sàng.', 500);
    }

    const dataFolderPath = getRecordsDir(db);
    const bnId = normalizeBnId(rawBnId);
    const rawActorId = String(ndId || '').trim();

    if (!rawActorId) {
        throw createError('Thiếu mã người dùng (ndId) để xác nhận trao trả.');
    }

    const actor = db.NguoiDung ? findUserById(db, rawActorId) : null;
    if (db.NguoiDung && !actor) {
        throw createError('Mã người dùng không tồn tại trong hệ thống.');
    }
    const canonicalActorId = resolveCanonicalUserId(db, actor?.ND_id || rawActorId);

    const foundItem = findRecord(db.BaoNhat, bnId, 'BN_id');
    if (!foundItem) {
        throw createError(`Không tìm thấy bài đăng báo nhặt với mã [${bnId}].`, 404);
    }

    if (String(foundItem.TT_id || '').trim() !== 'TT_03') {
        throw createError('Chỉ có thể xác nhận trao trả khi bài đăng đang ở trạng thái "Đang xác minh".');
    }

    const acceptedReq = findAcceptedRequestForItem(db, foundItem);
    const canonicalOwnerId = resolveCanonicalUserId(db, foundItem.ND_id);
    const canonicalRequesterId = resolveCanonicalUserId(db, foundItem.BN_NguoiNhan_ND_id || acceptedReq?.ND_id);

    const isOwner = Boolean(canonicalOwnerId && canonicalActorId === canonicalOwnerId);
    const isRequester = Boolean(canonicalRequesterId && canonicalActorId === canonicalRequesterId);

    if (!isOwner && !isRequester) {
        throw createError('Bạn không có quyền xác nhận giao dịch trao trả cho bài đăng này.', 403);
    }

    if (isOwner && Boolean(foundItem.BN_OwnerConfirmed)) {
        throw createError('Bạn đã xác nhận trao trả trước đó, hiện đang chờ người nhận xác nhận.');
    }
    if (isRequester && Boolean(foundItem.BN_RequesterConfirmed)) {
        throw createError('Bạn đã xác nhận nhận lại đồ trước đó, hiện đang chờ người nhặt xác nhận.');
    }

    const now = Date.now();
    if (isOwner) {
        foundItem.BN_OwnerConfirmed = true;
        foundItem.BN_OwnerConfirmedAt = now;
    }
    if (isRequester) {
        foundItem.BN_RequesterConfirmed = true;
        foundItem.BN_RequesterConfirmedAt = now;
    }

    const ownerConfirmed = Boolean(foundItem.BN_OwnerConfirmed);
    const requesterConfirmed = Boolean(foundItem.BN_RequesterConfirmed);
    const bothConfirmed = ownerConfirmed && requesterConfirmed;

    if (bothConfirmed) {
        foundItem.TT_id = 'TT_04';
        foundItem.BN_ThoiGianTraoTra = now;

        if (acceptedReq) {
            acceptedReq.TrangThai = 'DaTraoTra';
            acceptedReq.ThoiGianTraoTra = now;
            saveOrThrow(dataFolderPath, 'YeucauNhanDo', acceptedReq.YC_id, acceptedReq, db);
        }

        if (canonicalRequesterId) {
            markMatchingLostItemsFound(db, dataFolderPath, foundItem, acceptedReq, canonicalRequesterId, now);
        }

        const ownerEntry = findUserEntry(db, foundItem.ND_id);
        if (ownerEntry && !isAdmin(ownerEntry.user)) {
            ownerEntry.user.ND_DiemCong = (Number(ownerEntry.user.ND_DiemCong) || 0) + 1;
            saveOrThrow(dataFolderPath, 'NguoiDung', ownerEntry.key, ownerEntry.user, db);
        }
    }

    saveOrThrow(dataFolderPath, 'BaoNhat', foundItem.BN_id, foundItem, db);

    return {
        message: bothConfirmed
            ? 'Cả hai bên đã xác nhận! Đồ vật đã chuyển sang trạng thái "Đã trao trả" thành công.'
            : 'Đã ghi nhận xác nhận của bạn. Hệ thống đang chờ đối phương xác nhận để hoàn tất.',
        foundItem,
        completed: bothConfirmed,
        ownerConfirmed,
        requesterConfirmed,
        waitingPartner: !bothConfirmed
    };
};

/**
 * Hủy trao trả:
 * - Cho phép chủ bài đăng hoặc người nhận đã duyệt hủy khi đang ở TT_03
 * - Trả bài đăng về lại trạng thái ban đầu (TT_01 hoặc TT_02), xóa cờ xác nhận
 * - Giữ nguyên các yêu cầu ChoXacNhan khác
 */
const cancelHandover = (db, rawBnId, ndId = null, reason = '') => {
    if (!db || !db.BaoNhat) {
        throw createError('Hệ thống cơ sở dữ liệu chưa sẵn sàng.', 500);
    }

    const dataFolderPath = getRecordsDir(db);
    const bnId = normalizeBnId(rawBnId);

    const foundItem = findRecord(db.BaoNhat, bnId, 'BN_id');
    if (!foundItem) {
        throw createError(`Không tìm thấy bài đăng báo nhặt với mã [${bnId}].`, 404);
    }

    if (String(foundItem.TT_id || '').trim() !== 'TT_03') {
        throw createError('Chỉ có thể hủy trao trả khi bài đăng đang ở trạng thái "Đang xác minh".');
    }

    const acceptedReq = findAcceptedRequestForItem(db, foundItem);
    const rawActorId = String(ndId || '').trim();
    if (rawActorId) {
        const canonicalActorId = resolveCanonicalUserId(db, rawActorId);
        const canonicalOwnerId = resolveCanonicalUserId(db, foundItem.ND_id);
        const canonicalRequesterId = resolveCanonicalUserId(db, foundItem.BN_NguoiNhan_ND_id || acceptedReq?.ND_id);
        if (canonicalActorId !== canonicalOwnerId && canonicalActorId !== canonicalRequesterId) {
            throw createError('Bạn không có quyền hủy giao dịch trao trả này.', 403);
        }
    }

    const prevStatus = String(foundItem.BN_PreviousStatus || '').trim();
    if (ACTIVE_CLAIMABLE_STATUSES.has(prevStatus)) {
        foundItem.TT_id = prevStatus;
    } else {
        const isPctsv = String(foundItem.BN_NoiLuuGiu || '').toLowerCase().includes('pctsv')
            || isAdmin(findUserById(db, foundItem.ND_id));
        foundItem.TT_id = isPctsv ? 'TT_02' : 'TT_01';
    }

    const acceptedYcId = foundItem.BN_Accepted_YC_id || acceptedReq?.YC_id;
    delete foundItem.BN_PreviousStatus;
    delete foundItem.BN_ThoiGianXacMinh;
    delete foundItem.BN_Accepted_YC_id;
    delete foundItem.BN_NguoiNhan_ND_id;
    delete foundItem.BN_OwnerConfirmed;
    delete foundItem.BN_OwnerConfirmedAt;
    delete foundItem.BN_RequesterConfirmed;
    delete foundItem.BN_RequesterConfirmedAt;
    saveOrThrow(dataFolderPath, 'BaoNhat', foundItem.BN_id, foundItem, db);

    if (acceptedYcId && db.YeucauNhanDo) {
        const req = findRecord(db.YeucauNhanDo, acceptedYcId, 'YC_id');
        if (req) {
            req.DuocChapNhan = false;
            req.TrangThai = 'DaHuy';
            req.LyDoHuy = String(reason || '').trim();
            req.ThoiGianHuy = Date.now();
            saveOrThrow(dataFolderPath, 'YeucauNhanDo', req.YC_id, req, db);
        }
    }

    return {
        message: 'Đã hủy trao trả. Bài đăng đã được khôi phục về trạng thái đang giữ hộ.',
        foundItem
    };
};

/**
 * Lưu lời cảm ơn của người nhận đồ sau khi hoàn tất trao trả (TT_04)
 */
const sendThankYou = (db, rawBnId, ndId, message) => {
    if (!db || !db.BaoNhat) {
        throw createError('Hệ thống cơ sở dữ liệu chưa sẵn sàng.', 500);
    }

    const dataFolderPath = getRecordsDir(db);
    const bnId = normalizeBnId(rawBnId);
    const rawActorId = String(ndId || '').trim();
    const cleanMessage = String(message || '').trim();

    if (!bnId) throw createError('Thiếu mã bài đăng (bnId).');
    if (!rawActorId) throw createError('Thiếu mã người dùng (ndId).');
    if (!cleanMessage) throw createError('Vui lòng nhập nội dung lời cảm ơn.');
    if (cleanMessage.length > 500) throw createError('Lời cảm ơn không được vượt quá 500 ký tự.');

    const foundItem = findRecord(db.BaoNhat, bnId, 'BN_id');
    if (!foundItem) {
        throw createError(`Không tìm thấy bài đăng báo nhặt với mã [${bnId}].`, 404);
    }

    if (String(foundItem.TT_id || '').trim() !== 'TT_04') {
        throw createError('Chỉ có thể gửi lời cảm ơn khi đồ vật đã được trao trả thành công.');
    }

    const acceptedReq = findAcceptedRequestForItem(db, foundItem);
    const canonicalRequesterId = resolveCanonicalUserId(db, foundItem.BN_NguoiNhan_ND_id || acceptedReq?.ND_id);
    const canonicalActorId = resolveCanonicalUserId(db, rawActorId);

    if (!canonicalRequesterId || canonicalActorId !== canonicalRequesterId) {
        throw createError('Chỉ người nhận lại đồ mới có thể gửi lời cảm ơn cho bài đăng này.', 403);
    }

    const now = Date.now();
    foundItem.BN_LoiCamOn = cleanMessage;
    foundItem.BN_ThoiGianCamOn = now;
    saveOrThrow(dataFolderPath, 'BaoNhat', foundItem.BN_id, foundItem, db);

    return {
        message: 'Đã gửi lời cảm ơn đến người nhặt đồ!',
        foundItem,
        thankYouMessage: cleanMessage,
        thankYouAt: now
    };
};

/**
 * Lấy danh sách kết quả ghép nối cho các bài đăng báo mất của người dùng (>= 0.90 điểm)
 */
const getLostItemMatches = (db, ndId = null) => {
    if (!db || !db.BaoMat || !db.TuongThich || !ndId) {
        return [];
    }

    const canonicalNdId = resolveCanonicalUserId(db, ndId);
    const lossItems = Object.values(db.BaoMat).filter(bm => {
        if (bm.BM_TimThay) return false;
        return resolveCanonicalUserId(db, bm.ND_id) === canonicalNdId;
    });

    const allMatches = Object.values(db.TuongThich);
    const results = [];

    lossItems.forEach(bm => {
        const matchesForBm = allMatches.filter(tc => tc.BM_id === bm.BM_id && Number(tc.DoTuongThich) >= 0.90);
        if (!matchesForBm.length) return;

        matchesForBm.sort((a, b) => Number(b.DoTuongThich) - Number(a.DoTuongThich));

        const matchedFoundItems = matchesForBm.map(tc => {
            const bn = findRecord(db.BaoNhat, tc.BN_id, 'BN_id');
            if (!bn || ['TT_04', 'TT_05'].includes(String(bn.TT_id || '').trim())) {
                return null;
            }
            const imageUrls = getFoundItemImages(db, bn);
            const location = getFoundItemLocation(db, bn);
            const category = findRecord(db.LoaiDo, bn.LD_id, 'LD_id');
            const status = findRecord(db.TrangThaiBaoNhat, bn.TT_id, 'TT_id');

            return {
                tcId: tc.TC_id,
                score: Number(tc.DoTuongThich),
                scorePercent: Math.round(Number(tc.DoTuongThich) * 100),
                foundItem: {
                    id: bn.BN_id,
                    ownerId: bn.ND_id || '',
                    title: bn.BN_TieuDe,
                    description: bn.BN_MoTa,
                    foundAt: bn.BN_ThoiGianNhat,
                    postedAt: bn.BN_ThoiGianDang,
                    category: category?.LD_Ten || 'Đồ vật',
                    statusId: bn.TT_id || '',
                    status: status?.TT_Ten || 'Đang giữ đồ',
                    storage: bn.BN_NoiLuuGiu,
                    imageUrl: imageUrls[0] || '',
                    imageUrls,
                    buildingId: location.loc?.Toa_ID || '',
                    buildingName: location.building?.Toa_Ten || location.loc?.Toa_ID || '',
                    locationText: location.loc?.DD_MoTa || '',
                    floorNumber: Number.isFinite(Number(location.floor?.Tang)) ? Number(location.floor.Tang) : 1,
                    roomName: location.room?.Phong || ''
                }
            };
        }).filter(Boolean);

        if (!matchedFoundItems.length) return;

        const image = bm.HA_id && db.HinhAnh ? findRecord(db.HinhAnh, bm.HA_id, 'HA_id') : null;
        const lossLoc = getLostLocation(db, bm);

        results.push({
            bmId: bm.BM_id,
            title: extractLostTitle(bm),
            description: bm.BM_MoTa || '',
            lostAt: bm.BM_ThoiGianMat || bm.BM_ThoiGianDang,
            postedAt: bm.BM_ThoiGianDang,
            imageUrl: image?.HA_URL || '',
            buildingId: lossLoc?.Toa_ID || '',
            matchCount: matchedFoundItems.length,
            topScore: matchedFoundItems[0].score,
            topScorePercent: matchedFoundItems[0].scorePercent,
            topFoundItem: matchedFoundItems[0].foundItem,
            matchedItems: matchedFoundItems
        });
    });

    results.sort((a, b) => b.topScore - a.topScore);
    return results;
};

module.exports = {
    createVerificationRequest,
    getRequestsByFoundItem,
    getOwnerRequestsOverview,
    acceptVerificationRequest,
    confirmHandover,
    cancelHandover,
    sendThankYou,
    autoExpireVerificationStatus,
    getLostItemMatches,
    THIRTY_DAYS_MS
};
