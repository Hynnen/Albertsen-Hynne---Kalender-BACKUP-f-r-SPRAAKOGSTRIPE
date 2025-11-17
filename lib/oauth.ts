import { google } from 'googleapis'
import { cookies } from 'next/headers'
import { decrypt } from '@/lib/crypto'

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, OAUTH_REDIRECT, SESSION_COOKIE_NAME } = process.env

export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly'
]

export function getOAuthClient() {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !OAUTH_REDIRECT) {
    throw new Error('Missing OAuth env vars')
  }
  return new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, OAUTH_REDIRECT)
}

export function getAuthUrl() {
  const o = getOAuthClient()
  return o.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES
  })
}

export async function getClientFromCookie() {
  const cookieStore = await cookies()
  const rt = cookieStore.get(SESSION_COOKIE_NAME!)?.value
  if (!rt) throw new Error('Not authenticated')
  const refresh_token = decrypt(rt)
  const o = getOAuthClient()
  o.setCredentials({ refresh_token })
  return o
}

export async function calendarClientFromCookie() {
  const auth = await getClientFromCookie()
  return google.calendar({ version: 'v3', auth })
}
