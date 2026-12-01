// src/server.js
const express = require('express');
const app = express();
const cors = require('cors');
const multer = require('multer');
const path = require('path');

require('dotenv').config();
const PORT = process.env.PORT || 3000;

const allowedOrigins = [
    'https://giadothatlac.vn',      
    'http://localhost:5173',       
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5500'
];

const corsOptions = {
    origin: function (origin, callback) {
        // Nếu không có origin (ví dụ gọi từ Postman, cURL, hoặc server-to-server) thì cho qua
        // Hoặc nếu origin nằm trong danh sách trắng thì cho phép
        if (!origin || allowedOrigins.indexOf(origin) !== -1) {
            callback(null, true);
        } else {
            // Còn lại: Chặn cổ, văng lỗi CORS ngay lập tức!
            callback(new Error('Cấm cửa! Trang web này không nằm trong danh sách cho phép.'));
        }
    }
};

// Middleware global đọc JSON
// app.use(cors()) //*
app.use(cors(corsOptions));
app.use(express.json());


app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));
//Router
const authRoute = require('./src/routes/userRouter');
app.use('/api/auth', authRoute);

const lostItemRoute = require('./src/routes/lostItemRoute')
app.use('/api/lost', lostItemRoute);

const aiAnalysisRoute = require('./src/routes/aiAnalysisRoute')
app.use('/api/analysis/', aiAnalysisRoute);

const foundItemRoute = require('./src/routes/foundItemRoute');
app.use('/api/found', foundItemRoute);

const verificationRequestRoute = require('./src/routes/verificationRequestRoute');
app.use('/api/verification-requests', verificationRequestRoute);

const adminRoute = require('./src/routes/adminRoute');
app.use('/api/admin', adminRoute);

// Global JSON error handler (handles malformed JSON, Multer upload errors, CORS rejections, and unhandled errors)
app.use((err, req, res, next) => {
    if (!err) return next();
    if (res.headersSent) return next(err);

    if (err instanceof multer.MulterError) {
        let message = 'Lỗi tải lên tệp hình ảnh.';
        if (err.code === 'LIMIT_FILE_SIZE') {
            message = 'Kích thước tệp ảnh vượt quá giới hạn tối đa 5MB.';
        } else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
            message = 'Số lượng hoặc tên trường tệp ảnh tải lên không hợp lệ.';
        }
        return res.status(400).json({ success: false, message });
    }

    if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400 && 'body' in err)) {
        return res.status(400).json({ success: false, message: 'Dữ liệu JSON gửi lên không đúng định dạng.' });
    }

    if (err.message && (err.message.includes('CORS') || err.message.startsWith('Cấm cửa!'))) {
        return res.status(403).json({ success: false, message: err.message });
    }

    const statusCode = Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 500;
    if (statusCode >= 500) {
        console.error('[Global Error Handler]:', err);
    }

    return res.status(statusCode).json({
        success: false,
        message: statusCode >= 500
            ? 'Đã xảy ra lỗi hệ thống trên máy chủ.'
            : (err.message || 'Yêu cầu không hợp lệ.')
    });
});



const loadDatabase = require("./database/engine/read")
const foundItemService = require('./src/services/foundItemService');

const server = app.listen(PORT, () => {

    console.log("initialization")
    
    console.log("-----------------------DATABASE WARM UP---------------------");
    const dbPath = path.join(__dirname, './database/records');
    app.locals.database = loadDatabase(dbPath);
    const backfilledMatches = foundItemService.backfillMissingMatches(app.locals.database);
    if (backfilledMatches > 0) {
        console.log(`[Neural Matcher] Đã khôi phục ${backfilledMatches} kết quả ghép nối còn thiếu.`);
    }

    console.log(`Server đang lượn lờ tại: http://localhost:${PORT}`);

});



const handleShutdown = async (signal) => {
    console.log(`\n[Server]: Nhận được tín hiệu ${signal}. Đang tiến hành đóng hệ thống an toàn...`)
    server.close(async () => {
        console.log("shutting down server");

    })
}

// Bắt sự kiện khi người dùng bấm Ctrl + C ở terminal
process.on('SIGINT', () => handleShutdown('SIGINT'));
