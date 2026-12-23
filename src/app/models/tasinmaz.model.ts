// Backend TasinmazDto (yanıt)
export interface TasinmazDto {
  id: number;
  isim: string;
  parsel: number;
  nitelik: string;
  adres: string;
  ada: string;
  /** GeoJSON Polygon (EPSG:4326) */
  koordinatBilgisi: string;
  merkezEnlem: number;
  merkezBoylam: number;
  alanM2: number;
  mahalleId: number;
  mahalleAdi: string;
  ilceId: number;
  ilceAdi: string;
  ilId: number;
  ilAdi: string;
  userId: number;
  userEmail?: string;
  resimSayisi: number;
  createdAt: string;
  updatedAt?: string | null;
}

// Ekleme / güncelleme isteği
export interface TasinmazSaveDto {
  isim: string;
  parsel: number;
  nitelik: string;
  adres: string;
  ada: string;
  koordinatBilgisi: string;
  mahalleId: number;
}

// SRS 3.2.3 filtreleri
export interface TasinmazFilter {
  ilId?: number | null;
  ilceId?: number | null;
  mahalleId?: number | null;
  ada?: string | null;
  parsel?: number | null;
  adres?: string | null;
  nitelik?: string | null;
  ownerId?: number | null;
  page?: number;
  pageSize?: number;
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TasinmazKesisim {
  tasinmazId1: number;
  tasinmazIsim1: string;
  tasinmazId2: number;
  tasinmazIsim2: string;
  kesisimGeoJson: string;
  kesisimAlaniM2: number;
}

export interface ImportResult {
  success: boolean;
  message: string;
  importedCount: number;
  errors: string[];
}
