/**
 * BloodConnect - Blood Donation Camps & Verified Blood Banks Directory
 */
document.addEventListener('DOMContentLoaded', async () => {
    const alertBox = document.getElementById('alertBox');
    const btnToggleHostCamp = document.getElementById('btnToggleHostCamp');
    const btnCloseHostForm = document.getElementById('btnCloseHostForm');
    const hostCampCard = document.getElementById('hostCampCard');
    const hostCampForm = document.getElementById('hostCampForm');
    const btnSubmitCamp = document.getElementById('btnSubmitCamp');

    const directorySearchForm = document.getElementById('directorySearchForm');
    const filterCityInput = document.getElementById('filterCityInput');
    const btnResetCity = document.getElementById('btnResetCity');

    const tabCampsBtn = document.getElementById('tabCampsBtn');
    const tabBanksBtn = document.getElementById('tabBanksBtn');
    const campsPanel = document.getElementById('campsPanel');
    const bloodBanksPanel = document.getElementById('bloodBanksPanel');
    const campsCountBadge = document.getElementById('campsCountBadge');
    const banksCountBadge = document.getElementById('banksCountBadge');
    const campsGridContainer = document.getElementById('campsGridContainer');
    const bloodBanksListContainer = document.getElementById('bloodBanksListContainer');

    // Set default minimum camp date to today
    const campDateInput = document.getElementById('campDate');
    if (campDateInput) {
        const todayStr = new Date().toISOString().slice(0, 10);
        campDateInput.min = todayStr;
        campDateInput.value = todayStr;
    }

    function showAlert(message, type = 'error') {
        alertBox.className = `alert alert-${type}`;
        alertBox.textContent = message;
        alertBox.style.display = 'block';
        alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function hideAlert() {
        alertBox.style.display = 'none';
        alertBox.textContent = '';
    }

    function formatTime(timeStr) {
        if (!timeStr) return '';
        const [h, m] = timeStr.split(':');
        const hour = parseInt(h, 10);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const displayH = hour % 12 || 12;
        return `${displayH}:${m} ${ampm}`;
    }

    // 1. Toggle Host Camp Form
    btnToggleHostCamp.addEventListener('click', () => {
        if (!auth.isAuthenticated()) {
            alert('Please Sign In to publish a new community blood donation camp.');
            window.location.href = 'login.html';
            return;
        }
        hostCampCard.style.display = hostCampCard.style.display === 'none' ? 'block' : 'none';
    });

    btnCloseHostForm.addEventListener('click', () => {
        hostCampCard.style.display = 'none';
    });

    // 2. Tab Switcher
    tabCampsBtn.addEventListener('click', () => {
        tabCampsBtn.classList.add('active');
        tabBanksBtn.classList.remove('active');
        campsPanel.style.display = 'block';
        bloodBanksPanel.style.display = 'none';
    });

    tabBanksBtn.addEventListener('click', () => {
        tabBanksBtn.classList.add('active');
        tabCampsBtn.classList.remove('active');
        campsPanel.style.display = 'none';
        bloodBanksPanel.style.display = 'block';
    });

    // 3. Load Upcoming Camps
    async function loadCamps(city = '') {
        try {
            const endpoint = city ? `/camps?city=${encodeURIComponent(city)}` : '/camps';
            const res = await api.get(endpoint);
            if (!res.ok || !res.data.success) {
                campsGridContainer.innerHTML = `<div style="grid-column: 1 / -1; color: var(--danger);">${res.data?.message || 'Unable to load camps.'}</div>`;
                return;
            }

            const camps = res.data.camps || [];
            campsCountBadge.textContent = camps.length;

            if (camps.length === 0) {
                campsGridContainer.innerHTML = `
                    <div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px; background: #FFFFFF; border: 1px dashed var(--border-color); border-radius: var(--radius-md);">
                        <i class="fa-solid fa-tent" style="font-size: 32px; color: var(--text-light); margin-bottom: 10px; display: block;"></i>
                        <h3 style="font-size: 16px; color: var(--secondary); margin-bottom: 6px;">No Upcoming Blood Camps Found</h3>
                        <p style="font-size: 13px; color: var(--text-secondary);">Try clearing the city filter or host a new donation drive.</p>
                    </div>
                `;
                return;
            }

            campsGridContainer.innerHTML = camps.map(c => {
                const dateFormatted = new Date(c.campDate).toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
                return `
                    <div class="camp-card">
                        <div>
                            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px;">
                                <span class="camp-date-pill">
                                    <i class="fa-solid fa-calendar-days"></i> ${dateFormatted}
                                </span>
                                <span class="badge-status badge-success" style="font-size: 11px;">UPCOMING</span>
                            </div>

                            <h3 style="font-size: 16px; font-weight: 700; color: var(--secondary); margin-bottom: 8px;">
                                ${c.title}
                            </h3>

                            <div class="donor-detail-item">
                                <i class="fa-solid fa-location-dot"></i>
                                <span>${c.venue}, <strong>${c.city}</strong></span>
                            </div>
                            <div class="donor-detail-item">
                                <i class="fa-solid fa-clock"></i>
                                <span>${formatTime(c.startTime)} &ndash; ${formatTime(c.endTime)}</span>
                            </div>
                            <div class="donor-detail-item">
                                <i class="fa-solid fa-phone"></i>
                                <span>Helpline: <strong>${c.contactPhone}</strong></span>
                            </div>
                            <div class="donor-detail-item">
                                <i class="fa-solid fa-users"></i>
                                <span><strong>${c.pledgeCount}</strong> Donor${c.pledgeCount === 1 ? '' : 's'} Pledged to Attend</span>
                            </div>
                            ${c.description ? `<p style="font-size: 12px; color: var(--text-secondary); margin-top: 10px; line-height: 1.5;">${c.description}</p>` : ''}
                        </div>

                        <div style="border-top: 1px solid var(--border-color); padding-top: 12px; margin-top: 14px; display: flex; gap: 8px; flex-wrap: wrap;">
                            <button type="button" class="btn ${c.userHasPledged ? 'btn-secondary' : 'btn-primary'} btn-pledge-camp" data-camp-id="${c.id}" style="flex: 1; padding: 8px 12px; font-size: 12px;">
                                <i class="fa-solid ${c.userHasPledged ? 'fa-check' : 'fa-hand-holding-heart'}"></i>
                                ${c.userHasPledged ? 'Pledged (Attending)' : 'Pledge to Attend'}
                            </button>
                            ${c.isOwner ? `
                                <button type="button" class="btn btn-secondary btn-delete-camp" data-camp-id="${c.id}" style="padding: 8px 12px; font-size: 12px; color: var(--danger);">
                                    <i class="fa-solid fa-trash"></i>
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');

            // Attach Pledge handlers
            document.querySelectorAll('.btn-pledge-camp').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (!auth.isAuthenticated()) {
                        alert('Please Sign In to pledge your attendance for this blood camp.');
                        window.location.href = 'login.html';
                        return;
                    }
                    const campId = btn.getAttribute('data-camp-id');
                    btn.disabled = true;
                    const pledgeRes = await api.post(`/camps/${campId}/pledge`, {});
                    if (pledgeRes.ok && pledgeRes.data.success) {
                        showAlert(pledgeRes.data.message, 'success');
                        await loadCamps(filterCityInput.value.trim());
                    } else {
                        showAlert(pledgeRes.data?.message || 'Error updating pledge.', 'error');
                        btn.disabled = false;
                    }
                });
            });

            // Attach Delete handlers for organizers
            document.querySelectorAll('.btn-delete-camp').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const campId = btn.getAttribute('data-camp-id');
                    if (!confirm('Remove this blood donation camp?')) return;
                    const delRes = await api.delete(`/camps/${campId}`);
                    if (delRes.ok && delRes.data.success) {
                        showAlert(delRes.data.message, 'success');
                        await loadCamps(filterCityInput.value.trim());
                    } else {
                        showAlert(delRes.data?.message || 'Unable to delete camp.', 'error');
                    }
                });
            });
        } catch (err) {
            campsGridContainer.innerHTML = `<div style="grid-column: 1 / -1; color: var(--danger);">Network error loading camps.</div>`;
        }
    }

    // 4. Load Verified Blood Banks
    async function loadBloodBanks(city = '') {
        try {
            const endpoint = city ? `/camps/blood-banks?city=${encodeURIComponent(city)}` : '/camps/blood-banks';
            const res = await api.get(endpoint);
            if (!res.ok || !res.data.success) {
                bloodBanksListContainer.innerHTML = `<div style="color: var(--danger);">${res.data?.message || 'Unable to load blood banks.'}</div>`;
                return;
            }

            const banks = res.data.bloodBanks || [];
            banksCountBadge.textContent = banks.length;

            if (banks.length === 0) {
                bloodBanksListContainer.innerHTML = `
                    <div style="text-align: center; padding: 36px; background: #FFFFFF; border: 1px dashed var(--border-color); border-radius: var(--radius-md); color: var(--text-secondary);">
                        No verified blood banks found for this city filter.
                    </div>
                `;
                return;
            }

            bloodBanksListContainer.innerHTML = banks.map(b => `
                <div class="blood-bank-card">
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px;">
                            <h3 style="font-size: 16px; font-weight: 700; color: var(--secondary); margin: 0;">
                                <i class="fa-solid fa-building-columns"></i> ${b.name}
                            </h3>
                            <span class="badge-status badge-success" style="font-size: 11px;">${b.category.toUpperCase()}</span>
                            ${b.is_24x7 ? `<span class="badge-status badge-normal" style="font-size: 11px;">24x7 OPEN</span>` : ''}
                        </div>
                        <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 4px;">
                            <i class="fa-solid fa-location-dot"></i> ${b.address} (<strong>${b.city}</strong>)
                        </div>
                        <div style="font-size: 12px; color: var(--text-secondary);">
                            <i class="fa-solid fa-droplet"></i> Components: <strong>${b.components_available}</strong>
                            ${b.license_number ? ` &bull; License: <code>${b.license_number}</code>` : ''}
                        </div>
                    </div>

                    <a href="tel:${b.helpline_phone}" class="btn btn-primary" style="padding: 8px 16px; font-size: 13px; white-space: nowrap;">
                        <i class="fa-solid fa-phone"></i> ${b.helpline_phone}
                    </a>
                </div>
            `).join('');
        } catch (err) {
            bloodBanksListContainer.innerHTML = `<div style="color: var(--danger);">Network error loading blood banks.</div>`;
        }
    }

    // 5. Submit Host Camp Form
    hostCampForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlert();

        const payload = {
            title: document.getElementById('campTitle').value.trim(),
            city: document.getElementById('campCity').value.trim(),
            venue: document.getElementById('campVenue').value.trim(),
            contact_phone: document.getElementById('campPhone').value.trim(),
            camp_date: document.getElementById('campDate').value,
            start_time: document.getElementById('campStartTime').value,
            end_time: document.getElementById('campEndTime').value,
            description: document.getElementById('campDescription').value.trim()
        };

        btnSubmitCamp.disabled = true;
        btnSubmitCamp.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Publishing...';

        const res = await api.post('/camps', payload);
        btnSubmitCamp.disabled = false;
        btnSubmitCamp.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Publish Donation Camp';

        if (res.ok && res.data.success) {
            showAlert(res.data.message, 'success');
            hostCampForm.reset();
            hostCampCard.style.display = 'none';
            await loadCamps(filterCityInput.value.trim());
        } else {
            showAlert(res.data?.message || 'Unable to publish donation camp.', 'error');
        }
    });

    // 6. City Search Filter
    directorySearchForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const city = filterCityInput.value.trim();
        await Promise.all([loadCamps(city), loadBloodBanks(city)]);
    });

    btnResetCity.addEventListener('click', async () => {
        filterCityInput.value = '';
        await Promise.all([loadCamps(''), loadBloodBanks('')]);
    });

    // Initial Load
    await Promise.all([loadCamps(''), loadBloodBanks('')]);
});
