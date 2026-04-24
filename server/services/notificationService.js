const fetch = require('node-fetch');
const prisma = require('../lib/prisma');
const { sendEmail } = require('../lib/aws');

// Notification service — Slack DMs + AWS SES Emails
class NotificationService {
  /**
   * Look up a Slack user's ID by their email
   */
  static async getSlackUserIdByEmail(email) {
    const token = process.env.SLACK_BOT_TOKEN;
    if (!token) return null;

    try {
      const response = await fetch(`https://slack.com/api/users.lookupByEmail?email=${encodeURIComponent(email)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (data.ok && data.user) {
        return data.user.id;
      }
      return null;
    } catch (error) {
      console.error('Slack lookup error:', error);
      return null;
    }
  }

  /**
   * Send a Direct Message in Slack using Bot Token
   */
  static async sendSlackDM(email, message) {
    const token = process.env.SLACK_BOT_TOKEN;
    if (!token) {
      console.log(`[Mock Slack DM to ${email}]: ${message}`);
      return;
    }

    const slackUserId = await this.getSlackUserIdByEmail(email);
    if (!slackUserId) {
      console.log(`[Slack] Could not find Slack user for email: ${email}`);
      return;
    }
    
    try {
      await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ channel: slackUserId, text: message }),
      });
    } catch (error) {
      console.error('Failed to send Slack DM:', error);
    }
  }

  /**
   * Send an Email notification via AWS SES
   */
  static async sendEmailNotification(to, subject, body) {
    if (process.env.ENABLE_EMAIL_NOTIFICATIONS !== 'true') {
      console.log(`[SES Disabled] Would have sent email to ${to}: ${subject}`);
      return;
    }
    
    try {
      await sendEmail({
        to,
        subject: `[VulnHub] ${subject}`,
        htmlBody: `
          <div style="font-family:Inter,sans-serif;max-width:600px;margin:0 auto;">
            <div style="background:#0f172a;padding:20px 25px;border-radius:8px 8px 0 0;">
              <h2 style="color:#ffffff;margin:0;font-size:18px;">🛡️ VulnHub Security</h2>
            </div>
            <div style="padding:25px;background:#f8fafc;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 8px 8px;">
              ${body}
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
              <p style="color:#94a3b8;font-size:12px;margin:0;">This is an automated notification from VulnHub Manage.</p>
            </div>
          </div>
        `,
        textBody: subject,
      });
    } catch (err) {
      console.warn(`[SES] Email to ${to} failed (SES may not be configured):`, err.message);
    }
  }

  /**
   * Send notification via both channels (Slack + Email) in parallel
   */
  static async notify(email, slackMessage, emailSubject, emailBody) {
    await Promise.allSettled([
      this.sendSlackDM(email, slackMessage),
      this.sendEmailNotification(email, emailSubject, emailBody),
    ]);
  }

  /**
   * Trigger appropriate notifications for a vulnerability event
   */
  static async notifyVulnerabilityEvent(event, vuln, actor) {
    try {
      // Find emails to notify (Assigned user and Reporter)
      let emailsToNotify = [];

      // 1. Get reporter email
      const reporter = await prisma.user.findUnique({ where: { id: vuln.reporterId } });
      if (reporter && reporter.email !== actor.email) emailsToNotify.push(reporter.email);

      // 2. Get assigned team/user emails
      if (vuln.assignedTeam) {
        const assignedList = vuln.assignedTeam.split(',').map(s => s.trim()).filter(Boolean);
        for (const identifier of assignedList) {
          const assignedUser = await prisma.user.findFirst({ 
            where: { OR: [{ name: identifier }, { email: identifier }] } 
          });
          if (assignedUser && assignedUser.email !== actor.email) {
            emailsToNotify.push(assignedUser.email);
          }
        }
      }

      // Deduplicate emails and add static security contact
      emailsToNotify.push('security@example.com');
      emailsToNotify = [...new Set(emailsToNotify)];

      if (emailsToNotify.length === 0) return;

      if (event === 'status_changed') {
        const slackMsg = `⚡ Vulnerability *${vuln.vulnId}* (${vuln.title}) status changed to *${vuln.status.replace(/_/g, ' ')}* by ${actor.name}.`;
        const emailSubject = `Status Update: ${vuln.vulnId} → ${vuln.status.replace(/_/g, ' ')}`;
        const emailBody = `
          <p>Vulnerability <strong>${vuln.vulnId}</strong> (<em>${vuln.title}</em>) status was changed to <strong>${vuln.status.replace(/_/g, ' ')}</strong> by ${actor.name}.</p>
        `;
        for (const email of emailsToNotify) await this.notify(email, slackMsg, emailSubject, emailBody);
      } else if (event === 'comment_added') {
        const slackMsg = `💬 New comment on *${vuln.vulnId}* (${vuln.title}) by ${actor.name}.`;
        const emailSubject = `New Comment: ${vuln.vulnId}`;
        const emailBody = `
          <p>A new comment was added to <strong>${vuln.vulnId}</strong> (<em>${vuln.title}</em>) by ${actor.name}.</p>
        `;
        for (const email of emailsToNotify) await this.notify(email, slackMsg, emailSubject, emailBody);
      } else if (event === 'assigned') {
        const slackMsg = `👤 Vulnerability *${vuln.vulnId}* (${vuln.title}) was assigned to you by ${actor.name}.`;
        const emailSubject = `Assigned to You: ${vuln.vulnId}`;
        const emailBody = `
          <p>Vulnerability <strong>${vuln.vulnId}</strong> (<em>${vuln.title}</em>) has been assigned to you by ${actor.name}.</p>
          <p>Please review and begin remediation as per the SLA timelines.</p>
        `;
        
        if (vuln.assignedTeam) {
          const assignedList = vuln.assignedTeam.split(',').map(s => s.trim()).filter(Boolean);
          for (const identifier of assignedList) {
            const assignedUser = await prisma.user.findFirst({ 
              where: { OR: [{ name: identifier }, { email: identifier }] } 
            });
            if (assignedUser && assignedUser.email !== actor.email) {
              await this.notify(assignedUser.email, slackMsg, emailSubject, emailBody);
            }
          }
        }
      }
    } catch (err) {
      console.error('Error in notifyVulnerabilityEvent:', err);
    }
  }
}

module.exports = NotificationService;
