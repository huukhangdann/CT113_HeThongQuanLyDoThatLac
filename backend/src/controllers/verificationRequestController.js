const verificationRequestService = require('../services/verificationRequestService');

const getDbOrThrow = req => {
    const db = req.app.locals.database;
    if (!db) {
        const error = new Error('Lỗi hệ thống: Database chưa được khởi tạo trên RAM!');
        error.statusCode = 500;
        throw error;
    }
    return db;
};

const sendError = (res, error, defaultMessage = 'Lỗi xử lý yêu cầu xác minh!') => {
    console.error('[Verification Request Error]:', error);
    const statusCode = Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode < 600
        ? error.statusCode
        : 500;
    return res.status(statusCode).json({
        success: false,
        message: statusCode >= 500 ? defaultMessage : error.message
    });
};

/**
 * Tạo yêu cầu xác minh nhận đồ
 * POST /api/verification-requests/create hoặc POST /api/found/claim
 */
exports.createVerificationRequestController = (req, res) => {
    try {
        const db = getDbOrThrow(req);
        const result = verificationRequestService.createVerificationRequest(db, req.body, req.file);

        return res.status(201).json({
            success: true,
            message: 'Gửi yêu cầu xác minh thành công! Lời nhắn của bạn đã được chuyển tới người nhặt.',
            data: result.request
        });
    } catch (error) {
        return sendError(res, error, 'Lỗi server khi lưu yêu cầu xác minh nhận đồ!');
    }
};

/**
 * Lấy danh sách yêu cầu xác minh của 1 bài đăng báo nhặt
 * GET /api/verification-requests/item/:bnId
 */
exports.getRequestsByFoundItemController = (req, res) => {
    try {
        const db = getDbOrThrow(req);
        const bnId = req.params.bnId;
        const result = verificationRequestService.getRequestsByFoundItem(db, bnId);

        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        return sendError(res, error, 'Lỗi server khi lấy danh sách yêu cầu xác minh!');
    }
};

/**
 * Lấy tổng hợp các bài đăng và yêu cầu của người dùng theo 4 phân đoạn + phía người nhận
 * GET /api/verification-requests/overview?ndId=...
 */
exports.getOwnerRequestsOverviewController = (req, res) => {
    try {
        const db = getDbOrThrow(req);
        const ndId = req.query.ndId || null;
        const result = verificationRequestService.getOwnerRequestsOverview(db, ndId);

        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        return sendError(res, error, 'Lỗi server khi lấy dữ liệu tổng hợp yêu cầu!');
    }
};

/**
 * Chấp nhận yêu cầu xác minh -> chuyển bài đăng sang "Đang xác minh" (TT_03)
 * POST /api/verification-requests/accept
 */
exports.acceptVerificationRequestController = (req, res) => {
    try {
        const db = getDbOrThrow(req);
        const { ycId, bnId, ndId } = req.body || {};
        if (!ycId || !bnId) {
            return res.status(400).json({
                success: false,
                message: 'Thiếu thông tin ycId hoặc bnId để chấp nhận yêu cầu.'
            });
        }

        const result = verificationRequestService.acceptVerificationRequest(db, ycId, bnId, ndId || null);

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });
    } catch (error) {
        return sendError(res, error, 'Lỗi server khi chấp nhận yêu cầu xác minh!');
    }
};

/**
 * Xác nhận hoàn tất trao trả ngoài đời thực (2 chiều: người nhặt & người nhận đều phải xác nhận)
 * POST /api/verification-requests/confirm-handover
 */
exports.confirmHandoverController = (req, res) => {
    try {
        const db = getDbOrThrow(req);
        const { bnId, ndId } = req.body || {};
        if (!bnId || !ndId) {
            return res.status(400).json({
                success: false,
                message: 'Thiếu mã bài đăng (bnId) hoặc mã người dùng (ndId) để xác nhận trao trả.'
            });
        }

        const result = verificationRequestService.confirmHandover(db, bnId, ndId);

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });
    } catch (error) {
        return sendError(res, error, 'Lỗi server khi xác nhận hoàn tất trao trả!');
    }
};

/**
 * Lấy danh sách kết quả ghép nối cho các bài báo mất (>= 0.90 điểm)
 * GET /api/verification-requests/matches?ndId=...
 */
exports.getLostItemMatchesController = (req, res) => {
    try {
        const db = getDbOrThrow(req);
        const ndId = req.query.ndId || null;
        const matches = verificationRequestService.getLostItemMatches(db, ndId);

        return res.status(200).json({
            success: true,
            data: matches
        });
    } catch (error) {
        return sendError(res, error, 'Lỗi server khi lấy kết quả ghép nối!');
    }
};

/**
 * Hủy trao trả -> Khôi phục về "Sinh viên đang giữ" / "PCTSV đang giữ"
 * POST /api/verification-requests/cancel-handover
 */
exports.cancelHandoverController = (req, res) => {
    try {
        const db = getDbOrThrow(req);
        const { bnId, ndId, reason } = req.body || {};
        if (!bnId) {
            return res.status(400).json({
                success: false,
                message: 'Thiếu mã bài đăng bnId để hủy trao trả.'
            });
        }

        const result = verificationRequestService.cancelHandover(db, bnId, ndId || null, reason);

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });
    } catch (error) {
        return sendError(res, error, 'Lỗi server khi hủy trao trả!');
    }
};

/**
 * Gửi lời cảm ơn đến người nhặt đồ sau khi hoàn tất trao trả (TT_04)
 * POST /api/verification-requests/thank-you
 */
exports.sendThankYouController = (req, res) => {
    try {
        const db = getDbOrThrow(req);
        const { bnId, ndId, message } = req.body || {};
        if (!bnId || !ndId || !String(message || '').trim()) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng cung cấp đầy đủ mã bài đăng, người dùng và nội dung lời cảm ơn.'
            });
        }

        const result = verificationRequestService.sendThankYou(db, bnId, ndId, message);

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });
    } catch (error) {
        return sendError(res, error, 'Lỗi server khi gửi lời cảm ơn!');
    }
};
