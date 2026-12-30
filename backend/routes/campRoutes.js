const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const {
    getCamps,
    createCamp,
    pledgeCamp,
    deleteCamp,
    getBloodBanks
} = require('../controllers/campController');

// Public Directory Routes
router.get('/', getCamps);
router.get('/blood-banks', getBloodBanks);

// Protected Organizer / Donor Action Routes
router.post('/', verifyToken, createCamp);
router.post('/:id/pledge', verifyToken, pledgeCamp);
router.delete('/:id', verifyToken, deleteCamp);

module.exports = router;
