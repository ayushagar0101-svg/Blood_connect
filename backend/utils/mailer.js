const nodemailer = require('nodemailer');

let cachedTransporter = null;
let cachedMode = 'local_audit';

/**
 * Resolves and caches a Nodemailer transporter:
 * 1. Uses configured SMTP from .env if present
 * 2. Otherwise attempts an Ethereal test account (with fast timeout)
 * 3. Falls back to Nodemailer jsonTransport so dev/offline broadcasts never fail
 */
const getTransporter = async () => {
    if (cachedTransporter) {
        return { transporter: cachedTransporter, mode: cachedMode };
    }

    // 1. Real SMTP via .env
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        cachedTransporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: parseInt(process.env.SMTP_PORT || '587', 10),
            secure: process.env.SMTP_SECURE === 'true',
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        });
        cachedMode = 'smtp';
        return { transporter: cachedTransporter, mode: cachedMode };
    }

    // 2. Development Ethereal Account (with 3.5s safety timeout)
    try {
        const testAccount = await Promise.race([
            nodemailer.createTestAccount(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Ethereal timeout')), 3500))
        ]);
        cachedTransporter = nodemailer.createTransport({
            host: testAccount.smtp.host,
            port: testAccount.smtp.port,
            secure: testAccount.smtp.secure,
            auth: {
                user: testAccount.user,
                pass: testAccount.pass
            }
        });
        cachedMode = 'ethereal';
        console.log(`📧 Mailer initialized in Ethereal Preview mode (${testAccount.user})`);
        return { transporter: cachedTransporter, mode: cachedMode };
    } catch (err) {
        // 3. Offline-safe JSON Audit Transport fallback
        cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
        cachedMode = 'local_audit';
        console.log(`📧 Mailer running in Local Audit mode (${err.message})`);
        return { transporter: cachedTransporter, mode: cachedMode };
    }
};

/**
 * Sends a notification email and returns delivery metadata + Ethereal preview URL if available
 */
const sendEmail = async ({ to, subject, html, text }) => {
    try {
        const { transporter, mode } = await getTransporter();
        const fromAddress = process.env.SMTP_FROM || '"BloodConnect Alerts" <alerts@bloodconnect.local>';

        const info = await transporter.sendMail({
            from: fromAddress,
            to,
            subject,
            text: text || subject,
            html
        });

        const previewUrl = mode === 'ethereal' ? nodemailer.getTestMessageUrl(info) || null : null;

        return {
            success: true,
            mode,
            messageId: info.messageId,
            previewUrl
        };
    } catch (error) {
        console.error(`Mailer error sending to ${to}:`, error.message);
        return {
            success: false,
            mode: cachedMode,
            error: error.message,
            previewUrl: null
        };
    }
};

module.exports = { sendEmail };
