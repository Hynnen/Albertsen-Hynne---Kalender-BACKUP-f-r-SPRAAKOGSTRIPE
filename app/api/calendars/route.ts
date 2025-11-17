import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'

export async function GET() {
  try {
    const cal = await calendarClientFromCookie()
    const res = await cal.calendarList.list()
    const items = (res.data.items || []).map(i => ({
      id: i.id,
      summary: i.summary,
      primary: i.primary || false,
      backgroundColor: i.backgroundColor,
    }))
    return NextResponse.json(items)
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 401 })
  }
}
