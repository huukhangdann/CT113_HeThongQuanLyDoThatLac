const { isAdmin } = require('../utils/adminToken');
const { createError, findUserById } = require('../utils/dbHelpers');

const sanitizeUser = user => {
    const { ND_MatKhau, ...userInfo } = user;
    const admin = isAdmin(user);
    return {
        ...userInfo,
        role: admin ? 'admin' : 'user'
    };
};

exports.authenticateUser = (db, account, password) => {
    // 1. Kiểm tra xem bảng NguoiDung có tồn tại trên RAM không
    if (!db || !db.NguoiDung) {
        throw createError("Database chưa được khởi tạo hoặc thiếu bảng NguoiDung trên RAM!", 500);
    }

    // 2. Tìm theo email, mã số sinh viên hoặc số điện thoại
    const users = Object.values(db.NguoiDung);
    const normalizedAccount = String(account || "").trim().toLowerCase();
    const foundUser = users.find(user =>
        [user.ND_email, user.ND_id, user.ND_SDT]
            .some(value => String(value || "").trim().toLowerCase() === normalizedAccount)
    );

    if (!foundUser) {
        throw createError("Tài khoản đăng nhập không tồn tại trong hệ thống!", 401);
    }

    // 3. Kiểm tra mật khẩu (So sánh trực tiếp chuỗi mật khẩu)
    if (foundUser.ND_MatKhau !== password) {
        throw createError("Mật khẩu không chính xác, vui lòng thử lại!", 401);
    }

    // 4. Trả về thông tin user (loại bỏ mật khẩu ra cho an toàn)
    return sanitizeUser(foundUser);
};

exports.getUserProfile = (db, ndId) => {
    if (!db || !db.NguoiDung) {
        throw createError("Database chưa được khởi tạo hoặc thiếu bảng NguoiDung trên RAM!", 500);
    }

    const normalizedId = String(ndId || '').trim();
    if (!normalizedId) {
        throw createError("Thiếu mã người dùng (ndId).", 400);
    }

    const foundUser = findUserById(db, normalizedId);
    if (!foundUser) {
        throw createError("Không tìm thấy thông tin người dùng.", 404);
    }

    return sanitizeUser(foundUser);
};
