export type NewEvent = {
  calendarId?: string
  summary: string
  description?: string
  location?: string
  startISO: string
  endISO: string
  allDay?: boolean
}

export type UpdateEvent = {
  calendarId?: string
  eventId: string
  summary?: string
  description?: string
  location?: string
  startISO?: string
  endISO?: string
  allDay?: boolean
}
