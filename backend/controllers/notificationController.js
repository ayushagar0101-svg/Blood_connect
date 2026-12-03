const { pool } = require('../config/db');
const { ensureNotificationTable, broadcastSosForRequest } = require('../utils/notificationService');

/**
 * @desc    Manually trigger/re-broadcast SOS email alerts to nearby compatible donors
 * @route   POST /api/notifications/sos/:requestId
 * @access  Private (Request Owner)
 */
const triggerSosBroadcast = async (req, res) => {
    try {
        const requesterId = req.user.id;
        const requestId = req.params.requestId;
        const radiusKm = req.body?.radiusKm ? parseFloat(req.body.radiusKm) : 25;

        const [rows] = await pool.query(
            'SELECT id, requester_id, status FROM blood_requests WHERE id = ?',
            [requestId]
        );

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Blood request not found.' });
        }

        if (rows[0].requester_id !== requesterId) {
            return res.status(403).json({ success: false, message: 'Only the requester can broadcast alerts for this request.' });
        }

        if (rows[0].status !== 'open') {
            return res.status(400).json({
                success: false,
                message: `Cannot broadcast alerts for a request with status '${rows[0].status}'.`
            });
        }

        const result = await broadcastSosForRequest(requestId, isNaN(radiusKm) ? 25 : radiusKm);

        return res.status(200).json({
            success: true,
            message: result.notifiedCount > 0
                ? `SOS Alert broadcasted to ${result.notifiedCount} compatible nearby donor(s)!`
                : 'No additional eligible donors found in radius right now.',
            data: result
        });
    } catch (error) {
        console.error('Trigger SOS Broadcast Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error broadcasting SOS alerts.',
            error: error.message
        });
    }
};

/**
 * @desc    Get notification delivery logs for a specific request
 * @route   GET /api/notifications/request/:requestId
 * @access  Private (Request Owner)
 */
const getRequestNotificationLogs = async (req, res) => {
    try {
        await ensureNotificationTable();
        const requesterId = req.user.id;
        const requestId = req.params.requestId;

        const [reqRows] = await pool.query(
            'SELECT id, requester_id FROM blood_requests WHERE id = ?',
            [requestId]
        );

        if (reqRows.length === 0) {
            return res.status(404).json({ success: false, message: 'Blood request not found.' });
        }

        if (reqRows[0].requester_id !== requesterId) {
            return res.status(403).json({ success: false, message: 'Unauthorized to view alert logs for this request.' });
        }

        const [logs] = await pool.query(
            `SELECT nl.*, u.name AS recipient_name
             FROM notification_logs nl
             JOIN users u ON nl.recipient_user_id = u.id
             WHERE nl.request_id = ?
             ORDER BY nl.created_at DESC`,
            [requestId]
        );

        return res.status(200).json({
            success: true,
            requestId: parseInt(requestId, 10),
            total: logs.length,
            logs
        });
    } catch (error) {
        console.error('Get Request Notification Logs Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error loading notification logs.',
            error: error.message
        });
    }
};

/**
 * @desc    Get notifications received by the logged-in user
 * @route   GET /api/notifications/my-logs
 * @access  Private
 */
const getMyNotificationLogs = async (req, res) => {
    try {
        await ensureNotificationTable();
        const userId = req.user.id;

        const [logs] = await pool.query(
            `SELECT nl.*, br.patient_name, br.blood_group, br.hospital_name
             FROM notification_logs nl
             LEFT JOIN blood_requests br ON nl.request_id = br.id
             WHERE nl.recipient_user_id = ?
             ORDER BY nl.created_at DESC
             LIMIT 25`,
            [userId]
        );

        return res.status(200).json({
            success: true,
            total: logs.length,
            logs
        });
    } catch (error) {
        console.error('Get My Notification Logs Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving your notifications.',
            error: error.message
        });
    }
};

module.exports = {
    triggerSosBroadcast,
    getRequestNotificationLogs,
    getMyNotificationLogs
};
