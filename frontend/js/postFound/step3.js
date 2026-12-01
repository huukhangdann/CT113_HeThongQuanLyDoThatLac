document.addEventListener('DOMContentLoaded', () => {
    const locFaculty = document.getElementById('loc-faculty');
    const locFloor = document.getElementById('loc-floor');
    const locRoom = document.getElementById('loc-room');
    const itemLocationHidden = document.getElementById('item-location');
    const itemDateEl = document.getElementById('item-date');
    const itemTimeEl = document.getElementById('item-time');
    const itemCustodyEl = document.getElementById('item-custody');

    // Single source of truth for Step 3 validation & state sync (invoked by post-found.html navigation and step4 submit)
    window.validateAndSaveFoundStep3 = ({ focusFirst = true } = {}) => {
        const step3Fields = [locFaculty, locFloor, locRoom, itemDateEl, itemTimeEl, itemCustodyEl];
        step3Fields.forEach(el => {
            if (el) window.clearFieldError?.(el);
        });

        const buildingId = locFaculty ? locFaculty.value : "";
        const floorId = locFloor ? locFloor.value : "";
        const roomId = locRoom ? locRoom.value : "";
        const buildingName = locFaculty?.selectedOptions[0]?.textContent.trim() || "";
        const floorName = locFloor?.selectedOptions[0]?.textContent.trim() || "";
        const roomName = locRoom?.selectedOptions[0]?.textContent.trim() || "";
        const itemDate = itemDateEl ? itemDateEl.value : "";
        const itemTime = itemTimeEl ? itemTimeEl.value : "";
        const itemCustody = itemCustodyEl ? itemCustodyEl.value : "";

        let firstInvalid = null;
        const markError = (el, msg) => {
            if (!el) return;
            window.setFieldError?.(el, msg);
            if (!firstInvalid) firstInvalid = el;
        };

        if (!buildingId) {
            markError(locFaculty, "Vui lòng chọn Khoa / Khu vực nhặt được.");
        } else if (!floorId) {
            markError(locFloor, "Vui lòng chọn Tầng.");
        } else if (!roomId) {
            markError(locRoom, "Vui lòng chọn Phòng học / Vị trí.");
        }

        if (!itemDate) {
            markError(itemDateEl, "Vui lòng chọn ngày nhặt được.");
        }
        if (!itemTime) {
            markError(itemTimeEl, "Vui lòng chọn khoảng giờ nhặt được.");
        }
        if (itemDate && itemTime && !Number.isFinite(new Date(`${itemDate}T${itemTime}`).getTime())) {
            markError(itemDateEl, "Ngày hoặc giờ nhặt không hợp lệ.");
        }
        if (!itemCustody) {
            markError(itemCustodyEl, "Vui lòng chọn nơi lưu giữ đồ vật hiện tại.");
        }

        if (firstInvalid) {
            if (focusFirst && typeof firstInvalid.focus === "function") {
                firstInvalid.focus();
            }
            return false;
        }

        const timeNhatTimestamp = new Date(`${itemDate}T${itemTime}`).getTime();
        if (typeof window.foundFormState !== 'undefined') {
            window.foundFormState.step3Data = {
                faculty: buildingName,
                floor: floorName,
                room: roomName,
                buildingId,
                floorId,
                roomId,
                fullLocation: itemLocationHidden ? itemLocationHidden.value : "",
                itemDate,
                itemTime,
                timeNhatTimestamp,
                custody: itemCustody
            };
        }

        return true;
    };
});