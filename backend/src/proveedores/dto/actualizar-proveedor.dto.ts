import { Transform } from 'class-transformer';
import { IsString, IsNotEmpty, IsOptional, MaxLength, IsEmail, ValidateIf } from 'class-validator';

export class ActualizarProveedorDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  razon_social?: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : value)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  nit?: string | null;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : value)
  @IsOptional()
  @IsString()
  @MaxLength(150)
  persona_contacto?: string | null;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : value)
  @IsOptional()
  @IsString()
  @MaxLength(25)
  telefono?: string | null;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() || null : value)
  @IsOptional()
  @IsString()
  @MaxLength(254)
  @IsEmail()
  correo?: string | null;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : value)
  @IsOptional()
  @IsString()
  @MaxLength(250)
  direccion?: string | null;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  observaciones?: string | null;
}
