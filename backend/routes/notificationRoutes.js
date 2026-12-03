const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const {
    triggerSosBroadcast,
    getRequestNotificationLogs,
    getMyNotificationLogs
} = require('../controllers/notificationController');

router.use(verifyToken);

router.post('/sos/:requestId', triggerSosBroadcast);
router.get('/request/:requestId', getRequestNotificationLogs);
router.get('/my-logs', getMyNotificationLogs);

module.exports = router;
