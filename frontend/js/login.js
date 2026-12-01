let isLoginSubmitting = false;

/**
 * Hàm xử lý sự kiện đăng nhập khi submit form
 */
async function handleLogin(event) {
    if (event && typeof event.preventDefault === 'function') {
        event.preventDefault();
    }
    if (isLoginSubmitting) return;

    const formElement = document.getElementById('login-form');
    window.clearFormErrors?.(formElement);

    // 1. Lấy giá trị từ các ô input thông qua ID
    const accountElement = document.getElementById('login-account') || document.getElementById('username-input');
    const passwordElement = document.getElementById('password-input');
    const accountInput = accountElement?.value.trim() || '';
    const passwordInput = passwordElement?.value || '';

    let firstInvalid = null;

    if (!accountInput) {
        window.setFieldError?.(accountElement, 'Vui lòng nhập email, số điện thoại hoặc mã số sinh viên.');
        if (!firstInvalid) firstInvalid = accountElement;
    } else if (accountInput.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountInput)) {
        window.setFieldError?.(accountElement, 'Email đăng nhập không đúng định dạng.');
        if (!firstInvalid) firstInvalid = accountElement;
    } else if (accountInput.length < 3) {
        window.setFieldError?.(accountElement, 'Tài khoản phải có ít nhất 3 ký tự.');
        if (!firstInvalid) firstInvalid = accountElement;
    }

    if (!passwordInput) {
        window.setFieldError?.(passwordElement, 'Vui lòng nhập mật khẩu.');
        if (!firstInvalid) firstInvalid = passwordElement;
    }

    if (firstInvalid) {
        firstInvalid.focus();
        if (typeof window.setFieldError !== 'function' && typeof window.showAlertModal === 'function') {
            await window.showAlertModal({
                title: 'Thiếu thông tin',
                message: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu!',
                type: 'warning'
            });
        }
        return;
    }

    const payload = {
        email: accountInput,
        password: passwordInput
    };

    const submitButton = formElement?.querySelector('button[type="submit"]');
    isLoginSubmitting = true;
    if (submitButton) submitButton.disabled = true;

    try {
        console.log("[Client] Đang gửi yêu cầu đăng nhập lên server...");

        // 2. Bắn Fetch API lên Backend Express
        const response = await fetch('http://localhost:3000/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (response.ok && result.success) {
            if (!result.user || typeof result.user !== "object" || !result.user.ND_id) {
                throw new Error("Máy chủ không trả về thông tin tài khoản hợp lệ.");
            }

            localStorage.setItem('currentUser', JSON.stringify(result.user));
            localStorage.setItem('ctu_user_name', result.user.ND_HoTen || '');
            localStorage.setItem('ctu_user_id', result.user.ND_id);
            localStorage.setItem('ctu_user_role', result.user.role || 'user');
            localStorage.setItem('ctu_user_logged_in', 'true');
            if (result.user.role === 'admin' && result.token) {
                localStorage.setItem('ctu_admin_token', result.token);
            } else {
                localStorage.removeItem('ctu_admin_token');
            }

            window.location.href = result.user.role === 'admin' ? 'admin.html' : 'index.html';
        } else {
            // Đăng nhập thất bại (sai mật khẩu, không tìm thấy email,...)
            console.warn("[Client] Đăng nhập thất bại:", result.message);
            await window.showAlertModal?.({
                title: 'Đăng nhập thất bại',
                message: result.message || 'Tài khoản hoặc mật khẩu không chính xác.',
                type: 'error'
            });
        }

    } catch (error) {
        console.error("[Client Error] Lỗi kết nối tới server:", error);
        await window.showAlertModal?.({
            title: 'Lỗi kết nối',
            message: error.message || "Không thể kết nối tới server backend. Hãy kiểm tra xem server đã bật chưa nhé!",
            type: 'error'
        });
    } finally {
        isLoginSubmitting = false;
        if (submitButton) submitButton.disabled = false;
    }
}