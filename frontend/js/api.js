/**
 * BloodConnect API Service Helper
 * Handles all AJAX/Fetch HTTP requests to the backend server
 * Automatically attaches JWT Bearer token if user is signed in
 */
const api = {
    /**
     * Get default headers including Auth token if present
     */
    getHeaders() {
        const headers = {
            'Content-Type': 'application/json'
        };
        const token = localStorage.getItem('bloodconnect_token');
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    },

    /**
     * Shared internal HTTP request helper
     * @param {string} method - HTTP method ('GET', 'POST', 'PUT', 'PATCH', 'DELETE')
     * @param {string} endpoint - Path after /api (e.g. '/health', '/auth/me')
     * @param {object} [body] - Optional JSON payload
     */
    async request(method, endpoint, body = null) {
        try {
            const options = {
                method,
                headers: this.getHeaders()
            };
            if (body !== null && method !== 'GET') {
                options.body = JSON.stringify(body);
            }
            const response = await fetch(`${CONFIG.API_BASE_URL}${endpoint}`, options);
            const data = await response.json();

            if (response.status === 401 && !endpoint.startsWith('/auth/login')) {
                if (typeof auth !== 'undefined' && typeof auth.clearSession === 'function') {
                    auth.clearSession();
                }
            }

            return {
                ok: response.ok,
                status: response.status,
                data
            };
        } catch (error) {
            console.error(`API ${method} Error:`, error);
            return {
                ok: false,
                status: 500,
                error: error.message || 'Network error or backend server is not running.'
            };
        }
    },

    /**
     * Send a GET request
     */
    get(endpoint) {
        return this.request('GET', endpoint);
    },

    /**
     * Send a POST request
     */
    post(endpoint, body) {
        return this.request('POST', endpoint, body);
    },

    /**
     * Send a PUT request
     */
    put(endpoint, body = {}) {
        return this.request('PUT', endpoint, body);
    },

    /**
     * Send a PATCH request
     */
    patch(endpoint, body = {}) {
        return this.request('PATCH', endpoint, body);
    },

    /**
     * Send a DELETE request
     */
    delete(endpoint) {
        return this.request('DELETE', endpoint);
    }
};
