import { AIModelFactory } from './services/ai-model.factory'
import { Module } from '@nestjs/common'
import { SessionManager } from './services/session.manager'

@Module({
  imports: [AIModule],
  providers: [AIModelFactory, SessionManager],
  exports: [AIModelFactory, SessionManager]
})
export class AIModule {}
