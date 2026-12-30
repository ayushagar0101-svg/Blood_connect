/**
 * Donor Portal Script
 * Handles profile management, GPS coordinate detection, medical screening, and availability toggles
 */
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Auth Guard: Verify user is logged in and has role 'donor'
    if (!auth.isAuthenticated()) {
        window.location.href = '../login.html';
        return;
    }

    const currentUser = auth.getUser();
    if (!currentUser || currentUser.role !== 'donor') {
        alert('Access denied. The Donor Portal is restricted to registered donors.');
        window.location.href = '../index.html';
        return;
    }

    // DOM Elements
    const alertBox = document.getElementById('alertBox');
    const statBloodGroup = document.getElementById('statBloodGroup');
    const statEligibility = document.getElementById('statEligibility');
    const statCooldown = document.getElementById('statCooldown');
    const availabilityToggle = document.getElementById('availabilityToggle');
    const availabilityText = document.getElementById('availabilityText');
    const profileStatusBadge = document.getElementById('profileStatusBadge');
    const lastUpdatedNotice = document.getElementById('lastUpdatedNotice');

    const donorProfileForm = document.getElementById('donorProfileForm');
    const bloodGroupSelect = document.getElementById('bloodGroup');
    const componentTypeSelect = document.getElementById('componentType');
    const genderSelect = document.getElementById('gender');
    const dateOfBirthInput = document.getElementById('dateOfBirth');
    const calculatedAgeNotice = document.getElementById('calculatedAgeNotice');
    const weightKgInput = document.getElementById('weightKg');
    const cityInput = document.getElementById('city');
    const pincodeInput = document.getElementById('pincode');
    const latitudeInput = document.getElementById('latitude');
    const longitudeInput = document.getElementById('longitude');
    const btnDetectLocation = document.getElementById('btnDetectLocation');
    const btnSaveProfile = document.getElementById('btnSaveProfile');

    // Checklist inputs
    const checkHealth = document.getElementById('checkHealth');
    const checkTattoo = document.getElementById('checkTattoo');
    const checkSurgery = document.getElementById('checkSurgery');
    const checkChronic = document.getElementById('checkChronic');
    const checkPastDonation = document.getElementById('checkPastDonation');

    // Helper: Show Alert
    function showAlert(message, type = 'error') {
        alertBox.className = `alert alert-${type}`;
        alertBox.textContent = message;
        alertBox.style.display = 'block';
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Helper: Hide Alert
    function hideAlert() {
        alertBox.style.display = 'none';
        alertBox.textContent = '';
    }

    // Calculate Age helper
    function calculateAge(dobString) {
        if (!dobString) return null;
        const dob = new Date(dobString);
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const monthDiff = today.getMonth() - dob.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
            age--;
        }
        return age;
    }

    // Live Age Calculation on DOB change
    dateOfBirthInput.addEventListener('change', () => {
        const age = calculateAge(dateOfBirthInput.value);
        if (age !== null && !isNaN(age)) {
            if (age < 18) {
                calculatedAgeNotice.innerHTML = `<span style="color: var(--danger); font-weight: 600;"><i class="fa-solid fa-triangle-exclamation"></i> Age: ${age} years. Donors must be at least 18 years old.</span>`;
            } else if (age > 65) {
                calculatedAgeNotice.innerHTML = `<span style="color: var(--danger); font-weight: 600;"><i class="fa-solid fa-triangle-exclamation"></i> Age: ${age} years. Donors must be under 65 years old.</span>`;
            } else {
                calculatedAgeNotice.innerHTML = `<span style="color: var(--success); font-weight: 600;"><i class="fa-solid fa-check"></i> Age: ${age} years (Eligible).</span>`;
            }
        }
    });

    // GPS Geolocation Detector
    btnDetectLocation.addEventListener('click', () => {
        if (!navigator.geolocation) {
            showAlert('Geolocation is not supported by your browser.', 'error');
            return;
        }

        btnDetectLocation.disabled = true;
        btnDetectLocation.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Detecting GPS...';

        navigator.geolocation.getCurrentPosition(
            (position) => {
                latitudeInput.value = position.coords.latitude.toFixed(6);
                longitudeInput.value = position.coords.longitude.toFixed(6);
                btnDetectLocation.disabled = false;
                btnDetectLocation.innerHTML = '<i class="fa-solid fa-check"></i> Location Captured';
                setTimeout(() => {
                    btnDetectLocation.innerHTML = '<i class="fa-solid fa-crosshairs"></i> Auto-Detect My GPS Location';
                }, 3000);
            },
            (error) => {
                btnDetectLocation.disabled = false;
                btnDetectLocation.innerHTML = '<i class="fa-solid fa-crosshairs"></i> Auto-Detect My GPS Location';
                showAlert(`Unable to retrieve GPS coordinates: ${error.message}. You can continue by entering your City and Pincode.`, 'error');
            },
            { timeout: 10000, enableHighAccuracy: true }
        );
    });

    // Fetch Profile from Backend
    async function loadDonorProfile() {
        hideAlert();
        const result = await api.get('/donor/profile');

        if (result.ok && result.data.success && result.data.profile) {
            const p = result.data.profile;

            // Stats Bar
            statBloodGroup.textContent = p.blood_group;
            statEligibility.textContent = p.isEligible ? 'Eligible to Donate' : 'Cooldown Active';
            statEligibility.style.color = p.isEligible ? 'var(--success)' : 'var(--warning)';
            statCooldown.textContent = `${p.cooldownDaysRemaining || 0} Days`;

            // Availability Switch
            availabilityToggle.disabled = !p.isEligible;
            availabilityToggle.checked = (p.availability_status === 'available');
            if (!p.isEligible || p.availability_status === 'cooldown') {
                availabilityText.textContent = 'Cooldown Lock';
                availabilityText.style.color = 'var(--warning)';
            } else {
                availabilityText.textContent = (p.availability_status === 'available') ? 'Available' : 'Busy';
                availabilityText.style.color = (p.availability_status === 'available') ? 'var(--success)' : 'var(--text-secondary)';
            }

            // Phase 10: Cooldown Recovery Banner
            const cooldownBanner = document.getElementById('cooldownBanner');
            if (cooldownBanner) {
                if (!p.isEligible && p.cooldown_until) {
                    const totalDays = p.cooldownTotalDays || 90;
                    const daysLeft = p.cooldownDaysRemaining || 0;
                    const daysDone = Math.max(0, totalDays - daysLeft);
                    const pct = p.cooldownProgressPercent || 0;

                    document.getElementById('cooldownBadgeText').textContent = `${daysLeft} Day${daysLeft === 1 ? '' : 's'} Remaining`;
                    document.getElementById('cooldownProgressFill').style.width = `${pct}%`;
                    document.getElementById('cooldownLastDonated').textContent = p.last_donated_at
                        ? new Date(p.last_donated_at).toLocaleDateString([], { dateStyle: 'medium' })
                        : 'Recent';
                    document.getElementById('cooldownNextEligible').textContent = new Date(p.cooldown_until).toLocaleDateString([], { dateStyle: 'medium' });
                    document.getElementById('cooldownProgressLabel').textContent = `${pct}% Recovered (${daysDone}/${totalDays} days)`;
                    cooldownBanner.style.display = 'block';
                } else {
                    cooldownBanner.style.display = 'none';
                }
            }

            // Profile Badge
            profileStatusBadge.className = 'badge-status badge-success';
            profileStatusBadge.innerHTML = '<i class="fa-solid fa-check"></i> Profile Completed';

            // Pre-fill Form
            bloodGroupSelect.value = p.blood_group || '';
            componentTypeSelect.value = p.component_type || 'whole_blood';
            genderSelect.value = p.gender || '';
            if (p.date_of_birth) {
                dateOfBirthInput.value = p.date_of_birth.substring(0, 10);
                dateOfBirthInput.dispatchEvent(new Event('change'));
            }
            weightKgInput.value = p.weight_kg || '';
            cityInput.value = p.city || '';
            pincodeInput.value = p.pincode || '';
            latitudeInput.value = p.latitude || '';
            longitudeInput.value = p.longitude || '';

            // Checkboxes
            checkHealth.checked = true;
            checkTattoo.checked = true;
            checkSurgery.checked = true;
            checkChronic.checked = true;
            checkPastDonation.checked = true;

            if (p.updated_at) {
                const updatedDate = new Date(p.updated_at).toLocaleDateString();
                lastUpdatedNotice.textContent = `Profile last updated: ${updatedDate}`;
            }

        } else {
            // Profile not created yet
            statBloodGroup.textContent = 'Not Set';
            statEligibility.textContent = 'Setup Required';
            statEligibility.style.color = 'var(--text-secondary)';
            statCooldown.textContent = '0 Days';
            availabilityToggle.disabled = true;
            availabilityToggle.checked = false;
            availabilityText.textContent = 'Setup Required';
            profileStatusBadge.className = 'badge-status badge-pending';
            profileStatusBadge.innerHTML = '<i class="fa-solid fa-clock"></i> Incomplete';
        }
    }

    // Availability Toggle Handler
    availabilityToggle.addEventListener('change', async () => {
        const newStatus = availabilityToggle.checked ? 'available' : 'busy';
        availabilityText.textContent = 'Updating...';

        try {
            const response = await fetch(`${CONFIG.API_BASE_URL}/donor/availability`, {
                method: 'PATCH',
                headers: api.getHeaders(),
                body: JSON.stringify({ status: newStatus })
            });
            const data = await response.json();

            if (response.ok && data.success) {
                availabilityText.textContent = (newStatus === 'available') ? 'Available' : 'Busy';
                availabilityText.style.color = (newStatus === 'available') ? 'var(--success)' : 'var(--text-secondary)';
                showAlert(`Directory availability updated to: ${newStatus.toUpperCase()}`, 'success');
            } else {
                availabilityToggle.checked = !availabilityToggle.checked;
                availabilityText.textContent = availabilityToggle.checked ? 'Available' : 'Busy';
                showAlert(data.message || 'Failed to update availability status.', 'error');
            }
        } catch (error) {
            availabilityToggle.checked = !availabilityToggle.checked;
            showAlert('Network error updating availability.', 'error');
        }
    });

    // Form Submission
    donorProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlert();

        const blood_group = bloodGroupSelect.value;
        const component_type = componentTypeSelect.value;
        const gender = genderSelect.value;
        const date_of_birth = dateOfBirthInput.value;
        const weight_kg = parseFloat(weightKgInput.value);
        const city = cityInput.value.trim();
        const pincode = pincodeInput.value.trim();
        const latitude = latitudeInput.value ? parseFloat(latitudeInput.value) : null;
        const longitude = longitudeInput.value ? parseFloat(longitudeInput.value) : null;

        // Age Verification
        const age = calculateAge(date_of_birth);
        if (age === null || age < 18 || age > 65) {
            showAlert('You must be between 18 and 65 years old to donate blood.', 'error');
            return;
        }

        // Weight Verification
        if (isNaN(weight_kg) || weight_kg < 50) {
            showAlert('Donors must weigh at least 50 kg for medical safety.', 'error');
            return;
        }

        // Medical Questionnaire Verification
        const screeningPassed = checkHealth.checked && checkTattoo.checked && checkSurgery.checked && checkChronic.checked && checkPastDonation.checked;
        if (!screeningPassed) {
            showAlert('You must confirm all medical screening questions to complete your profile.', 'error');
            return;
        }

        btnSaveProfile.disabled = true;
        btnSaveProfile.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Saving Profile...';

        const result = await api.post('/donor/profile', {
            blood_group,
            component_type,
            gender,
            date_of_birth,
            weight_kg,
            city,
            pincode,
            latitude,
            longitude,
            screening_passed: true
        });

        btnSaveProfile.disabled = false;
        btnSaveProfile.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save &amp; Update Donor Profile';

        if (result.ok && result.data.success) {
            showAlert(result.data.message || 'Profile saved successfully!', 'success');
            await loadDonorProfile();
            await loadIncomingRequests();
        } else {
            const errorMsg = result.data?.message || result.error || 'Failed to save donor profile.';
            showAlert(errorMsg, 'error');
        }
    });

    // =========================================================================
    // Phase 8: Incoming Emergency Requests & Privacy Shield Handling
    // =========================================================================
    const incomingRequestsFeed = document.getElementById('incomingRequestsFeed');
    const incomingRequestsCountBadge = document.getElementById('incomingRequestsCountBadge');

    async function loadIncomingRequests() {
        if (!incomingRequestsFeed) return;

        try {
            const result = await api.get('/responses/incoming');

            if (!result.ok || !result.data.success) {
                incomingRequestsFeed.innerHTML = `
                    <div style="text-align: center; padding: 20px; color: var(--danger); font-size: 13px;">
                        ${result.data?.message || 'Error checking incoming requests.'}
                    </div>
                `;
                return;
            }

            if (!result.data.hasProfile) {
                incomingRequestsCountBadge.textContent = 'Setup Required';
                incomingRequestsCountBadge.className = 'badge-status badge-pending';
                incomingRequestsFeed.innerHTML = `
                    <div style="text-align: center; padding: 24px 16px; background: #F9FAFB; border-radius: var(--radius-md); border: 1px dashed var(--border-color);">
                        <i class="fa-solid fa-address-card" style="font-size: 26px; color: var(--text-light); margin-bottom: 8px; display: block;"></i>
                        <p style="font-size: 14px; font-weight: 600; color: var(--secondary); margin-bottom: 4px;">
                            Complete your donor profile below
                        </p>
                        <p style="font-size: 13px; color: var(--text-secondary); margin: 0;">
                            Configure your blood group and medical screening below to receive live compatible emergency alerts.
                        </p>
                    </div>
                `;
                return;
            }

            const requests = result.data.requests || [];
            const count = requests.length;
            incomingRequestsCountBadge.textContent = `${count} Matching`;
            incomingRequestsCountBadge.className = count > 0 ? 'badge-status badge-success' : 'badge-status badge-pending';

            if (count === 0) {
                incomingRequestsFeed.innerHTML = `
                    <div style="text-align: center; padding: 28px 16px; background: #F9FAFB; border-radius: var(--radius-md);">
                        <i class="fa-solid fa-circle-check" style="font-size: 28px; color: var(--success); margin-bottom: 8px; display: block;"></i>
                        <h4 style="font-size: 15px; font-weight: 700; color: var(--secondary); margin-bottom: 4px;">
                            No Pending Emergency Requests Right Now
                        </h4>
                        <p style="font-size: 13px; color: var(--text-secondary); margin: 0;">
                            You are clinically matched to donate for <strong>${result.data.canDonateTo.join(', ')}</strong> patients. We will notify you when a nearby hospital requests blood.
                        </p>
                    </div>
                `;
                return;
            }

            // Render Requests
            incomingRequestsFeed.innerHTML = requests.map(req => {
                const isAccepted = (req.myResponseStatus === 'accepted');
                const isRejected = (req.myResponseStatus === 'rejected');

                let urgencyClass = 'badge-normal';
                let urgencyText = 'Normal';
                let urgencyIcon = 'fa-clock';
                if (req.urgencyLevel === 'critical_sos') {
                    urgencyClass = 'badge-sos';
                    urgencyText = 'Critical SOS';
                    urgencyIcon = 'fa-triangle-exclamation';
                } else if (req.urgencyLevel === 'urgent') {
                    urgencyClass = 'badge-urgent';
                    urgencyText = 'Urgent';
                    urgencyIcon = 'fa-circle-exclamation';
                }

                const distanceBadge = (req.distance_km !== null)
                    ? `<span style="font-size: 12px; background: #FEF3C7; color: #92400E; padding: 3px 8px; border-radius: 4px; font-weight: 700;">
                         <i class="fa-solid fa-route"></i> ${req.distance_km} km away
                       </span>`
                    : '';

                const prescriptionLink = req.hasPrescription
                    ? `<a href="http://localhost:5000${req.prescriptionUrl}" target="_blank" style="font-size: 12px; color: var(--primary); text-decoration: none; font-weight: 600; display: inline-flex; align-items: center; gap: 4px;">
                         <i class="fa-solid fa-file-medical"></i> Verified Prescription Attached
                       </a>`
                    : `<span style="font-size: 12px; color: var(--text-light);"><i class="fa-solid fa-file-excel"></i> No Doctor Slip</span>`;

                // Actions or Unlocked State with Phase 9 Live Stepper
                let actionHtml = '';
                const isAcceptedLifecycle = ['accepted', 'en_route', 'at_hospital', 'completed'].includes(req.myResponseStatus);

                if (isAcceptedLifecycle) {
                    const st = req.myResponseStatus;
                    const step1Class = 'completed';
                    const step2Class = (st === 'en_route') ? 'active' : (st === 'at_hospital' || st === 'completed') ? 'completed' : '';
                    const step3Class = (st === 'at_hospital') ? 'active' : (st === 'completed') ? 'completed' : '';
                    const step4Class = (st === 'completed') ? 'completed active' : '';

                    let lineWidth = '0%';
                    if (st === 'en_route') lineWidth = '33%';
                    else if (st === 'at_hospital') lineWidth = '66%';
                    else if (st === 'completed') lineWidth = '100%';

                    let transitBtnHtml = '';
                    if (st === 'accepted') {
                        transitBtnHtml = `
                            <button type="button" class="btn btn-primary btn-update-transit" data-response-id="${req.myResponseId}" data-status="en_route" style="padding: 7px 16px; font-size: 13px;">
                                <i class="fa-solid fa-person-walking"></i> I am En Route (On My Way)
                            </button>
                        `;
                    } else if (st === 'en_route') {
                        transitBtnHtml = `
                            <button type="button" class="btn btn-primary btn-update-transit" data-response-id="${req.myResponseId}" data-status="at_hospital" style="padding: 7px 16px; font-size: 13px;">
                                <i class="fa-solid fa-hospital"></i> Reached Hospital / Blood Bank
                            </button>
                        `;
                    } else if (st === 'at_hospital') {
                        transitBtnHtml = `
                            <button type="button" class="btn btn-primary btn-update-transit" data-response-id="${req.myResponseId}" data-status="completed" style="padding: 7px 16px; font-size: 13px; background: #059669; border-color: #059669;">
                                <i class="fa-solid fa-circle-check"></i> Confirm Donation Completed
                            </button>
                        `;
                    } else if (st === 'completed') {
                        transitBtnHtml = `
                            <span class="badge-status badge-success" style="font-size: 13px; padding: 6px 14px;">
                                <i class="fa-solid fa-medal"></i> Blood Donation Completed &bull; Life Saved!
                            </span>
                        `;
                    }

                    actionHtml = `
                        <!-- Contact Unlocked Strip -->
                        <div style="background: #ECFDF5; border: 1px solid #A7F3D0; border-radius: var(--radius-md); padding: 12px 16px; margin-top: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                            <div>
                                <span style="font-size: 13px; font-weight: 700; color: #065F46; display: flex; align-items: center; gap: 6px;">
                                    <i class="fa-solid fa-shield-halved"></i> Privacy Shield Unlocked
                                </span>
                                <div style="font-size: 13px; color: var(--secondary); margin-top: 2px;">
                                    Requester Contact: <strong>${req.requesterPhone}</strong> (${req.requesterName})
                                </div>
                            </div>
                            <div style="display: flex; gap: 8px;">
                                <a href="tel:${req.requesterPhone}" class="btn btn-primary" style="padding: 6px 12px; font-size: 12px;">
                                    <i class="fa-solid fa-phone"></i> Call Now
                                </a>
                                <a href="https://wa.me/91${req.requesterPhone.replace(/\D/g, '').slice(-10)}" target="_blank" class="btn btn-secondary" style="padding: 6px 12px; font-size: 12px; background: #25D366; color: #FFFFFF; border-color: #25D366;">
                                    <i class="fa-solid fa-comment"></i> WhatsApp
                                </a>
                            </div>
                        </div>

                        <!-- Phase 9: Live Progress Stepper -->
                        <div class="stepper-container">
                            <div class="stepper-header">
                                <span><i class="fa-solid fa-route"></i> Live Donation Progress Tracker</span>
                                <span style="font-size: 11px; text-transform: uppercase; color: var(--text-secondary);">Stage: <strong>${st.replace('_', ' ')}</strong></span>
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

                            <div class="transit-action-box">
                                <span style="font-size: 12px; color: var(--text-secondary);">
                                    Update your live transit status to keep patient family informed:
                                </span>
                                <div>
                                    ${transitBtnHtml}
                                </div>
                            </div>
                        </div>
                    `;
                } else if (isRejected) {
                    actionHtml = `
                        <div style="padding: 10px; background: #F3F4F6; border-radius: var(--radius-sm); margin-top: 12px; font-size: 12px; color: var(--text-light);">
                            <i class="fa-solid fa-ban"></i> You declined this donation request.
                        </div>
                    `;
                } else {
                    const inCooldown = !!(result.data.cooldownInfo && result.data.cooldownInfo.isInCooldown);
                    const daysLeft = result.data.cooldownInfo?.cooldownDaysRemaining || 0;
                    actionHtml = `
                        <div style="border-top: 1px solid var(--border-color); padding-top: 12px; margin-top: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                            <span style="font-size: 12px; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-shield-halved"></i> Privacy Shield: Your number is hidden until you accept
                            </span>
                            <div style="display: flex; gap: 8px;">
                                ${inCooldown ? `
                                    <span class="badge-status badge-urgent" style="font-size: 12px; padding: 6px 12px;">
                                        <i class="fa-solid fa-hourglass-half"></i> Cooldown Active (${daysLeft}d left)
                                    </span>
                                ` : `
                                    <button type="button" class="btn btn-primary btn-respond-request" data-req-id="${req.id}" data-action="accepted" style="padding: 8px 16px; font-size: 13px;">
                                        <i class="fa-solid fa-circle-check"></i> Accept &amp; Donate
                                    </button>
                                    <button type="button" class="btn btn-secondary btn-respond-request" data-req-id="${req.id}" data-action="rejected" style="padding: 8px 14px; font-size: 13px; color: var(--danger);">
                                        <i class="fa-solid fa-xmark"></i> Decline
                                    </button>
                                `}
                            </div>
                        </div>
                    `;
                }

                return `
                    <div style="background: #FFFFFF; border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 18px; margin-bottom: 14px; box-shadow: var(--shadow-sm);">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 10px; margin-bottom: 10px;">
                            <div>
                                <h3 style="font-size: 16px; font-weight: 700; color: var(--secondary); display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-user-injured"></i> Patient: ${req.patientName}
                                </h3>
                                <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 4px;">
                                    <span class="badge-status ${urgencyClass}" style="font-size: 11px; padding: 2px 8px;">
                                        <i class="fa-solid ${urgencyIcon}"></i> ${urgencyText}
                                    </span>
                                    ${distanceBadge}
                                    <span style="font-size: 12px; color: var(--text-secondary);">
                                        <i class="fa-solid fa-hospital"></i> ${req.hospitalName}, ${req.hospitalCity}
                                    </span>
                                </div>
                            </div>

                            <div class="donor-blood-badge" style="width: 46px; height: 46px; font-size: 16px;">
                                ${req.bloodGroup}
                            </div>
                        </div>

                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 13px; color: var(--text-secondary); margin: 8px 0;">
                            <div>
                                Units Needed: <strong>${req.unitsRequired} Bag${req.unitsRequired > 1 ? 's' : ''}</strong> (${req.componentNeeded.toUpperCase()})
                            </div>
                            <div>
                                ${prescriptionLink}
                            </div>
                        </div>

                        ${actionHtml}
                    </div>
                `;
            }).join('');

            // Attach Click Listeners to Accept / Decline buttons
            document.querySelectorAll('.btn-respond-request').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const reqId = btn.getAttribute('data-req-id');
                    const action = btn.getAttribute('data-action');

                    btn.disabled = true;
                    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Processing...';

                    const res = await api.post('/responses/respond', {
                        requestId: reqId,
                        action: action
                    });

                    if (res.ok && res.data.success) {
                        showAlert(res.data.message, 'success');
                        await loadIncomingRequests();
                    } else {
                        showAlert(res.data?.message || 'Error processing response.', 'error');
                        await loadIncomingRequests();
                    }
                });
            });

            // Attach Transit Lifecycle Update Click Handlers (Phase 9 Stepper)
            document.querySelectorAll('.btn-update-transit').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const respId = btn.getAttribute('data-response-id');
                    const nextStatus = btn.getAttribute('data-status');

                    btn.disabled = true;
                    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Updating Transit...';

                    try {
                        const res = await api.put(`/responses/${respId}/status`, {
                            status: nextStatus
                        });

                        if (res.ok && res.data.success) {
                            await loadDonorProfile();
                            await loadIncomingRequests();
                            await loadDonationHistory();
                            await loadGamificationStats();
                            showAlert(res.data.message, 'success');
                        } else {
                            await loadIncomingRequests();
                            showAlert(res.data?.message || res.error || 'Error updating status.', 'error');
                        }
                    } catch (err) {
                        await loadIncomingRequests();
                        showAlert('Network error updating transit status.', 'error');
                    }
                });
            });

        } catch (error) {
            incomingRequestsFeed.innerHTML = `
                <div style="text-align: center; padding: 20px; color: var(--danger); font-size: 13px;">
                    Network error communicating with the response server.
                </div>
            `;
        }
    }

    // =========================================================================
    // Phase 10: Verified Donation History Log
    // =========================================================================
    const donationHistoryContainer = document.getElementById('donationHistoryContainer');
    const donationHistoryCountBadge = document.getElementById('donationHistoryCountBadge');

    async function loadDonationHistory() {
        if (!donationHistoryContainer) return;

        try {
            const res = await api.get('/donor/history');
            if (!res.ok || !res.data.success) {
                donationHistoryContainer.innerHTML = `<div style="padding: 16px; color: var(--danger); font-size: 13px;">${res.data?.message || 'Unable to load donation history.'}</div>`;
                return;
            }

            const history = res.data.history || [];
            if (donationHistoryCountBadge) {
                donationHistoryCountBadge.textContent = `${history.length} Donation${history.length === 1 ? '' : 's'}`;
                donationHistoryCountBadge.className = history.length > 0 ? 'badge-status badge-success' : 'badge-status badge-pending';
            }

            if (history.length === 0) {
                donationHistoryContainer.innerHTML = `
                    <div style="text-align: center; padding: 24px 16px; background: #F9FAFB; border-radius: var(--radius-md); color: var(--text-secondary); font-size: 13px;">
                        <i class="fa-solid fa-droplet" style="font-size: 22px; color: var(--text-light); margin-bottom: 8px; display: block;"></i>
                        No completed donations recorded yet. Completed requests will automatically appear here with a verification certificate ID.
                    </div>
                `;
                return;
            }

            donationHistoryContainer.innerHTML = `
                <div class="history-table-wrap">
                    <table class="history-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Hospital / City</th>
                                <th>Blood Group</th>
                                <th>Component</th>
                                <th>Units</th>
                                <th>Certificate ID</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${history.map(item => `
                                <tr>
                                    <td>${new Date(item.donated_at).toLocaleDateString([], { dateStyle: 'medium' })}</td>
                                    <td><strong>${item.hospital_name}</strong>${item.hospital_city ? `, ${item.hospital_city}` : ''}</td>
                                    <td><span class="badge-status badge-sos" style="font-size: 11px; padding: 2px 8px;">${item.blood_group}</span></td>
                                    <td>${(item.component_donated || 'whole_blood').replace('_', ' ').toUpperCase()}</td>
                                    <td>${item.units_donated || 1} Unit${(item.units_donated || 1) > 1 ? 's' : ''}</td>
                                    <td><span class="cert-pill"><i class="fa-solid fa-award"></i> ${item.certificate_id}</span></td>
                                    <td>
                                        <button type="button" class="btn btn-primary btn-download-cert" data-cert-id="${item.certificate_id}" style="padding: 5px 10px; font-size: 11px; white-space: nowrap;">
                                            <i class="fa-solid fa-file-pdf"></i> Download PDF
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;

            // Attach PDF Certificate Download Handlers (Phase 12)
            document.querySelectorAll('.btn-download-cert').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const certId = btn.getAttribute('data-cert-id');
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Generating...';

                    try {
                        const response = await fetch(`${CONFIG.API_BASE_URL}/donor/certificate/${encodeURIComponent(certId)}`, {
                            headers: { 'Authorization': `Bearer ${auth.getToken()}` }
                        });
                        if (!response.ok) {
                            throw new Error('Failed to generate certificate PDF.');
                        }
                        const blob = await response.blob();
                        const url = window.URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `BloodConnect-Certificate-${certId}.pdf`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        window.URL.revokeObjectURL(url);
                    } catch (err) {
                        showAlert(err.message || 'Error downloading PDF certificate.', 'error');
                    } finally {
                        btn.disabled = false;
                        btn.innerHTML = '<i class="fa-solid fa-file-pdf"></i> Download PDF';
                    }
                });
            });
        } catch (err) {
            donationHistoryContainer.innerHTML = `<div style="padding: 16px; color: var(--danger); font-size: 13px;">Network error loading donation history.</div>`;
        }
    }

    // =========================================================================
    // Phase 12: Gamification & Milestone Badges Loader
    // =========================================================================
    const gamificationContent = document.getElementById('gamificationContent');
    const gamificationTierBadge = document.getElementById('gamificationTierBadge');

    async function loadGamificationStats() {
        if (!gamificationContent) return;

        try {
            const res = await api.get('/donor/gamification');
            if (!res.ok || !res.data.success) {
                gamificationContent.innerHTML = `<div style="padding: 12px; color: var(--danger); font-size: 13px;">Unable to load milestone badges.</div>`;
                return;
            }

            const g = res.data.gamification;
            if (gamificationTierBadge) {
                gamificationTierBadge.innerHTML = `<i class="fa-solid ${g.currentTier.icon}"></i> ${g.currentTier.name}`;
            }

            const nextHtml = g.nextTier
                ? `<div style="margin-bottom: 14px;">
                     <div style="display: flex; justify-content: space-between; font-size: 12px; color: var(--text-secondary); margin-bottom: 6px;">
                         <span>Next Milestone: <strong>${g.nextTier.name}</strong> (${g.nextTier.donationsNeeded} more donation${g.nextTier.donationsNeeded === 1 ? '' : 's'})</span>
                         <span><strong>${g.nextTier.progressPercent}%</strong></span>
                     </div>
                     <div class="cooldown-progress-track" style="margin: 0; background: #F3F4F6; border-color: var(--border-color);">
                         <div class="cooldown-progress-fill" style="width: ${g.nextTier.progressPercent}%; background: var(--primary);"></div>
                     </div>
                   </div>`
                : `<div style="font-size: 13px; font-weight: 700; color: var(--success); margin-bottom: 12px;"><i class="fa-solid fa-trophy"></i> Maximum Milestone Tier Reached!</div>`;

            gamificationContent.innerHTML = `
                <div class="impact-summary-bar">
                    <div class="impact-metric-box">
                        <span class="impact-metric-value">${g.totalDonations}</span>
                        <span class="impact-metric-label"><i class="fa-solid fa-droplet"></i> Verified Donations</span>
                    </div>
                    <div class="impact-metric-box">
                        <span class="impact-metric-value" style="color: var(--primary);">${g.livesPotentiallySaved}</span>
                        <span class="impact-metric-label"><i class="fa-solid fa-heart-pulse"></i> Lives Potentially Saved</span>
                    </div>
                    <div class="impact-metric-box">
                        <span class="impact-metric-value">${g.totalUnits}</span>
                        <span class="impact-metric-label"><i class="fa-solid fa-cubes-stacked"></i> Blood Units Contributed</span>
                    </div>
                </div>
                ${nextHtml}
                <div class="badges-grid">
                    ${g.badges.map(b => `
                        <div class="badge-tier-card ${b.unlocked ? 'unlocked' : 'locked'}">
                            <div class="badge-tier-icon">
                                <i class="fa-solid ${b.icon}"></i>
                            </div>
                            <div class="badge-tier-title">${b.name}</div>
                            <div class="badge-tier-desc">${b.desc}</div>
                            <span class="badge-status ${b.unlocked ? 'badge-success' : 'badge-pending'}" style="font-size: 10px; padding: 2px 8px;">
                                ${b.progressText}
                            </span>
                        </div>
                    `).join('')}
                </div>
            `;
        } catch (err) {
            gamificationContent.innerHTML = `<div style="padding: 12px; color: var(--danger); font-size: 13px;">Network error loading gamification stats.</div>`;
        }
    }

    // Initial Load
    await loadDonorProfile();
    await loadIncomingRequests();
    await loadDonationHistory();
    await loadGamificationStats();
});

