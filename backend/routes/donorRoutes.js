const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const { checkRole } = require('../middleware/roleMiddleware');
const {
    createOrUpdateProfile,
    getMyProfile,
    toggleAvailability,
    searchDonors,
    getDonationHistory,
    getGamificationStats,
    downloadCertificate,
    verifyCertificate,
    getLeaderboard
} = require('../controllers/donorController');

// Public Routes
router.get('/search', searchDonors);
router.get('/leaderboard', getLeaderboard);
router.get('/verify-certificate/:certificateId', verifyCertificate);

// Protected Routes (Requires 'donor' role)
router.use(verifyToken, checkRole('donor'));
router.get('/profile', getMyProfile);
router.post('/profile', createOrUpdateProfile);
router.patch('/availability', toggleAvailability);
router.get('/history', getDonationHistory);
router.get('/gamification', getGamificationStats);
router.get('/certificate/:certificateId', downloadCertificate);

module.exports = router;
