import { Injectable } from '@nestjs/common'

//
export interface User {
  id: number
  name: string
  email: string
}

@Injectable()
export class UserService {
  private users: User[] = [
    { id: 1, name: '张三', email: 'zhangsab@example.com' },
    { id: 2, name: '李四', email: 'lisi@example.com' },
    { id: 3, name: '王五', email: 'wangwu@example.com' }
  ]

  // 查询所有用户信息
  findAll(): User[] {
    return this.users
  }

  // 根据 id 查找对应用户信息
  findOne(id: number): User | undefined {
    return this.users.find((user) => user.id === id)
  }

  /**
   * 创建一个 user 对象
   * @param user Omit<User, 'id'> 接收一个不包含 id 的 用户对象
   * @returns
   */
  create(user: Omit<User, 'id'>): User {
    const newUser: User = {
      id: this.users.length + 1,
      ...user
    }
    this.users.push(newUser)
    return newUser
  }
}
