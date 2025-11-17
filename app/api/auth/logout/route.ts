import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

const { SESSION_COOKIE_NAME } = process.env

export async function POST() {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE_NAME!, '', { httpOnly:true, path:'/', maxAge:0 })
  return NextResponse.json({ ok:true })
}
