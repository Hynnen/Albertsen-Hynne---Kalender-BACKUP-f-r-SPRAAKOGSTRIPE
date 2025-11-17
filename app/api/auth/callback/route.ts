import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getOAuthClient } from '@/lib/oauth'
import { encrypt } from '@/lib/crypto'

const { SESSION_COOKIE_NAME } = process.env

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  if (!code) return NextResponse.redirect(new URL('/', req.url))
  const o = getOAuthClient()
  const { tokens } = await o.getToken(code)
  if (!tokens.refresh_token) {
    return NextResponse.redirect(new URL('/?err=no_refresh_token', req.url))
  }
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE_NAME!, encrypt(tokens.refresh_token), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV==='production', path: '/', maxAge: 60*60*24*365
  })
  return NextResponse.redirect(new URL('/', req.url))
}
