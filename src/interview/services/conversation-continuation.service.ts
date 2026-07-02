import { Injectable, Logger } from '@nestjs/common'
import { AIModelFactory } from 'src/ai/services/ai-model.factory'
import { Message } from './../../ai/interfaces/message.interface'
import { PromptTemplate } from '@langchain/core/prompts'
import { CONVERSATION_CONTINATION_PROMPT } from './../prompt/resume-analysis.prompt'

@Injectable()
export class ConversationContinuationService {
  private readonly logger = new Logger(ConversationContinuationService.name)

  constructor(private aiModelFactory: AIModelFactory) {}

  /**
   * 继续对话
   * @param history 历史消息
   * @returns 回答内容
   */
  async continue(history: Message[]): Promise<string> {
    //  创建 Prompt 模版
    const prompt = PromptTemplate.fromTemplate(CONVERSATION_CONTINATION_PROMPT)

    // 获取模型
    const model = this.aiModelFactory.createDefaultModel()

    // 组件链
    const chain = prompt.pipe(model)

    try {
      this.logger.log('继续对话,历史消息数', history.length)

      const response = await chain.invoke({
        history: history.map((m) => `${m.role}: ${m.content}`).join('\n')
      })

      // 获取回答内容

      const aiResponse = response.content as string

      this.logger.log('对话继续完成')
      return aiResponse
    } catch (error) {
      this.logger.error('继续对话失败', error)
      throw error
    }
  }
}
