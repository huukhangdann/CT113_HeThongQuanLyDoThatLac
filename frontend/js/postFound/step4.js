document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("found-post-form");
    const submitButton = document.getElementById("btn-submit-post");
    const successModal = document.getElementById("success-modal");
    const titleInput = document.getElementById("item-title");
    const categorySelect = document.getElementById("item-category");
    const descriptionInput = document.getElementById("item-description");
    const primaryColorInput = document.getElementById("primary-color");
    const dateInput = document.getElementById("item-date");
    const timeInput = document.getElementById("item-time");
    const custodySelect = document.getElementById("item-custody");
    const buildingSelect = document.getElementById("loc-faculty");
    const floorSelect = document.getElementById("loc-floor");
    const roomSelect = document.getElementById("loc-room");
    const phoneInput = document.getElementById("contact-phone");
    const nameInput = document.getElementById("contact-name");
    const emailInput = document.getElementById("contact-email");

    const readCurrentUser = () => {
        if (typeof window.getCurrentUser === "function") {
            return window.getCurrentUser();
        }
        const currentUserJson = localStorage.getItem("currentUser");
        if (!currentUserJson) return null;

        const currentUser = JSON.parse(currentUserJson);
        return currentUser && typeof currentUser === "object" ? currentUser : null;
    };

    try {
        const currentUser = readCurrentUser();
        if (currentUser) {
            if (nameInput && !nameInput.value) nameInput.value = currentUser.ND_HoTen || "";
            if (emailInput && !emailInput.value) emailInput.value = currentUser.ND_email || "";
            if (phoneInput && !phoneInput.value) phoneInput.value = currentUser.ND_SDT || "";
        }
    } catch (error) {
        console.error("[Found Step 4] Không thể đọc currentUser:", error);
    }

    if (!form) return;

    const presetQuestionSelect = document.getElementById("preset-question-select");
    const customQuestionInput = document.getElementById("custom-question-input");
    document.querySelectorAll('input[name="question_type"]').forEach(radio => {
        radio.addEventListener("change", () => {
            window.clearFieldError?.(presetQuestionSelect);
            window.clearFieldError?.(customQuestionInput);
        });
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submitButton?.disabled) return;
        window.clearFormErrors?.(form);

        let currentUser;
        try {
            currentUser = readCurrentUser();
        } catch (error) {
            console.error("[Found Step 4] currentUser trong localStorage không hợp lệ:", error);
            await window.showAlertModal?.({
                title: "Phiên đăng nhập không hợp lệ",
                message: "Thông tin đăng nhập bị lỗi. Vui lòng đăng nhập lại.",
                type: "error"
            });
            return;
        }

        if (!currentUser || !currentUser.ND_id) {
            await window.showAlertModal?.({
                title: "Yêu cầu đăng nhập",
                message: "Vui lòng đăng nhập trước khi đăng tin nhặt đồ.",
                type: "warning"
            });
            window.location.href = "/pages/login.html";
            return;
        }

        const images = window.foundFormState?.images || [];
        if (images.length < 1 || images.length > 4) {
            window.goToFoundStep?.(1);
            const errMsg = images.length < 1
                ? "Vui lòng tải lên tối thiểu 1 hình ảnh của đồ vật nhặt được."
                : "Chỉ được tải lên tối đa 4 hình ảnh hợp lệ.";
            window.setFieldError?.("drop-zone", errMsg);
            await window.showAlertModal?.({
                title: "Thiếu hình ảnh hợp lệ",
                message: errMsg,
                type: "warning"
            });
            return;
        }

        if (typeof window.validateFoundStep2 === "function") {
            if (!window.validateFoundStep2({ focusFirst: false })) {
                window.goToFoundStep?.(2);
                window.validateFoundStep2({ focusFirst: true });
                return;
            }
        } else if (!categorySelect?.value || !primaryColorInput?.value || !titleInput?.value.trim()) {
            window.goToFoundStep?.(2);
            if (!categorySelect?.value) window.setFieldError?.(categorySelect, "Vui lòng chọn loại đồ vật.");
            if (!primaryColorInput?.value) window.setFieldError?.("color-picker-trigger", "Vui lòng chọn màu sắc chủ đạo.");
            if (!titleInput?.value.trim()) window.setFieldError?.(titleInput, "Vui lòng nhập tiêu đề bài đăng.");
            return;
        }

        if (typeof window.validateAndSaveFoundStep3 === "function") {
            if (!window.validateAndSaveFoundStep3({ focusFirst: false })) {
                window.goToFoundStep?.(3);
                window.validateAndSaveFoundStep3({ focusFirst: true });
                return;
            }
        }

        const timeNhat = new Date(`${dateInput.value}T${timeInput.value}`).getTime();
        if (!buildingSelect?.value || !floorSelect?.value || !roomSelect?.value || !Number.isFinite(timeNhat) || !custodySelect?.value) {
            window.goToFoundStep?.(3);
            if (!buildingSelect?.value) window.setFieldError?.(buildingSelect, "Vui lòng chọn Khoa / Khu vực.");
            if (buildingSelect?.value && !floorSelect?.value) window.setFieldError?.(floorSelect, "Vui lòng chọn Tầng.");
            if (floorSelect?.value && !roomSelect?.value) window.setFieldError?.(roomSelect, "Vui lòng chọn Phòng học / Vị trí.");
            if (!dateInput?.value || !Number.isFinite(timeNhat)) window.setFieldError?.(dateInput, "Ngày hoặc giờ nhặt không hợp lệ.");
            if (!timeInput?.value) window.setFieldError?.(timeInput, "Vui lòng chọn khoảng giờ nhặt.");
            if (!custodySelect?.value) window.setFieldError?.(custodySelect, "Vui lòng chọn nơi lưu giữ hiện tại.");
            return;
        }

        const selectedQuestionType = document.querySelector('input[name="question_type"]:checked')?.value;
        const questionField = selectedQuestionType === "custom" ? customQuestionInput : presetQuestionSelect;
        const question = questionField?.value.trim() || "";
        const rawPhone = phoneInput?.value.trim() || "";
        const cleanPhone = rawPhone.replace(/\s+/g, "");
        const emailVal = emailInput?.value.trim() || "";

        let firstInvalidStep4 = null;
        const markStep4Error = (el, msg) => {
            if (!el) return;
            window.setFieldError?.(el, msg);
            if (!firstInvalidStep4) firstInvalidStep4 = el;
        };

        if (!question) {
            markStep4Error(
                questionField,
                selectedQuestionType === "custom"
                    ? "Vui lòng nhập câu hỏi xác minh quyền sở hữu."
                    : "Vui lòng chọn câu hỏi xác minh phù hợp."
            );
        }

        if (!rawPhone) {
            markStep4Error(phoneInput, "Vui lòng nhập số điện thoại liên hệ.");
        } else if (!/^[0-9]{10,11}$/.test(cleanPhone)) {
            markStep4Error(phoneInput, "Số điện thoại không hợp lệ. Vui lòng nhập 10-11 chữ số.");
        }

        if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
            markStep4Error(emailInput, "Địa chỉ email không đúng định dạng (VD: sinhvien@student.ctu.edu.vn).");
        }

        if (firstInvalidStep4) {
            firstInvalidStep4.focus?.();
            return;
        }

        const secondaryColors = Array.from(
            document.querySelectorAll("#sec-colors-container .sec-hex-val")
        )
            .map(element => element.textContent.trim())
            .filter(color => /^#[0-9a-f]{6}$/i.test(color));
        const locationText = document.getElementById("item-location")?.value || "";
        const contactName = nameInput?.value.trim() || currentUser.ND_HoTen || "";
        const contactEmail = emailInput?.value.trim() || currentUser.ND_email || "";

        const payload = {
            tieuDe: titleInput.value.trim(),
            timeNhat,
            moTa: descriptionInput.value.trim(),
            cauHoiXacMinh: question,
            mauChuDao: primaryColorInput.value,
            mauPhu1: secondaryColors[0] || "",
            mauPhu2: secondaryColors[1] || "",
            mauPhu3: secondaryColors[2] || "",
            ndId: currentUser.ND_id,
            ldId: categorySelect.value,
            toaId: buildingSelect.value,
            tangId: floorSelect.value,
            phongId: roomSelect.value,
            roomName: roomSelect.selectedOptions[0].textContent.trim(),
            locationText,
            noiLuuGiu: custodySelect.value,
            contactName,
            contactEmail,
            contactPhone: cleanPhone
        };

        window.foundFormState = window.foundFormState || {};
        window.foundFormState.step4Data = {
            question,
            contactName,
            contactEmail,
            contactPhone: cleanPhone
        };

        const requestBody = new FormData();
        requestBody.append("data", JSON.stringify(payload));
        images.forEach(image => requestBody.append("images", image, image.name));

        const originalButtonContent = submitButton?.innerHTML || "";
        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Đang gửi tin...";
        }

        try {
            const response = await fetch("http://localhost:3000/api/found/create", {
                method: "POST",
                body: requestBody
            });
            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || "Không thể đăng tin nhặt đồ.");
            }

            const modalTitle = successModal?.querySelector("#modal-title");
            const modalMessage = successModal?.querySelector("p");
            if (modalTitle) modalTitle.textContent = "Đăng tin thành công!";
            if (modalMessage) {
                modalMessage.textContent = `Tin ${result.data.BN_id} đã được lưu cùng ${result.uploadedImagesCount || images.length} hình ảnh.`;
            }
            if (successModal) {
                successModal.classList.remove("hidden");
            } else {
                await window.showAlertModal?.({
                    title: "Đăng tin thành công!",
                    message: "Đăng tin nhặt đồ thành công.",
                    type: "success"
                });
            }
        } catch (error) {
            console.error("[Found Step 4] Gửi bài báo nhặt thất bại:", error);
            await window.showAlertModal?.({
                title: "Đăng tin thất bại",
                message: `Đăng tin thất bại: ${error.message || "Lỗi không xác định"}`,
                type: "error"
            });
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.innerHTML = originalButtonContent;
            }
        }
    });
});
