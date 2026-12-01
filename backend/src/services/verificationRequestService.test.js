const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const service = require('./verificationRequestService');

const createIsolatedDb = (now) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct113-verif-test-'));
    const db = {
        BaoNhat: {
            BN_TEST_1: {
                BN_id: 'BN_TEST_1',
                BN_TieuDe: 'Nhặt được ví da',
                BN_MoTa: 'Ví da nâu ở bàn C1',
                BN_ThoiGianNhat: now - 3600000,
                BN_ThoiGianDang: now - 1800000,
                BN_CauHoiXacMinh: 'Trong ví có thẻ tên gì?',
                BN_TenNguoiLienHe: 'Đặng Hữu Khang',
                BN_EmailLienHe: 'huukhangb2483@gmail.com',
                BN_SDTLienHe: '0394863566',
                ND_id: 'B2404990',
                TT_id: 'TT_01',
                BN_NoiLuuGiu: 'Tự giữ'
            },
            BN_TEST_EXPIRED: {
                BN_id: 'BN_TEST_EXPIRED',
                BN_TieuDe: 'Bình nước Lock&Lock',
                BN_MoTa: 'Quên ở phòng học',
                BN_ThoiGianNhat: now - 40 * 24 * 3600 * 1000,
                BN_ThoiGianDang: now - 35 * 24 * 3600 * 1000,
                BN_ThoiGianXacMinh: now - 31 * 24 * 3600 * 1000,
                ND_id: 'B2404990',
                TT_id: 'TT_03',
                BN_NoiLuuGiu: 'Phòng PCTSV'
            }
        },
        BaoMat: {
            BM_TEST_1: {
                BM_id: 'BM_TEST_1',
                BM_ThoiGianMat: now - 7200000,
                BM_ThoiGianDang: now - 5400000,
                BM_MoTa: 'Tên đồ vật: Ví da - Mô tả: Ví màu nâu',
                BM_DiaDiem: 'Tòa C1',
                BM_TimThay: false,
                ND_id: 'B2405015',
                LD_id: 'VI',
                HA_id: ''
            }
        },
        TuongThich: {
            TC_TEST_1: {
                TC_id: 'TC_TEST_1',
                BM_id: 'BM_TEST_1',
                BN_id: 'BN_TEST_1',
                DoTuongThich: 0.96,
                ThoiGianTao: now - 1000
            }
        },
        YeucauNhanDo: {},
        NguoiDung: {
            B2405015: {
                ND_id: 'B2405015',
                ND_HoTen: 'Trần Chí Trọng',
                ND_email: 'trongb2483@gmail.com',
                ND_SDT: '0394863566',
                ND_DiemCong: 0
            },
            B2404990: {
                ND_id: 'B2404990',
                ND_HoTen: 'Đặng Hữu Khang',
                ND_email: 'huukhangb2483@gmail.com',
                ND_SDT: '0394863566',
                ND_DiemCong: 0
            },
            B24050167: {
                ND_id: 'B2405017',
                ND_HoTen: 'Lương Trung Nhật Trường',
                ND_email: 'nhattruongb2483@gmail.com',
                ND_SDT: '0394863566',
                ND_DiemCong: 0
            }
        },
        TrangThaiBaoNhat: {
            TT_01: { TT_id: 'TT_01', TT_Ten: 'Sinh viên đang giữ' },
            TT_02: { TT_id: 'TT_02', TT_Ten: 'PCTSV đang giữ' },
            TT_03: { TT_id: 'TT_03', TT_Ten: 'Đang xác minh' },
            TT_04: { TT_id: 'TT_04', TT_Ten: 'Đã trao trả' },
            TT_05: { TT_id: 'TT_05', TT_Ten: 'Đã được ẩn' }
        },
        HinhAnh: {}
    };
    Object.defineProperty(db, '__recordsDir', { value: tmpDir, enumerable: false });
    return { db, tmpDir };
};

test('verificationRequestService - dual confirmation, self-claim protection, email contact, cancel, and thank-you', async (t) => {
    const now = Date.now();
    const { db, tmpDir } = createIsolatedDb(now);
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

    await t.test('1. Chặn thiếu ndId, chặn tự gửi cho chính mình, chấp nhận SĐT hoặc Email', () => {
        assert.throws(() => service.createVerificationRequest(db, {
            bnId: 'BN_TEST_1',
            answer: 'Test',
            phoneNumber: '0912345678'
        }, null), { statusCode: 400 });

        assert.throws(() => service.createVerificationRequest(db, {
            bnId: 'BN_TEST_1',
            answer: 'Test',
            phoneNumber: '0912345678',
            ndId: 'B2404990'
        }, null), { statusCode: 403 });

        assert.throws(() => service.createVerificationRequest(db, {
            bnId: 'BN_TEST_1',
            answer: 'Test',
            phoneNumber: 'abc-invalid',
            ndId: 'B2405015'
        }, null), { statusCode: 400 });

        const req1 = service.createVerificationRequest(db, {
            bnId: 'BN_TEST_1',
            answer: 'Thẻ sinh viên mang tên Trần Chí Trọng',
            message: 'Gặp ở sảnh C1 lúc 16h',
            phoneNumber: '0912345678',
            ndId: 'B2405015'
        }, null);
        assert.equal(req1.request.ND_id, 'B2405015');
        assert.equal(req1.request.TrangThai, 'ChoXacNhan');

        // Chặn gửi trùng yêu cầu khi đang ChoXacNhan
        assert.throws(() => service.createVerificationRequest(db, {
            bnId: 'BN_TEST_1',
            answer: 'Gửi lần 2',
            phoneNumber: '0912345678',
            ndId: 'B2405015'
        }, null), { statusCode: 409 });

        // Người thứ hai gửi bằng email và ND_id (key mismatch B24050167 -> B2405017)
        const req2 = service.createVerificationRequest(db, {
            bnId: 'BN_TEST_1',
            answer: 'Có thẻ sinh viên khác',
            phoneNumber: 'nhattruongb2483@gmail.com',
            ndId: 'B2405017'
        }, null);
        assert.equal(req2.request.SoDienThoai, 'nhattruongb2483@gmail.com');
        assert.equal(req2.request.LienHe, 'nhattruongb2483@gmail.com');
    });

    await t.test('2. Chấp nhận 1 yêu cầu -> giữ nguyên yêu cầu còn lại ở ChoXacNhan, tạo TT_03 + cờ 2 chiều', () => {
        const list = service.getRequestsByFoundItem(db, 'BN_TEST_1');
        assert.equal(list.requests.length, 2);
        const reqFirst = list.requests.find(r => r.studentId === 'B2405015');
        const reqSecond = list.requests.find(r => r.studentId === 'B2405017');

        const acceptRes = service.acceptVerificationRequest(db, reqFirst.id, 'BN_TEST_1', 'B2404990');
        assert.equal(acceptRes.foundItem.TT_id, 'TT_03');
        assert.equal(acceptRes.foundItem.BN_OwnerConfirmed, false);
        assert.equal(acceptRes.foundItem.BN_RequesterConfirmed, false);
        assert.equal(db.YeucauNhanDo[reqSecond.id].TrangThai, 'ChoXacNhan');

        // Không nhận thêm yêu cầu khi bài đang ở TT_03
        assert.throws(() => service.createVerificationRequest(db, {
            bnId: 'BN_TEST_1',
            answer: 'Muộn',
            phoneNumber: '0987654321',
            ndId: 'B2405017'
        }, null), { statusCode: 400 });
    });

    await t.test('3. Cả chủ bài đăng và người nhận đều thấy item trong overview đang xử lý', () => {
        const ownerOverview = service.getOwnerRequestsOverview(db, 'B2404990', now);
        assert.ok(ownerOverview.inProgressItems.some(i => i.id === 'BN_TEST_1'));
        assert.ok(ownerOverview.expiredItems.some(i => i.id === 'BN_TEST_EXPIRED'));

        const requesterOverview = service.getOwnerRequestsOverview(db, 'B2405015', now);
        const inProg = requesterOverview.requesterInProgressItems.find(i => i.id === 'BN_TEST_1');
        assert.ok(inProg);
        assert.equal(inProg.viewerRole, 'requester');
        assert.equal(inProg.myConfirmed, false);
        assert.equal(inProg.partnerConfirmed, false);
    });

    await t.test('4. Hủy trao trả bởi người nhận -> khôi phục TT_01, yêu cầu kia vẫn ChoXacNhan, rồi chấp nhận lại', () => {
        const cancelRes = service.cancelHandover(db, 'BN_TEST_1', 'B2405015', 'Nhầm đồ');
        assert.equal(cancelRes.foundItem.TT_id, 'TT_01');
        assert.equal(cancelRes.foundItem.BN_OwnerConfirmed, undefined);

        const reqsAfterCancel = service.getRequestsByFoundItem(db, 'BN_TEST_1').requests;
        const reqSecond = reqsAfterCancel.find(r => r.studentId === 'B2405017');
        assert.equal(reqSecond.status, 'ChoXacNhan');

        // Tạo lại yêu cầu từ B2405015 và chấp nhận để test dual handover với BM_TEST_1
        const newReq = service.createVerificationRequest(db, {
            bnId: 'BN_TEST_1',
            answer: 'Đúng ví của tôi',
            phoneNumber: '0912345678',
            ndId: 'B2405015',
            bmId: 'BM_TEST_1'
        }, null);
        service.acceptVerificationRequest(db, newReq.request.YC_id, 'BN_TEST_1', 'B2404990');
    });

    await t.test('5. Xác nhận trao trả 2 chiều: chỉ chuyển TT_04 khi CẢ HAI xác nhận, đồng bộ BM_TimThay & +1 điểm', () => {
        // Người lạ không được xác nhận
        assert.throws(() => service.confirmHandover(db, 'BN_TEST_1', 'B2405017'), { statusCode: 403 });

        // Chủ bài đăng xác nhận trước -> vẫn ở TT_03
        const step1 = service.confirmHandover(db, 'BN_TEST_1', 'B2404990');
        assert.equal(step1.completed, false);
        assert.equal(step1.waitingPartner, true);
        assert.equal(step1.ownerConfirmed, true);
        assert.equal(step1.requesterConfirmed, false);
        assert.equal(db.BaoNhat.BN_TEST_1.TT_id, 'TT_03');

        // Không cho phép chủ bài đăng bấm xác nhận lần 2
        assert.throws(() => service.confirmHandover(db, 'BN_TEST_1', 'B2404990'), { statusCode: 400 });

        // Người nhận xác nhận sau -> chuyển TT_04, cập nhật BM_TimThay = true, +1 điểm cho B2404990
        const step2 = service.confirmHandover(db, 'BN_TEST_1', 'B2405015');
        assert.equal(step2.completed, true);
        assert.equal(step2.waitingPartner, false);
        assert.equal(db.BaoNhat.BN_TEST_1.TT_id, 'TT_04');
        assert.equal(db.BaoMat.BM_TEST_1.BM_TimThay, true);
        assert.equal(db.NguoiDung.B2404990.ND_DiemCong, 1);

        // Kiểm tra overview người nhận có trong requesterCompletedItems & recoveredLostItems (không trùng lặp)
        const requesterOverview = service.getOwnerRequestsOverview(db, 'B2405015', now);
        assert.equal(requesterOverview.requesterInProgressItems.length, 0);
        assert.equal(requesterOverview.requesterCompletedItems.length, 1);
        assert.equal(requesterOverview.recoveredLostItems.length, 1);
        assert.equal(requesterOverview.recoveredLostItems[0].id, 'BN_TEST_1');

        // Khi đã TT_04 thì getLostItemMatches không còn trả về
        assert.deepEqual(service.getLostItemMatches(db, 'B2405015'), []);
    });

    await t.test('6. Gửi lời cảm ơn chỉ cho người nhận sau khi TT_04 và hiển thị ở overview hai phía', () => {
        assert.throws(() => service.sendThankYou(db, 'BN_TEST_1', 'B2404990', 'Cảm ơn'), { statusCode: 403 });

        const thankRes = service.sendThankYou(db, 'BN_TEST_1', 'B2405015', 'Cảm ơn bạn rất nhiều!');
        assert.equal(thankRes.thankYouMessage, 'Cảm ơn bạn rất nhiều!');

        const ownerOverview = service.getOwnerRequestsOverview(db, 'B2404990', now);
        const completed = ownerOverview.completedItems.find(i => i.id === 'BN_TEST_1');
        assert.equal(completed.thankYouMessage, 'Cảm ơn bạn rất nhiều!');
    });
});

test('getLostItemMatches filters out TT_04/TT_05 and includes statusId', () => {
    const db = {
        BaoMat: {
            BM_OWNED: {
                BM_id: 'BM_OWNED',
                BM_MoTa: 'Tên đồ vật: Ví da xanh - Mất gần thư viện',
                BM_TimThay: false,
                ND_id: 'OWNER_1',
                HA_id: 'HA_LOST'
            }
        },
        TuongThich: {
            TC_1: { TC_id: 'TC_1', BM_id: 'BM_OWNED', BN_id: 'BN_FOUND', DoTuongThich: 0.9 },
            TC_DONE: { TC_id: 'TC_DONE', BM_id: 'BM_OWNED', BN_id: 'BN_DONE', DoTuongThich: 0.99 },
            TC_LOW: { TC_id: 'TC_LOW', BM_id: 'BM_OWNED', BN_id: 'BN_LOW', DoTuongThich: 0.899 }
        },
        BaoNhat: {
            BN_FOUND: {
                BN_id: 'BN_FOUND',
                BN_TieuDe: 'Ví da xanh tìm được',
                LD_id: 'VI',
                TT_id: 'TT_01',
                HA_id: 'HA_FOUND',
                DD_id: 'DD_FOUND'
            },
            BN_DONE: {
                BN_id: 'BN_DONE',
                BN_TieuDe: 'Ví đã trả rồi',
                LD_id: 'VI',
                TT_id: 'TT_04',
                HA_id: 'HA_FOUND',
                DD_id: 'DD_FOUND'
            },
            BN_LOW: {
                BN_id: 'BN_LOW',
                BN_TieuDe: 'Ví không đủ điểm',
                LD_id: 'VI',
                TT_id: 'TT_01',
                HA_id: 'HA_LOW'
            }
        },
        HinhAnh: {
            HA_LOST: { HA_id: 'HA_LOST', HA_URL: '/uploads/lost.jpg' },
            HA_FOUND: { HA_id: 'HA_FOUND', HA_URL: '/uploads/found.jpg', BN_id: 'BN_FOUND' },
            HA_LOW: { HA_id: 'HA_LOW', HA_URL: '/uploads/low.jpg', BN_id: 'BN_LOW' }
        },
        DiaDiem: {
            DD_FOUND: { DD_id: 'DD_FOUND', Toa_ID: 'C1', Tang_id: 'TANG_C1_2', Phong_id: 'PHONG_201' }
        },
        Toa: { C1: { Toa_ID: 'C1', Toa_Ten: 'Tòa C1' } },
        Tang: { TANG_C1_2: { Tang_id: 'TANG_C1_2', Tang: 2 } },
        Phong: { PHONG_201: { Phong_id: 'PHONG_201', Phong: 'P.201' } },
        LoaiDo: { VI: { LD_id: 'VI', LD_Ten: 'Ví tiền' } },
        TrangThaiBaoNhat: { TT_01: { TT_id: 'TT_01', TT_Ten: 'Sinh viên đang giữ' } }
    };

    assert.deepEqual(service.getLostItemMatches(db), []);
    assert.deepEqual(service.getLostItemMatches(db, 'OTHER_USER'), []);

    const [match] = service.getLostItemMatches(db, 'OWNER_1');
    assert.equal(match.title, 'Ví da xanh');
    assert.equal(match.imageUrl, '/uploads/lost.jpg');
    assert.equal(match.matchedItems.length, 1);
    assert.equal(match.matchedItems[0].foundItem.statusId, 'TT_01');
    assert.equal(match.matchedItems[0].foundItem.imageUrl, '/uploads/found.jpg');
    assert.equal(match.matchedItems[0].foundItem.category, 'Ví tiền');
});
