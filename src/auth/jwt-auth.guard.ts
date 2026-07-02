import {
  ExecutionContext,
  Injectable,
  UnauthorizedException
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { AuthGuard } from '@nestjs/passport'
import { IS_PUBLIC_KEY } from './public.decorator'

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super() // 调用父类构造函数
  }

  // canActivate 用于判断是否允许请求通过(是否有权限访问该接口)
  canActivate(context: ExecutionContext) {
    // 使用 Reflector 从当前请求的处理方法和类中提取公开接口的元数据
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(), // 获取当前处理方法的元数据
      context.getClass() // 获取当前类的元数据
    ])

    // 如果接口被标记为公共接口，直接运行通过
    if (isPublic) {
      return true
    }
    // 否则， 执行父类的 canActive 方法，进行 JWT 验证
    return super.canActivate(context)
  }

  handleRequest(err, user, info: Error) {
    if (err || !user) {
      throw new UnauthorizedException(info.message || '无效的 Token')
    }
    return user
  }
}
