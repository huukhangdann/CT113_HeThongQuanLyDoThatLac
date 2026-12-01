document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("lost-post-form");
    const submitButton = document.getElementById("btn-submit-post");
    const successModal = document.getElementById("success-modal");
    const fileUploadInput = document.getElementById("file-upload-input");
    const dropZone = document.getElementById("drop-zone");
    const imageSlots = document.querySelectorAll(".image-slot");
    const selectedImageFiles = [];

    window.lostFormState = { images: selectedImageFiles };

    const renderImageSlots = () => {
        imageSlots.forEach((slot, index) => {
            const file = selectedImageFiles[index];
            if (!file) {
                slot.innerHTML = `
                    <span class="material-symbols-outlined text-2xl">add_photo_alternate</span>
                    <span class="text-xs font-medium">Thêm ảnh ${index + 1}</span>
                `;
                return;
            }

            slot.innerHTML = `
                <img class="w-full h-full object-cover rounded-xl" alt="Ảnh ${index + 1}" />
                <button type="button" class="remove-photo-btn absolute top-1 right-1 w-6 h-6 bg-black/70 hover:bg-red-600 text-white rounded-full flex items-center justify-center transition-colors cursor-pointer" title="Xóa ảnh">
                    <span class="material-symbols-outlined text-[13px]">close</span>
                </button>
            `;

            const reader = new FileReader();
            reader.onload = () => {
                if (selectedImageFiles[index] === file) {
                    slot.querySelector("img").src = reader.result;
                }
            };
            reader.readAsDataURL(file);

            slot.querySelector(".remove-photo-btn").addEventListener("click", event => {
                event.stopPropagation();
                selectedImageFiles.splice(index, 1);
                if (selectedImageFiles.length <= 4) {
                    window.clearFieldError?.("drop-zone");
                }
                renderImageSlots();
            });
        });
    };

    const handleFiles = files => {
        const selectedFiles = Array.from(files);
        const validFiles = selectedFiles.filter(file =>
            file.type.startsWith("image/") && file.size <= 5 * 1024 * 1024
        );

        let errorTitle = "";
        let errorMessage = "";
        if (validFiles.length !== selectedFiles.length) {
            errorTitle = "Ảnh không hợp lệ";
            errorMessage = "Chỉ nhận ảnh hợp lệ (PNG, JPG, WEBP) có dung lượng tối đa 5MB.";
        }

        const remainingSlots = 4 - selectedImageFiles.length;
        if (validFiles.length > remainingSlots) {
            errorTitle = errorTitle || "Vượt quá số lượng ảnh";
            errorMessage = errorMessage
                ? `${errorMessage} Chỉ được tải lên tối đa 4 hình ảnh.`
                : "Chỉ được tải lên tối đa 4 hình ảnh.";
        }

        if (errorMessage) {
            window.setFieldError?.("drop-zone", errorMessage);
            window.showAlertModal?.({
                title: errorTitle,
                message: errorMessage,
                type: "warning"
            });
        } else if (validFiles.length > 0) {
            window.clearFieldError?.("drop-zone");
        }

        selectedImageFiles.push(...validFiles.slice(0, remainingSlots));
        renderImageSlots();
        fileUploadInput.value = "";
    };

    if (dropZone && fileUploadInput) {
        dropZone.addEventListener("click", () => fileUploadInput.click());

        ["dragenter", "dragover"].forEach(eventName => {
            dropZone.addEventListener(eventName, event => {
                event.preventDefault();
                dropZone.classList.add("border-[#b45309]", "bg-amber-50/50");
            });
        });

        ["dragleave", "drop"].forEach(eventName => {
            dropZone.addEventListener(eventName, event => {
                event.preventDefault();
                dropZone.classList.remove("border-[#b45309]", "bg-amber-50/50");
            });
        });

        dropZone.addEventListener("drop", event => {
            if (event.dataTransfer) handleFiles(event.dataTransfer.files);
        });

        fileUploadInput.addEventListener("change", event => {
            if (event.target.files) handleFiles(event.target.files);
        });

        imageSlots.forEach(slot => {
            slot.addEventListener("click", () => {
                const index = Number.parseInt(slot.dataset.index, 10);
                if (!selectedImageFiles[index]) fileUploadInput.click();
            });
        });
    }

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
        const nameInput = document.getElementById("contact-name");
        const emailInput = document.getElementById("contact-email");
        const phoneInput = document.getElementById("contact-phone");

        if (currentUser) {
            if (nameInput && !nameInput.value) nameInput.value = currentUser.ND_HoTen || "";
            if (emailInput && !emailInput.value) emailInput.value = currentUser.ND_email || "";
            if (phoneInput && !phoneInput.value) phoneInput.value = currentUser.ND_SDT || "";
        }
    } catch (error) {
        console.error("[Lost post] Không thể đọc thông tin người dùng:", error);
    }

    if (!form) return;

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submitButton?.disabled) return;
        window.clearFormErrors?.(form);

        if (!await window.itemCategoriesReady) {
            await window.showAlertModal?.({
                title: "Lỗi tải danh mục",
                message: "Không thể tải danh mục loại đồ. Vui lòng tải lại trang.",
                type: "error"
            });
            return;
        }

        let currentUser;
        try {
            currentUser = readCurrentUser();
        } catch (error) {
            console.error("[Lost post] currentUser trong localStorage không hợp lệ:", error);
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
                message: "Vui lòng đăng nhập trước khi đăng tin báo mất.",
                type: "warning"
            });
            window.location.href = "/pages/login.html";
            return;
        }

        if (selectedImageFiles.length > 4) {
            window.goToLostStep?.(1);
            const msg = "Chỉ được tải lên tối đa 4 hình ảnh.";
            window.setFieldError?.("drop-zone", msg);
            await window.showAlertModal?.({
                title: "Vượt quá số lượng ảnh",
                message: msg,
                type: "warning"
            });
            return;
        }

        const category = document.getElementById("item-category");
        const title = document.getElementById("item-title");
        const description = document.getElementById("item-description");
        const primaryColor = document.getElementById("primary-color");
        const dateInput = document.getElementById("item-date");
        const timeInput = document.getElementById("item-time");
        const phoneInput = document.getElementById("contact-phone");
        const nameInput = document.getElementById("contact-name");
        const emailInput = document.getElementById("contact-email");
        const locationInput = document.getElementById("item-location");

        if (typeof window.validateLostStep2 === "function") {
            if (!window.validateLostStep2({ focusFirst: false })) {
                window.goToLostStep?.(2);
                window.validateLostStep2({ focusFirst: true });
                return;
            }
        } else if (!category?.value || !primaryColor?.value || !title?.value.trim()) {
            window.goToLostStep?.(2);
            if (!category?.value) window.setFieldError?.(category, "Vui lòng chọn loại đồ vật.");
            if (!primaryColor?.value) window.setFieldError?.("color-picker-trigger", "Vui lòng chọn màu sắc chủ đạo.");
            if (!title?.value.trim()) window.setFieldError?.(title, "Vui lòng nhập tên món đồ bị mất.");
            return;
        }

        if (typeof window.validateLostStep3 === "function") {
            if (!window.validateLostStep3({ focusFirst: false })) {
                window.goToLostStep?.(3);
                window.validateLostStep3({ focusFirst: true });
                return;
            }
        }

        const dateVal = dateInput?.value?.trim() || "";
        const timeLost = dateVal ? new Date(`${dateVal}T${timeInput?.value || "00:00"}`).getTime() : NaN;
        if (!dateVal || !Number.isFinite(timeLost)) {
            window.goToLostStep?.(3);
            window.setFieldError?.(
                dateInput,
                !dateVal ? "Vui lòng chọn ngày bị mất." : "Ngày hoặc giờ mất không hợp lệ."
            );
            dateInput?.focus?.();
            return;
        }

        const rawPhone = phoneInput?.value.trim() || "";
        const cleanPhone = rawPhone.replace(/\s+/g, "");
        const emailVal = emailInput?.value.trim() || "";

        let firstInvalidStep4 = null;
        const markStep4Error = (el, msg) => {
            if (!el) return;
            window.setFieldError?.(el, msg);
            if (!firstInvalidStep4) firstInvalidStep4 = el;
        };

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
        const location = locationInput.value.trim();
        const detailParts = [
            `Tên đồ vật: ${title.value.trim()}`,
            location ? `Địa điểm nghi mất: ${location}` : "",
            description.value.trim() ? `Mô tả: ${description.value.trim()}` : "",
            `Số điện thoại liên hệ: ${cleanPhone}`,
            nameInput.value.trim() ? `Tên liên hệ: ${nameInput.value.trim()}` : "",
            emailVal ? `Email liên hệ: ${emailVal}` : ""
        ].filter(Boolean);

        const requestBody = new FormData();
        requestBody.append("bmId", `BM_${Date.now()}`);
        requestBody.append("timeMat", String(timeLost));
        requestBody.append("moTa", detailParts.join(" - "));
        requestBody.append("mauChuDao", primaryColor.value);
        requestBody.append("mauPhu1", secondaryColors[0] || "");
        requestBody.append("mauPhu2", secondaryColors[1] || "");
        requestBody.append("mauPhu3", secondaryColors[2] || "");
        requestBody.append("ndId", currentUser.ND_id);
        requestBody.append("doId", "DD_001");
        requestBody.append("ldId", category.value);
        requestBody.append("locationText", location);
        selectedImageFiles.forEach(image => requestBody.append("images", image, image.name));

        const originalButtonContent = submitButton.innerHTML;
        submitButton.disabled = true;
        submitButton.innerHTML = `
            <span class="inline-block animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></span>
            <span>Đang gửi tin...</span>
        `;

        try {
            const response = await fetch("http://localhost:3000/api/lost/create-with-images", {
                method: "POST",
                body: requestBody
            });
            let result;
            try {
                result = await response.json();
            } catch {
                throw new Error("Máy chủ trả về phản hồi không hợp lệ.");
            }

            if (!response.ok || !result.success) {
                throw new Error(result.message || "Không thể đăng tin báo mất.");
            }

            const modalTitle = successModal?.querySelector("#modal-title");
            const modalMessage = successModal?.querySelector("p");
            if (modalTitle) modalTitle.textContent = "Đã gửi tin báo mất!";
            if (modalMessage) {
                modalMessage.textContent = `Tin ${result.data.BM_id} đã được lưu cùng ${result.uploadedImagesCount ?? selectedImageFiles.length} hình ảnh.`;
            }
            if (successModal) {
                successModal.classList.remove("hidden");
            } else {
                await window.showAlertModal?.({
                    title: "Đã gửi tin báo mất!",
                    message: "Đăng tin báo mất thành công.",
                    type: "success"
                });
            }
        } catch (error) {
            console.error("[Lost post] Gửi bài báo mất thất bại:", error);
            await window.showAlertModal?.({
                title: "Đăng tin thất bại",
                message: `Đăng tin thất bại: ${error.message || "Lỗi không xác định"}`,
                type: "error"
            });
        } finally {
            submitButton.disabled = false;
            submitButton.innerHTML = originalButtonContent;
        }
    });
});
