import { Module } from '@nestjs/common'
import { AppController } from './app.controller'
import { AppService } from './app.service'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { MongooseModule } from '@nestjs/mongoose'
import { UserModule } from './user/user.module'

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
    UserModule
  ],

  controllers: [AppController],
  providers: [AppService]
})
export class AppModule {}
