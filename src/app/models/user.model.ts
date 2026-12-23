export interface UserDto {
  id?: number;
  kullaniciAdi: string;
  email: string;
  rol: string;
  tasinmazSayisi?: number;
}

export interface UserSaveDto {
  kullaniciAdi: string;
  email: string;
  sifre?: string;
  rol: string;
}
