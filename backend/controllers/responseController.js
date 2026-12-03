const { pool } = require('../config/db');
const { getRecipientGroupsForDonor, maskPhoneNumber } = require('../utils/compatibility');
const { notifyRequesterDonorAccepted, notifyDonorDonationCompleted } = require('../utils/notificationService');

// Haversine Distance Formula in KM
const calculateHaversine = (lat1, lon1, lat2, lon2) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return null;
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return parseFloat((R * c).toFixed(1));
};

/**
 * @desc    Get matching incoming blood requests for the logged-in voluntary donor
 * @route   GET /api/responses/incoming
 * @access  Private (Donor only)
 */
const getIncomingRequestsForDonor = async (req, res) => {
    try {
        const donorUserId = req.user.id;

        // 1. Fetch Donor Profile
        const [donorRows] = await pool.query(
            'SELECT * FROM donor_profiles WHERE user_id = ?',
            [donorUserId]
        );

        if (donorRows.length === 0) {
            return res.status(200).json({
                success: true,
                hasProfile: false,
                message: 'Please complete your donor profile to receive matching emergency blood requests.',
                requests: []
            });
        }

        const donor = donorRows[0];
        const donorBloodGroup = donor.blood_group;

        // Calculate active cooldown state
        let isInCooldown = false;
        let cooldownDaysRemaining = 0;
        if (donor.cooldown_until && new Date(donor.cooldown_until) > new Date()) {
            isInCooldown = true;
            cooldownDaysRemaining = Math.ceil((new Date(donor.cooldown_until) - new Date()) / (1000 * 60 * 60 * 24));
        }

        // 2. Determine which patient blood groups this donor can donate to
        const recipientGroups = getRecipientGroupsForDonor(donorBloodGroup);

        // 3. Query Open Blood Requests matching recipient groups or requests where this donor already responded
        const [requests] = await pool.query(
            `SELECT 
                br.*,
                u.name AS requester_name,
                u.phone AS requester_phone,
                rr.id AS my_response_id,
                rr.response_status AS my_response_status,
                rr.donor_contact_revealed AS is_contact_unlocked,
                rr.notes AS my_response_notes
            FROM blood_requests br
            JOIN users u ON br.requester_id = u.id
            LEFT JOIN request_responses rr ON br.id = rr.request_id AND rr.donor_id = ?
            WHERE ((br.status = 'open' AND br.required_by >= NOW()) OR rr.donor_id = ?)
              AND br.blood_group IN (?)
            ORDER BY 
                CASE WHEN rr.response_status IN ('accepted', 'en_route', 'at_hospital') THEN 0
                     WHEN br.urgency_level = 'critical_sos' THEN 1
                     WHEN br.urgency_level = 'urgent' THEN 2
                     ELSE 3 END,
                br.required_by ASC`,
            [donorUserId, donorUserId, recipientGroups]
        );

        // 4. Format and Apply Two-Way Privacy Shield
        const activeAcceptedStatuses = ['accepted', 'en_route', 'at_hospital', 'completed'];
        const formattedRequests = requests.map(r => {
            const hasAccepted = activeAcceptedStatuses.includes(r.my_response_status);
            const distance = calculateHaversine(donor.latitude, donor.longitude, r.latitude, r.longitude);

            return {
                id: r.id,
                patientName: r.patient_name,
                bloodGroup: r.blood_group,
                componentNeeded: r.component_needed,
                unitsRequired: r.units_required,
                hospitalName: r.hospital_name,
                hospitalCity: r.hospital_city,
                urgencyLevel: r.urgency_level,
                requiredBy: r.required_by,
                hasPrescription: !!r.prescription_url,
                prescriptionUrl: r.prescription_url,
                requesterName: r.requester_name,
                // Privacy Shield: Only reveal requester's direct phone if donor has accepted!
                requesterPhone: hasAccepted ? r.requester_phone : maskPhoneNumber(r.requester_phone),
                isContactUnlocked: hasAccepted,
                distance_km: distance,
                myResponseId: r.my_response_id,
                myResponseStatus: r.my_response_status || 'pending',
                createdAt: r.created_at
            };
        });

        return res.status(200).json({
            success: true,
            hasProfile: true,
            donorBloodGroup,
            canDonateTo: recipientGroups,
            cooldownInfo: {
                isInCooldown,
                cooldownDaysRemaining,
                cooldownUntil: donor.cooldown_until
            },
            total: formattedRequests.length,
            requests: formattedRequests
        });

    } catch (error) {
        console.error('Get Incoming Requests Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving incoming emergency requests.',
            error: error.message
        });
    }
};

/**
 * @desc    Donor responds (Accept / Reject) to an emergency blood request
 * @route   POST /api/responses/respond
 * @access  Private (Donor only)
 */
const respondToRequest = async (req, res) => {
    try {
        const donorUserId = req.user.id;
        const { requestId, action, notes } = req.body;

        if (!requestId || !action) {
            return res.status(400).json({
                success: false,
                message: 'Request ID and action (accepted/rejected) are required.'
            });
        }

        const validActions = ['accepted', 'rejected'];
        if (!validActions.includes(action)) {
            return res.status(400).json({
                success: false,
                message: "Invalid action. Must be 'accepted' or 'rejected'."
            });
        }

        // 1. Verify Request exists and is open
        const [requestRows] = await pool.query(
            `SELECT br.*, u.name AS requester_name, u.phone AS requester_phone 
             FROM blood_requests br
             JOIN users u ON br.requester_id = u.id
             WHERE br.id = ?`,
            [requestId]
        );

        if (requestRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Blood request not found.'
            });
        }

        const bloodRequest = requestRows[0];
        if (bloodRequest.status !== 'open') {
            return res.status(400).json({
                success: false,
                message: `This request is no longer open (Current Status: ${bloodRequest.status}).`
            });
        }

        // Enforce 90-day / component medical cooldown before allowing acceptance
        if (action === 'accepted') {
            const [donorProfiles] = await pool.query(
                'SELECT availability_status, cooldown_until FROM donor_profiles WHERE user_id = ?',
                [donorUserId]
            );
            if (donorProfiles.length > 0) {
                const dp = donorProfiles[0];
                if (dp.cooldown_until && new Date(dp.cooldown_until) > new Date()) {
                    const daysLeft = Math.ceil((new Date(dp.cooldown_until) - new Date()) / (1000 * 60 * 60 * 24));
                    return res.status(400).json({
                        success: false,
                        message: `Medical Safety Cooldown Active: You recently donated blood and have ${daysLeft} day(s) of recovery remaining before your next donation.`
                    });
                }
            }
        }

        // 2. Privacy Shield Flag: Contact revealed ONLY if accepted
        const isContactRevealed = (action === 'accepted');

        // 3. Upsert response into request_responses table
        await pool.query(
            `INSERT INTO request_responses 
                (request_id, donor_id, response_status, donor_contact_revealed, notes)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE 
                response_status = VALUES(response_status),
                donor_contact_revealed = VALUES(donor_contact_revealed),
                notes = VALUES(notes),
                updated_at = CURRENT_TIMESTAMP`,
            [requestId, donorUserId, action, isContactRevealed, notes ? notes.trim() : null]
        );

        // 4. Notify requester via email when donor accepts (non-blocking)
        if (action === 'accepted') {
            notifyRequesterDonorAccepted(requestId, donorUserId).catch(() => {});
        }

        // 5. Fetch Donor's own contact to confirm
        const [donorUser] = await pool.query(
            'SELECT name, phone FROM users WHERE id = ?',
            [donorUserId]
        );

        return res.status(200).json({
            success: true,
            action,
            message: action === 'accepted'
                ? `You have accepted the request for ${bloodRequest.patient_name}! Privacy Shield unlocked.`
                : 'You have declined this request.',
            data: {
                requestId,
                patientName: bloodRequest.patient_name,
                hospitalName: bloodRequest.hospital_name,
                hospitalCity: bloodRequest.hospital_city,
                responseStatus: action,
                isContactUnlocked: isContactRevealed,
                // Reveal Requester's Real Phone on acceptance!
                requesterContact: isContactRevealed ? bloodRequest.requester_phone : maskPhoneNumber(bloodRequest.requester_phone),
                requesterName: bloodRequest.requester_name
            }
        });

    } catch (error) {
        console.error('Respond To Request Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error processing your donation response.',
            error: error.message
        });
    }
};

/**
 * @desc    Get list of donor responses for a specific blood request (Requester view)
 * @route   GET /api/responses/request/:requestId
 * @access  Private (Requester / Owner)
 */
const getResponsesForRequester = async (req, res) => {
    try {
        const requesterId = req.user.id;
        const requestId = req.params.requestId;

        // 1. Verify ownership of the request
        const [requestRows] = await pool.query(
            'SELECT * FROM blood_requests WHERE id = ?',
            [requestId]
        );

        if (requestRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Blood request not found.'
            });
        }

        if (requestRows[0].requester_id !== requesterId) {
            return res.status(403).json({
                success: false,
                message: 'You are not authorized to view responses for this request.'
            });
        }

        // 2. Fetch responses with donor profile info
        const [responses] = await pool.query(
            `SELECT 
                rr.id AS response_id,
                rr.response_status,
                rr.donor_contact_revealed,
                rr.notes,
                rr.created_at AS responded_at,
                u.id AS donor_user_id,
                u.name AS donor_name,
                u.phone AS donor_phone,
                dp.blood_group AS donor_blood_group,
                dp.component_type AS donor_component_type,
                dp.city AS donor_city,
                dp.latitude AS donor_latitude,
                dp.longitude AS donor_longitude,
                dp.total_donations
            FROM request_responses rr
            JOIN users u ON rr.donor_id = u.id
            LEFT JOIN donor_profiles dp ON dp.user_id = u.id
            WHERE rr.request_id = ?
            ORDER BY 
                CASE WHEN rr.response_status IN ('accepted', 'en_route', 'at_hospital', 'completed') THEN 1 ELSE 2 END,
                rr.created_at DESC`,
            [requestId]
        );

        // 3. Format with Privacy Shield: Reveal phone only if donor accepted (or progressed in lifecycle)!
        const activeAcceptedStatuses = ['accepted', 'en_route', 'at_hospital', 'completed'];
        const formatted = responses.map(r => {
            const isAccepted = activeAcceptedStatuses.includes(r.response_status);
            return {
                responseId: r.response_id,
                status: r.response_status,
                notes: r.notes,
                respondedAt: r.responded_at,
                donor: {
                    id: r.donor_user_id,
                    name: r.donor_name,
                    bloodGroup: r.donor_blood_group,
                    city: r.donor_city,
                    componentType: r.donor_component_type,
                    totalDonations: r.total_donations || 0,
                    // Privacy Shield: unmasked only if accepted!
                    phone: isAccepted ? r.donor_phone : maskPhoneNumber(r.donor_phone),
                    isContactRevealed: isAccepted
                }
            };
        });

        return res.status(200).json({
            success: true,
            requestId: parseInt(requestId, 10),
            totalResponses: formatted.length,
            acceptedCount: formatted.filter(r => activeAcceptedStatuses.includes(r.status)).length,
            responses: formatted
        });

    } catch (error) {
        console.error('Get Responses For Requester Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving donor responses.',
            error: error.message
        });
    }
};

/**
 * @desc    Donor updates live transit lifecycle status (en_route -> at_hospital -> completed)
 * @route   PUT /api/responses/:id/status
 * @access  Private (Donor only)
 */
const updateLifecycleStatus = async (req, res) => {
    try {
        const donorUserId = req.user.id;
        const responseId = req.params.id;
        const { status, notes } = req.body;

        const validStatuses = ['accepted', 'en_route', 'at_hospital', 'completed', 'cancelled'];
        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid lifecycle status. Allowed: ${validStatuses.join(', ')}`
            });
        }

        // 1. Verify ownership of response
        const [responseRows] = await pool.query(
            `SELECT rr.*, br.patient_name, br.hospital_name, br.blood_group, br.component_needed, br.units_required 
             FROM request_responses rr
             JOIN blood_requests br ON rr.request_id = br.id
             WHERE rr.id = ?`,
            [responseId]
        );

        if (responseRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Donation response record not found.'
            });
        }

        const currentResponse = responseRows[0];
        if (currentResponse.donor_id !== donorUserId) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized. You can only update your own donation status.'
            });
        }

        if (currentResponse.response_status === 'completed' && status === 'completed') {
            return res.status(400).json({
                success: false,
                message: 'This donation has already been marked as completed.'
            });
        }

        // 2. Perform Status Update
        await pool.query(
            `UPDATE request_responses 
             SET response_status = ?, 
                 notes = COALESCE(?, notes), 
                 updated_at = CURRENT_TIMESTAMP 
             WHERE id = ?`,
            [status, notes ? notes.trim() : null, responseId]
        );

        let extraMessage = '';

        // 3. If marked as 'completed' (Donation Finished & Units Collected)
        if (status === 'completed') {
            // A. Mark blood request as fulfilled
            await pool.query(
                "UPDATE blood_requests SET status = 'fulfilled' WHERE id = ?",
                [currentResponse.request_id]
            );

            // B. Generate unique certificate ID and insert into donation_history table
            const certificateId = `BC-CERT-${Date.now()}-${donorUserId}-${currentResponse.request_id}`;
            await pool.query(
                `INSERT INTO donation_history 
                    (donor_id, request_id, hospital_name, blood_group, component_donated, units_donated, certificate_id, donated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
                [
                    donorUserId,
                    currentResponse.request_id,
                    currentResponse.hospital_name,
                    currentResponse.blood_group,
                    currentResponse.component_needed || 'whole_blood',
                    currentResponse.units_required || 1,
                    certificateId
                ]
            );

            // C. Increment donor total_donations, record last_donated_at, and lock mandatory medical cooldown
            const cooldownDays = ['platelets', 'plasma'].includes(currentResponse.component_needed) ? 14 : 90;
            await pool.query(
                `UPDATE donor_profiles 
                 SET total_donations = total_donations + 1, 
                     last_donated_at = NOW(),
                     cooldown_until = DATE_ADD(NOW(), INTERVAL ? DAY),
                     availability_status = 'cooldown'
                 WHERE user_id = ?`,
                [cooldownDays, donorUserId]
            );

            extraMessage = ` Donation recorded in your history (Certificate ID: ${certificateId}) and request marked as FULFILLED! A ${cooldownDays}-day medical recovery cooldown is now active.`;

            // D. Send confirmation email with certificate ID to donor (non-blocking)
            notifyDonorDonationCompleted(currentResponse.request_id, donorUserId, certificateId).catch(() => {});
        }

        const statusDescriptions = {
            'accepted': 'Confirmed acceptance to donate.',
            'en_route': 'Donor is on the way (En Route) to the hospital.',
            'at_hospital': 'Donor has arrived at the hospital / blood bank ward.',
            'completed': 'Blood donation successfully completed!',
            'cancelled': 'Donation cancelled.'
        };

        return res.status(200).json({
            success: true,
            status,
            message: `Status updated to ${status.toUpperCase()}!${extraMessage}`,
            description: statusDescriptions[status] || status,
            requestId: currentResponse.request_id,
            responseId: parseInt(responseId, 10)
        });

    } catch (error) {
        console.error('Update Lifecycle Status Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error updating donation lifecycle status.',
            error: error.message
        });
    }
};

/**
 * @desc    Get real-time lifecycle tracking details for a request (both parties)
 * @route   GET /api/responses/track/:requestId
 * @access  Private (Requester or Donor)
 */
const getLifecycleTracking = async (req, res) => {
    try {
        const requestId = req.params.requestId;

        // Fetch request info
        const [requestRows] = await pool.query(
            `SELECT br.*, u.name AS requester_name, u.phone AS requester_phone 
             FROM blood_requests br
             JOIN users u ON br.requester_id = u.id
             WHERE br.id = ?`,
            [requestId]
        );

        if (requestRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Blood request not found.'
            });
        }

        const r = requestRows[0];

        // Fetch responses
        const [responses] = await pool.query(
            `SELECT 
                rr.*,
                u.name AS donor_name,
                u.phone AS donor_phone,
                dp.blood_group AS donor_blood_group,
                dp.city AS donor_city,
                dp.total_donations
             FROM request_responses rr
             JOIN users u ON rr.donor_id = u.id
             LEFT JOIN donor_profiles dp ON dp.user_id = u.id
             WHERE rr.request_id = ?`,
            [requestId]
        );

        return res.status(200).json({
            success: true,
            request: {
                id: r.id,
                patientName: r.patient_name,
                bloodGroup: r.blood_group,
                componentNeeded: r.component_needed,
                unitsRequired: r.units_required,
                hospitalName: r.hospital_name,
                hospitalCity: r.hospital_city,
                urgencyLevel: r.urgency_level,
                status: r.status,
                requiredBy: r.required_by
            },
            responses: responses.map(resp => ({
                id: resp.id,
                donorId: resp.donor_id,
                donorName: resp.donor_name,
                donorBloodGroup: resp.donor_blood_group,
                donorPhone: resp.donor_contact_revealed ? resp.donor_phone : maskPhoneNumber(resp.donor_phone),
                status: resp.response_status,
                notes: resp.notes,
                updatedAt: resp.updated_at
            }))
        });

    } catch (error) {
        console.error('Get Lifecycle Tracking Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving lifecycle tracking.',
            error: error.message
        });
    }
};

module.exports = {
    getIncomingRequestsForDonor,
    respondToRequest,
    getResponsesForRequester,
    updateLifecycleStatus,
    getLifecycleTracking
};
