export interface LogDto {
  id: number;
  islem: string;
  tarih: string;
  userId?: number | null;
  kullaniciAdi: string;
  userEmail?: string | null;
  userIp?: string | null;
  actionType?: string | null;
  description?: string | null;
  status?: string | null;
}

// SRS 3.2.5 log filtreleri
export interface LogFilter {
  userId?: number | null;
  status?: string | null;
  actionType?: string | null;
  description?: string | null;
  userIp?: string | null;
  baslangicTarihi?: string | null;
  bitisTarihi?: string | null;
  page?: number;
  pageSize?: number;
}
