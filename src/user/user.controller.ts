import {
  Controller,
  Post,
  Body,
  Get,
  Request,
  UseGuards,
  Put
} from '@nestjs/common'

import { UserService } from './user.service'
import { RegisterDto } from './dto/register.dto'
import { ResponseUtil } from 'src/common/utils/response.util'
import { LoginDto } from './dto/login.dto'
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard'
import { Public } from 'src/auth/public.decorator'

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post('register')
  @Public()
  async register(@Body() registorDto: RegisterDto) {
    const result = await this.userService.register(registorDto)
    return ResponseUtil.success(result, '注册成功')
  }

  @Post('login')
  @Public()
  async login(@Body() loginDto: LoginDto) {
    const result = await this.userService.login(loginDto)
    return ResponseUtil.success(result, '登录成功')
  }

  @Get('info')
  async getUserInfo(@Request() req: any) {
    // req.user 就是从 token 中提取出来的用户信息
    const { userId } = req.user
    const userInfo = await this.userService.getUserInfo(userId)
    return ResponseUtil.success(userInfo, '获取成功')
  }

  @Put('profile')
  async updateUserProfile(@Request() req: any, @Body() updateUserDto) {
    const { userId } = req.user
    const user = await this.userService.updateUser(userId, updateUserDto)
    return ResponseUtil.success(user, '更新成功')
  }
}
