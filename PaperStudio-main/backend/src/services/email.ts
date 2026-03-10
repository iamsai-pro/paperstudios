import { config } from '../config.js'

const RESEND_API = 'https://api.resend.com/emails'
const FROM_EMAIL = process.env.INVITE_FROM_EMAIL || 'PaperStudio <onboarding@resend.dev>'

export type InviteEmailParams = {
  to: string
  projectTitle: string
  inviterEmail: string | null
  acceptLink: string
}

export async function sendInviteEmail(params: InviteEmailParams): Promise<{ sent: boolean; error?: string }> {
  const { to, projectTitle, inviterEmail, acceptLink } = params

  const signupUrl = `${config.frontendUrl}/signup`
  const subject = `You're invited to collaborate on "${projectTitle}"`
  const body =
    `You've been invited to collaborate on the project "${projectTitle}"${inviterEmail ? ` by ${inviterEmail}` : ''}.\n\n` +
    `Accept the invitation (sign in or sign up with this email first if needed):\n${acceptLink}\n\n` +
    `If you don't have an account yet, sign up here: ${signupUrl}\nThen use the accept link above. This link expires in ${config.inviteExpiryDays} days.`

  if (!config.resendApiKey) {
    console.warn('[Invite] RESEND_API_KEY not set; invitation can be created but email will not be sent. Set RESEND_API_KEY in backend .env to send invite emails.')
    return { sent: false, error: 'Email not configured (RESEND_API_KEY missing)' }
  }

  try {
    const res = await fetch(RESEND_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.resendApiKey}`,
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [to],
        subject,
        text: body,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      return { sent: false, error: (data as any).message || res.statusText }
    }
    return { sent: true }
  } catch (e: any) {
    return { sent: false, error: e.message || 'Failed to send email' }
  }
}
