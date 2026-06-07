import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseIntPipe,
  NotFoundException
} from '@nestjs/common'

import { UserService } from './user.service'
import type { User } from './user.service'
import { CreateUserDto } from './dto/create-user.dto'

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  findAll(): User[] {
    return this.userService.findAll()
  }

  /**
   * 根据 id 查询用户信息
   * @Param('id', ParseIntPipe) 获取路由参数 id ;  ParseIntPipe 将字符串转为数字
   * @param id
   * @returns
   */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number): User {
    const user = this.userService.findOne(id)
    if (!user) {
      throw new NotFoundException(`用户 ID ${id} 不存在`)
    }
    return user
  }

  /**
   * 新建用户
   * @Body() 获取请求数据
   * @param createUserDto
   * @returns
   */
  @Post()
  create(@Body() createUserDto: CreateUserDto): User {
    return this.userService.create(createUserDto)
  }
}
