const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const { uploadPrescription } = require('../middleware/uploadMiddleware');
const {
    createRequest,
    getMyRequests,
    getPublicEmergencyRequests,
    getRequestById,
    cancelRequest
} = require('../controllers/requestController');

// Public route to view active emergency requests
router.get('/public', getPublicEmergencyRequests);

// Protected routes (require user login)
router.post('/', verifyToken, uploadPrescription, createRequest);
router.get('/my-requests', verifyToken, getMyRequests);
router.get('/:id', verifyToken, getRequestById);
router.put('/:id/cancel', verifyToken, cancelRequest);

module.exports = router;
