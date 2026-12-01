const authService = require('../services/authService');
const { createAdminToken } = require('../utils/adminToken');

const sendAuthError = (res, error, fallbackStatus = 401) => {
    const statusCode = Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode < 600
        ? error.statusCode
        : fallbackStatus;
    if (statusCode >= 500) {
        console.error('[Auth Controller Error]:', error);
    }
    return res.status(statusCode).json({
        success: false,
        message: statusCode >= 500
            ? 'Lỗi hệ thống khi xử lý xác thực người dùng.'
            : error.message
    });
};

exports.loginUser = (req, res) => {
    try {
        const { email, password } = req.body;
        const db = req.app.locals.database;

        const userInfo = authService.authenticateUser(db, email, password);
        const token = userInfo.role === 'admin' ? createAdminToken(userInfo.ND_id) : undefined;

        return res.status(200).json({
            success: true,
            message: "Đăng nhập thành công!",
            user: userInfo,
            ...(token ? { token } : {})
        });
    } catch (error) {
        return sendAuthError(res, error, 401);
    }
};

exports.getUserProfile = (req, res) => {
    try {
        const db = req.app.locals.database;
        const ndId = req.query?.ndId || req.query?.id || '';
        const user = authService.getUserProfile(db, ndId);

        return res.status(200).json({
            success: true,
            user
        });
    } catch (error) {
        return sendAuthError(res, error, 400);
    }
};
