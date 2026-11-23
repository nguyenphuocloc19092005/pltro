import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface MailMessage {
  to: string;
  subject: string;
  /** Plain-text body; always sent so every mail client can read it. */
  text: string;
  html?: string;
  attachments?: MailAttachment[];
}

/**
 * Sends email through any SMTP server (Gmail app password, Brevo, Mailtrap...).
 * When SMTP_HOST is empty (local dev) messages are printed to the console instead,
 * so flows such as "forgot password" still work without a mail account.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST') ?? '';
    const port = Number(config.get<string>('SMTP_PORT') ?? '587');
    this.from = config.get<string>('MAIL_FROM') ?? 'PLtro <no-reply@pltro.local>';
    this.transporter =
      host === ''
        ? null
        : createTransport({
            host,
            port,
            // 465 = implicit TLS; 587 = STARTTLS upgrade.
            secure: port === 465,
            auth: {
              user: config.get<string>('SMTP_USER') ?? '',
              pass: config.get<string>('SMTP_PASS') ?? '',
            },
          });
  }

  get isConfigured(): boolean {
    return this.transporter !== null;
  }

  /** Never throws: a mail failure must not break the business action that triggered it. */
  async send(message: MailMessage): Promise<boolean> {
    if (this.transporter === null) {
      this.logger.log(`[DEV MAIL] to=${message.to} | ${message.subject}\n${message.text}`);
      return true;
    }
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        attachments: message.attachments,
      });
      return true;
    } catch (error) {
      this.logger.error(`Sending mail to ${message.to} failed`, error instanceof Error ? error.stack : String(error));
      return false;
    }
  }
}
