# Taşınmaz Yönetim Sistemi (REMS) — Arayüz

Kullanıcıların taşınmazlarını harita üzerinde **4 köşe seçerek** kaydettiği, filtreleyip dışa aktardığı ve mekânsal analiz yaptığı **Angular 15 + OpenLayers** tabanlı web arayüzü.

> Backend (ASP.NET Core 8 Web API) deposu: [tasinmazprojesi-backend](https://github.com/glnurkran/tasinmazprojesi-backend)
> Proje, OdakGIS *Real Estate Management System SRS v1.8* belgesine göre geliştirilmiştir.

---

## Teknolojiler

| Alan | Teknoloji |
|---|---|
| Çatı | Angular 15 (Reactive Forms, HttpClient interceptor, route guard) |
| Harita | OpenLayers 10 — OSM / Google Maps altlık, vektör katmanlar, çizim |
| Arayüz | Bootstrap 5 (tablo, form, buton) + özel SCSS |
| Dil | TypeScript 4.9 |

## Ekranlar

| Ekran | Rol | İçerik |
|---|---|---|
| **Giriş / Kayıt** | Herkes | E-posta + şifre ile giriş. Kayıtta şifre kuralı anlık gösterilir (8-12 karakter, harf, rakam, özel karakter). |
| **Taşınmazlar** (`/dashboard`) | User, Admin | Harita, filtreler, sayfalı liste, ekle/güncelle/sil, toplu silme, Excel/PDF dışa aktarma, Excel içe aktarma, detay ve fotoğraf galerisi |
| **Mekânsal Analiz** (`/analiz`) | User, Admin | A/B/C poligonları çizme veya kayıtlı gruptan seçme; A∩B, B∩A, A∪B (D), A∪B∪C (E); m² alan |
| **Sistem Logları** (`/logs`) | Admin | Kullanıcı, durum, işlem tipi, açıklama, tarih-saat aralığı ve IP filtresi; sayfalama; Excel/PDF |
| **Kullanıcı Yönetimi** (`/users`) | Admin | Kullanıcı ekle/güncelle/sil, rol atama, arama, sayfalama |

### Taşınmazlar ekranı öne çıkanlar

- **4 köşe ile konum (SRS 2.4, 3.2.2 REQ-4):** Ekle/güncelle penceresindeki mini haritada köşeler sırayla tıklanır; 4. noktada poligon otomatik kapanır. "Son noktayı geri al" ve "Yeniden çiz" seçenekleri vardır. Mahalle seçilince harita o bölgeye yaklaşır.
- **Zincirleme seçim:** İl → ilçe → mahalle açılır listeleri yalnızca veritabanındaki kayıtları gösterir.
- **Filtreler (SRS 3.2.3):** İl, ilçe, mahalle, ada, parsel, adres, nitelik; Admin için ayrıca *taşınmaz sahibi*. "Filtreyi Uygula" ve "Filtreyi Temizle" butonları vardır. Harita, liste ve dışa aktarma aynı filtreyi kullanır.
- **Sunucu taraflı sayfalama:** Sayfa başına 10/25/50 kayıt; önceki/sonraki ve sayfa numaraları.
- **Harita katmanları (SRS 3.2.7):** OSM / Google Maps altlık seçimi, altlık ve taşınmaz katmanı için ayrı görünürlük ve **saydamlık**, kesişim katmanı, sağ altta ölçek çubuğu. Ayarlar tarayıcıda saklanır.
- **Kesişim tespiti (SRS 2.2 #11):** Üst üste binen taşınmazların ortak alanı haritada kırmızı taralı gösterilir; listede "çakışma" etiketi çıkar.
- **Fotoğraflar:** Ekleme sırasında isteğe bağlı bir fotoğraf, detay ekranında galeri, büyük önizleme, ekleme ve silme. Fotoğraflar yetki kontrollü API'den alınır.
- **Excel içe aktarma:** Önce "Şablon" indirilip doldurulur. Hatalı satır varsa dosyanın tamamı reddedilir ve satır bazlı hatalar listelenir.

## Kurulum

### Gereksinimler

- Node.js 18+ ve npm
- Çalışan backend API (varsayılan `https://localhost:7074`)

### Adımlar

```bash
git clone https://github.com/glnurkran/tasinmazprojesi-frontend.git
cd tasinmazprojesi-frontend
npm install
npm start
```

Uygulama `http://localhost:4200` adresinde açılır. `/api` istekleri geliştirme sırasında `proxy.conf.json` üzerinden backend'e yönlendirilir:

```json
{ "/api": { "target": "https://localhost:7074", "secure": false, "changeOrigin": true } }
```

Backend farklı bir adresteyse yalnızca `target` değerini değiştirmeniz yeterlidir.

### Üretim derlemesi

```bash
npm run build      # çıktı: dist/tasinmazprojesi-ui
```

Üretimde `dist` içeriği bir web sunucusundan (Nginx/IIS) yayınlanır ve `/api` yolu backend'e ters vekil (reverse proxy) ile yönlendirilir. Backend'deki `Cors:AllowedOrigins` ayarına arayüz adresi eklenmelidir.

## Yapılandırma

`src/environments/environment.ts`:

| Anahtar | Açıklama |
|---|---|
| `apiUrl` | API kök yolu (varsayılan `/api`, proxy ile kullanılır) |
| `googleMapsApiKey` | Google Maps altlığı için API anahtarı. Tanımlı değilse Google seçeneği pasif kalır ve OSM kullanılır. |

## Proje yapısı

```
src/app/
├── analiz/          Mekânsal analiz (A/B/C, kesişim, birleşim)
├── dashboard/       Taşınmaz harita + liste + formlar + galeri
├── login/, register/
├── logs/            Sistem logları (Admin)
├── users/           Kullanıcı yönetimi (Admin)
├── guards/          AuthGuard, RoleGuard (Admin), SpatialAnalysisGuard, UnsavedChangesGuard
├── interceptors/    JWT ekleme ve 401'de oturumu kapatma
├── models/          API DTO tipleri
├── services/        API istemcileri ve harita ayar servisi
└── shared/          Ortak yardımcılar (HTTP parametreleri, hata mesajı, sayfalama, şifre kuralı)
```

## Rol ve yetki özeti

| İşlem | User | Admin |
|---|:-:|:-:|
| Kendi taşınmazlarını görme / filtreleme / dışa aktarma | ✔ | — |
| Tüm taşınmazları görme, sahibe göre filtreleme | — | ✔ |
| Taşınmaz ekleme / güncelleme / silme / içe aktarma / fotoğraf | ✔ | ✘ (SRS 3.2.2 REQ-10) |
| Mekânsal analiz | ✔ | ✔ |
| Kullanıcı yönetimi, log görüntüleme ve dışa aktarma | ✘ | ✔ |

Arayüzdeki gizleme yalnızca kullanıcı deneyimi içindir; tüm yetki kontrolleri backend'de de yapılır.

## Geliştirme notları

- Tüm formlar **Reactive Forms** ile yazılmıştır (SRS 2.4).
- İsimlendirme: sınıflar PascalCase, değişken ve metotlar camelCase.
- `ng build` uyarısız tamamlanmalıdır; yeni bileşenlerde mevcut SCSS değişkenleri ve Bootstrap sınıfları tercih edilmelidir.
