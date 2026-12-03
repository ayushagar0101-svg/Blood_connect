const { pool } = require('../config/db');
const { getCompatibleDonors } = require('./compatibility');
const { sendEmail } = require('./mailer');

let tableEnsured = false;

/**
 * Ensures notification_logs table exists without requiring manual DB re-init
 */
const ensureNotificationTable = async () => {
    if (tableEnsured) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS notification_logs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            request_id INT NULL,
            recipient_user_id INT NOT NULL,
            recipient_email VARCHAR(150) NOT NULL,
            event_type ENUM('sos_broadcast', 'donor_accepted', 'donation_completed') NOT NULL,
            subject VARCHAR(255) NOT NULL,
            delivery_mode ENUM('smtp', 'ethereal', 'local_audit') DEFAULT 'local_audit',
            status ENUM('sent', 'failed') DEFAULT 'sent',
            preview_url VARCHAR(500) NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (request_id) REFERENCES blood_requests(id) ON DELETE CASCADE,
            FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE,
            INDEX idx_notif_req (request_id),
            INDEX idx_notif_user (recipient_user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    tableEnsured = true;
};

/**
 * Haversine distance helper in kilometers
 */
const haversineKm = (lat1, lon1, lat2, lon2) => {
    if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return parseFloat((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
};

/**
 * Persists notification audit record in notification_logs
 */
const logNotification = async ({ requestId, recipientUserId, recipientEmail, eventType, subject, deliveryMode, status, previewUrl }) => {
    await ensureNotificationTable();
    await pool.query(
        `INSERT INTO notification_logs
         (request_id, recipient_user_id, recipient_email, event_type, subject, delivery_mode, status, preview_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [requestId || null, recipientUserId, recipientEmail, eventType, subject, deliveryMode || 'local_audit', status || 'sent', previewUrl || null]
    );
};

/**
 * Broadcasts SOS email alert to all clinically compatible, available, non-cooldown donors nearby
 */
const broadcastSosForRequest = async (requestId, radiusKm = 25) => {
    await ensureNotificationTable();

    const [reqRows] = await pool.query(
        `SELECT br.*, u.name AS requester_name
         FROM blood_requests br
         JOIN users u ON br.requester_id = u.id
         WHERE br.id = ?`,
        [requestId]
    );

    if (reqRows.length === 0) {
        return { requestId, notifiedCount: 0, donorsNotified: [], reason: 'Request not found' };
    }

    const request = reqRows[0];
    const compatibleGroups = getCompatibleDonors(request.blood_group);

    // Find available, eligible, non-cooldown donors matching blood group and component
    const [candidates] = await pool.query(
        `SELECT dp.user_id, dp.blood_group, dp.component_type, dp.city, dp.latitude, dp.longitude,
                u.name, u.email
         FROM donor_profiles dp
         JOIN users u ON dp.user_id = u.id
         WHERE dp.blood_group IN (?)
           AND dp.availability_status = 'available'
           AND (dp.cooldown_until IS NULL OR dp.cooldown_until <= NOW())
           AND (dp.component_type = ? OR dp.component_type = 'all')
           AND u.id != ?`,
        [compatibleGroups, request.component_needed || 'whole_blood', request.requester_id]
    );

    // Proximity filtering: within radiusKm if coordinates exist, or matching city
    const eligibleDonors = candidates
        .map(d => ({
            ...d,
            distanceKm: haversineKm(request.latitude, request.longitude, d.latitude, d.longitude)
        }))
        .filter(d => {
            if (d.distanceKm !== null) return d.distanceKm <= radiusKm;
            return !request.hospital_city || !d.city ||
                d.city.toLowerCase().includes(request.hospital_city.toLowerCase()) ||
                request.hospital_city.toLowerCase().includes(d.city.toLowerCase());
        })
        .sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));

    const urgencyLabel = request.urgency_level === 'critical_sos'
        ? 'CRITICAL SOS'
        : request.urgency_level === 'urgent'
            ? 'URGENT'
            : 'EMERGENCY';

    const portalUrl = `${process.env.CLIENT_URL || 'http://localhost:5000'}/donor/dashboard.html`;
    const donorsNotified = [];

    for (const donor of eligibleDonors) {
        const distanceLine = donor.distanceKm !== null ? `${donor.distanceKm} km from you` : `${request.hospital_city}`;
        const subject = `[${urgencyLabel}] ${request.blood_group} Blood Needed at ${request.hospital_name}, ${request.hospital_city}`;
        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #E5E7EB; border-radius: 8px; overflow: hidden;">
                <div style="background: #C8102E; color: #FFFFFF; padding: 18px 22px;">
                    <h2 style="margin: 0; font-size: 18px;">BloodConnect ${urgencyLabel} Alert</h2>
                </div>
                <div style="padding: 22px; color: #1F2937; font-size: 14px; line-height: 1.6;">
                    <p>Dear <strong>${donor.name}</strong>,</p>
                    <p>A patient needs <strong>${request.blood_group}</strong> (${request.component_needed.replace('_', ' ').toUpperCase()}, <strong>${request.units_required} unit(s)</strong>) urgently.</p>
                    <div style="background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 6px; padding: 12px 14px; margin: 14px 0;">
                        <div><strong>Patient:</strong> ${request.patient_name}</div>
                        <div><strong>Hospital:</strong> ${request.hospital_name}, ${request.hospital_city} (${distanceLine})</div>
                        <div><strong>Needed Before:</strong> ${new Date(request.required_by).toLocaleString()}</div>
                    </div>
                    <p>Your mobile number stays protected by our Privacy Shield until you choose to accept.</p>
                    <a href="${portalUrl}" style="display: inline-block; background: #C8102E; color: #FFFFFF; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: bold;">
                        Open Donor Portal to Respond
                    </a>
                </div>
            </div>
        `;

        const result = await sendEmail({ to: donor.email, subject, html });
        await logNotification({
            requestId: request.id,
            recipientUserId: donor.user_id,
            recipientEmail: donor.email,
            eventType: 'sos_broadcast',
            subject,
            deliveryMode: result.mode,
            status: result.success ? 'sent' : 'failed',
            previewUrl: result.previewUrl
        });

        donorsNotified.push({
            userId: donor.user_id,
            name: donor.name,
            email: donor.email,
            bloodGroup: donor.blood_group,
            distanceKm: donor.distanceKm,
            status: result.success ? 'sent' : 'failed',
            deliveryMode: result.mode,
            previewUrl: result.previewUrl
        });
    }

    return {
        requestId: request.id,
        notifiedCount: donorsNotified.filter(d => d.status === 'sent').length,
        donorsNotified
    };
};

/**
 * Notifies requester via email when a compatible donor accepts their blood request
 */
const notifyRequesterDonorAccepted = async (requestId, donorUserId) => {
    try {
        const [rows] = await pool.query(
            `SELECT br.id, br.patient_name, br.blood_group, br.hospital_name,
                    req_u.id AS requester_id, req_u.name AS requester_name, req_u.email AS requester_email,
                    don_u.name AS donor_name, don_u.phone AS donor_phone
             FROM blood_requests br
             JOIN users req_u ON br.requester_id = req_u.id
             JOIN users don_u ON don_u.id = ?
             WHERE br.id = ?`,
            [donorUserId, requestId]
        );
        if (rows.length === 0) return;

        const r = rows[0];
        const subject = `Donor Confirmed: ${r.donor_name} accepted your ${r.blood_group} request for ${r.patient_name}`;
        const html = `
            <p>Dear <strong>${r.requester_name}</strong>,</p>
            <p>Great news! Voluntary donor <strong>${r.donor_name}</strong> has accepted your emergency blood request for <strong>${r.patient_name} (${r.blood_group})</strong> at <strong>${r.hospital_name}</strong>.</p>
            <p>Privacy Shield is now unlocked. Direct Contact: <strong>${r.donor_phone}</strong></p>
        `;
        const res = await sendEmail({ to: r.requester_email, subject, html });
        await logNotification({
            requestId: r.id,
            recipientUserId: r.requester_id,
            recipientEmail: r.requester_email,
            eventType: 'donor_accepted',
            subject,
            deliveryMode: res.mode,
            status: res.success ? 'sent' : 'failed',
            previewUrl: res.previewUrl
        });
    } catch (err) {
        console.error('notifyRequesterDonorAccepted failed:', err.message);
    }
};

/**
 * Sends thank-you and certificate confirmation email to donor on completion
 */
const notifyDonorDonationCompleted = async (requestId, donorUserId, certificateId) => {
    try {
        const [rows] = await pool.query(
            `SELECT br.id, br.patient_name, br.blood_group, br.hospital_name,
                    u.name AS donor_name, u.email AS donor_email
             FROM blood_requests br
             JOIN users u ON u.id = ?
             WHERE br.id = ?`,
            [donorUserId, requestId]
        );
        if (rows.length === 0) return;

        const r = rows[0];
        const subject = `Thank You for Saving a Life! Certificate ID: ${certificateId}`;
        const html = `
            <p>Dear <strong>${r.donor_name}</strong>,</p>
            <p>Your voluntary blood donation (${r.blood_group}) at <strong>${r.hospital_name}</strong> for patient <strong>${r.patient_name}</strong> is complete.</p>
            <p><strong>Verification Certificate ID:</strong> ${certificateId}</p>
            <p>A mandatory recovery cooldown is now active to protect your health.</p>
        `;
        const res = await sendEmail({ to: r.donor_email, subject, html });
        await logNotification({
            requestId: r.id,
            recipientUserId: donorUserId,
            recipientEmail: r.donor_email,
            eventType: 'donation_completed',
            subject,
            deliveryMode: res.mode,
            status: res.success ? 'sent' : 'failed',
            previewUrl: res.previewUrl
        });
    } catch (err) {
        console.error('notifyDonorDonationCompleted failed:', err.message);
    }
};

module.exports = {
    ensureNotificationTable,
    broadcastSosForRequest,
    notifyRequesterDonorAccepted,
    notifyDonorDonationCompleted
};
