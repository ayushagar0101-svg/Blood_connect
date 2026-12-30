const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const cookieParser = require('cookie-parser');
const path = require('path');
const { testConnection, getDatabaseStatus } = require('./config/db');
const { initCronJobs, getCronStatus } = require('./jobs/cronJobs');

// Route Imports
const authRoutes = require('./routes/authRoutes');
const donorRoutes = require('./routes/donorRoutes');
const requestRoutes = require('./routes/requestRoutes');
const responseRoutes = require('./routes/responseRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const campRoutes = require('./routes/campRoutes');

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
    origin: true,
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Static Uploads Serving (Prescription slips & documents)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Static Frontend Serving with No-Cache Headers for Development
app.use(express.static(path.join(__dirname, '../frontend'), {
    etag: false,
    maxAge: 0,
    setHeaders: (res) => {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    }
}));

// Phase 1 Health Check Route
app.get('/api/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'BloodConnect API is running smoothly!',
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// Phase 2 Database Status Route
app.get('/api/db-status', async (req, res) => {
    const status = await getDatabaseStatus();
    if (status.connected) {
        return res.status(200).json({
            success: true,
            data: status
        });
    } else {
        return res.status(500).json({
            success: false,
            data: status
        });
    }
});

// Phase 3 Authentication Routes
app.use('/api/auth', authRoutes);

// Phase 4 Donor Profile & Management Routes
app.use('/api/donor', donorRoutes);

// Phase 7 Blood Request & Prescription Routes
app.use('/api/requests', requestRoutes);

// Phase 8 Request Flow & Privacy Shield Response Routes
app.use('/api/responses', responseRoutes);

// Phase 11 Emergency SOS Broadcast & Notification Routes
app.use('/api/notifications', notificationRoutes);

// Phase 13 Blood Donation Camps & Blood Banks Routes
app.use('/api/camps', campRoutes);

// Phase 10 Automated Cron Diagnostics Route
app.get('/api/cron-status', (req, res) => {
    res.status(200).json({
        success: true,
        cron: getCronStatus()
    });
});

// Start Server
app.listen(PORT, async () => {
    console.log('==================================================');
    console.log(`🚀 BloodConnect Server is running on port: ${PORT}`);
    console.log(`📡 URL: http://localhost:${PORT}`);
    console.log(`🏥 Health Check: http://localhost:${PORT}/api/health`);
    console.log(`🗄️  DB Status Check: http://localhost:${PORT}/api/db-status`);
    console.log(`🔐 Auth API: http://localhost:${PORT}/api/auth`);
    console.log(`🩸 Donor API: http://localhost:${PORT}/api/donor`);
    console.log(`📋 Requests API: http://localhost:${PORT}/api/requests`);
    console.log(`🛡️  Responses API: http://localhost:${PORT}/api/responses`);
    console.log(`📢 Notifications API: http://localhost:${PORT}/api/notifications`);
    console.log(`⛺ Camps API: http://localhost:${PORT}/api/camps`);
    console.log(`⏱️  Cron Status: http://localhost:${PORT}/api/cron-status`);
    console.log('==================================================');

    // Test DB connection on startup (non-blocking)
    await testConnection();

    // Start Phase 10 automated background jobs
    initCronJobs();
});
