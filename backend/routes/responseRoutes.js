const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const {
    getIncomingRequestsForDonor,
    respondToRequest,
    getResponsesForRequester,
    updateLifecycleStatus,
    getLifecycleTracking
} = require('../controllers/responseController');

// All response routes require authentication
router.get('/incoming', verifyToken, getIncomingRequestsForDonor);
router.post('/respond', verifyToken, respondToRequest);
router.get('/request/:requestId', verifyToken, getResponsesForRequester);

// Phase 9: Request Lifecycle & Stepper Tracking Routes
router.put('/:id/status', verifyToken, updateLifecycleStatus);
router.get('/track/:requestId', verifyToken, getLifecycleTracking);

module.exports = router;
