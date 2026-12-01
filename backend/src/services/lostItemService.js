const { saveRecord } = require('../../database/engine/write');
const { getRecordsDir, createError, findUserById } = require('../utils/dbHelpers');
const { computeAndSaveMatchesForLostItem } = require('./foundItemService');

const HEX_COLOR_REGEX = /^#[0-9a-f]{6}$/i;

/**
 * Xử lý logic nghiệp vụ tạo tin mất đồ kèm mảng hình ảnh và các thuộc tính màu sắc chuẩn xác
 */
exports.createLostItemWithMultipleImages = (db, reqBody, reqFiles) => {
    if (!db || !db.BaoMat || !db.LoaiDo || !db.NguoiDung) {
        throw createError('Hệ thống cơ sở dữ liệu chưa sẵn sàng.', 500);
    }

    const dbFolderPath = getRecordsDir(db);
    const body = reqBody || {};

    const {
        bmId,
        title,
        timeMat,
        moTa,
        mauChuDao,
        mauPhu1,
        mauPhu2,
        mauPhu3,
        ndId,
        doId,
        ldId,
        locationText
    } = body;

    const normalizedLdId = String(ldId || '').trim().toUpperCase();
    const category = Object.values(db.LoaiDo || {}).find(
        record => String(record.LD_id || '').trim().toUpperCase() === normalizedLdId
    );
    if (!category) {
        throw createError('Loại đồ vật không hợp lệ.', 400);
    }

    const user = findUserById(db, ndId);
    if (!user) {
        throw createError('Mã người dùng không tồn tại trong hệ thống.', 400);
    }

    const lostTime = typeof timeMat === 'number'
        ? timeMat
        : typeof timeMat === 'string' && timeMat.trim()
            ? Number(timeMat)
            : NaN;
    if (!Number.isFinite(lostTime) || lostTime <= 0) {
        throw createError('Vui lòng chọn thời gian mất đồ hợp lệ.', 400);
    }

    const cleanTitle = String(title || '').trim();
    const cleanDesc = String(moTa || '').trim();
    if (!cleanTitle && !cleanDesc) {
        throw createError('Vui lòng nhập tên đồ vật hoặc mô tả chi tiết.', 400);
    }
    const finalDescription = cleanTitle && !/Tên đồ vật:/i.test(cleanDesc)
        ? `Tên đồ vật: ${cleanTitle}${cleanDesc ? ` - Mô tả: ${cleanDesc}` : ''}`
        : cleanDesc;

    const primaryColor = String(mauChuDao || '').trim();
    if (!HEX_COLOR_REGEX.test(primaryColor)) {
        throw createError('Màu sắc chủ đạo không hợp lệ (định dạng #RRGGBB).', 400);
    }

    const secondaryColors = [mauPhu1, mauPhu2, mauPhu3].map(value => String(value || '').trim());
    if (secondaryColors.some(color => color && !HEX_COLOR_REGEX.test(color))) {
        throw createError('Màu phụ không hợp lệ (định dạng #RRGGBB).', 400);
    }

    const images = Array.isArray(reqFiles) ? reqFiles : [];
    if (images.length > 5) {
        throw createError('Chỉ được tải lên tối đa 5 hình ảnh.', 400);
    }

    const candidateBmId = String(bmId || '').trim();
    const finalBmId = candidateBmId && !db.BaoMat[candidateBmId]
        ? candidateBmId
        : `BM_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    // 1. Xử lý mảng hình ảnh (Lưu vào bảng HinhAnh theo đúng format yêu cầu, tránh trùng ID trong vòng lặp)
    const listImageIds = [];
    const batchTs = Date.now();
    images.forEach((file, index) => {
        const haId = `HA_${finalBmId}_${index + 1}_${batchTs}`;
        const imagePayload = {
            HA_id: haId,
            HA_URL: `/uploads/${file.filename}`,
            HA_Ten: file.originalname,
            BM_id: finalBmId
        };

        if (!saveRecord(dbFolderPath, 'HinhAnh', haId, imagePayload, db)) {
            throw createError('Không thể lưu hình ảnh bài đăng báo mất.', 500);
        }
        listImageIds.push(haId);
    });

    const primaryImageId = listImageIds.length > 0 ? listImageIds[0] : '';

    // 2. Tạo payload cho bảng BaoMat
    const newLossPayload = {
        BM_id: finalBmId,
        BM_ThoiGianMat: lostTime,
        BM_ThoiGianDang: Date.now(),
        BM_MoTa: finalDescription,
        BM_DiaDiem: String(locationText || '').trim(),
        BM_TimThay: false,
        BM_MauChuDao: primaryColor,
        BM_MauPhu1: secondaryColors[0] || '',
        BM_MauPhu2: secondaryColors[1] || '',
        BM_MauPhu3: secondaryColors[2] || '',
        ND_id: user.ND_id,
        DO_id: String(doId || '').trim(),
        LD_id: category.LD_id,
        HA_id: primaryImageId
    };

    // 3. Lưu record vào bảng BaoMat và đồng bộ ngay vào RAM tổng (`db.BaoMat`)
    if (!saveRecord(dbFolderPath, 'BaoMat', newLossPayload.BM_id, newLossPayload, db)) {
        throw createError('Không thể lưu bài đăng báo mất.', 500);
    }

    // 4. Chấm điểm ghép nối AI giữa bài báo mất vừa tạo và các bài báo nhặt đang hoạt động
    const matches = computeAndSaveMatchesForLostItem(db, newLossPayload, dbFolderPath);

    return {
        lossItem: newLossPayload,
        uploadedImagesCount: listImageIds.length,
        matchesCount: matches.length
    };
};
