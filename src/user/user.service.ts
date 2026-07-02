import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException
} from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model } from 'mongoose'
import { RegisterDto } from './dto/register.dto'
import { User, UserDocument } from './schemas/user.schema'
import { LoginDto } from './dto/login.dto'
import { JwtService } from '@nestjs/jwt'
import { UpdateUserDto } from './dto/update-user.dto'

@Injectable()
export class UserService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private readonly jwtService: JwtService
  ) {}

  /**
   * 注册
   * @param registorDto
   * @returns
   */
  async register(registorDto: RegisterDto) {
    const { username, email, password } = registorDto

    // 检查用户名是否存在
    const existingUser = await this.userModel.findOne({ username })
    if (existingUser) {
      throw new BadGatewayException('用户名已存在')
    }

    // 创建新用户
    // 密码加密会在 Schema 的 pre('save') 中处理
    const newUser = new this.userModel({ username, email, password })
    await newUser.save()

    // 返回用户信息（不包含密码）
    const result = newUser.toObject()
    delete result.password
    return result
  }

  /**
   * 登录
   * @param loginDto
   * @returns
   */
  async login(loginDto: LoginDto) {
    const { email, password } = loginDto

    // 查找用户(根据 email 查找用户)
    const user = await this.userModel.findOne({ email })
    if (!user) {
      throw new UnauthorizedException('邮箱或密码不正确')
    }

    // 验证密码
    const isPasswordValid = await user.comparePassword(password)
    if (!isPasswordValid) {
      throw new UnauthorizedException('邮箱或密码不正确')
    }

    // 生成 token
    const token = this.jwtService.sign({
      userId: user._id.toString(),
      username: user.username,
      email: user.email
    })

    // 返回 token 和用户信息
    const userInfo = user.toObject()
    delete userInfo.password
    return {
      token,
      user: userInfo
    }
  }

  /**
   * 获取用户信息
   */
  async getUserInfo(userId: string) {
    // lean: Mongoose的一个优化方法，返回的是普通对象，不是 Mongoose 优化对象。内存占用更少，查询速度更快
    const user = await this.userModel.findById(userId).lean()
    if (!user) {
      throw new NotFoundException('用户不存在')
    }
    // 不返回密码
    delete user.password
    return user
  }

  /**
   * 更新用户信息
   */
  async updateUser(userId: string, updateUserDto: UpdateUserDto) {
    // 如果更新邮箱，检查邮箱是否已被使用
    if (updateUserDto.email) {
      const exitingUser = await this.userModel.findOne({
        email: updateUserDto.email,
        _id: { $ne: userId } // 排除当前用户
      })

      if (exitingUser) {
        throw new BadRequestException('邮箱已被使用')
      }
    }

    const user = await this.userModel.findByIdAndUpdate(userId, updateUserDto, {
      returnDocument: 'after' // 返回更新后的文档
    })
    if (!user) {
      throw new NotFoundException('用户不存在')
    }
    delete user.password
    return user
  }
}
