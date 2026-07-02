import { Module } from '@nestjs/common'
import { InterviewController } from './interview.controller'
import { InterviewService } from './interview.service'
import { ResumeAnalysisService } from './services/resume-analysis.service'
import { SessionManager } from 'src/ai/services/session.manager'
import { ConversationContinuationService } from './services/conversation-continuation.service'
import { DocumentParserService } from './services/document-parser.service'
import { AIModule } from 'src/ai/ai.module'
import {
  ConsumptionRecord,
  ConsumptionRecordSchema
} from './schemas/consumption-record.schema'
import {
  ResumeQuizResult,
  ResumeQuizResultSchema
} from './schemas/interview-quiz-result.schema'
import { User, UserSchema } from 'src/user/schemas/user.schema'
import { MongooseModule } from '@nestjs/mongoose'
import { InterviewAIService } from './services/interview-ai.service'

@Module({
  imports: [
    AIModule,
    MongooseModule.forFeature([
      {
        name: ConsumptionRecord.name,
        schema: ConsumptionRecordSchema
      },
      {
        name: ResumeQuizResult.name,
        schema: ResumeQuizResultSchema
      },
      {
        name: User.name,
        schema: UserSchema
      }
    ])
  ],
  controllers: [InterviewController],
  providers: [
    InterviewService,
    ResumeAnalysisService,
    SessionManager,
    ConversationContinuationService,
    DocumentParserService,
    InterviewAIService
  ]
})
export class InterviewModule {}
