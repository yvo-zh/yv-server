export interface Message {
  role: string
  content: string
}

export interface SessionData {
  sessionId: string
  userId: string
  position: string
  messages: Message[]
  createdAt: Date
  lastUpdatedAt: Date
}
