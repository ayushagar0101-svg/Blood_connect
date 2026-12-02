const cron = require('node-cron');
const { pool } = require('../config/db');

const cronState = {
    isRunning: false,
    schedule: '0 * * * *', // Runs every hour at minute 0
    lastRunAt: null,
    totalRuns: 0,
    lastUnlockedDonors: 0,
    lastExpiredRequests: 0,
    lastError: null
};

/**
 * Executes periodic medical cooldown unlock & request auto-expiry database maintenance
 * @returns {Promise<object>} Summary of updated records
 */
const runMaintenanceJobs = async () => {
    if (cronState.isRunning) {
        return { skipped: true, reason: 'Maintenance job already running.' };
    }

    cronState.isRunning = true;
    try {
        // Job 1: Unlock donors whose mandatory cooldown period has elapsed
        const [unlockResult] = await pool.query(
            `UPDATE donor_profiles
             SET availability_status = 'available',
                 cooldown_until = NULL
             WHERE availability_status = 'cooldown'
               AND cooldown_until IS NOT NULL
               AND cooldown_until <= NOW()`
        );

        // Clear any stale past cooldown_until timestamps on non-cooldown profiles
        await pool.query(
            `UPDATE donor_profiles
             SET cooldown_until = NULL
             WHERE cooldown_until IS NOT NULL
               AND cooldown_until <= NOW()`
        );

        // Job 2: Auto-expire open blood requests whose required_by deadline has passed
        const [expireResult] = await pool.query(
            `UPDATE blood_requests
             SET status = 'expired'
             WHERE status = 'open'
               AND required_by < NOW()`
        );

        cronState.lastRunAt = new Date().toISOString();
        cronState.totalRuns += 1;
        cronState.lastUnlockedDonors = unlockResult.affectedRows || 0;
        cronState.lastExpiredRequests = expireResult.affectedRows || 0;
        cronState.lastError = null;

        if (cronState.lastUnlockedDonors > 0 || cronState.lastExpiredRequests > 0) {
            console.log(
                `[Cron] Maintenance run complete: unlocked ${cronState.lastUnlockedDonors} donor(s), expired ${cronState.lastExpiredRequests} request(s).`
            );
        }

        return {
            success: true,
            unlockedDonors: cronState.lastUnlockedDonors,
            expiredRequests: cronState.lastExpiredRequests,
            ranAt: cronState.lastRunAt
        };
    } catch (error) {
        cronState.lastError = error.message;
        console.error('[Cron] Maintenance job failed:', error.message);
        return { success: false, error: error.message };
    } finally {
        cronState.isRunning = false;
    }
};

/**
 * Initializes the automated hourly cron scheduler and performs an initial startup sweep
 */
const initCronJobs = () => {
    // Run an immediate maintenance sweep on startup
    runMaintenanceJobs();

    // Schedule recurring hourly execution
    const task = cron.schedule(cronState.schedule, () => {
        runMaintenanceJobs();
    });

    console.log(`⏱️  Automated Cron Engine active (Schedule: ${cronState.schedule})`);
    return task;
};

/**
 * Returns snapshot of cron job execution status
 */
const getCronStatus = () => ({ ...cronState });

module.exports = {
    initCronJobs,
    runMaintenanceJobs,
    getCronStatus
};
