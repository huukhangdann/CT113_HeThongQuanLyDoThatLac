exports.validateLoginInput = (req, res, next) => {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
        return res.status(400).json({
            success: false,
            message: "Vui lòng nhập đầy đủ tài khoản và mật khẩu!"
        });
    }

    // Nếu mọi thứ ổn thỏa, cho phép đi tiếp vào Controller
    next();
};
