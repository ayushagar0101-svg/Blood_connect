/**
 * BloodConnect - My Requests List & Status Tracker
 * Displays requester's active and past blood requests with live status badges and responses
 */
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Authentication Check
    if (!auth.isAuthenticated()) {
        window.location.href = '../login.html';
        return;
    }

    const requestsListContainer = document.getElementById('requestsListContainer');
    const alertBox = document.getElementById('alertBox');

    const statTotalRequests = document.getElementById('statTotalRequests');
    const statOpenRequests = document.getElementById('statOpenRequests');
    const statFulfilledRequests = document.getElementById('statFulfilledRequests');
    const statDonorResponses = document.getElementById('statDonorResponses');

    function showAlert(message, type = 'error') {
        alertBox.className = `alert alert-${type}`;
        alertBox.innerHTML = message;
        alertBox.style.display = 'block';
    }

    function hideAlert() {
        alertBox.style.display = 'none';
        alertBox.innerHTML = '';
    }

    // 2. Fetch User's Blood Requests
    async function loadRequests() {
        try {
            const result = await api.get('/requests/my-requests');

            if (result.ok && result.data.success) {
                const requests = result.data.requests;
                renderRequests(requests);
            } else {
                requestsListContainer.innerHTML = `
                    <div style="text-align: center; padding: 40px; color: var(--danger);">
                        <i class="fa-solid fa-triangle-exclamation" style="font-size: 28px; margin-bottom: 10px; display: block;"></i>
                        ${result.data?.message || 'Error loading requests.'}
                    </div>
                `;
            }
        } catch (error) {
            requestsListContainer.innerHTML = `
                <div style="text-align: center; padding: 40px; color: var(--danger);">
                    <i class="fa-solid fa-triangle-exclamation" style="font-size: 28px; margin-bottom: 10px; display: block;"></i>
                    Network error communicating with the server.
                </div>
            `;
        }
    }

    // 3. Render Requests & Update Summary Counters
    function renderRequests(requests) {
        // Calculate Statistics
        const total = requests.length;
        const open = requests.filter(r => r.status === 'open').length;
        const fulfilled = requests.filter(r => r.status === 'fulfilled').length;
        const totalResponses = requests.reduce((acc, r) => acc + (r.totalResponses || 0), 0);

        statTotalRequests.textContent = total;
        statOpenRequests.textContent = open;
        statFulfilledRequests.textContent = fulfilled;
        statDonorResponses.textContent = totalResponses;

        if (total === 0) {
            requestsListContainer.innerHTML = `
                <div style="text-align: center; padding: 60px 20px; background: #FFFFFF; border: 1px dashed var(--border-color); border-radius: var(--radius-lg);">
                    <i class="fa-solid fa-hand-holding-medical" style="font-size: 36px; color: var(--text-light); margin-bottom: 14px; display: block;"></i>
                    <h3 style="font-size: 18px; color: var(--secondary); margin-bottom: 8px;">No Blood Requests Found</h3>
                    <p style="font-size: 14px; color: var(--text-secondary); max-width: 480px; margin: 0 auto 20px auto;">
                        You have not broadcasted any emergency blood requests yet.
                    </p>
                    <a href="create-request.html" class="btn btn-primary" style="padding: 10px 22px; font-size: 14px;">
                        <i class="fa-solid fa-plus"></i> Create Your First Request
                    </a>
                </div>
            `;
            return;
        }

        // Render Request Cards
        requestsListContainer.innerHTML = requests.map(req => {
            // Urgency Badge
            let urgencyBadgeClass = 'badge-normal';
            let urgencyLabel = 'Normal (24-48h)';
            let urgencyIcon = 'fa-clock';

            if (req.urgencyLevel === 'critical_sos') {
                urgencyBadgeClass = 'badge-sos';
                urgencyLabel = 'Critical SOS';
                urgencyIcon = 'fa-triangle-exclamation';
            } else if (req.urgencyLevel === 'urgent') {
                urgencyBadgeClass = 'badge-urgent';
                urgencyLabel = 'Urgent (6-12h)';
                urgencyIcon = 'fa-circle-exclamation';
            }

            // Status Badge
            let statusBadgeClass = 'badge-pending';
            let statusIcon = 'fa-circle-dot';
            if (req.status === 'open') {
                statusBadgeClass = 'badge-success';
                statusIcon = 'fa-check';
            } else if (req.status === 'fulfilled') {
                statusBadgeClass = 'badge-success';
                statusIcon = 'fa-circle-check';
            } else if (req.status === 'cancelled') {
                statusBadgeClass = 'badge-error';
                statusIcon = 'fa-xmark';
            }

            // Component display
            const compDisplay = req.componentNeeded === 'platelets' 
                ? 'Platelets / SDP' 
                : req.componentNeeded === 'plasma' 
                    ? 'Plasma (FFP)' 
                    : 'Whole Blood';

            // Deadline format
            const deadlineFormatted = new Date(req.requiredBy).toLocaleString([], {
                dateStyle: 'medium',
                timeStyle: 'short'
            });

            // Prescription link
            const prescriptionHtml = req.prescriptionUrl
                ? `<a href="http://localhost:5000${req.prescriptionUrl}" target="_blank" class="btn btn-secondary" style="padding: 5px 10px; font-size: 12px;">
                     <i class="fa-solid fa-file-medical"></i> View Prescription Slip
                   </a>`
                : `<span style="font-size: 12px; color: var(--text-light);"><i class="fa-solid fa-file-excel"></i> No Prescription Attached</span>`;

            // Action buttons
            const cancelBtnHtml = (req.status === 'open')
                ? `<button type="button" class="btn btn-secondary btn-cancel-request" data-request-id="${req.id}" style="padding: 7px 14px; font-size: 13px; color: var(--danger);">
                     <i class="fa-solid fa-ban"></i> Cancel Request
                   </button>`
                : '';

            return `
                <div class="request-card">
                    <div>
                        <div class="request-header">
                            <div>
                                <h3 style="font-size: 18px; font-weight: 700; color: var(--secondary); display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-user-injured"></i> ${req.patientName}
                                </h3>
                                <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 6px;">
                                    <span class="badge-status ${urgencyBadgeClass}" style="font-size: 12px; padding: 4px 10px;">
                                        <i class="fa-solid ${urgencyIcon}"></i> ${urgencyLabel}
                                    </span>
                                    <span class="badge-status ${statusBadgeClass}" style="font-size: 12px; padding: 4px 10px;">
                                        <i class="fa-solid ${statusIcon}"></i> ${req.status.toUpperCase()}
                                    </span>
                                </div>
                            </div>

                            <div class="donor-blood-badge" style="width: 52px; height: 52px; font-size: 18px;">
                                ${req.bloodGroup}
                            </div>
                        </div>

                        <!-- Meta Info Grid -->
                        <div class="request-meta-grid">
                            <div class="request-meta-item">
                                <i class="fa-solid fa-droplet"></i>
                                <span>Component: <strong>${compDisplay}</strong></span>
                            </div>
                            <div class="request-meta-item">
                                <i class="fa-solid fa-cubes-stacked"></i>
                                <span>Units Needed: <strong>${req.unitsRequired} Bag${req.unitsRequired > 1 ? 's' : ''}</strong></span>
                            </div>
                            <div class="request-meta-item">
                                <i class="fa-solid fa-hospital"></i>
                                <span>Hospital: <strong>${req.hospitalName}, ${req.hospitalCity}</strong></span>
                            </div>
                            <div class="request-meta-item">
                                <i class="fa-solid fa-hourglass-half"></i>
                                <span>Needed Before: <strong>${deadlineFormatted}</strong></span>
                            </div>
                        </div>

                        <!-- Prescription & Responses -->
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-top: 10px;">
                            <div>
                                ${prescriptionHtml}
                            </div>
                            <div style="font-size: 13px; color: var(--secondary); font-weight: 600;">
                                <i class="fa-solid fa-users"></i> ${req.totalResponses} Donor${req.totalResponses === 1 ? '' : 's'} Contacted / Responded
                            </div>
                        </div>
                    </div>

                    <!-- Actions -->
                    ${cancelBtnHtml ? `
                        <div style="border-top: 1px solid var(--border-color); padding-top: 14px; margin-top: 14px; display: flex; justify-content: flex-end;">
                            ${cancelBtnHtml}
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('');

        // Attach Cancel Click Handlers
        document.querySelectorAll('.btn-cancel-request').forEach(btn => {
            btn.addEventListener('click', async () => {
                const reqId = btn.getAttribute('data-request-id');
                if (confirm('Are you sure you want to cancel this blood request?')) {
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Cancelling...';

                    const result = await api.put(`/requests/${reqId}/cancel`, {});
                    if (result.ok && result.data.success) {
                        showAlert('<i class="fa-solid fa-circle-check"></i> Request cancelled successfully.', 'success');
                        await loadRequests();
                    } else {
                        showAlert(result.data?.message || 'Error cancelling request.', 'error');
                        btn.disabled = false;
                        btn.innerHTML = '<i class="fa-solid fa-ban"></i> Cancel Request';
                    }
                }
            });
        });
    }

    // Initial load
    await loadRequests();
});
