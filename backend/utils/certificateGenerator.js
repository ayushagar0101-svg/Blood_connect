const PDFDocument = require('pdfkit');

/**
 * Generates an official BloodConnect PDF Appreciation Certificate
 * and pipes it directly to an Express response (or writable stream).
 *
 * @param {object} data
 * @param {string} data.certificateId
 * @param {string} data.donorName
 * @param {string} data.bloodGroup
 * @param {string} data.componentDonated
 * @param {number} data.unitsDonated
 * @param {string} data.hospitalName
 * @param {string} [data.hospitalCity]
 * @param {Date|string} data.donatedAt
 * @param {import('stream').Writable} outputStream
 */
const generateCertificatePdf = (data, outputStream) => {
    const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 40,
        info: {
            Title: `BloodConnect Certificate - ${data.certificateId}`,
            Author: 'BloodConnect Verification Engine',
            Subject: 'Official Voluntary Blood Donation Certificate'
        }
    });

    doc.pipe(outputStream);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    // Outer Crimson Frame
    doc.rect(24, 24, pageWidth - 48, pageHeight - 48)
        .lineWidth(3)
        .stroke('#C8102E');

    // Inner Slate Border
    doc.rect(34, 34, pageWidth - 68, pageHeight - 68)
        .lineWidth(1)
        .stroke('#1F2937');

    // Top Crimson Header Band
    doc.rect(34, 34, pageWidth - 68, 78)
        .fill('#C8102E');

    doc.fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(22)
        .text('BLOODCONNECT', 0, 52, { align: 'center' });

    doc.font('Helvetica')
        .fontSize(10)
        .text('VERIFIED VOLUNTARY BLOOD DONATION & EMERGENCY RESPONSE PLATFORM', 0, 82, { align: 'center', characterSpacing: 1.5 });

    // Certificate Title
    doc.fillColor('#111827')
        .font('Helvetica-Bold')
        .fontSize(26)
        .text('CERTIFICATE OF APPRECIATION', 0, 142, { align: 'center', characterSpacing: 1 });

    // Divider Line
    doc.moveTo(pageWidth / 2 - 140, 178)
        .lineTo(pageWidth / 2 + 140, 178)
        .lineWidth(1.5)
        .stroke('#C8102E');

    doc.fillColor('#4B5563')
        .font('Helvetica')
        .fontSize(13)
        .text('This certificate is proudly presented to', 0, 196, { align: 'center' });

    // Donor Full Name
    doc.fillColor('#C8102E')
        .font('Helvetica-Bold')
        .fontSize(30)
        .text((data.donorName || 'Valued Donor').toUpperCase(), 0, 224, { align: 'center' });

    // Formatted Clinical Details
    const compLabel = (data.componentDonated || 'whole_blood').replace('_', ' ').toUpperCase();
    const units = data.unitsDonated || 1;
    const hospitalFull = data.hospitalCity ? `${data.hospitalName}, ${data.hospitalCity}` : data.hospitalName;
    const dateFormatted = new Date(data.donatedAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    });

    doc.fillColor('#1F2937')
        .font('Helvetica')
        .fontSize(14)
        .text(
            `in grateful recognition of their voluntary donation of ${units} Unit(s) of ${compLabel} (Blood Group: ${data.bloodGroup})`,
            70,
            274,
            { align: 'center', width: pageWidth - 140 }
        );

    doc.text(
        `at ${hospitalFull} on ${dateFormatted}.`,
        70,
        298,
        { align: 'center', width: pageWidth - 140 }
    );

    doc.fillColor('#4B5563')
        .font('Helvetica-Oblique')
        .fontSize(12)
        .text(
            'Your selfless act of kindness helps save up to 3 human lives and strengthens our emergency blood network.',
            90,
            334,
            { align: 'center', width: pageWidth - 180 }
        );

    // Metadata Info Box
    const boxY = 382;
    const boxWidth = pageWidth - 160;
    doc.roundedRect(80, boxY, boxWidth, 64, 6)
        .fillAndStroke('#F9FAFB', '#E5E7EB');

    const colWidth = boxWidth / 3;
    doc.fillColor('#6B7280').font('Helvetica-Bold').fontSize(9)
        .text('BLOOD GROUP', 80, boxY + 14, { width: colWidth, align: 'center' })
        .text('DONATION DATE', 80 + colWidth, boxY + 14, { width: colWidth, align: 'center' })
        .text('CERTIFICATE ID', 80 + colWidth * 2, boxY + 14, { width: colWidth, align: 'center' });

    doc.fillColor('#111827').font('Helvetica-Bold').fontSize(12)
        .text(data.bloodGroup || '-', 80, boxY + 32, { width: colWidth, align: 'center' })
        .text(dateFormatted, 80 + colWidth, boxY + 32, { width: colWidth, align: 'center' });

    doc.fillColor('#C8102E').font('Helvetica-Bold').fontSize(11)
        .text(data.certificateId, 80 + colWidth * 2, boxY + 32, { width: colWidth, align: 'center' });

    // Bottom Seal & Signature Section
    const footerY = 478;
    doc.moveTo(90, footerY + 24).lineTo(270, footerY + 24).lineWidth(1).stroke('#9CA3AF');
    doc.fillColor('#374151').font('Helvetica-Bold').fontSize(10)
        .text('Medical Verification Seal', 90, footerY + 30, { width: 180, align: 'center' });
    doc.fillColor('#6B7280').font('Helvetica').fontSize(9)
        .text('BloodConnect Clinical Registry', 90, footerY + 44, { width: 180, align: 'center' });

    // Verification Circular Emblem
    doc.circle(pageWidth / 2, footerY + 24, 28).lineWidth(2).stroke('#C8102E');
    doc.circle(pageWidth / 2, footerY + 24, 22).lineWidth(0.8).stroke('#1F2937');
    doc.fillColor('#C8102E').font('Helvetica-Bold').fontSize(8)
        .text('VERIFIED', pageWidth / 2 - 24, footerY + 16, { width: 48, align: 'center' });
    doc.fillColor('#111827').font('Helvetica').fontSize(7)
        .text('DONOR', pageWidth / 2 - 24, footerY + 27, { width: 48, align: 'center' });

    doc.moveTo(pageWidth - 270, footerY + 24).lineTo(pageWidth - 90, footerY + 24).lineWidth(1).stroke('#9CA3AF');
    doc.fillColor('#374151').font('Helvetica-Bold').fontSize(10)
        .text('Authorized Digital Signatory', pageWidth - 270, footerY + 30, { width: 180, align: 'center' });
    doc.fillColor('#6B7280').font('Helvetica').fontSize(9)
        .text('BloodConnect Platform', pageWidth - 270, footerY + 44, { width: 180, align: 'center' });

    doc.end();
};

module.exports = { generateCertificatePdf };
