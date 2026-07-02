import { Body, Controller, Post, Request, Res, UseGuards } from '@nestjs/common'
import { InterviewService } from './interview.service'
import { AnalyzeResumeDto } from './dto/analyze-resume.dto'
import { ContinueConversationDto } from './dto/continue-conversation.dto'
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard'
import { ApiBearerAuth } from '@nestjs/swagger'
import { ResumeQuizDto } from './dto/resume-quiz.dto'
import type { Response } from 'express'

@Controller('interview')
@UseGuards(JwtAuthGuard)
export class InterviewController {
  constructor(private interviewService: InterviewService) {}

  /**
   * 分析报告
   * @param body
   * @param req
   */
  @Post('/analyze-resume')
  @ApiBearerAuth('bearer')
  async analyzeResume(@Body() body: AnalyzeResumeDto, @Request() req: any) {
    const result = await this.interviewService.analyzeResume(
      req.user.userId,
      body.position,
      body.resume,
      body.jobDescription
    )

    return {
      code: 200,
      data: result
    }
  }

  /**
   * 对话历史和上下文管理
   * @param body
   */
  @Post('/continue-conversation')
  @ApiBearerAuth('bearer')
  async continueConversation(@Body() body: ContinueConversationDto) {
    const result = await this.interviewService.continueConversation(
      body.sessionId,
      body.userQuestion
    )

    return {
      code: 200,
      data: {
        response: result
      }
    }
  }

  /**
   * 简历押题
   * @param dto
   * @param req
   * @param res
   */
  @Post('resume/quiz/stream')
  @ApiBearerAuth('bearer')
  @UseGuards(JwtAuthGuard)
  async remuseQuizStream(
    @Body() dto: ResumeQuizDto,
    @Request() req: any,
    @Res({ passthrough: true }) res: Response
  ): Promise<void> {
    const userId = req.user.userId

    // 设置 SSE 响应头

    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no') // 禁用 Ngnix 缓存

    // 订阅进度事件

    const subscription = this.interviewService
      .generateresumeQuizWithProgress(userId, dto)
      .subscribe({
        next: (event) => {
          console.log('Received event:', event)
          // 发送 SSE 事件
          res.write(`data:${JSON.stringify(event)}\n\n`)
        },
        error: (error) => {
          // 发送错误事件
          res.write(
            `data: ${JSON.stringify({
              type: 'error',
              error: error.message
            })}\n\n`
          )
          res.end()
        },
        complete: () => {
          // 完成后关闭链接
          res.end()
        }
      })
    // 客户端断开连接时取消订阅
    req.on('close', () => {
      subscription.unsubscribe()
    })
  }
}
