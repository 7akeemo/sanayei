import nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'
import type { OtpPurpose, SendOtpResult } from './types.js'

let mailer: Transporter | null = null

function getMailer(): Transporter {
  if (mailer) return mailer
  const secure = process.env.EMAIL_SECURE !== 'false'
  mailer = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: Number(process.env.EMAIL_PORT) || 465,
    secure,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  })
  return mailer
}

export function isEmailConfigured(): boolean {
  const user = process.env.EMAIL_USER
  const pass = process.env.EMAIL_PASS
  return Boolean(user && pass)
}

export async function sendOtpEmail(
  toEmail: string,
  code: string,
  purpose: OtpPurpose,
): Promise<SendOtpResult> {
  if (!isEmailConfigured()) {
    console.log(`[demo] OTP code for ${toEmail} (${purpose}): ${code}`)
    return { demoMode: true }
  }
  let subject = 'كود تأكيد حسابك — صَنايعي'
  if (purpose === 'reset') subject = 'كود استعادة كلمة السر — صَنايعي'
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER
  const body = `كود التأكيد بتاعك في موقع صَنايعي هو: ${code}\nالكود صالح لمدة 10 دقايق بس.`
  await getMailer().sendMail({
    from: `"صَنايعي" <${from}>`,
    to: toEmail,
    subject,
    text: body,
  })
  return { demoMode: false }
}
