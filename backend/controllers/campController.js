const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

let campTablesReady = false;

/**
 * Ensures camp_pledges & blood_banks tables exist and seeds initial verified directory entries if empty
 */
const ensureCampTablesAndSeed = async () => {
    if (campTablesReady) return;

    await pool.query(`
        CREATE TABLE IF NOT EXISTS camp_pledges (
            id INT AUTO_INCREMENT PRIMARY KEY,
            camp_id INT NOT NULL,
            user_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (camp_id) REFERENCES camps(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            UNIQUE KEY unique_camp_user (camp_id, user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS blood_banks (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(160) NOT NULL,
            category ENUM('Government', 'Charitable', 'Hospital') DEFAULT 'Hospital',
            city VARCHAR(100) NOT NULL,
            address VARCHAR(255) NOT NULL,
            helpline_phone VARCHAR(30) NOT NULL,
            components_available VARCHAR(255) DEFAULT 'Whole Blood, PRBC, Platelets, FFP',
            is_24x7 BOOLEAN DEFAULT TRUE,
            license_number VARCHAR(80) NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_bb_city (city)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Seed verified blood banks if empty
    const [[bbCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM blood_banks');
    if ((bbCount?.cnt || 0) === 0) {
        const seedBanks = [
            ['J.A. Group of Hospitals Regional Blood Bank', 'Government', 'Gwalior', 'Lashkar Medical College Campus, Gwalior', '0751-2403200', 'Whole Blood, PRBC, Platelets, FFP', 1, 'MP/GWL/BB-014'],
            ['Birla Institute & Red Cross Blood Center', 'Charitable', 'Gwalior', 'Surya Mandir Road, Morar, Gwalior', '0751-2462800', 'Whole Blood, SDP Platelets, Plasma', 1, 'MP/GWL/BB-029'],
            ['Apollo Spectra Transfusion Blood Bank', 'Hospital', 'Gwalior', 'Vikas Nagar, Lashkar, Gwalior', '0751-2454600', 'Whole Blood, PRBC, Apheresis Platelets', 1, 'MP/GWL/BB-041'],
            ['AIIMS Central Blood Bank Facility', 'Government', 'Delhi', 'Ansari Nagar East, New Delhi', '011-26593726', 'All Components (RBC, SDP, Cryo, FFP)', 1, 'DL/AIIMS/BB-001'],
            ['SMS Medical College Blood Bank', 'Government', 'Jaipur', 'JLN Marg, Ashok Nagar, Jaipur', '0141-2518222', 'Whole Blood, PRBC, Platelets, FFP', 1, 'RJ/JPR/BB-007']
        ];
        await pool.query(
            `INSERT INTO blood_banks (name, category, city, address, helpline_phone, components_available, is_24x7, license_number)
             VALUES ?`,
            [seedBanks]
        );
    }

    // Seed initial upcoming camps if camps table is empty
    const [[campCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM camps');
    if ((campCount?.cnt || 0) === 0) {
        const [users] = await pool.query('SELECT id FROM users ORDER BY id ASC LIMIT 1');
        if (users.length > 0) {
            const organizerId = users[0].id;
            await pool.query(
                `INSERT INTO camps (organizer_id, title, venue, city, camp_date, start_time, end_time, contact_phone, description)
                 VALUES
                 (?, 'Mega Voluntary Blood Donation Drive', 'ITM University Main Auditorium, Sithouli', 'Gwalior', DATE_ADD(CURDATE(), INTERVAL 7 DAY), '09:30:00', '16:30:00', '9889040468', 'Open community blood drive organized in collaboration with District Hospital Blood Bank. Light refreshments and digital certificates provided.'),
                 (?, 'Youth Red Cross Emergency Component Camp', 'J.A. Hospital Community Hall, Lashkar', 'Gwalior', DATE_ADD(CURDATE(), INTERVAL 14 DAY), '10:00:00', '17:00:00', '6388091699', 'Dedicated voluntary whole blood & platelet awareness camp supporting thalassemia and trauma care units.')`,
                [organizerId, organizerId]
            );
        }
    }

    campTablesReady = true;
};

/**
 * Optional auth extraction for public GET endpoints so logged-in users see their pledge state
 */
const extractOptionalUserId = (req) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'bloodconnect_super_secret_jwt_key_2026');
        return decoded.id || null;
    } catch {
        return null;
    }
};

/**
 * @desc    List upcoming blood donation camps with optional city filter
 * @route   GET /api/camps
 * @access  Public
 */
const getCamps = async (req, res) => {
    try {
        await ensureCampTablesAndSeed();
        const { city, includePast } = req.query;
        const currentUserId = extractOptionalUserId(req);

        let query = `
            SELECT c.*,
                   u.name AS organizer_name,
                   COUNT(DISTINCT cp.id) AS pledge_count,
                   MAX(CASE WHEN cp.user_id = ? THEN 1 ELSE 0 END) AS user_has_pledged
            FROM camps c
            JOIN users u ON c.organizer_id = u.id
            LEFT JOIN camp_pledges cp ON cp.camp_id = c.id
            WHERE 1=1
        `;
        const params = [currentUserId || 0];

        if (includePast !== '1') {
            query += ` AND c.camp_date >= CURDATE()`;
        }

        if (city && city.trim()) {
            query += ` AND LOWER(c.city) LIKE LOWER(?)`;
            params.push(`%${city.trim()}%`);
        }

        query += ` GROUP BY c.id ORDER BY c.camp_date ASC, c.start_time ASC`;

        const [rows] = await pool.query(query, params);

        return res.status(200).json({
            success: true,
            total: rows.length,
            camps: rows.map(c => ({
                id: c.id,
                organizerId: c.organizer_id,
                organizerName: c.organizer_name,
                title: c.title,
                venue: c.venue,
                city: c.city,
                campDate: c.camp_date,
                startTime: c.start_time,
                endTime: c.end_time,
                contactPhone: c.contact_phone,
                description: c.description,
                pledgeCount: parseInt(c.pledge_count, 10) || 0,
                userHasPledged: !!c.user_has_pledged,
                isOwner: currentUserId ? c.organizer_id === currentUserId : false
            }))
        });
    } catch (error) {
        console.error('Get Camps Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving blood donation camps.',
            error: error.message
        });
    }
};

/**
 * @desc    Host / Create a new Blood Donation Camp
 * @route   POST /api/camps
 * @access  Private
 */
const createCamp = async (req, res) => {
    try {
        await ensureCampTablesAndSeed();
        const organizerId = req.user.id;
        const { title, venue, city, camp_date, start_time, end_time, contact_phone, description } = req.body;

        if (!title || !venue || !city || !camp_date || !start_time || !end_time || !contact_phone) {
            return res.status(400).json({
                success: false,
                message: 'Title, venue, city, date, start time, end time, and contact phone are required.'
            });
        }

        const [result] = await pool.query(
            `INSERT INTO camps (organizer_id, title, venue, city, camp_date, start_time, end_time, contact_phone, description)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                organizerId,
                title.trim(),
                venue.trim(),
                city.trim(),
                camp_date,
                start_time,
                end_time,
                contact_phone.trim(),
                description ? description.trim() : null
            ]
        );

        return res.status(201).json({
            success: true,
            message: 'Blood donation camp published successfully!',
            data: {
                campId: result.insertId,
                title: title.trim(),
                city: city.trim(),
                camp_date
            }
        });
    } catch (error) {
        console.error('Create Camp Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error creating blood donation camp.',
            error: error.message
        });
    }
};

/**
 * @desc    Toggle pledge/RSVP attendance for a blood donation camp
 * @route   POST /api/camps/:id/pledge
 * @access  Private
 */
const pledgeCamp = async (req, res) => {
    try {
        await ensureCampTablesAndSeed();
        const campId = req.params.id;
        const userId = req.user.id;

        const [campRows] = await pool.query('SELECT id, title FROM camps WHERE id = ?', [campId]);
        if (campRows.length === 0) {
            return res.status(404).json({ success: false, message: 'Donation camp not found.' });
        }

        const [existing] = await pool.query(
            'SELECT id FROM camp_pledges WHERE camp_id = ? AND user_id = ?',
            [campId, userId]
        );

        let pledged = false;
        if (existing.length > 0) {
            await pool.query('DELETE FROM camp_pledges WHERE camp_id = ? AND user_id = ?', [campId, userId]);
            pledged = false;
        } else {
            await pool.query('INSERT INTO camp_pledges (camp_id, user_id) VALUES (?, ?)', [campId, userId]);
            pledged = true;
        }

        const [[countRow]] = await pool.query(
            'SELECT COUNT(*) AS cnt FROM camp_pledges WHERE camp_id = ?',
            [campId]
        );

        return res.status(200).json({
            success: true,
            pledged,
            pledgeCount: parseInt(countRow?.cnt, 10) || 0,
            message: pledged
                ? `Thank you! You are pledged to attend "${campRows[0].title}".`
                : `Attendance pledge removed for "${campRows[0].title}".`
        });
    } catch (error) {
        console.error('Pledge Camp Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error updating camp pledge.',
            error: error.message
        });
    }
};

/**
 * @desc    Delete a blood donation camp (Organizer or Admin only)
 * @route   DELETE /api/camps/:id
 * @access  Private
 */
const deleteCamp = async (req, res) => {
    try {
        await ensureCampTablesAndSeed();
        const campId = req.params.id;
        const userId = req.user.id;

        const [rows] = await pool.query('SELECT id, organizer_id FROM camps WHERE id = ?', [campId]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Camp not found.' });
        }

        if (rows[0].organizer_id !== userId && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Only the camp organizer can remove this camp.' });
        }

        await pool.query('DELETE FROM camps WHERE id = ?', [campId]);

        return res.status(200).json({
            success: true,
            message: 'Blood donation camp deleted successfully.'
        });
    } catch (error) {
        console.error('Delete Camp Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error deleting camp.',
            error: error.message
        });
    }
};

/**
 * @desc    Get Verified Blood Banks Directory with optional city filter
 * @route   GET /api/camps/blood-banks
 * @access  Public
 */
const getBloodBanks = async (req, res) => {
    try {
        await ensureCampTablesAndSeed();
        const { city } = req.query;

        let query = 'SELECT * FROM blood_banks WHERE 1=1';
        const params = [];

        if (city && city.trim()) {
            query += ' AND LOWER(city) LIKE LOWER(?)';
            params.push(`%${city.trim()}%`);
        }

        query += ' ORDER BY city ASC, name ASC';
        const [banks] = await pool.query(query, params);

        return res.status(200).json({
            success: true,
            total: banks.length,
            bloodBanks: banks
        });
    } catch (error) {
        console.error('Get Blood Banks Error:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error loading verified blood banks.',
            error: error.message
        });
    }
};

module.exports = {
    getCamps,
    createCamp,
    pledgeCamp,
    deleteCamp,
    getBloodBanks
};
