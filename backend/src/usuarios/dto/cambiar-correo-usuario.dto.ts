import { IsEmail, IsString, MaxLength } from 'class-validator';

export class CambiarCorreoUsuarioDto {
  @IsString()
  @IsEmail()
  @MaxLength(254)
  correo!: string;
}
