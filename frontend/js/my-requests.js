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
                            <div>
                                ${req.totalResponses > 0 ? `
                                    <button type="button" class="btn btn-secondary btn-toggle-responses" data-request-id="${req.id}" style="padding: 6px 14px; font-size: 13px; font-weight: 600;">
                                        <i class="fa-solid fa-users-viewfinder"></i> View Responded Donors (${req.acceptedResponses} Accepted)
                                    </button>
                                ` : `
                                    <span style="font-size: 13px; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 6px;">
                                        <i class="fa-solid fa-bell"></i> Waiting for nearby donors to accept
                                    </span>
                                `}
                            </div>
                        </div>

                        <!-- Phase 11: SOS Broadcast Audit & Re-Broadcast Controls -->
                        <div class="sos-broadcast-bar">
                            <div style="font-size: 13px; color: var(--secondary); display: flex; align-items: center; gap: 8px;">
                                <i class="fa-solid fa-tower-broadcast" style="color: var(--primary);"></i>
                                <span>SOS Email Alerts Sent: <strong>${req.notificationsSent || 0}</strong></span>
                            </div>
                            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                                <button type="button" class="btn btn-secondary btn-toggle-notifs" data-request-id="${req.id}" style="padding: 5px 12px; font-size: 12px;">
                                    <i class="fa-solid fa-envelope-open-text"></i> View Alert Logs
                                </button>
                                ${req.status === 'open' ? `
                                    <button type="button" class="btn btn-primary btn-rebroadcast-sos" data-request-id="${req.id}" style="padding: 5px 12px; font-size: 12px;">
                                        <i class="fa-solid fa-bolt"></i> Send SOS Broadcast
                                    </button>
                                ` : ''}
                            </div>
                        </div>

                        <!-- Expandable SOS Notification Audit Logs -->
                        <div id="notifLogsContainer_${req.id}" style="display: none; margin-top: 12px; padding: 14px; background: #F8FAFC; border: 1px solid var(--border-color); border-radius: var(--radius-md);">
                            <div style="text-align: center; color: var(--text-secondary); font-size: 13px;">
                                <i class="fa-solid fa-circle-notch fa-spin"></i> Loading alert logs...
                            </div>
                        </div>

                        <!-- Expandable Responded Donors List Container -->
                        <div id="responsesContainer_${req.id}" style="display: none; margin-top: 16px; padding: 14px; background: #F8FAFC; border: 1px solid var(--border-color); border-radius: var(--radius-md);">
                            <div style="text-align: center; color: var(--text-secondary); font-size: 13px;">
                                <i class="fa-solid fa-circle-notch fa-spin"></i> Loading responses...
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

        // Attach SOS Re-Broadcast Click Handlers (Phase 11)
        document.querySelectorAll('.btn-rebroadcast-sos').forEach(btn => {
            btn.addEventListener('click', async () => {
                const reqId = btn.getAttribute('data-request-id');
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Broadcasting...';

                try {
                    const res = await api.post(`/notifications/sos/${reqId}`, { radiusKm: 25 });
                    if (res.ok && res.data.success) {
                        showAlert(res.data.message, 'success');
                        await loadRequests();
                    } else {
                        showAlert(res.data?.message || res.error || 'Error sending SOS broadcast.', 'error');
                        btn.disabled = false;
                        btn.innerHTML = '<i class="fa-solid fa-bolt"></i> Send SOS Broadcast';
                    }
                } catch (err) {
                    showAlert('Network error broadcasting SOS alert.', 'error');
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-bolt"></i> Send SOS Broadcast';
                }
            });
        });

        // Attach Toggle Notification Logs Handlers (Phase 11)
        document.querySelectorAll('.btn-toggle-notifs').forEach(btn => {
            btn.addEventListener('click', async () => {
                const reqId = btn.getAttribute('data-request-id');
                const container = document.getElementById(`notifLogsContainer_${reqId}`);
                if (!container) return;

                if (container.style.display === 'block') {
                    container.style.display = 'none';
                    return;
                }

                container.style.display = 'block';
                container.innerHTML = `<div style="text-align: center; color: var(--text-secondary); font-size: 13px;"><i class="fa-solid fa-circle-notch fa-spin"></i> Loading SOS alert logs...</div>`;

                const res = await api.get(`/notifications/request/${reqId}`);
                if (res.ok && res.data.success) {
                    const logs = res.data.logs || [];
                    if (logs.length === 0) {
                        container.innerHTML = `<div style="font-size: 13px; color: var(--text-secondary);">No SOS emails broadcasted yet. Click "Send SOS Broadcast" to notify nearby compatible donors.</div>`;
                        return;
                    }

                    container.innerHTML = `
                        <h4 style="font-size: 13px; font-weight: 700; color: var(--secondary); margin-bottom: 10px; display: flex; align-items: center; gap: 6px;">
                            <i class="fa-solid fa-envelope-open-text"></i> Email Alert Audit Trail (${logs.length})
                        </h4>
                        <div style="display: flex; flex-direction: column; gap: 8px;">
                            ${logs.map(log => `
                                <div class="notif-log-item">
                                    <div>
                                        <strong>${log.recipient_name}</strong> (${log.recipient_email})
                                        <div style="color: var(--text-light); font-size: 11px; margin-top: 2px;">
                                            ${log.subject} &bull; Mode: <strong>${log.delivery_mode}</strong> &bull; ${new Date(log.created_at).toLocaleString()}
                                        </div>
                                    </div>
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span class="badge-status ${log.status === 'sent' ? 'badge-success' : 'badge-error'}" style="font-size: 11px; padding: 2px 8px;">
                                            ${log.status.toUpperCase()}
                                        </span>
                                        ${log.preview_url ? `
                                            <a href="${log.preview_url}" target="_blank" class="btn btn-secondary" style="padding: 4px 10px; font-size: 11px;">
                                                <i class="fa-solid fa-arrow-up-right-from-square"></i> Preview Email
                                            </a>
                                        ` : ''}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    `;
                } else {
                    container.innerHTML = `<div style="font-size: 13px; color: var(--danger);">${res.data?.message || 'Error loading alert logs.'}</div>`;
                }
            });
        });

        // Attach Toggle Responses Click Handlers
        document.querySelectorAll('.btn-toggle-responses').forEach(btn => {
            btn.addEventListener('click', async () => {
                const reqId = btn.getAttribute('data-request-id');
                const container = document.getElementById(`responsesContainer_${reqId}`);
                if (!container) return;

                if (container.style.display === 'block') {
                    container.style.display = 'none';
                    return;
                }

                container.style.display = 'block';
                container.innerHTML = `
                    <div style="text-align: center; color: var(--text-secondary); font-size: 13px;">
                        <i class="fa-solid fa-circle-notch fa-spin"></i> Loading responded donors...
                    </div>
                `;

                const res = await api.get(`/responses/request/${reqId}`);
                if (res.ok && res.data.success) {
                    const responses = res.data.responses || [];
                    if (responses.length === 0) {
                        container.innerHTML = `<div style="font-size: 13px; color: var(--text-secondary);">No responses recorded yet.</div>`;
                        return;
                    }

                    container.innerHTML = `
                        <h4 style="font-size: 14px; font-weight: 700; color: var(--secondary); margin-bottom: 12px; display: flex; align-items: center; gap: 6px;">
                            <i class="fa-solid fa-shield-halved"></i> Donors Responded to this Request (${responses.length})
                        </h4>
                        <div style="display: flex; flex-direction: column; gap: 14px;">
                            ${responses.map(r => {
                                const st = r.status;
                                const isAcc = ['accepted', 'en_route', 'at_hospital', 'completed'].includes(st);

                                let statusBadgeText = st.replace('_', ' ').toUpperCase();
                                let badgeClass = isAcc ? 'badge-success' : 'badge-error';

                                // Stepper progress
                                const step1Class = 'completed';
                                const step2Class = (st === 'en_route') ? 'active' : (st === 'at_hospital' || st === 'completed') ? 'completed' : '';
                                const step3Class = (st === 'at_hospital') ? 'active' : (st === 'completed') ? 'completed' : '';
                                const step4Class = (st === 'completed') ? 'completed active' : '';

                                let lineWidth = '0%';
                                if (st === 'en_route') lineWidth = '33%';
                                else if (st === 'at_hospital') lineWidth = '66%';
                                else if (st === 'completed') lineWidth = '100%';

                                return `
                                    <div style="background: #FFFFFF; border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 16px; box-shadow: var(--shadow-sm);">
                                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                                            <div>
                                                <div style="font-weight: 700; color: var(--secondary); font-size: 15px; display: flex; align-items: center; gap: 8px;">
                                                    <i class="fa-solid fa-circle-user"></i> ${r.donor.name}
                                                    <span class="badge-status ${badgeClass}" style="font-size: 11px; padding: 3px 8px;">
                                                        ${statusBadgeText}
                                                    </span>
                                                </div>
                                                <div style="font-size: 12px; color: var(--text-secondary); margin-top: 3px;">
                                                    Blood Group: <strong>${r.donor.bloodGroup || 'N/A'}</strong> &bull; City: ${r.donor.city || 'N/A'} &bull; Total Donations: ${r.donor.totalDonations}
                                                </div>
                                                <div style="font-size: 13px; color: ${isAcc ? 'var(--secondary)' : 'var(--text-light)'}; font-weight: 600; margin-top: 5px;">
                                                    <i class="fa-solid ${isAcc ? 'fa-phone' : 'fa-shield-halved'}"></i> Phone: <strong>${r.donor.phone}</strong>
                                                    ${isAcc ? '<span style="color: var(--success); font-size: 11px; margin-left: 6px;">(Privacy Shield Unlocked)</span>' : ''}
                                                </div>
                                            </div>

                                            ${isAcc && st !== 'completed' ? `
                                                <div style="display: flex; gap: 8px;">
                                                    <a href="tel:${r.donor.phone}" class="btn btn-primary" style="padding: 7px 14px; font-size: 12px;">
                                                        <i class="fa-solid fa-phone"></i> Call Donor
                                                    </a>
                                                    <a href="https://wa.me/91${r.donor.phone.replace(/\\D/g, '').slice(-10)}" target="_blank" class="btn btn-secondary" style="padding: 7px 14px; font-size: 12px; background: #25D366; color: #FFFFFF; border-color: #25D366;">
                                                        <i class="fa-solid fa-comment"></i> WhatsApp
                                                    </a>
                                                </div>
                                            ` : ''}
                                        </div>

                                        ${isAcc ? `
                                            <!-- Phase 9: Real-time Transit Stepper for Requester -->
                                            <div class="stepper-container" style="margin-top: 14px; margin-bottom: 0;">
                                                <div class="stepper-header" style="margin-bottom: 10px;">
                                                    <span><i class="fa-solid fa-route"></i> Live Donor Transit Progress</span>
                                                    <span style="font-size: 11px; text-transform: uppercase; color: var(--primary); font-weight: 700;">
                                                        Status: ${st.replace('_', ' ')}
                                                    </span>
                                                </div>
                                                <div class="donation-stepper">
                                                    <div class="stepper-line">
                                                        <div class="stepper-line-progress" style="width: ${lineWidth};"></div>
                                                    </div>
                                                    <div class="stepper-step ${step1Class}">
                                                        <div class="step-icon-circle"><i class="fa-solid fa-check"></i></div>
                                                        <span class="step-label">1. Confirmed</span>
                                                    </div>
                                                    <div class="stepper-step ${step2Class}">
                                                        <div class="step-icon-circle"><i class="fa-solid fa-person-walking"></i></div>
                                                        <span class="step-label">2. En Route</span>
                                                    </div>
                                                    <div class="stepper-step ${step3Class}">
                                                        <div class="step-icon-circle"><i class="fa-solid fa-hospital"></i></div>
                                                        <span class="step-label">3. At Hospital</span>
                                                    </div>
                                                    <div class="stepper-step ${step4Class}">
                                                        <div class="step-icon-circle"><i class="fa-solid fa-medal"></i></div>
                                                        <span class="step-label">4. Completed</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ` : ''}
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    `;
                } else {
                    container.innerHTML = `<div style="font-size: 13px; color: var(--danger);">${res.data?.message || 'Error loading responses.'}</div>`;
                }
            });
        });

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
