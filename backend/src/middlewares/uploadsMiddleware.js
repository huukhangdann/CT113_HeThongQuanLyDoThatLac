// middlewares/uploadMiddleware.js
const multer = require('multer');
const path = require('path');

const ALLOWED_IMAGE_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif'
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set([
    '.jpg',
    '.jpeg',
    '.jfif',
    '.png',
    '.webp',
    '.gif'
]);

// Cấu hình nơi lưu và tên file ảnh khi upload lên server
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // Thư mục chứa ảnh (đảm bảo thư mục public/uploads đã được tạo sẵn)
        cb(null, path.join(__dirname, '../../public/uploads'));
    },
    filename: (req, file, cb) => {
        // Đặt tên file độc lập bằng timestamp + đuôi mở rộng gốc để tránh trùng lặp
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const fileFilter = (req, file, cb) => {
    const mime = String(file?.mimetype || '').toLowerCase();
    const ext = path.extname(String(file?.originalname || '')).toLowerCase();
    if (ALLOWED_IMAGE_MIME_TYPES.has(mime) && ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
        return cb(null, true);
    }
    const error = new Error('Chỉ chấp nhận tệp hình ảnh hợp lệ (JPG, JPEG, PNG, WEBP, GIF).');
    error.statusCode = 400;
    return cb(error);
};

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // Giới hạn file tối đa 5MB cho nhẹ server
    fileFilter
});

upload.fileFilter = fileFilter;

module.exports = upload;
