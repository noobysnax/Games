import nodemailer from 'nodemailer';

/** Sends mail over SMTP. Without SMTP_URL, prints it to the log so links still work in development. */
export function createMailer(cfg) {
  const transport = cfg.smtpUrl ? nodemailer.createTransport(cfg.smtpUrl) : null;
  const sent = [];
  return {
    sent,
    async send(to, subject, text) {
      const body = `${text}\n\n${cfg.siteName}\n${cfg.publicUrl}\n`;
      if (!transport) {
        sent.push({ to, subject, text });
        if (sent.length > 50) sent.shift();
        if (!cfg.quiet) console.log(`\n--- email (SMTP_URL not set, so not sent) ---\nTo: ${to}\nSubject: ${subject}\n\n${body}---\n`);
        return true;
      }
      try {
        await transport.sendMail({ from: `"${cfg.siteName}" <${cfg.mailFrom}>`, to, subject, text: body });
        return true;
      } catch (e) {
        console.error('Email failed to send:', e.message);
        return false;
      }
    },
  };
}
