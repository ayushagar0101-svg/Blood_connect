const { pool } = require('../config/db');
const { ensureNotificationTable, broadcastSosForRequest } = require('../utils/notificationService');

/**
 * @desc    Create a new Emergency Blood Request
 * @route   POST /api/requests
 * @access  Private (Requester / Donor / Hospital)
 */
const createRequest = async (req, res) => {
    try {
        const requesterId = req.user.id;
        const {
            patient_name,
            blood_group,
            component_needed,
            units_required,
            hospital_name,
            hospital_city,
            latitude,
            longitude,
            urgency_level,
            required_by,
            notes
        } = req.body;

        // 1. Mandatory Fields Validation
        if (!patient_name || !blood_group || !units_required || !hospital_name || !hospital_city || !required_by) {
            return res.status(400).json({
                success: false,
                message: 'Patient name, blood group, units, hospital name, city, and required-by date are required.'
            });
        }

        // Validate Blood Group
        const validBloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Bombay'];
        if (!validBloodGroups.includes(blood_group)) {
            return res.status(400).json({
                success: false,
                message: `Invalid blood group. Supported groups: ${validBloodGroups.join(', ')}`
            });
        }

        // Validate Units (1 to 10 units)
        const units = parseInt(units_required, 10);
        if (isNaN(units) || units < 1 || units > 10) {
            return res.status(400).json({
                success: false,
                message: 'Units required must be between 1 and 10.'
            });
        }

        // Validate Urgency Level
        const validUrgency = ['normal', 'urgent', 'critical_sos'];
        const urgency = validUrgency.includes(urgency_level) ? urgency_level : 'normal';

        // Validate Component
        const validComponents = ['whole_blood', 'platelets', 'plasma'];
        const component = validComponents.includes(component_needed) ? component_needed : 'whole_blood';

        // Prescription File (If uploaded)
        let prescriptionUrl = null;
        if (req.file) {
            prescriptionUrl = `/uploads/prescriptions/${req.file.filename}`;
        }

        // Coordinates
        const lat = latitude ? parseFloat(latitude) : null;
        const lng = longitude ? parseFloat(longitude) : null;

        // 2. Insert Blood Request into Database
        const [result] = await pool.query(
            `INSERT INTO blood_requests 
            (requester_id, patient_name, blood_group, component_needed, units_required, 
             hospital_name, hospital_city, latitude, longitude, urgency_level, 
             prescription_url, status, required_by) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
            [
                requesterId,
                patient_name.trim(),
                blood_group,
                component,
                units,
                hospital_name.trim(),
                hospital_city.trim(),
                lat,
                lng,
                urgency,
                prescriptionUrl,
                required_by
            ]
        );

        // 3. Automatically broadcast SOS Email Alert for urgent / critical_sos requests
        let notificationsSent = 0;
        let broadcastDetails = null;
        if (urgency === 'critical_sos' || urgency === 'urgent') {
            try {
                broadcastDetails = await broadcastSosForRequest(result.insertId, 25);
                notificationsSent = broadcastDetails.notifiedCount || 0;
            } catch (notifyErr) {
                console.error('Auto SOS broadcast error:', notifyErr.message);
            }
        }

        return res.status(201).json({
            success: true,
            message: urgency === 'critical_sos' 
                ? `CRITICAL SOS Blood Request broadcasted! Notified ${notificationsSent} compatible nearby donor(s).` 
                : urgency === 'urgent'
                    ? `Urgent Blood Request created! Notified ${notificationsSent} compatible nearby donor(s).`
                    : 'Blood Request created successfully!',
            data: {
                requestId: result.insertId,
                patient_name: patient_name.trim(),
                blood_group,
                component_needed: component,
                units_required: units,
                hospital_name: hospital_name.trim(),
                hospital_city: hospital_city.trim(),
                urgency_level: urgency,
                prescription_url: prescriptionUrl,
                status: 'open',
                required_by,
                notificationsSent
            }
        });

    } catch (error) {
        console.error('Create Blood Request Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error while creating blood request.',
            error: error.message
        });
    }
};

/**
 * @desc    Get all requests created by the authenticated requester
 * @route   GET /api/requests/my-requests
 * @access  Private
 */
const getMyRequests = async (req, res) => {
    try {
        await ensureNotificationTable();
        const requesterId = req.user.id;

        const [requests] = await pool.query(
            `SELECT 
                br.*,
                COUNT(DISTINCT rr.id) AS total_responses,
                SUM(CASE WHEN rr.response_status IN ('accepted', 'en_route', 'at_hospital', 'completed') THEN 1 ELSE 0 END) AS accepted_responses,
                (SELECT COUNT(*) FROM notification_logs nl WHERE nl.request_id = br.id AND nl.event_type = 'sos_broadcast') AS notifications_sent
            FROM blood_requests br
            LEFT JOIN request_responses rr ON br.id = rr.request_id
            WHERE br.requester_id = ?
            GROUP BY br.id
            ORDER BY br.created_at DESC`,
            [requesterId]
        );

        return res.status(200).json({
            success: true,
            total: requests.length,
            requests: requests.map(r => ({
                id: r.id,
                patientName: r.patient_name,
                bloodGroup: r.blood_group,
                componentNeeded: r.component_needed,
                unitsRequired: r.units_required,
                hospitalName: r.hospital_name,
                hospitalCity: r.hospital_city,
                latitude: r.latitude,
                longitude: r.longitude,
                urgencyLevel: r.urgency_level,
                prescriptionUrl: r.prescription_url,
                status: r.status,
                requiredBy: r.required_by,
                totalResponses: parseInt(r.total_responses, 10) || 0,
                acceptedResponses: parseInt(r.accepted_responses, 10) || 0,
                notificationsSent: parseInt(r.notifications_sent, 10) || 0,
                createdAt: r.created_at
            }))
        });

    } catch (error) {
        console.error('Get My Requests Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving your requests.',
            error: error.message
        });
    }
};

/**
 * @desc    Get public active emergency requests (for Donor Board / SOS feed)
 * @route   GET /api/requests/public
 * @access  Public
 */
const getPublicEmergencyRequests = async (req, res) => {
    try {
        const [requests] = await pool.query(
            `SELECT 
                br.id,
                br.patient_name,
                br.blood_group,
                br.component_needed,
                br.units_required,
                br.hospital_name,
                br.hospital_city,
                br.latitude,
                br.longitude,
                br.urgency_level,
                br.prescription_url IS NOT NULL AS has_prescription,
                br.status,
                br.required_by,
                br.created_at,
                u.name AS requester_name
            FROM blood_requests br
            JOIN users u ON br.requester_id = u.id
            WHERE br.status = 'open'
            ORDER BY 
                CASE WHEN br.urgency_level = 'critical_sos' THEN 1
                     WHEN br.urgency_level = 'urgent' THEN 2
                     ELSE 3 END,
                br.required_by ASC
            LIMIT 20`
        );

        return res.status(200).json({
            success: true,
            total: requests.length,
            requests: requests.map(r => ({
                id: r.id,
                patientName: r.patient_name,
                bloodGroup: r.blood_group,
                componentNeeded: r.component_needed,
                unitsRequired: r.units_required,
                hospitalName: r.hospital_name,
                hospitalCity: r.hospital_city,
                urgencyLevel: r.urgency_level,
                hasPrescription: !!r.has_prescription,
                status: r.status,
                requiredBy: r.required_by,
                requesterName: r.requester_name,
                createdAt: r.created_at
            }))
        });

    } catch (error) {
        console.error('Get Public Requests Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving emergency requests.',
            error: error.message
        });
    }
};

/**
 * @desc    Get request by ID
 * @route   GET /api/requests/:id
 * @access  Private
 */
const getRequestById = async (req, res) => {
    try {
        const requestId = req.params.id;

        const [rows] = await pool.query(
            `SELECT 
                br.*,
                u.name AS requester_name,
                u.phone AS requester_phone
            FROM blood_requests br
            JOIN users u ON br.requester_id = u.id
            WHERE br.id = ?`,
            [requestId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Blood request not found.'
            });
        }

        const r = rows[0];
        return res.status(200).json({
            success: true,
            request: {
                id: r.id,
                requesterId: r.requester_id,
                requesterName: r.requester_name,
                patientName: r.patient_name,
                bloodGroup: r.blood_group,
                componentNeeded: r.component_needed,
                unitsRequired: r.units_required,
                hospitalName: r.hospital_name,
                hospitalCity: r.hospital_city,
                latitude: r.latitude,
                longitude: r.longitude,
                urgencyLevel: r.urgency_level,
                prescriptionUrl: r.prescription_url,
                status: r.status,
                requiredBy: r.required_by,
                createdAt: r.created_at
            }
        });

    } catch (error) {
        console.error('Get Request By ID Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving request details.',
            error: error.message
        });
    }
};

/**
 * @desc    Cancel a blood request
 * @route   PUT /api/requests/:id/cancel
 * @access  Private (Owner only)
 */
const cancelRequest = async (req, res) => {
    try {
        const requestId = req.params.id;
        const requesterId = req.user.id;

        // Verify ownership
        const [rows] = await pool.query(
            'SELECT id, requester_id, status FROM blood_requests WHERE id = ?',
            [requestId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Blood request not found.'
            });
        }

        if (rows[0].requester_id !== requesterId) {
            return res.status(403).json({
                success: false,
                message: 'You are not authorized to cancel this request.'
            });
        }

        if (rows[0].status === 'fulfilled') {
            return res.status(400).json({
                success: false,
                message: 'Cannot cancel a request that has already been fulfilled.'
            });
        }

        await pool.query(
            "UPDATE blood_requests SET status = 'cancelled' WHERE id = ?",
            [requestId]
        );

        return res.status(200).json({
            success: true,
            message: 'Blood request has been cancelled successfully.'
        });

    } catch (error) {
        console.error('Cancel Request Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error while cancelling blood request.',
            error: error.message
        });
    }
};

module.exports = {
    createRequest,
    getMyRequests,
    getPublicEmergencyRequests,
    getRequestById,
    cancelRequest
};
