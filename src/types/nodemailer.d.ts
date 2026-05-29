declare module 'nodemailer' {
  interface TransportOptions {
    [key: string]: any;
  }
  interface SendMailOptions {
    from: string;
    to: string;
    subject: string;
    text?: string;
    html?: string;
    [key: string]: any;
  }
  interface SentMessageInfo {
    messageId: string;
    [key: string]: any;
  }
  function createTransport(options: TransportOptions): {
    sendMail(mailOptions: SendMailOptions): Promise<SentMessageInfo>;
  };
  export { createTransport, SendMailOptions, SentMessageInfo };
}
