import { v4 as generateSessionId } from 'uuid'

/**
 * 会话管理服务
 *
 * 这个服务负责管理用户和 AI 的对话服务
 * -维护用户会话历史
 * -管理会话的生命周期
 * -提供会话数据的查询方法
 */

import { Injectable, Logger } from '@nestjs/common'
import { SessionData, Message } from '../interfaces/message.interface'

@Injectable()
export class SessionManager {
  private readonly Logger = new Logger(SessionManager.name)

  // 内存存储会话数据
  private sessionMap = new Map<string, SessionData>()

  /**
   * 创建新会话
   *
   * @param userId 用户 ID
   * @param position 职位名称
   * @param systemMessage 系统消息（AI定义的角色）
   * @returns 会话 ID
   */
  createSession(
    userId: string,
    position: string,
    systemMessage: string
  ): string {
    const sessionId = generateSessionId()
    const session: SessionData = {
      sessionId,
      userId,
      position,
      messages: [
        {
          role: 'system',
          content: systemMessage
        }
      ],
      createdAt: new Date(),
      lastUpdatedAt: new Date()
    }
    this.sessionMap.set(sessionId, session)
    this.Logger.log(
      `创建会话: ${sessionId}, 用户: ${userId}, 职位: ${position}`
    )
    return sessionId
  }

  /**
   * 添加消息到会话
   *
   * @param sessionId 会话 ID
   * @param role 消息角色（user 或 assistant）
   * @param content 消息内容
   */
  addSessionMessage(
    sessionId: string,
    role: 'user' | 'assistant',
    content: string
  ): void {
    const session = this.sessionMap.get(sessionId)
    if (!session) {
      throw new Error(`会话不存在: ${sessionId}`)
    }
    session.messages.push({ role, content })
    session.lastUpdatedAt = new Date()
    this.Logger.log(`添加消息到会话: ${sessionId}: ${role}`)
  }

  /**
   * 获取会话历史记录
   *
   * @param sessionId 会话 ID
   * @returns 会话历史记录
   */
  getHistory(sessionId: string): Message[] {
    const session = this.sessionMap.get(sessionId)
    return session?.messages || []
  }

  /**
   * 获取最近 count 条消息
   *
   * @param sessionId 会话 ID
   * @param count 最近消息数量
   * @returns 最近 count 条消息
   */
  getRecentMessages(sessionId: string, count: number = 10): Message[] {
    const history = this.getHistory(sessionId)
    if (history.length === 0) {
      return []
    }

    //  System Message 第一条必须保存
    const systemMessage = history[0]

    // 获取最近 count 条消息
    const recentMessages = history.slice(-count)

    // 如果最近的消息中不包含 System Message，添加到消息列表中
    if (recentMessages[0].role !== 'system') {
      return [systemMessage, ...recentMessages]
    }
    return recentMessages
  }

  /**
   * 结束会话
   *
   * @param sessionId 会话 ID
   */
  endSession(sessionId: string): void {
    if (this.sessionMap.has(sessionId)) {
      this.sessionMap.delete(sessionId)
      this.Logger.log(`结束会话: ${sessionId}`)
    }
  }

  cleanupExpiredSessions(): void {
    const now = new Date()
    const expirationTime = 60 * 60 * 1000 // 1 分钟
    for (const [sessionId, session] of this.sessionMap.entries()) {
      if (now.getTime() - session.lastUpdatedAt.getTime() > expirationTime) {
        this.Logger.log(`会话 ${sessionId} 过期，结束会话`)
        this.sessionMap.delete(sessionId)
      }
    }
  }
}
