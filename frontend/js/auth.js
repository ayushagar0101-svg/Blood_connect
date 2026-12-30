/**
 * BloodConnect Authentication Helper
 * Manages JWT tokens, user session storage, and dynamic navbar state
 * Uses professional monochromatic Font Awesome icons
 */
const auth = {
    TOKEN_KEY: 'bloodconnect_token',
    USER_KEY: 'bloodconnect_user',

    getToken() {
        return localStorage.getItem(this.TOKEN_KEY);
    },

    getUser() {
        const user = localStorage.getItem(this.USER_KEY);
        try {
            return user ? JSON.parse(user) : null;
        } catch (e) {
            return null;
        }
    },

    setSession(token, user) {
        localStorage.setItem(this.TOKEN_KEY, token);
        localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    },

    clearSession() {
        localStorage.removeItem(this.TOKEN_KEY);
        localStorage.removeItem(this.USER_KEY);
    },

    /**
     * Checks whether a JWT token is malformed or expired client-side
     * @param {string} token
     * @returns {boolean}
     */
    isTokenExpired(token) {
        if (!token) return true;
        try {
            const parts = token.split('.');
            if (parts.length !== 3) return true;
            const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
            const payload = JSON.parse(atob(base64));
            if (!payload.exp) return false;
            return Date.now() >= payload.exp * 1000;
        } catch (e) {
            return true;
        }
    },

    isAuthenticated() {
        const token = this.getToken();
        if (!token) return false;
        if (this.isTokenExpired(token)) {
            this.clearSession();
            return false;
        }
        return true;
    },

    handleExpiredSession() {
        this.clearSession();
        const isInSubfolder = window.location.pathname.includes('/donor/') || window.location.pathname.includes('/requester/');
        window.location.href = isInSubfolder ? '../login.html?expired=1' : 'login.html?expired=1';
    },

    logout() {
        this.clearSession();
        const isInSubfolder = window.location.pathname.includes('/donor/') || window.location.pathname.includes('/requester/');
        window.location.href = isInSubfolder ? '../login.html' : 'login.html';
    },

    /**
     * Updates navbar with User info or Login/Register buttons
     */
    initNavbar() {
        const navAuthContainer = document.getElementById('navAuthLinks');
        if (!navAuthContainer) return;

        const user = this.getUser();
        const isInDonorSubfolder = window.location.pathname.includes('/donor/');
        const isInRequesterSubfolder = window.location.pathname.includes('/requester/');
        const prefix = (isInDonorSubfolder || isInRequesterSubfolder) ? '../' : '';

        const donorPortalPath = isInDonorSubfolder ? 'dashboard.html' : `${prefix}donor/dashboard.html`;
        const createRequestPath = isInRequesterSubfolder ? 'create-request.html' : `${prefix}requester/create-request.html`;
        const myRequestsPath = isInRequesterSubfolder ? 'my-requests.html' : `${prefix}requester/my-requests.html`;
        const campsPath = `${prefix}camps.html`;
        const loginPath = `${prefix}login.html`;
        const registerPath = `${prefix}register.html`;

        if (user && this.isAuthenticated()) {
            const roleBadgeClass = user.role === 'hospital' 
                ? 'badge-hospital' 
                : user.role === 'admin' 
                    ? 'badge-admin' 
                    : user.role === 'requester'
                        ? 'badge-hospital'
                        : 'badge-donor';

            const roleIcon = user.role === 'hospital'
                ? 'fa-hospital'
                : user.role === 'requester'
                    ? 'fa-hospital-user'
                    : 'fa-hand-holding-droplet';

            const portalBtn = (user.role === 'donor')
                ? `<a href="${donorPortalPath}" class="btn btn-primary" style="padding: 6px 14px; font-size: 13px;">
                     <i class="fa-solid fa-gauge-high"></i> Donor Portal
                   </a>`
                : `<a href="${createRequestPath}" class="btn btn-primary" style="padding: 6px 14px; font-size: 13px;">
                     <i class="fa-solid fa-hand-holding-medical"></i> Raise Request
                   </a>
                   <a href="${myRequestsPath}" class="btn btn-secondary" style="padding: 6px 14px; font-size: 13px;">
                     <i class="fa-solid fa-list-check"></i> My Requests
                   </a>`;

            navAuthContainer.innerHTML = `
                <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span style="font-size: 14px; font-weight: 600; color: var(--secondary); display: inline-flex; align-items: center; gap: 6px;">
                            <i class="fa-solid fa-circle-user"></i> ${user.name}
                        </span>
                        <span class="role-pill ${roleBadgeClass}">
                            <i class="fa-solid ${roleIcon}"></i> ${user.role.toUpperCase()}
                        </span>
                    </div>
                    ${portalBtn}
                    <a href="${campsPath}" class="btn btn-secondary" style="padding: 6px 14px; font-size: 13px;">
                        <i class="fa-solid fa-tent"></i> Camps &amp; Banks
                    </a>
                    <button id="btnLogout" class="btn btn-secondary" style="padding: 6px 14px; font-size: 13px;">
                        <i class="fa-solid fa-arrow-right-from-bracket"></i> Logout
                    </button>
                </div>
            `;

            const btnLogout = document.getElementById('btnLogout');
            if (btnLogout) {
                btnLogout.addEventListener('click', () => {
                    auth.logout();
                });
            }
        } else {
            navAuthContainer.innerHTML = `
                <div style="display: flex; align-items: center; gap: 10px;">
                    <a href="${campsPath}" class="btn btn-secondary" style="padding: 8px 14px; font-size: 14px;">
                        <i class="fa-solid fa-tent"></i> Camps &amp; Banks
                    </a>
                    <a href="${loginPath}" class="btn btn-secondary" style="padding: 8px 16px; font-size: 14px;">
                        <i class="fa-solid fa-arrow-right-to-bracket"></i> Sign In
                    </a>
                    <a href="${registerPath}" class="btn btn-primary" style="padding: 8px 16px; font-size: 14px;">
                        <i class="fa-solid fa-user-plus"></i> Register
                    </a>
                </div>
            `;
        }
    }
};

// Auto-initialize navbar on DOM load
document.addEventListener('DOMContentLoaded', () => {
    auth.initNavbar();
});
