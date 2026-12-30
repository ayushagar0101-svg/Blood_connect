/**
 * BloodConnect - Emergency Blood Request Creator
 * Handles patient requirements, urgency classification, hospital GPS, and prescription upload
 */
document.addEventListener('DOMContentLoaded', () => {
    // 1. Authentication Check (Must be logged in to create a request)
    if (!auth.isAuthenticated()) {
        alert('Please Sign In to your account to raise an emergency blood request.');
        window.location.href = '../login.html';
        return;
    }

    // DOM Elements
    const form = document.getElementById('bloodRequestForm');
    const alertBox = document.getElementById('alertBox');
    const btnSubmit = document.getElementById('btnSubmitRequest');

    const patientName = document.getElementById('patientName');
    const bloodGroup = document.getElementById('bloodGroup');
    const componentNeeded = document.getElementById('componentNeeded');
    const unitsRequired = document.getElementById('unitsRequired');
    const urgencyLevelInput = document.getElementById('urgencyLevel');
    const urgencyCards = document.querySelectorAll('.urgency-card-option');
    const requiredBy = document.getElementById('requiredBy');

    const hospitalName = document.getElementById('hospitalName');
    const hospitalCity = document.getElementById('hospitalCity');
    const latitudeInput = document.getElementById('latitude');
    const longitudeInput = document.getElementById('longitude');
    const btnDetectHospitalGPS = document.getElementById('btnDetectHospitalGPS');
    const hospitalGpsNotice = document.getElementById('hospitalGpsNotice');

    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('prescriptionFile');
    const filePreviewCard = document.getElementById('filePreviewCard');
    const previewFileName = document.getElementById('previewFileName');
    const previewFileSize = document.getElementById('previewFileSize');
    const btnRemoveFile = document.getElementById('btnRemoveFile');

    let selectedPrescriptionFile = null;

    // Set default minimum datetime to now
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    requiredBy.min = now.toISOString().slice(0, 16);

    // Default requiredBy to 24 hours from now
    const defaultRequired = new Date(Date.now() + 24 * 60 * 60 * 1000);
    defaultRequired.setMinutes(defaultRequired.getMinutes() - defaultRequired.getTimezoneOffset());
    requiredBy.value = defaultRequired.toISOString().slice(0, 16);

    // Read URL Search Params (if navigated from donor card "Request Blood")
    const urlParams = new URLSearchParams(window.location.search);
    const targetDonorName = urlParams.get('donor_name');
    if (targetDonorName) {
        showAlert(`<i class="fa-solid fa-circle-info"></i> Direct Request targeting donor: <strong>${targetDonorName}</strong>. Please complete the clinical and hospital details below.`, 'success');
    }

    // Helper: Show Alert
    function showAlert(message, type = 'error') {
        alertBox.className = `alert alert-${type}`;
        alertBox.innerHTML = message;
        alertBox.style.display = 'block';
        alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function hideAlert() {
        alertBox.style.display = 'none';
        alertBox.innerHTML = '';
    }

    // 2. Urgency Card Selector
    urgencyCards.forEach(card => {
        card.addEventListener('click', () => {
            urgencyCards.forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            const urgency = card.getAttribute('data-urgency');
            urgencyLevelInput.value = urgency;

            // Automatically adjust requiredBy deadline hint based on urgency
            const targetTime = new Date();
            if (urgency === 'critical_sos') {
                targetTime.setHours(targetTime.getHours() + 2);
            } else if (urgency === 'urgent') {
                targetTime.setHours(targetTime.getHours() + 8);
            } else {
                targetTime.setHours(targetTime.getHours() + 24);
            }
            targetTime.setMinutes(targetTime.getMinutes() - targetTime.getTimezoneOffset());
            requiredBy.value = targetTime.toISOString().slice(0, 16);
        });
    });

    // 3. Hospital GPS Auto-Detect
    btnDetectHospitalGPS.addEventListener('click', () => {
        if (!navigator.geolocation) {
            alert('Geolocation is not supported by your browser.');
            return;
        }

        btnDetectHospitalGPS.disabled = true;
        btnDetectHospitalGPS.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Detecting...';

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = pos.coords.latitude.toFixed(6);
                const lng = pos.coords.longitude.toFixed(6);
                latitudeInput.value = lat;
                longitudeInput.value = lng;
                btnDetectHospitalGPS.disabled = false;
                btnDetectHospitalGPS.className = 'btn btn-primary';
                btnDetectHospitalGPS.innerHTML = '<i class="fa-solid fa-check"></i> Hospital GPS Captured';
                hospitalGpsNotice.style.display = 'block';
                hospitalGpsNotice.innerHTML = `<i class="fa-solid fa-location-crosshairs"></i> Captured Coordinates: (${lat}, ${lng})`;
            },
            (err) => {
                btnDetectHospitalGPS.disabled = false;
                btnDetectHospitalGPS.innerHTML = '<i class="fa-solid fa-crosshairs"></i> Detect Current Location';
                alert(`GPS notice: ${err.message}. You can manually type city and hospital name.`);
            },
            { timeout: 10000, enableHighAccuracy: true }
        );
    });

    // 4. File Upload (Prescription) - Click & Drag and Drop
    dropzone.addEventListener('click', () => {
        fileInput.click();
    });

    ['dragenter', 'dragover'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropzone.classList.add('dragover');
        });
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
        });
    });

    dropzone.addEventListener('drop', (e) => {
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileSelect(files[0]);
        }
    });

    fileInput.addEventListener('change', () => {
        if (fileInput.files.length > 0) {
            handleFileSelect(fileInput.files[0]);
        }
    });

    function handleFileSelect(file) {
        // Validate max 5MB
        if (file.size > 5 * 1024 * 1024) {
            showAlert('Prescription file is too large. Please select a file under 5MB.');
            return;
        }

        // Validate type
        const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
        if (!allowed.includes(file.type)) {
            showAlert('Invalid file format. Please upload JPG, PNG, WEBP, or PDF.');
            return;
        }

        hideAlert();
        selectedPrescriptionFile = file;
        previewFileName.textContent = file.name;
        previewFileSize.textContent = (file.size / (1024 * 1024)).toFixed(2) + ' MB';
        filePreviewCard.style.display = 'flex';
        dropzone.style.display = 'none';
    }

    btnRemoveFile.addEventListener('click', () => {
        selectedPrescriptionFile = null;
        fileInput.value = '';
        filePreviewCard.style.display = 'none';
        dropzone.style.display = 'block';
    });

    // 5. Submit Emergency Request
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlert();

        const pName = patientName.value.trim();
        const bGroup = bloodGroup.value;
        const comp = componentNeeded.value;
        const units = unitsRequired.value;
        const urgency = urgencyLevelInput.value;
        const reqBy = requiredBy.value;
        const hName = hospitalName.value.trim();
        const hCity = hospitalCity.value.trim();
        const lat = latitudeInput.value;
        const lng = longitudeInput.value;

        if (!pName || !bGroup || !units || !hName || !hCity || !reqBy) {
            showAlert('Please fill in all mandatory fields.');
            return;
        }

        // Validate requiredBy is in the future
        const deadlineDate = new Date(reqBy);
        if (deadlineDate <= new Date()) {
            showAlert('Required-by date and time must be in the future.');
            return;
        }

        btnSubmit.disabled = true;
        btnSubmit.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Broadcasting Emergency Request...';

        try {
            // Build Multipart FormData
            const formData = new FormData();
            formData.append('patient_name', pName);
            formData.append('blood_group', bGroup);
            formData.append('component_needed', comp);
            formData.append('units_required', units);
            formData.append('urgency_level', urgency);
            formData.append('required_by', reqBy);
            formData.append('hospital_name', hName);
            formData.append('hospital_city', hCity);
            if (lat) formData.append('latitude', lat);
            if (lng) formData.append('longitude', lng);
            if (selectedPrescriptionFile) {
                formData.append('prescription', selectedPrescriptionFile);
            }

            // Make Request to API with Bearer token
            const token = auth.getToken();
            const response = await fetch(`${CONFIG.API_BASE_URL}/requests`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                    // Notice: Content-Type header omitted so browser automatically sets boundary for multipart/form-data
                },
                body: formData
            });

            const result = await response.json();

            btnSubmit.disabled = false;
            btnSubmit.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Broadcast Blood Request';

            if (response.ok && result.success) {
                showAlert(`<i class="fa-solid fa-circle-check"></i> ${result.message} Redirecting to your requests...`, 'success');
                setTimeout(() => {
                    window.location.href = 'my-requests.html';
                }, 1500);
            } else if (response.status === 401) {
                showAlert('Your login session has expired. Redirecting to Sign In...', 'error');
                setTimeout(() => {
                    auth.handleExpiredSession();
                }, 1200);
            } else {
                showAlert(result.message || 'Error creating blood request. Please check your inputs.', 'error');
            }

        } catch (error) {
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Broadcast Blood Request';
            showAlert('Network error while broadcasting request. Please ensure the server is running.', 'error');
        }
    });
});
