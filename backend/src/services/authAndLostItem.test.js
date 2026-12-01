const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const authService = require('./authService');
const lostItemService = require('./lostItemService');
const foundItemService = require('./foundItemService');
const upload = require('../middlewares/uploadsMiddleware');

const createTempDb = (now) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct113-auth-lost-test-'));
    const db = {
        NguoiDung: {
            B24050167: {
                ND_id: 'B2405017',
                ND_HoTen: 'Lương Trung Nhật Trường',
                ND_email: 'nhattruongb2483@gmail.com',
                ND_MatKhau: 'truong12345',
                ND_SDT: '0394863566',
                ND_DiemCong: 0
            },
            B2405015: {
                ND_id: 'B2405015',
                ND_HoTen: 'Trần Chí Trọng',
                ND_email: 'trongb2483@gmail.com',
                ND_MatKhau: '096774663',
                ND_SDT: '0394863566',
                ND_DiemCong: 0
            }
        },
        LoaiDo: {
            VI: { LD_id: 'VI', LD_Ten: 'Ví tiền' }
        },
        Toa: {
            A3: { Toa_ID: 'A3', Toa_Ten: 'Dãy nhà học A3' }
        },
        Tang: {
            TANG_A3_0: { Tang_id: 'TANG_A3_0', Tang: 0, Toa_ID: 'A3' }
        },
        Phong: {
            PHONG_A3_001: { Phong_id: 'PHONG_A3_001', Phong: 'Phòng A3-001', Tang_id: 'TANG_A3_0' }
        },
        DiaDiem: {
            DD_FOUND: {
                DD_id: 'DD_FOUND',
                Toa_ID: 'A3',
                Tang_id: 'TANG_A3_0',
                Phong_id: 'PHONG_A3_001',
                DD_MoTa: 'Dãy nhà học A3 (A3) - Tầng trệt - Phòng A3-001'
            }
        },
        BaoNhat: {
            BN_SELF: {
                BN_id: 'BN_SELF',
                BN_TieuDe: 'Ví da màu nâu',
                BN_MoTa: 'Ví da nâu',
                BN_ThoiGianNhat: now - 3600000,
                BN_ThoiGianDang: now - 1800000,
                BN_MauChuDao: '#7A3E1D',
                ND_id: 'B2405017',
                DD_id: 'DD_FOUND',
                LD_id: 'VI',
                TT_id: 'TT_01'
            },
            BN_OTHER: {
                BN_id: 'BN_OTHER',
                BN_TieuDe: 'Ví da màu nâu có nút bấm',
                BN_MoTa: 'Ví da nâu có nút bấm kim loại',
                BN_ThoiGianNhat: now - 3600000,
                BN_ThoiGianDang: now - 1800000,
                BN_MauChuDao: '#7A3E1D',
                ND_id: 'B2405015',
                DD_id: 'DD_FOUND',
                LD_id: 'VI',
                TT_id: 'TT_01'
            },
            BN_CLOSED: {
                BN_id: 'BN_CLOSED',
                BN_TieuDe: 'Ví da màu nâu đã trả',
                BN_MoTa: 'Ví da nâu đã trả',
                BN_ThoiGianNhat: now - 3600000,
                BN_ThoiGianDang: now - 1800000,
                BN_MauChuDao: '#7A3E1D',
                ND_id: 'B2405015',
                DD_id: 'DD_FOUND',
                LD_id: 'VI',
                TT_id: 'TT_04'
            }
        },
        BaoMat: {},
        HinhAnh: {},
        TuongThich: {}
    };
    Object.defineProperty(db, '__recordsDir', { value: tmpDir, enumerable: false });
    return { db, tmpDir };
};

test('authService.getUserProfile resolves mismatched key/ND_id and omits password', () => {
    const now = Date.now();
    const { db, tmpDir } = createTempDb(now);
    try {
        const byField = authService.getUserProfile(db, 'B2405017');
        assert.equal(byField.ND_id, 'B2405017');
        assert.equal(byField.ND_email, 'nhattruongb2483@gmail.com');
        assert.equal(Object.prototype.hasOwnProperty.call(byField, 'ND_MatKhau'), false);

        const byKey = authService.getUserProfile(db, 'B24050167');
        assert.equal(byKey.ND_id, 'B2405017');

        assert.throws(() => authService.getUserProfile(db, ''), { statusCode: 400 });
        assert.throws(() => authService.getUserProfile(db, 'UNKNOWN'), { statusCode: 404 });
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('uploadsMiddleware fileFilter allows valid images and rejects non-image uploads with 400', () => {
    upload.fileFilter({}, { mimetype: 'image/png', originalname: 'photo.PNG' }, (err, accepted) => {
        assert.equal(err, null);
        assert.equal(accepted, true);
    });

    upload.fileFilter({}, { mimetype: 'application/pdf', originalname: 'doc.pdf' }, (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err.statusCode, 400);
    });

    upload.fileFilter({}, { mimetype: 'image/png', originalname: 'fake.exe' }, (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err.statusCode, 400);
    });
});

test('lostItemService validates timeMat/color/desc and scores matches excluding self and inactive found posts', () => {
    const now = Date.now();
    const { db, tmpDir } = createTempDb(now);
    try {
        assert.throws(() => lostItemService.createLostItemWithMultipleImages(db, {
            ndId: 'B2405017',
            ldId: 'VI',
            moTa: 'Tên đồ vật: Ví da',
            mauChuDao: '#7A3E1D'
        }, []), { statusCode: 400 });

        assert.throws(() => lostItemService.createLostItemWithMultipleImages(db, {
            ndId: 'B2405017',
            ldId: 'VI',
            timeMat: now - 7200000,
            moTa: 'Tên đồ vật: Ví da',
            mauChuDao: 'not-a-hex'
        }, []), { statusCode: 400 });

        const created = lostItemService.createLostItemWithMultipleImages(db, {
            ndId: 'B2405017',
            ldId: 'VI',
            timeMat: now - 7200000,
            moTa: 'Tên đồ vật: Ví da màu nâu - Địa điểm nghi mất: Dãy nhà học A3 (A3) - Tầng trệt - Phòng A3-001 - Mô tả: Ví da nâu có nút bấm',
            locationText: 'Dãy nhà học A3 (A3) - Tầng trệt - Phòng A3-001',
            mauChuDao: '#7A3E1D'
        }, [
            { filename: 'a.jpg', originalname: 'a.jpg' },
            { filename: 'b.jpg', originalname: 'b.jpg' }
        ]);

        assert.equal(created.uploadedImagesCount, 2);
        assert.equal(created.lossItem.ND_id, 'B2405017');
        const matches = Object.values(db.TuongThich);
        assert.equal(matches.length, 1);
        assert.equal(matches[0].BN_id, 'BN_OTHER');

        // Backfill skips BN_SELF/BN_CLOSED and avoids duplicating existing (BM, BN_OTHER) pair
        const backfilled = foundItemService.backfillMissingMatches(db);
        assert.equal(backfilled, 0);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('uploadsMiddleware fileFilter allows valid images and rejects non-image uploads with 400', () => {
    upload.fileFilter({}, { mimetype: 'image/png', originalname: 'photo.PNG' }, (err, accepted) => {
        assert.equal(err, null);
        assert.equal(accepted, true);
    });

    upload.fileFilter({}, { mimetype: 'application/pdf', originalname: 'doc.pdf' }, (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err.statusCode, 400);
    });

    upload.fileFilter({}, { mimetype: 'image/png', originalname: 'fake.exe' }, (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err.statusCode, 400);
    });
});
