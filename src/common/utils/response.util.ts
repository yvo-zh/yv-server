import { HttpStatus } from '@nestjs/common'

export class ResponseUtil {
  /**
   * 构建成功响应
   */
  static success<T>(
    data: T,
    message: string = '操作成功',
    code: number = HttpStatus.OK
  ) {
    return {
      code,
      data,
      message,
      timestamp: new Date().toISOString()
    }
  }

  /**
   * 构建失败响应
   */
  static error(
    data: any = null,
    message: string = '操作失败',
    code: number = HttpStatus.BAD_REQUEST
  ) {
    return {
      code,
      message,
      data,
      timestamp: new Date().toISOString()
    }
  }

  /**
   * 构建分页响应
   */
  static list<T>(
    data: T[],
    message: string = '查询成功',
    code: number = HttpStatus.OK
  ) {
    return {
      code,
      data,
      message,
      timestamp: new Date().toISOString()
    }
  }

  /**
   * 构建空响应
   */
  static empty(message: string = '暂无数据', code: number = HttpStatus.OK) {
    return {
      code,
      message,
      timestamp: new Date().toISOString()
    }
  }
}
