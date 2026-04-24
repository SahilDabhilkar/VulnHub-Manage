/**
 * AWS Service Integrations
 * - S3: Report storage
 * - SES: Email notifications
 */

const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');

const REGION = process.env.AWS_REGION || 'ap-south-1';
const S3_BUCKET = process.env.AWS_S3_BUCKET || 'vulnhub-manage-reports';
const SES_FROM = process.env.AWS_SES_FROM_EMAIL || 'security@yourcompany.com';

const s3 = new S3Client({ region: REGION });
const ses = new SESClient({ region: REGION });

/**
 * Upload a report file to S3
 */
async function uploadReport(key, buffer, contentType = 'application/pdf') {
  try {
    await s3.send(new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: `reports/${key}`,
      Body: buffer,
      ContentType: contentType,
    }));
    return `reports/${key}`;
  } catch (err) {
    console.error('S3 upload failed:', err.message);
    throw err;
  }
}

/**
 * Get a report file from S3
 */
async function getReport(key) {
  try {
    const res = await s3.send(new GetObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
    }));
    return res.Body;
  } catch (err) {
    console.error('S3 get failed:', err.message);
    throw err;
  }
}

/**
 * Send an email notification via SES
 */
async function sendEmail({ to, subject, htmlBody, textBody }) {
  try {
    await ses.send(new SendEmailCommand({
      Source: SES_FROM,
      Destination: {
        ToAddresses: Array.isArray(to) ? to : [to],
      },
      Message: {
        Subject: { Data: subject },
        Body: {
          Html: { Data: htmlBody },
          Text: { Data: textBody || subject },
        },
      },
    }));
  } catch (err) {
    console.error('SES send failed:', err.message);
  }
}

/**
 * Send VAPT reminder email
 */
async function sendVaptReminder({ engineerEmail, engineerName, assetName, dueDate, daysUntilDue }) {
  const subject = `[VulnHub] VAPT Reminder: ${assetName} due in ${daysUntilDue} days`;
  const htmlBody = `
    <h2>VAPT Reminder</h2>
    <p>Hi ${engineerName},</p>
    <p>Your scheduled VAPT for <strong>${assetName}</strong> is due on <strong>${dueDate}</strong> (${daysUntilDue} days from now).</p>
    <p>Please ensure testing is completed before the deadline.</p>
    <p>— VulnHub Manage</p>
  `;
  await sendEmail({ to: engineerEmail, subject, htmlBody });
}

/**
 * Send SLA breach notification
 */
async function sendSlaBreachAlert({ engineerEmail, managerEmail, vulnId, title, severity, deadline }) {
  const subject = `[VulnHub] SLA BREACH: ${vulnId} — ${title}`;
  const htmlBody = `
    <h2 style="color:red;">SLA Breach Alert</h2>
    <p>Vulnerability <strong>${vulnId}</strong> has exceeded its SLA deadline.</p>
    <ul>
      <li><strong>Title:</strong> ${title}</li>
      <li><strong>Severity:</strong> ${severity}</li>
      <li><strong>SLA Deadline:</strong> ${deadline}</li>
    </ul>
    <p>Immediate action required.</p>
    <p>— VulnHub Manage</p>
  `;
  const recipients = [engineerEmail, managerEmail].filter(Boolean);
  await sendEmail({ to: recipients, subject, htmlBody });
}

module.exports = {
  uploadReport,
  getReport,
  sendEmail,
  sendVaptReminder,
  sendSlaBreachAlert,
};
