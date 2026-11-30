import { IsString, MaxLength, MinLength } from 'class-validator';

export class RestablecerContrasenaDto {
  @IsString()
  @MinLength(1)
  token_hash!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  contrasena!: string;
}
