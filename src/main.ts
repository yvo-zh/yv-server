import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { ValidationPipe } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)

  // 配置 Swagger
  const config = new DocumentBuilder()
    .setTitle('AI面试系统API')
    .setDescription('AI面试系统的API文档')
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: '请输入 JWT Token',
        in: 'header'
      },
      'bearer' // 这个名称与 @ApiBearerAuth() 对应
    )
    .build()

  const document = SwaggerModule.createDocument(app, config)
  console.log(document)

  SwaggerModule.setup('api', app, document)

  //  全局验证管道
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // 自动移除 DTO 中没有的声明
      transform: true // 自动类型转换
    })
  )
  await app.listen(process.env.PORT ?? 3000)
}
bootstrap()
