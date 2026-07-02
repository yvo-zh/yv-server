// src/dto/analyze-resume.dto.ts
import { IsString, IsObject, ValidateNested } from 'class-validator'

export class AnalyzeResumeDto {
  @IsString()
  position: string

  @IsObject()
  @ValidateNested()
  resume: any

  @IsObject()
  @ValidateNested()
  jobDescription: any
}
