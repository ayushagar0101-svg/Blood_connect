const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const {
    getIncomingRequestsForDonor,
    respondToRequest,
    getResponsesForRequester
} = require('../controllers/responseController');

// All response routes require authentication
router.get('/incoming', verifyToken, getIncomingRequestsForDonor);
router.post('/respond', verifyToken, respondToRequest);
router.get('/request/:requestId', verifyToken, getResponsesForRequester);

module.exports = router;
