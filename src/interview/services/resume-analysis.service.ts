import { PromptTemplate } from '@langchain/core/prompts'
import { Injectable, Logger } from '@nestjs/common'
import { AIModelFactory } from 'src/ai/services/ai-model.factory'
import { RESUME_ANALYSIS_PROMPT } from './../prompt/resume-analysis.prompt'
import { JsonOutputParser } from '@langchain/core/output_parsers'

@Injectable()
export class ResumeAnalysisService {
  private readonly logger = new Logger(ResumeAnalysisService.name)

  constructor(private aiModelFactory: AIModelFactory) {}

  /**
   * 分析简历
   * @param resumeContent 简历内容
   * @param jobDescription 岗位描述
   * @returns 分析结果
   */
  async analyze(resumeContent: string, jobDescription: string): Promise<any> {
    // 1. 创建 Prompt 模版
    const prompt = PromptTemplate.fromTemplate(RESUME_ANALYSIS_PROMPT)
    // 2. 获取模型
    const model = this.aiModelFactory.createDefaultModel()
    // 3. 输出解析器
    const parser = new JsonOutputParser()
    // 4. 组建链
    const chain = prompt.pipe(model).pipe(parser)

    try {
      this.logger.log('开始分析简历')
      const result = await chain.invoke({
        resume_content: resumeContent,
        job_description: jobDescription
      })
      this.logger.log('简历分析完成')
      return result
    } catch (error) {
      this.logger.error(error)
      throw error
    }
  }
}
