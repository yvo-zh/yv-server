import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'

//  使用 @Injectable 装饰器使 JwtStrategy 可以被 NestJs 的依赖注入系统管理
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  // 构造函数接收 ConfigService 实例， 用于获取配置
  constructor(private readonly configServuce: ConfigService) {
    // 调用父类构造函数，传递 JWT 的选项配置
    super({
      // 从请求的 Authorization 头部提取 Bearer Token
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      // 不忽略 JWT 的过期时间（false）
      ignoreExpiration: false,
      // 获取 JWT 的秘钥， 如果配置中没有找到， 则使用默认值
      secretOrKey:
        configServuce.get<string>('JWT_SECRET') || 'yvzhidao-secret-key'
    })
  }
  async validate(payload: any) {
    // 返回有效的用户信息 (可以将其存储在请求的 user 对象中，后续中间件可以访问)
    return {
      userId: payload.userId,
      username: payload.username,
      email: payload.email
    }
  }
}
