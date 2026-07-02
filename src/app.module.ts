import { Module } from '@nestjs/common'
import { AppController } from './app.controller'
import { AppService } from './app.service'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { MongooseModule } from '@nestjs/mongoose'
import { UserModule } from './user/user.module'
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { InterviewModule } from './interview/interview.module'
import { JwtStrategy } from './auth/jwt.strategy'

@Module({
  imports: [
    // ConfigModule： 负责加载和解析环境变量（如 .env 文件）
    ConfigModule.forRoot({
      isGlobal: true, //全局模块，可以在任何地方使用
      envFilePath: '.env.development' // 指定 .env 文件路径
    }),
    // MongooseModule： 负责连接和管理 MongoDB 数据库
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      // ConfigService：提供类型安全的方式来访问配置值
      useFactory: async (configService: ConfigService) => ({
        uri:
          configService.get<string>('MONGODB_URI') ||
          'mongodb://localhost:27017/yv'
      }),
      inject: [ConfigService]
    }),
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      // 异步配置 JWT
      useFactory: async (
        configService: ConfigService
      ): Promise<JwtModuleOptions> => {
        return {
          // 秘钥
          secret:
            configService.get<string>('JWT_SECRET') || 'yvzhidao-secret-key',
          // token 7 天后过期
          signOptions: {
            // Token 过期时间：7天
            expiresIn: configService.get<string>('JWT_EXPIRATION', '7d') as any
          }
        }
      },
      inject: [ConfigService],
      // 全局配置， 任何 Module 都能注入 JwtService
      global: true
    }),
    UserModule,
    InterviewModule
  ],

  controllers: [AppController],
  providers: [AppService, JwtStrategy]
})
export class AppModule {}
