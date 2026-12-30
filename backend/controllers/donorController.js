const { pool } = require('../config/db');
const {
    getCompatibleDonors,
    isRareBloodGroup,
    isUniversalDonor,
    maskPhoneNumber
} = require('../utils/compatibility');
const { computeDonorGamification } = require('../utils/gamification');
const { generateCertificatePdf } = require('../utils/certificateGenerator');

/**
 * @desc    Create or Update Donor Profile
 * @route   POST /api/donor/profile
 * @access  Private (Donor only)
 */
const createOrUpdateProfile = async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            blood_group,
            component_type,
            gender,
            date_of_birth,
            weight_kg,
            city,
            pincode,
            latitude,
            longitude,
            screening_passed
        } = req.body;

        // 1. Validation
        if (!blood_group || !component_type || !gender || !date_of_birth || !weight_kg || !city || !pincode) {
            return res.status(400).json({
                success: false,
                message: 'Please provide all required profile and medical fields.'
            });
        }

        const validBloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Bombay'];
        if (!validBloodGroups.includes(blood_group)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid blood group selected.'
            });
        }

        const validComponents = ['whole_blood', 'platelets', 'plasma', 'all'];
        if (!validComponents.includes(component_type)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid component type selected.'
            });
        }

        // 2. Weight Check (Must be >= 50kg for donor safety)
        const weight = parseFloat(weight_kg);
        if (isNaN(weight) || weight < 50) {
            return res.status(400).json({
                success: false,
                message: 'Medical Guideline: Donors must weigh at least 50 kg to be eligible for voluntary donation.'
            });
        }

        // 3. Age Check (Must be between 18 and 65 years)
        const dob = new Date(date_of_birth);
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const monthDiff = today.getMonth() - dob.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
            age--;
        }

        if (isNaN(age) || age < 18 || age > 65) {
            return res.status(400).json({
                success: false,
                message: `Medical Guideline: Donors must be between 18 and 65 years old. Your calculated age is ${age}.`
            });
        }

        // 4. Medical Questionnaire Screening Check
        if (screening_passed !== true) {
            return res.status(400).json({
                success: false,
                message: 'You must satisfy all pre-donation medical safety criteria to register as an active donor.'
            });
        }

        // 5. Check if profile already exists for this user
        const [existing] = await pool.query(
            'SELECT id, availability_status FROM donor_profiles WHERE user_id = ?',
            [userId]
        );

        const lat = latitude ? parseFloat(latitude) : null;
        const lng = longitude ? parseFloat(longitude) : null;

        if (existing.length > 0) {
            // Update existing profile
            await pool.query(
                `UPDATE donor_profiles 
                 SET blood_group = ?, component_type = ?, gender = ?, date_of_birth = ?, 
                     weight_kg = ?, city = ?, pincode = ?, latitude = ?, longitude = ?
                 WHERE user_id = ?`,
                [blood_group, component_type, gender, date_of_birth, weight, city.trim(), pincode.trim(), lat, lng, userId]
            );

            return res.status(200).json({
                success: true,
                message: 'Donor profile updated successfully!'
            });
        } else {
            // Insert new donor profile
            await pool.query(
                `INSERT INTO donor_profiles 
                 (user_id, blood_group, component_type, gender, date_of_birth, weight_kg, city, pincode, latitude, longitude, availability_status) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available')`,
                [userId, blood_group, component_type, gender, date_of_birth, weight, city.trim(), pincode.trim(), lat, lng]
            );

            return res.status(201).json({
                success: true,
                message: 'Donor profile created successfully! You are now active in the donor directory.'
            });
        }

    } catch (error) {
        console.error('Error in createOrUpdateProfile:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error saving donor profile.',
            error: error.message
        });
    }
};

/**
 * @desc    Get Current Donor Profile
 * @route   GET /api/donor/profile
 * @access  Private (Donor only)
 */
const getMyProfile = async (req, res) => {
    try {
        const userId = req.user.id;

        const [rows] = await pool.query(
            `SELECT dp.*, u.name, u.email, u.phone 
             FROM donor_profiles dp 
             JOIN users u ON dp.user_id = u.id 
             WHERE dp.user_id = ?`,
            [userId]
        );

        if (rows.length === 0) {
            return res.status(200).json({
                success: true,
                profile: null,
                message: 'No profile created yet. Please complete your donor profile.'
            });
        }

        const profile = rows[0];

        // Calculate cooldown remaining in days and recovery progress
        let cooldownDaysRemaining = 0;
        let cooldownTotalDays = profile.component_type === 'platelets' || profile.component_type === 'plasma' ? 14 : 90;
        let cooldownProgressPercent = 100;
        let isEligible = true;

        if (profile.cooldown_until) {
            const cooldownDate = new Date(profile.cooldown_until);
            const now = new Date();
            if (cooldownDate > now) {
                const diffTime = cooldownDate - now;
                cooldownDaysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                isEligible = false;

                if (profile.last_donated_at) {
                    const lastDonated = new Date(profile.last_donated_at);
                    const totalSpanDays = Math.max(1, Math.round((cooldownDate - lastDonated) / (1000 * 60 * 60 * 24)));
                    cooldownTotalDays = totalSpanDays;
                    const daysCompleted = Math.max(0, totalSpanDays - cooldownDaysRemaining);
                    cooldownProgressPercent = Math.min(100, Math.round((daysCompleted / totalSpanDays) * 100));
                } else {
                    const daysCompleted = Math.max(0, cooldownTotalDays - cooldownDaysRemaining);
                    cooldownProgressPercent = Math.min(100, Math.round((daysCompleted / cooldownTotalDays) * 100));
                }
            } else if (profile.availability_status === 'cooldown') {
                // Recovery complete: auto-unlock immediately if cron hasn't swept yet
                await pool.query(
                    "UPDATE donor_profiles SET availability_status = 'available', cooldown_until = NULL WHERE user_id = ?",
                    [userId]
                );
                profile.availability_status = 'available';
                profile.cooldown_until = null;
            }
        }

        return res.status(200).json({
            success: true,
            profile: {
                ...profile,
                cooldownDaysRemaining,
                cooldownTotalDays,
                cooldownProgressPercent,
                isEligible
            }
        });

    } catch (error) {
        console.error('Error in getMyProfile:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving donor profile.',
            error: error.message
        });
    }
};

/**
 * @desc    Toggle Donor Availability Status (Available / Busy)
 * @route   PATCH /api/donor/availability
 * @access  Private (Donor only)
 */
const toggleAvailability = async (req, res) => {
    try {
        const userId = req.user.id;
        const { status } = req.body;

        const allowed = ['available', 'busy'];
        if (!allowed.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be either 'available' or 'busy'."
            });
        }

        // Verify profile exists
        const [rows] = await pool.query(
            'SELECT id, cooldown_until, availability_status FROM donor_profiles WHERE user_id = ?',
            [userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Please complete your donor profile first.'
            });
        }

        const profile = rows[0];

        // Check if currently under medical cooldown
        if (profile.cooldown_until && new Date(profile.cooldown_until) > new Date() && status === 'available') {
            return res.status(400).json({
                success: false,
                message: 'You are currently in a mandatory medical cooldown period following your recent donation and cannot set status to Available yet.'
            });
        }

        await pool.query(
            'UPDATE donor_profiles SET availability_status = ? WHERE user_id = ?',
            [status, userId]
        );

        return res.status(200).json({
            success: true,
            message: `Availability status updated to '${status}'.`,
            availability_status: status
        });

    } catch (error) {
        console.error('Error in toggleAvailability:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error updating availability.',
            error: error.message
        });
    }
};

/**
 * @desc    Smart Search for Compatible Donors using Medical Rules & Haversine Geolocation
 * @route   GET /api/donor/search
 * @access  Public
 */
const searchDonors = async (req, res) => {
    try {
        const { blood_group, component, city, lat, lng, radius } = req.query;

        if (!blood_group) {
            return res.status(400).json({
                success: false,
                message: 'Please specify the recipient blood group to search compatible donors.'
            });
        }

        // 1. Get clinically compatible blood groups from compatibility matrix
        const compatibleGroups = getCompatibleDonors(blood_group);

        // Check if user provided valid GPS coordinates
        const hasCoordinates = lat !== undefined && lng !== undefined && !isNaN(parseFloat(lat)) && !isNaN(parseFloat(lng));
        const userLat = hasCoordinates ? parseFloat(lat) : null;
        const userLng = hasCoordinates ? parseFloat(lng) : null;
        const maxRadius = radius && !isNaN(parseFloat(radius)) ? parseFloat(radius) : 50; // Default 50 km

        // 2. Build Query
        let distanceSelect = 'NULL AS distance_km';
        let params = [];

        if (hasCoordinates) {
            // Haversine formula calculation in kilometers (Earth Radius R = 6371 km)
            distanceSelect = `
                (6371 * ACOS(
                    LEAST(1.0, GREATEST(-1.0,
                        COS(RADIANS(?)) * COS(RADIANS(dp.latitude)) *
                        COS(RADIANS(dp.longitude) - RADIANS(?)) +
                        SIN(RADIANS(?)) * SIN(RADIANS(dp.latitude))
                    ))
                )) AS distance_km
            `;
            params = [userLat, userLng, userLat, compatibleGroups];
        } else {
            params = [compatibleGroups];
        }

        let query = `
            SELECT dp.id, dp.user_id, dp.blood_group, dp.component_type, dp.gender, 
                   dp.city, dp.pincode, dp.latitude, dp.longitude, dp.availability_status, 
                   dp.total_donations, u.name, u.phone,
                   ${distanceSelect}
            FROM donor_profiles dp
            JOIN users u ON dp.user_id = u.id
            WHERE dp.blood_group IN (?)
              AND dp.availability_status = 'available'
              AND (dp.cooldown_until IS NULL OR dp.cooldown_until <= NOW())
        `;

        // 3. Filter by Component Capability
        if (component && component !== 'all') {
            query += ` AND (dp.component_type = ? OR dp.component_type = 'all')`;
            params.push(component);
        }

        // 4. Filter by City (Optional)
        if (city && city.trim()) {
            query += ` AND LOWER(dp.city) LIKE LOWER(?)`;
            params.push(`%${city.trim()}%`);
        }

        // 5. Apply Radius Distance Filter if GPS provided
        if (hasCoordinates) {
            // Keep donors within radius OR donors in same city without GPS
            query += ` HAVING (distance_km IS NOT NULL AND distance_km <= ?) OR (distance_km IS NULL)`;
            params.push(maxRadius);
            // Nearest donors first, then exact blood group match
            query += ` ORDER BY (distance_km IS NULL) ASC, distance_km ASC, (dp.blood_group = ?) DESC`;
            params.push(blood_group);
        } else {
            // If no GPS coordinates, sort by Exact Match first, then total successful donations
            query += ` ORDER BY (dp.blood_group = ?) DESC, dp.total_donations DESC`;
            params.push(blood_group);
        }

        const [donors] = await pool.query(query, params);

        // 6. Format response & apply Privacy Shield (Number Masking)
        const sanitizedDonors = donors.map(d => {
            const isExact = (d.blood_group === blood_group);
            const distance = (d.distance_km !== null && d.distance_km !== undefined) 
                ? parseFloat(Number(d.distance_km).toFixed(1)) 
                : null;

            return {
                id: d.id,
                userId: d.user_id,
                name: d.name,
                bloodGroup: d.blood_group,
                isExactMatch: isExact,
                matchType: isExact ? 'Exact Match' : 'Compatible Alternative Match',
                isUniversalDonor: isUniversalDonor(d.blood_group),
                isRare: isRareBloodGroup(d.blood_group),
                componentType: d.component_type,
                gender: d.gender,
                city: d.city,
                pincode: d.pincode,
                latitude: d.latitude ? parseFloat(d.latitude) : null,
                longitude: d.longitude ? parseFloat(d.longitude) : null,
                distance_km: distance,
                maskedPhone: maskPhoneNumber(d.phone), // Masked for privacy
                totalDonations: d.total_donations
            };
        });

        return res.status(200).json({
            success: true,
            recipientBloodGroup: blood_group,
            compatibleGroups,
            totalFound: sanitizedDonors.length,
            searchCenter: hasCoordinates ? { lat: userLat, lng: userLng, radiusKm: maxRadius } : null,
            donors: sanitizedDonors
        });

    } catch (error) {
        console.error('Error in searchDonors:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error searching for compatible donors.',
            error: error.message
        });
    }
};

/**
 * @desc    Get Verified Donation History for Current Donor
 * @route   GET /api/donor/history
 * @access  Private (Donor only)
 */
const getDonationHistory = async (req, res) => {
    try {
        const userId = req.user.id;

        const [rows] = await pool.query(
            `SELECT 
                dh.id,
                dh.request_id,
                dh.hospital_name,
                dh.blood_group,
                dh.component_donated,
                dh.units_donated,
                dh.certificate_id,
                dh.donated_at,
                br.patient_name,
                br.hospital_city
             FROM donation_history dh
             LEFT JOIN blood_requests br ON dh.request_id = br.id
             WHERE dh.donor_id = ?
             ORDER BY dh.donated_at DESC`,
            [userId]
        );

        return res.status(200).json({
            success: true,
            total: rows.length,
            history: rows
        });
    } catch (error) {
        console.error('Error in getDonationHistory:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving donation history.',
            error: error.message
        });
    }
};

/**
 * @desc    Get Gamification Stats, Badges & Impact Counter for Current Donor
 * @route   GET /api/donor/gamification
 * @access  Private (Donor only)
 */
const getGamificationStats = async (req, res) => {
    try {
        const userId = req.user.id;

        const [profileRows] = await pool.query(
            'SELECT total_donations FROM donor_profiles WHERE user_id = ?',
            [userId]
        );

        const [historyAgg] = await pool.query(
            'SELECT COUNT(*) AS history_count, COALESCE(SUM(units_donated), 0) AS total_units FROM donation_history WHERE donor_id = ?',
            [userId]
        );

        const profileTotal = profileRows[0]?.total_donations || 0;
        const historyCount = parseInt(historyAgg[0]?.history_count, 10) || 0;
        const effectiveDonations = Math.max(profileTotal, historyCount);
        const totalUnits = parseInt(historyAgg[0]?.total_units, 10) || effectiveDonations;

        const stats = computeDonorGamification(effectiveDonations, totalUnits);

        return res.status(200).json({
            success: true,
            gamification: stats
        });
    } catch (error) {
        console.error('Error in getGamificationStats:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error computing gamification badges.',
            error: error.message
        });
    }
};

/**
 * @desc    Generate & Download Official PDF Donation Certificate
 * @route   GET /api/donor/certificate/:certificateId
 * @access  Private (Donor only)
 */
const downloadCertificate = async (req, res) => {
    try {
        const userId = req.user.id;
        const { certificateId } = req.params;

        const [rows] = await pool.query(
            `SELECT dh.*, u.name AS donor_name, br.hospital_city
             FROM donation_history dh
             JOIN users u ON dh.donor_id = u.id
             LEFT JOIN blood_requests br ON dh.request_id = br.id
             WHERE dh.certificate_id = ? AND dh.donor_id = ?`,
            [certificateId, userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Donation certificate not found or unauthorized.'
            });
        }

        const record = rows[0];
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="BloodConnect-Certificate-${record.certificate_id}.pdf"`);

        generateCertificatePdf(
            {
                certificateId: record.certificate_id,
                donorName: record.donor_name,
                bloodGroup: record.blood_group,
                componentDonated: record.component_donated,
                unitsDonated: record.units_donated,
                hospitalName: record.hospital_name,
                hospitalCity: record.hospital_city,
                donatedAt: record.donated_at
            },
            res
        );
    } catch (error) {
        console.error('Error generating PDF certificate:', error);
        if (!res.headersSent) {
            return res.status(500).json({
                success: false,
                message: 'Server error generating PDF certificate.',
                error: error.message
            });
        }
    }
};

/**
 * @desc    Public Certificate Authenticity Verification
 * @route   GET /api/donor/verify-certificate/:certificateId
 * @access  Public
 */
const verifyCertificate = async (req, res) => {
    try {
        const { certificateId } = req.params;
        if (!certificateId || !certificateId.trim()) {
            return res.status(400).json({
                success: false,
                valid: false,
                message: 'Please provide a Certificate ID.'
            });
        }

        const [rows] = await pool.query(
            `SELECT dh.certificate_id, dh.hospital_name, dh.blood_group, dh.component_donated,
                    dh.units_donated, dh.donated_at, u.name AS donor_name, br.hospital_city
             FROM donation_history dh
             JOIN users u ON dh.donor_id = u.id
             LEFT JOIN blood_requests br ON dh.request_id = br.id
             WHERE dh.certificate_id = ?`,
            [certificateId.trim()]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                valid: false,
                message: 'No verified donation record found for this Certificate ID.'
            });
        }

        const r = rows[0];
        return res.status(200).json({
            success: true,
            valid: true,
            certificate: {
                certificateId: r.certificate_id,
                donorName: r.donor_name,
                bloodGroup: r.blood_group,
                componentDonated: r.component_donated,
                unitsDonated: r.units_donated,
                hospitalName: r.hospital_name,
                hospitalCity: r.hospital_city,
                donatedAt: r.donated_at
            }
        });
    } catch (error) {
        console.error('Error in verifyCertificate:', error);
        return res.status(500).json({
            success: false,
            valid: false,
            message: 'Server error verifying certificate.',
            error: error.message
        });
    }
};

/**
 * @desc    Public Top Donors Leaderboard
 * @route   GET /api/donor/leaderboard
 * @access  Public
 */
const getLeaderboard = async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT dp.user_id, dp.blood_group, dp.city, dp.total_donations, u.name
             FROM donor_profiles dp
             JOIN users u ON dp.user_id = u.id
             ORDER BY dp.total_donations DESC, dp.updated_at ASC
             LIMIT 10`
        );

        const leaderboard = rows.map((row, idx) => {
            const gamification = computeDonorGamification(row.total_donations);
            return {
                rank: idx + 1,
                name: row.name,
                bloodGroup: row.blood_group,
                city: row.city,
                totalDonations: row.total_donations || 0,
                livesSaved: gamification.livesPotentiallySaved,
                tier: gamification.currentTier
            };
        });

        return res.status(200).json({
            success: true,
            total: leaderboard.length,
            leaderboard
        });
    } catch (error) {
        console.error('Error in getLeaderboard:', error);
        return res.status(500).json({
            success: false,
            message: 'Server error retrieving donor leaderboard.',
            error: error.message
        });
    }
};

module.exports = {
    createOrUpdateProfile,
    getMyProfile,
    toggleAvailability,
    searchDonors,
    getDonationHistory,
    getGamificationStats,
    downloadCertificate,
    verifyCertificate,
    getLeaderboard
};
