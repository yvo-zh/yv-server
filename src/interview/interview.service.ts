import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { ConditionalModule, ConfigService } from '@nestjs/config'
import { SessionManager } from 'src/ai/services/session.manager'
import { RESUME_ANALYSIS_SYSTEM_MESSAGE } from './prompt/resume-analysis.prompt'
import { ResumeAnalysisService } from './services/resume-analysis.service'
import { ConversationContinuationService } from './services/conversation-continuation.service'
import { ResumeQuizDto } from './dto/resume-quiz.dto'
import { Subject } from 'rxjs'
import { v4 as uuidv4 } from 'uuid'
import { InjectModel } from '@nestjs/mongoose'
import {
  ConsumptionRecord,
  ConsumptionRecordDocument,
  ConsumptionStatus,
  ConsumptionType
} from './schemas/consumption-record.schema'
import { Model, Types } from 'mongoose'
import {
  ResumeQuizResult,
  ResumeQuizResultDocument
} from './schemas/interview-quiz-result.schema'
import { UserDocument, User } from '../user/schemas/user.schema'
import { compare } from 'bcryptjs'
import { RadarDimension } from './schemas/interview-quiz-result.schema'
import { Strategy } from 'passport-jwt'
import { DocumentParserService } from './services/document-parser.service'
import { InterviewAIService } from './services/interview-ai.service'

export interface ProgressEvent {
  type: 'progress' | 'complete' | 'error' | 'timeout'
  step?: number
  label?: string
  progress: number // 0-100
  message?: string
  data?: any
  error?: string
  stage?: 'prepare' | 'generating' | 'saving' | 'done' // 当前阶段
}
/**
 * 面试服务
 *
 * 处理与面试相关的业务逻辑
 * 它依赖于 AIModelFactory 来获取 AI 模型， 而不是自己初始化模型
 *
 * 好处：
 *  1. 关注点分离：InterviewFactory 只关心业务逻辑，AI 模型的初始化交给 AIModelFactory
 *  2. 易于切换：如果以后要换 AI 模型，只需要该 AIMOdelFactory， InterviewService 不用改
 *  3. 易于测试：可以 mock AIModelFactory, 不用真实调用 API
 */
@Injectable()
export class InterviewService {
  private readonly logger = new Logger(InterviewService.name)

  constructor(
    private configService: ConfigService,
    private resumeAnalysisService: ResumeAnalysisService,
    private sessionManager: SessionManager,
    private continueConversationService: ConversationContinuationService,
    private documentParserService: DocumentParserService,
    private aiService: InterviewAIService,
    @InjectModel(ConsumptionRecord.name)
    private consumptionRecordModel: Model<ConsumptionRecordDocument>,
    @InjectModel(ResumeQuizResult.name)
    private resumeQuizResultModel: Model<ResumeQuizResultDocument>,
    @InjectModel(User.name)
    private userModel: Model<UserDocument>
  ) {}

  /**
   * 分析简历
   *
   * @param userId 用户 ID
   * @param position 岗位
   * @param resumeContent 简历内容
   * @param jobDescription 岗位描述
   * @returns 分析结果
   */
  async analyzeResume(
    userId: string,
    position: string,
    resumeContent: string,
    jobDescription: string
  ) {
    try {
      // 1. 创建新会话
      const systemMessage = RESUME_ANALYSIS_SYSTEM_MESSAGE(position)
      const sessionId = this.sessionManager.createSession(
        userId,
        position,
        systemMessage
      )
      this.logger.log(`创建会话：${sessionId}`)

      // 2.调用专门的简历分析服务
      const result = await this.resumeAnalysisService.analyze(
        resumeContent,
        jobDescription
      )

      // 3. 保存用户输入到会话
      this.sessionManager.addSessionMessage(
        sessionId,
        'user',
        `简历内容：${resumeContent}`
      )

      // 4. 保存 AI 回答到会话
      this.sessionManager.addSessionMessage(
        sessionId,
        'assistant',
        JSON.stringify(result)
      )
      return {
        sessionId,
        analysis: result
      }
    } catch (error) {
      this.logger.error('简历分析失败：', error)
      throw error
    }
  }

  async continueConversation(
    sessionId: string,
    userQuestion: string
  ): Promise<string> {
    try {
      // 添加用户问题到会话历史
      this.sessionManager.addSessionMessage(sessionId, 'user', userQuestion)

      // 获取会话历史
      const history = this.sessionManager.getRecentMessages(sessionId, 10)

      this.logger.log(`
        继续对话， sessionId: ${sessionId},历史消息数: ${history.length}
        `)

      // 调用专门的对话继续服务
      const aiResponse =
        await this.continueConversationService.continue(history)

      // 保存 AI 回答到会话
      this.sessionManager.addSessionMessage(sessionId, 'assistant', aiResponse)
      this.logger.log(`继续对话完成， sessionId: ${sessionId} `)

      return aiResponse
    } catch (error) {
      this.logger.error('继续对话失败：', error)
      throw error
    }
  }

  /**
   * 生成简历押题(带流式进度)
   * @param userId
   * @param dto
   */
  generateresumeQuizWithProgress(
    userId: string,
    dto: ResumeQuizDto
  ): Subject<ProgressEvent> {
    const subject = new Subject<ProgressEvent>()
    // 异步执行，通过 Subject 发送进度

    this.executeResuneQuiz(userId, dto, subject).catch((error) => {
      subject.error(error)
    })

    return subject
  }

  /**
   * 执行简历押题
   * @param userId
   * @param dto
   * @param progressSubject
   */
  private async executeResuneQuiz(
    userId: string,
    dto: ResumeQuizDto,
    progressSubject?: Subject<ProgressEvent>
  ): Promise<any> {
    let consumptionRecord: any = null
    const recordId = uuidv4()
    const resultId = uuidv4()
    // 处理错误
    try {
      // #region 1 ：幂等性检查
      if (dto.requestId) {
        // 查询数据库中是否有该请求的存在(请求成功或待处理)
        const existingRecord = await this.consumptionRecordModel.findOne({
          userId,
          'metadata.requestId': dto.requestId,
          status: {
            $in: [ConsumptionStatus.SUCCESS, ConsumptionStatus.PENDING]
          }
        })

        // 如果存在已经处理的请求，
        if (existingRecord) {
          // 如果请求成功，直接返回结果
          if (existingRecord.status === ConsumptionStatus.SUCCESS) {
            // 日志
            this.logger.log(
              `重复请求，返回已处理结果，结果：${JSON.stringify(existingRecord)}`
            )
            const existingResult = await this.resumeQuizResultModel.findOne({
              resultId: existingRecord.resultId
            })

            // 如果不存在已处理结果
            if (!existingResult) {
              throw new BadRequestException('结果不存在')
            }

            // 直接返回，不做后续的步骤
            return {
              resultId: existingResult.resultId,
              questions: existingResult.questions,
              summary: existingResult.summary,
              remainingCount: await this.getRemainingCount(userId, 'resume'),
              // 这里标记是从缓存返回的结果
              isFromCache: true
            }
          }

          // 如果请求还在处理，告知等待
          if (existingRecord.status === ConsumptionStatus.PENDING) {
            throw new BadRequestException('该请求还在处理中,请稍后查询结果')
          }
        }
      }
      // #endregion

      // #region 2 ：检查并扣除次数

      const user = await this.userModel.findOneAndUpdate(
        {
          _id: userId,
          resumeRemainingCount: {
            $gt: 0 // 检查是否有剩余次数
          }
        },
        {
          $inc: {
            resumeRemainingCount: -1 // 原子操作：余额减1
          }
        },
        {
          new: false // 返回更新前文档
        }
      )

      console.log('dto', dto)
      // 检查是否扣费成功
      if (!user) {
        throw new BadRequestException('简历押题次数不足，请前往充值页面购买')
      }
      this.logger.log(`
        用户扣除费用成功：userId:${userId}, 扣费前 = ${user.resumeRemainingCount}
        `)
      // 如果扣费失败在 catch 中处理
      // #endregion

      // #region 3.创建消费记录(PENDING)
      consumptionRecord = await this.consumptionRecordModel.create({
        recordId,
        user: new Types.ObjectId(userId),
        userId,
        type: ConsumptionType.RESUME_QUIZ,
        status: ConsumptionStatus.PENDING,
        consumedCount: 1,
        description: `简历押题 - ${dto.company} ${dto.positionName}`,
        inputData: {
          company: dto.company || '',
          positionName: dto.positionName,
          minSalary: dto.minSalary,
          maxSalary: dto.maxSalary,
          jd: dto.jd,
          resumeId: dto.resumeId
        },
        resultId,

        // 元数据 (包含幂等性检查的 requestId)
        metadata: {
          requestId: dto.requestId, // 用于幂等性检查
          promptVersion: dto.promptVersion
        },
        startedAt: new Date()
      })

      this.logger.log(`
        创建消费记录成功：recordId=${recordId}
        `)
      // #endregion

      // #region 步骤1 ：准备阶段
      this.logger.log(`resumeId: ${dto.resumeId}`)
      const resumeContent = await this.extractResumeContent(userId, dto)
      this.logger.log(`简历内容提取成功: 长度 = ${resumeContent.length} 字符`)

      this.emitProgress(progressSubject, 5, '简历解析完成...')
      this.emitProgress(progressSubject, 10, '准备就绪，即将开始 AI 生成...')

      // 阶段2： 调用 AI 生成阶段（10-90%）
      const aiStartTime = Date.now()
      this.logger.log(`开始生成押题部分...`)
      this.emitProgress(
        progressSubject,
        15,
        'AI 正在理解您的简历内容并生成面试问题...'
      )

      // #region 第一步： 生产押题部分
      const questionsResult =
        await this.aiService.generateResumeQuizQuestionsOnly({
          company: dto?.company,
          positionName: dto?.positionName,
          minSalary: dto?.minSalary,
          maxSalary: dto?.maxSalary,
          jd: dto?.jd,
          resumeContent
        })

      this.logger.log(
        `押题部分生成：问题数=${questionsResult.questions?.length || 0}`
      )
      this.emitProgress(
        progressSubject,
        50,
        '押题部分生成完成,开始分析匹配度...'
      )
      // #endregion
      // #region 第二步： 分析匹配度
      this.logger.log(`开始生成匹配度分析...`)
      this.emitProgress(progressSubject, 60, 'AI 正在分析您与岗位匹配度...')

      const analysisResult =
        await this.aiService.generateResumeQuizAnalysisOnly({
          company: dto?.company,
          positionName: dto?.positionName,
          minSalary: dto?.minSalary,
          maxSalary: dto?.maxSalary,
          jd: dto?.jd,
          resumeContent
        })

      this.logger.log(`匹配度分析完成`)

      const aiDuration = Date.now() - aiStartTime
      this.logger.log(
        `AI 生成押题完成，耗时: ${aiDuration}ms (${(aiDuration / 1000).toFixed(2)}s)`
      )
      // #endregion

      // 合并两部分结果
      const aiResult = {
        ...questionsResult,
        ...analysisResult
      }
      // #endregion

      // #region 4. 保存结果

      // ========== 阶段 3: 保存结果阶段==========
      const quizResult = await this.resumeQuizResultModel.create({
        resultId,
        user: new Types.ObjectId(userId),
        userId,
        resumeId: dto.resumeId,
        company: dto?.company || '',
        position: dto.positionName,
        jobDescription: dto.jd,
        questions: aiResult.questions,
        totalQuestions: aiResult.questions.length,
        summary: aiResult.summary,
        // AI生成的分析报告数据
        matchScore: aiResult.matchScore,
        matchLevel: aiResult.matchLevel,
        matchedSkills: aiResult.matchedSkills,
        missingSkills: aiResult.missingSkills,
        knowledgeGaps: aiResult.knowledgeGaps,
        learningPriorities: aiResult.learningPriorities,
        radarData: aiResult.radarData,
        strengths: aiResult.strengths,
        weaknesses: aiResult.weaknesses,
        interviewTips: aiResult.interviewTips,
        // 元数据
        consumptionRecordId: recordId,
        aiModel: 'deepseek-chat',
        promptVersion: dto.promptVersion || 'v2'
      })

      this.logger.log(`✅ 结果保存成功: resultId=${resultId}`)

      // 更新消费记录为成功
      await this.consumptionRecordModel.findByIdAndUpdate(
        consumptionRecord._id,
        {
          $set: {
            status: ConsumptionStatus.SUCCESS,
            outputData: {
              resultId,
              questionCount: aiResult.questions.length
            },
            aiModel: 'deepseek-chat',
            promptTokens: aiResult.usage?.promptTokens,
            completionTokens: aiResult.usage?.completionTokens,
            totalTokens: aiResult.usage?.totalTokens,
            completedAt: new Date()
          }
        }
      )

      this.logger.log(
        `✅ 消费记录已更新为成功状态: recordId=${consumptionRecord.recordId}`
      )
      // ========== 阶段 4: 返回结果==========
      const result = {
        resultId: resultId,
        questions: questionsResult.questions,
        summary: questionsResult.summary,
        // 匹配度分析数据
        matchScore: analysisResult.matchScore,
        matchLevel: analysisResult.matchLevel,
        matchedSkills: analysisResult.matchedSkills,
        missingSkills: analysisResult.missingSkills,
        knowledgeGaps: analysisResult.knowledgeGaps,
        learningPriorities: analysisResult.learningPriorities,
        radarData: analysisResult.radarData,
        strengths: analysisResult.strengths,
        weaknesses: analysisResult.weaknesses,
        interviewTips: analysisResult.interviewTips
      }

      // 发送完成事件
      this.emitProgress(
        progressSubject,
        100,
        `✅ 所有分析完成，正在保存结果...响应数据为${JSON.stringify(result)}`
      )
      return result
    } catch (error) {
      this.logger.error(
        `❌ 简历押题生成失败: userId=${userId}, error=${error.message}`,
        error.stack
      )

      // ========== 失败回滚流程 ==========
      try {
        // #region 1.返回次数
        this.logger.log(`
        开始返回次数： userId=${userId}
        `)
        await this.refundCount(userId, 'resume')
        this.logger.log(`
        返回次数成功： userId=${userId}
        `)
        // #endregion

        // #region 2.更新消费记录为失败
      } catch (refundError) {
        // 退款失败：需要人工处理
        this.logger.log(
          ` 退款流程失败！这是严重问题，需要人工介入！` +
            `userId=${userId}` +
            `originalError=${refundError.message}` +
            `refundError=${refundError.message}`,
          refundError.stack
          // todo: 这里应该发送警告通知（邮件/钉钉等）
        )
      }

      // 3. 发送错误事件给前端
      if (progressSubject && !progressSubject.closed) {
        progressSubject.next({
          type: 'error',
          progress: 0,
          label: '生成失败',
          error: error
        })
        progressSubject.complete()
      }
      // #endregion

      throw error
    }
  }

  private getStagePrompt(
    progressSubject: Subject<ProgressEvent> | undefined
  ): void {
    if (!progressSubject) return
    const progressMessages = [
      // 0-20% 理解阶段
      { progress: 0.05, message: 'AI 正在深度理解您的简历内容...' },
      { progress: 0.1, message: 'AI 正在发分析您的技术栈和项目经验...' },
      { progress: 0.15, message: 'AI 正在识别您的核心竞争力...' },
      { progress: 0.2, message: 'AI 正在对比岗位要求与您的背景...' },
      // 20-50% 设计问题阶段
      { progress: 0.25, message: 'AI 正在设计针对性的技术问题...' },
      { progress: 0.3, message: 'AI 正在挖掘您简历中的项目亮点...' },
      { progress: 0.35, message: 'AI 正在构思场景化的面试问题...' },
      { progress: 0.4, message: 'AI 正在设计不同难度的问题组合...' },
      { progress: 0.45, message: 'AI 正在分析您的技术深度和广度...' },
      { progress: 0.5, message: 'AI 正在生成基于 STAR 法则的答案...' },

      // 50-70% 优化阶段
      { progress: 0.55, message: 'AI 正在优化问题的表达方式...' },
      { progress: 0.6, message: 'AI 正在为您准备回答的要点和技巧...' },
      { progress: 0.65, message: 'AI 正在提炼您项目成果和亮点...' },
      { progress: 0.7, message: 'AI 正在调整问题难度分布...' },

      // 70-85% 完善阶段
      { progress: 0.75, message: 'AI 正在补充技术关键词和考察点...' },
      { progress: 0.8, message: 'AI 正在完善综合评估建议...' },
      { progress: 0.85, message: 'AI 正在做最后的质量检查...' },
      { progress: 0.9, message: 'AI 即将完成问题的生成...' }
    ]

    console.log('progressSubject', progressSubject)
    // 模拟一个定时器： 每个一秒， 响应一次数据
    let progress = 0
    let currentMessage = progressMessages[0]
    const interval = setInterval(() => {
      progress += 1
      currentMessage = progressMessages[progress]

      // 发送进度事件
      this.emitProgress(
        progressSubject,
        progress,
        currentMessage.message,
        'generating'
      )

      // 简单处理，到了 progressMessage 的 length 就结束了

      if (progress === progressMessages.length - 1) {
        clearInterval(interval)
        this.emitProgress(progressSubject, 100, 'AI 已完成问题生成', 'done')
        return {
          questions: [],
          analysis: []
        }
      }
    }, 1000)
  }

  /**
   * 提取用户简历内容
   * @param userId
   * @param dto
   * @returns
   */
  private async extractResumeContent(
    userId: string,
    dto: ResumeQuizDto
  ): Promise<string> {
    // 优先级1： 如果直接提供了简历文本，使用它
    if (dto.resumeContent) {
      this.logger.log(
        `使用直接提供的简历文本，长度=${dto.resumeContent.length} 字符`
      )
      return dto.resumeContent
    }
    // 优先级2： 如果提供了resumeURL,从URL下载并解析
    if (dto.resumeURL) {
      try {
        // 1. 从 URL 下载文件
        const rawText = await this.documentParserService.parseDocumentFromUrl(
          dto.resumeURL
        )
        // 2.清理文本(移除空行、换行符等特殊字符)
        const cleanedText = this.documentParserService.cleanText(rawText)

        // 3. 验证内容质量
        const validation =
          this.documentParserService.validateResumeContent(cleanedText)
        if (!validation.isValid) {
          throw new BadRequestException(validation.reason)
        }
        // 4. 记录任何警告
        if (validation.warnings && validation.warnings.length > 0) {
          this.logger.warn(
            `简历文件解析警告：${validation.warnings.join('；')}`
          )
        }
        // 5. 检查内容长度（避免超长）
        const estimatedTokens =
          this.documentParserService.estimateTokens(cleanedText)
        if (estimatedTokens > 60000) {
          this.logger.warn(`简历内容过长: ${estimatedTokens} tokens,将进行截断`)
        }
        // 截取前 60000 tokens 对应字符
        const maxChars = 60000 * 1.5 // 约 90000 字符
        const truncatedText = cleanedText.slice(0, maxChars)

        this.logger.log(
          `简历解析成功：长度=${truncatedText.length} 字符` +
            `，tokens=${estimatedTokens}`
        )
        return truncatedText
      } catch (error) {
        // 文件解析失败，返回有好信息
        if (error instanceof BadRequestException) {
          throw error
        }
        this.logger.error(
          `解析简历文件失败: resumeURL=${dto.resumeURL}, error=${error.message}`,
          error.stack
        )
        throw new BadRequestException(
          `简历文件解析失败：${error.message}。` +
            `建议：确保上传的是文本型 PDF 或 DOCX 文件，未加密且未损坏` +
            `或者直接粘贴简历文本`
        )
      }
    }
    // 都没有提供返回错误
    throw new BadRequestException('请提供简历 url 或简历内容')
  }

  /**
   * 发送进度事件
   * @param subject 进度 Subject
   * @param progress 进度百分比（0-100）
   * @param label 进度提示文本
   * @param stage 当前阶段
   */
  private emitProgress(
    subject: Subject<ProgressEvent> | undefined,
    progress: number,
    label: string,
    stage?: 'prepare' | 'generating' | 'saving' | 'done'
  ): void {
    if (subject && !subject.closed) {
      subject.next({
        type: 'progress',
        progress: Math.min(Math.max(progress, 0), 100), //确保在 1-100 范围内
        label,
        message: label,
        stage
      })
    }
  }

  /**
   * 获取剩余次数
   * @param userId
   * @param type （resume: 简历押题， special:专项面试。 behavior：HR + 行测面试）
   * @returns
   */
  private async getRemainingCount(
    userId: string,
    type: 'resume' | 'special' | 'behavior'
  ): Promise<number> {
    // 查询当前用户剩余次数
    const user = await this.userModel.findById(userId)

    // 用户不存在，返回 0
    if (!user) {
      return 0
    }
    switch (type) {
      case 'resume':
        return user.resumeRemainingCount
      case 'special':
        return user.specialRemainingCount
      case 'behavior':
        return user.specialRemainingCount
    }
  }

  /**
   * 退还次数
   * @param userId
   * @param type （resume: 简历押题， special:专项面试。 behavior：HR + 行测面试）
   * @returns
   */
  private async refundCount(
    userId: string,
    type: 'resume' | 'special' | 'behavior'
  ): Promise<void> {
    const field =
      type === 'resume'
        ? 'resumeRemainingCount'
        : type === 'special'
          ? 'specialRemainingCount'
          : 'behaviorRemainingCount'

    // 使用原子操作退还次数
    const result = await this.userModel.findByIdAndUpdate(
      userId,
      { $inc: { [field]: 1 } },
      { returnDocument: 'after' }
    )

    // 验证退款是否成功
    if (!result) {
      throw new Error(`退款失败: 用户不存在 userId:=${userId}`)
    }

    this.logger.log(
      `退款成功: userId:=${userId}, type:=${type}，, 退还后 = ${result[field]}`
    )
  }
}
