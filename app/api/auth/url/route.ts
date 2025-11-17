import { NextResponse } from 'next/server'
import { getAuthUrl } from '@/lib/oauth'

export async function GET() {
  return NextResponse.json({ url: getAuthUrl() })
}
