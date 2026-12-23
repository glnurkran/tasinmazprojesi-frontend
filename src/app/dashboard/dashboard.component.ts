import { Component, OnInit, AfterViewInit, OnDestroy } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

// OpenLayers
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import Polygon from 'ol/geom/Polygon';
import GeoJSON from 'ol/format/GeoJSON';
import Draw from 'ol/interaction/Draw';
import { fromLonLat } from 'ol/proj';
import { Style, Icon, Stroke, Fill } from 'ol/style';
import { Geometry } from 'ol/geom';

import { TasinmazService } from '../services/tasinmaz.service';
import { IlIlceMahalleService } from '../services/il-ilce-mahalle.service';
import { AuthService } from '../services/auth.service';
import { MapManagerService } from '../services/map-manager.service';
import { UserService } from '../services/user.service';
import { TasinmazDto, TasinmazFilter, TasinmazKesisim, TasinmazSaveDto } from '../models/tasinmaz.model';
import { IlDto, IlceDto, MahalleDto } from '../models/il-ilce-mahalle.model';
import { TasinmazResim } from '../models/tasinmaz-resim.model';
import { UserDto } from '../models/user.model';
import { downloadBlob, getErrorMessage, pageNumbers } from '../shared/http-utils';

const GEOJSON = new GeoJSON();
const MAP_PROJ = { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' };
const TURKIYE_MERKEZ = fromLonLat([35.2433, 38.9637]);

/** Koordinat alanı: tam olarak 4 farklı köşeli GeoJSON poligon olmalı (SRS 2.4, 3.2.2 REQ-4) */
function dortKoseValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string;
  if (!value) return null;
  try {
    const coords: number[][] = JSON.parse(value).coordinates[0];
    const farkli = coords.filter((c, i) => coords.findIndex(d => d[0] === c[0] && d[1] === c[1]) === i);
    return farkli.length === 4 ? null : { dortKose: true };
  } catch {
    return { dortKose: true };
  }
}

interface GaleriResmi extends TasinmazResim {
  url?: string;
}

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent implements OnInit, AfterViewInit, OnDestroy {
  // Liste (sunucu tarafı sayfalama, SRS 3.2.3 REQ-8)
  properties: TasinmazDto[] = [];
  page = 1;
  pageSize = 10;
  totalCount = 0;
  totalPages = 0;
  isLoadingList = false;
  selectedPropertyIds: number[] = [];

  // Harita verisi (aynı filtrelerle tüm kayıtlar) ve kesişimler
  mapProperties: TasinmazDto[] = [];
  intersections: TasinmazKesisim[] = [];

  // Ana veriler
  iller: IlDto[] = [];
  ilceler: IlceDto[] = [];
  mahalleler: MahalleDto[] = [];
  nitelikler: string[] = [];
  owners: UserDto[] = [];

  // Filtreler (SRS 3.2.3)
  filterForm!: FormGroup;
  appliedFilter: TasinmazFilter = {};
  filterIlceler: IlceDto[] = [];
  filterMahalleler: MahalleDto[] = [];
  showFilters = true;

  // Ekle / düzenle formu
  isModalOpen = false;
  isEditMode = false;
  isSaving = false;
  editingId: number | null = null;
  propertyForm!: FormGroup;
  formIlceler: IlceDto[] = [];
  formMahalleler: MahalleDto[] = [];
  optionalPhotoFile: File | null = null;
  optionalPhotoPreview: string | null = null;

  // Ana harita
  mainMap!: Map;
  mainView!: View;
  mainBaseLayer!: TileLayer<any>;
  propertySource = new VectorSource();
  propertyLayer!: VectorLayer<VectorSource>;
  intersectionSource = new VectorSource();
  intersectionLayer!: VectorLayer<VectorSource>;
  selectedProperty: TasinmazDto | null = null;
  showLayerPanel = false;

  // Modal mini harita (4 köşe çizimi)
  miniMap: Map | null = null;
  miniBaseLayer: TileLayer<any> | null = null;
  miniSource: VectorSource | null = null;
  miniLayer: VectorLayer<VectorSource> | null = null;
  drawInteraction: Draw | null = null;
  drawnPointCount = 0;

  // Detay / galeri
  isDetailOpen = false;
  detailProperty: TasinmazDto | null = null;
  gallery: GaleriResmi[] = [];
  isGalleryLoading = false;
  isUploadingPhoto = false;
  previewImage: GaleriResmi | null = null;

  // Onay / bilgi pencereleri
  isDeleteConfirmOpen = false;
  propertyToDelete: TasinmazDto | null = null;
  isBulkDeleteConfirmOpen = false;
  isInfoAlertOpen = false;
  infoAlertTitle = '';
  infoAlertMessage = '';

  isExportingExcel = false;
  isExportingPdf = false;
  isImportingExcel = false;

  private subs: Subscription[] = [];

  constructor(
    private fb: FormBuilder,
    private tasinmazService: TasinmazService,
    private geoService: IlIlceMahalleService,
    private userService: UserService,
    public authService: AuthService,
    private router: Router,
    private http: HttpClient,
    public mapManager: MapManagerService
  ) {}

  get isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  // ---------------------------------------------------------------- yaşam döngüsü

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      ilId: [null],
      ilceId: [{ value: null, disabled: true }],
      mahalleId: [{ value: null, disabled: true }],
      ada: ['', Validators.pattern(/^\d*$/)],
      parsel: ['', Validators.pattern(/^\d*$/)],
      adres: [''],
      nitelik: [''],
      ownerId: [null]
    });

    this.propertyForm = this.fb.group({
      isim: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
      ilId: [null, Validators.required],
      ilceId: [{ value: null, disabled: true }, Validators.required],
      mahalleId: [{ value: null, disabled: true }, Validators.required],
      nitelik: ['', Validators.required],
      ada: ['', [Validators.required, Validators.pattern(/^\d+$/)]],
      parsel: ['', [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
      adres: ['', [Validators.required, Validators.maxLength(250)]],
      koordinat: ['', [Validators.required, dortKoseValidator]]
    });

    this.bindCascade(this.filterForm, 'filter');
    this.bindCascade(this.propertyForm, 'form');

    // Mahalle seçilince mini haritayı o bölgeye götür (yalnızca konumlama; koordinat kullanıcı tarafından çizilir)
    this.subs.push(
      this.propertyForm.get('mahalleId')!.valueChanges.pipe(debounceTime(400)).subscribe(id => {
        if (id && this.isModalOpen && !this.propertyForm.get('koordinat')!.value) {
          this.focusMiniMapOnMahalle(Number(id));
        }
      })
    );

    forkJoin({
      adres: this.geoService.getAll(),
      nitelikler: this.tasinmazService.getNitelikler()
    }).subscribe({
      next: ({ adres, nitelikler }) => {
        this.iller = [...adres.iller].sort((a, b) => a.ilAdi.localeCompare(b.ilAdi, 'tr'));
        this.ilceler = adres.ilceler;
        this.mahalleler = adres.mahalleler;
        this.nitelikler = nitelikler;
        this.reload();
      },
      error: err => this.openInfoAlert('Hata', getErrorMessage(err, 'Ana veriler yüklenemedi.'))
    });

    if (this.isAdmin) {
      this.userService.getAll().subscribe({ next: users => (this.owners = users) });
    }
  }

  ngAfterViewInit(): void {
    this.initMainMap();
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
    this.mainMap?.setTarget(undefined);
    this.destroyMiniMap();
    this.revokeGallery();
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // ---------------------------------------------------------------- il/ilçe/mahalle zinciri

  private bindCascade(form: FormGroup, target: 'filter' | 'form'): void {
    const ilce = form.get('ilceId')!;
    const mahalle = form.get('mahalleId')!;

    this.subs.push(form.get('ilId')!.valueChanges.subscribe(ilId => {
      const list = ilId ? this.ilceler.filter(i => i.ilId === Number(ilId)).sort((a, b) => a.ilceAdi.localeCompare(b.ilceAdi, 'tr')) : [];
      if (target === 'filter') this.filterIlceler = list; else this.formIlceler = list;
      ilce.setValue(null, { emitEvent: true });
      ilId ? ilce.enable({ emitEvent: false }) : ilce.disable({ emitEvent: false });
    }));

    this.subs.push(ilce.valueChanges.subscribe(ilceId => {
      const list = ilceId ? this.mahalleler.filter(m => m.ilceId === Number(ilceId)).sort((a, b) => a.mahalleAdi.localeCompare(b.mahalleAdi, 'tr')) : [];
      if (target === 'filter') this.filterMahalleler = list; else this.formMahalleler = list;
      mahalle.setValue(null);
      ilceId ? mahalle.enable({ emitEvent: false }) : mahalle.disable({ emitEvent: false });
    }));
  }

  // ---------------------------------------------------------------- filtre + sayfalama

  applyFilter(): void {
    if (this.filterForm.invalid) {
      this.filterForm.markAllAsTouched();
      this.openInfoAlert('Geçersiz Filtre', 'Ada ve parsel alanlarına yalnızca rakam girilebilir.');
      return;
    }
    const v = this.filterForm.getRawValue();
    this.appliedFilter = {
      ilId: v.ilId ? Number(v.ilId) : null,
      ilceId: v.ilceId ? Number(v.ilceId) : null,
      mahalleId: v.mahalleId ? Number(v.mahalleId) : null,
      ada: v.ada?.trim() || null,
      parsel: v.parsel ? Number(v.parsel) : null,
      adres: v.adres?.trim() || null,
      nitelik: v.nitelik || null,
      ownerId: this.isAdmin && v.ownerId ? Number(v.ownerId) : null
    };
    this.page = 1;
    this.reload();
  }

  clearFilter(): void {
    this.filterForm.reset({ ilId: null, ilceId: null, mahalleId: null, ada: '', parsel: '', adres: '', nitelik: '', ownerId: null });
    this.appliedFilter = {};
    this.page = 1;
    this.reload();
  }

  get activeFilterCount(): number {
    return Object.values(this.appliedFilter).filter(v => v !== null && v !== undefined && v !== '').length;
  }

  /** Liste + harita + kesişimleri birlikte yeniler */
  reload(): void {
    this.loadPage();
    this.loadMap();
  }

  loadPage(): void {
    this.isLoadingList = true;
    this.tasinmazService.getPaged({ ...this.appliedFilter, page: this.page, pageSize: this.pageSize }).subscribe({
      next: res => {
        this.properties = res.items;
        this.totalCount = res.totalCount;
        this.totalPages = res.totalPages;
        this.page = res.page;
        this.selectedPropertyIds = this.selectedPropertyIds.filter(id => res.items.some(p => p.id === id));
        this.isLoadingList = false;
        // Silme sonrası boş kalan son sayfadan bir önceki sayfaya dön
        if (res.items.length === 0 && this.page > 1) {
          this.goToPage(this.page - 1);
        }
      },
      error: err => {
        this.isLoadingList = false;
        this.openInfoAlert('Hata', getErrorMessage(err, 'Taşınmaz listesi alınamadı.'));
      }
    });
  }

  loadMap(): void {
    forkJoin({
      list: this.tasinmazService.getForMap(this.appliedFilter),
      kesisim: this.tasinmazService.getIntersections(this.appliedFilter)
    }).subscribe({
      next: ({ list, kesisim }) => {
        this.mapProperties = list;
        this.intersections = kesisim;
        this.renderMapFeatures();
        if (this.selectedProperty && !list.some(p => p.id === this.selectedProperty!.id)) {
          this.selectedProperty = null;
        }
        this.fitToData();
      },
      error: err => console.error('Harita verisi alınamadı', err)
    });
  }

  goToPage(p: number | '…'): void {
    if (p === '…' || p < 1 || p > this.totalPages || p === this.page) return;
    this.page = p;
    this.loadPage();
  }

  changePageSize(size: string): void {
    this.pageSize = Number(size);
    this.page = 1;
    this.loadPage();
  }

  get pages(): (number | '…')[] {
    return pageNumbers(this.page, this.totalPages);
  }

  get rangeStart(): number {
    return this.totalCount === 0 ? 0 : (this.page - 1) * this.pageSize + 1;
  }

  get rangeEnd(): number {
    return Math.min(this.page * this.pageSize, this.totalCount);
  }

  isIntersecting(id: number): boolean {
    return this.intersections.some(k => k.tasinmazId1 === id || k.tasinmazId2 === id);
  }

  // ---------------------------------------------------------------- ana harita

  initMainMap(): void {
    const el = document.getElementById('main-map');
    if (!el) {
      setTimeout(() => this.initMainMap(), 50);
      return;
    }

    this.propertyLayer = new VectorLayer({ source: this.propertySource, zIndex: 1 });
    this.intersectionLayer = new VectorLayer({
      source: this.intersectionSource,
      zIndex: 2,
      style: new Style({
        stroke: new Stroke({ color: '#b91c1c', width: 2, lineDash: [6, 4] }),
        fill: new Fill({ color: 'rgba(220, 38, 38, 0.45)' })
      })
    });

    this.mainView = new View({ center: TURKIYE_MERKEZ, zoom: 6, minZoom: 4, maxZoom: 20 });
    this.mainBaseLayer = new TileLayer({ source: this.mapManager.createBaseSource(this.mapManager.baseLayerType) });

    this.mainMap = new Map({
      target: 'main-map',
      layers: [this.mainBaseLayer, this.propertyLayer, this.intersectionLayer],
      view: this.mainView,
      controls: []
    });

    this.applyCurrentMapSettings();

    this.mainMap.on('click', evt => {
      let found: TasinmazDto | null = null;
      this.mainMap.forEachFeatureAtPixel(evt.pixel, (feature: any) => {
        const p = feature.get('property') as TasinmazDto | undefined;
        if (p && !found) found = p;
      });
      found ? this.selectProperty(found, false) : this.closeMapPopup();
    });

    this.mainMap.on('pointermove', evt => {
      const hit = this.mainMap.hasFeatureAtPixel(evt.pixel);
      (this.mainMap.getTargetElement() as HTMLElement).style.cursor = hit ? 'pointer' : '';
    });

    this.renderMapFeatures();
  }

  private renderMapFeatures(): void {
    if (!this.propertyLayer) return;
    this.propertySource.clear();
    this.intersectionSource.clear();

    this.mapProperties.forEach(p => {
      const isSelected = this.selectedProperty?.id === p.id;
      const color = isSelected ? '#ef4444' : '#1e88e5';

      // 1) Sınır poligonu (gerçek 4 köşe)
      const poly = GEOJSON.readGeometry(p.koordinatBilgisi, MAP_PROJ) as Polygon;
      const polyFeature = new Feature({ geometry: poly, property: p });
      polyFeature.setStyle(new Style({
        stroke: new Stroke({ color, width: isSelected ? 3 : 2 }),
        fill: new Fill({ color: isSelected ? 'rgba(239,68,68,0.2)' : 'rgba(30,136,229,0.2)' })
      }));

      // 2) Ağırlık merkezinde işaretçi (SRS 3.2.7 REQ-2)
      const marker = new Feature({ geometry: new Point(fromLonLat([p.merkezBoylam, p.merkezEnlem])), property: p });
      const pin = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="36" height="36" fill="${encodeURIComponent(color)}"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`;
      marker.setStyle(new Style({ image: new Icon({ src: pin, scale: isSelected ? 1.15 : 0.85, anchor: [0.5, 1] }), zIndex: isSelected ? 10 : 1 }));

      this.propertySource.addFeature(polyFeature);
      this.propertySource.addFeature(marker);
    });

    // 3) Üst üste binen taşınmazların kesişim alanları (SRS 2.2 madde 11)
    this.intersections.forEach(k => {
      const geom = GEOJSON.readGeometry(k.kesisimGeoJson, MAP_PROJ) as Geometry;
      this.intersectionSource.addFeature(new Feature({ geometry: geom, kesisim: k }));
    });
  }

  private fitToData(): void {
    if (!this.mainView || this.selectedProperty) return;
    const extent = this.propertySource.getExtent();
    if (this.mapProperties.length > 0 && extent && isFinite(extent[0])) {
      this.mainView.fit(extent, { padding: [60, 60, 60, 60], maxZoom: 16, duration: 500 });
    }
  }

  selectProperty(property: TasinmazDto, zoom = true): void {
    this.selectedProperty = property;
    this.renderMapFeatures();
    if (zoom && this.mainView) {
      const geom = GEOJSON.readGeometry(property.koordinatBilgisi, MAP_PROJ) as Polygon;
      this.mainView.fit(geom.getExtent(), { padding: [80, 80, 80, 80], maxZoom: 18, duration: 800 });
    }
  }

  closeMapPopup(): void {
    this.selectedProperty = null;
    this.renderMapFeatures();
  }

  zoomIn(): void {
    const z = this.mainView?.getZoom();
    if (z !== undefined) this.mainView.animate({ zoom: z + 1, duration: 250 });
  }

  zoomOut(): void {
    const z = this.mainView?.getZoom();
    if (z !== undefined) this.mainView.animate({ zoom: z - 1, duration: 250 });
  }

  resetMapView(): void {
    this.selectedProperty = null;
    this.renderMapFeatures();
    this.mainView?.animate({ center: TURKIYE_MERKEZ, zoom: 6, duration: 800 });
  }

  // Katman paneli (SRS 3.2.7 REQ-6, 7, 9)
  toggleLayerPanel(): void {
    this.showLayerPanel = !this.showLayerPanel;
  }

  changeBaseLayer(type: 'osm' | 'google'): void {
    this.mapManager.baseLayerType = type;
    this.saveAndApply();
  }

  changeVectorOpacity(event: Event): void {
    this.mapManager.vectorOpacity = Number((event.target as HTMLInputElement).value) / 100;
    this.saveAndApply();
  }

  changeBaseOpacity(event: Event): void {
    this.mapManager.baseOpacity = Number((event.target as HTMLInputElement).value) / 100;
    this.saveAndApply();
  }

  toggleBaseLayerVisible(): void {
    this.mapManager.baseLayerVisible = !this.mapManager.baseLayerVisible;
    this.saveAndApply();
  }

  toggleVectorLayerVisible(): void {
    this.mapManager.vectorLayerVisible = !this.mapManager.vectorLayerVisible;
    this.saveAndApply();
  }

  toggleIntersectionLayerVisible(): void {
    this.mapManager.intersectionLayerVisible = !this.mapManager.intersectionLayerVisible;
    this.saveAndApply();
  }

  private saveAndApply(): void {
    this.mapManager.saveSettings();
    this.applyCurrentMapSettings();
  }

  applyCurrentMapSettings(): void {
    if (this.mainMap) {
      this.mapManager.applyMapSettings(this.mainMap, this.mainBaseLayer, this.propertyLayer);
      this.intersectionLayer.setVisible(this.mapManager.intersectionLayerVisible && this.mapManager.vectorLayerVisible);
    }
    if (this.miniMap && this.miniBaseLayer) {
      this.mapManager.applyMapSettings(this.miniMap, this.miniBaseLayer, null);
    }
  }

  // ---------------------------------------------------------------- ekle / düzenle

  openAddModal(): void {
    if (this.isAdmin) {
      this.openInfoAlert('Yetkisiz İşlem', 'Yöneticiler (Admin) taşınmaz ekleyemez.');
      return;
    }
    this.isEditMode = false;
    this.editingId = null;
    this.clearOptionalPhoto();
    this.propertyForm.reset({ isim: '', ilId: null, ilceId: null, mahalleId: null, nitelik: '', ada: '', parsel: '', adres: '', koordinat: '' });
    this.isModalOpen = true;
    this.initMiniMap(null);
  }

  openEditModal(p: TasinmazDto): void {
    if (this.isAdmin) {
      this.openInfoAlert('Yetkisiz İşlem', 'Yöneticiler (Admin) taşınmaz düzenleyemez.');
      return;
    }
    this.isEditMode = true;
    this.editingId = p.id;
    this.clearOptionalPhoto();

    // Zincirleme seçimleri sırayla doldur
    this.propertyForm.patchValue({ ilId: p.ilId });
    this.propertyForm.patchValue({ ilceId: p.ilceId });
    this.propertyForm.patchValue({
      mahalleId: p.mahalleId,
      isim: p.isim,
      nitelik: p.nitelik,
      ada: p.ada,
      parsel: String(p.parsel),
      adres: p.adres,
      koordinat: p.koordinatBilgisi
    });

    this.isModalOpen = true;
    this.initMiniMap(p.koordinatBilgisi);
  }

  closeModal(): void {
    this.isModalOpen = false;
    this.isEditMode = false;
    this.editingId = null;
    this.clearOptionalPhoto();
    this.destroyMiniMap();
  }

  onSubmit(): void {
    if (this.isAdmin) return;

    if (this.propertyForm.invalid) {
      this.propertyForm.markAllAsTouched();
      const eksikKonum = this.propertyForm.get('koordinat')!.invalid;
      this.openInfoAlert('Eksik Bilgi',
        'Lütfen tüm zorunlu alanları geçerli biçimde doldurun.' +
        (eksikKonum ? '\n• Haritada taşınmazın 4 köşesini seçmelisiniz.' : ''));
      return;
    }

    const v = this.propertyForm.getRawValue();
    const dto: TasinmazSaveDto = {
      isim: v.isim.trim(),
      parsel: Number(v.parsel),
      nitelik: v.nitelik,
      adres: v.adres.trim(),
      ada: String(v.ada).trim(),
      koordinatBilgisi: v.koordinat,
      mahalleId: Number(v.mahalleId)
    };

    this.isSaving = true;
    const request$ = this.isEditMode && this.editingId !== null
      ? this.tasinmazService.update(this.editingId, dto)
      : this.tasinmazService.add(dto);

    request$.subscribe({
      next: saved => {
        const basari = this.isEditMode ? 'Taşınmaz başarıyla güncellendi.' : 'Taşınmaz başarıyla eklendi.';
        const bitir = (mesaj: string) => {
          this.isSaving = false;
          this.closeModal();
          this.reload(); // SRS 3.2.2 REQ-13: listeye dönüş
          this.openInfoAlert('Başarılı', mesaj);
        };

        if (this.optionalPhotoFile) {
          this.tasinmazService.uploadImage(saved.id, this.optionalPhotoFile).subscribe({
            next: () => bitir(basari.replace('Taşınmaz', 'Taşınmaz ve fotoğrafı')),
            error: err => bitir(`${basari}\nAncak fotoğraf yüklenemedi: ${getErrorMessage(err, 'bilinmeyen hata')}`)
          });
        } else {
          bitir(basari);
        }
      },
      error: err => {
        this.isSaving = false;
        this.openInfoAlert('Hata', getErrorMessage(err, 'Lütfen geçerli taşınmaz bilgileri giriniz.'));
      }
    });
  }

  onOptionalPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const hata = this.validateImageFile(file);
    if (hata) {
      this.openInfoAlert('Hata', hata);
      input.value = '';
      return;
    }
    this.optionalPhotoFile = file;
    const reader = new FileReader();
    reader.onload = () => (this.optionalPhotoPreview = reader.result as string);
    reader.readAsDataURL(file);
  }

  clearOptionalPhoto(): void {
    this.optionalPhotoFile = null;
    this.optionalPhotoPreview = null;
  }

  private validateImageFile(file: File): string | null {
    if (file.size > 100 * 1024 * 1024) return "Dosya boyutu 100 MB'tan büyük olamaz.";
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.jpg', '.jpeg', '.png'].includes(ext)) return 'Sadece .jpg, .jpeg veya .png formatında resim seçebilirsiniz.';
    return null;
  }

  // ---------------------------------------------------------------- mini harita: 4 köşe seçimi

  private initMiniMap(geoJson: string | null): void {
    this.destroyMiniMap();

    const tryInit = (retries = 0) => {
      const el = document.getElementById('mini-map');
      if (!el) {
        if (retries < 20) setTimeout(() => tryInit(retries + 1), 50);
        return;
      }

      this.miniSource = new VectorSource();
      this.miniLayer = new VectorLayer({
        source: this.miniSource,
        style: new Style({
          stroke: new Stroke({ color: '#ef4444', width: 2.5 }),
          fill: new Fill({ color: 'rgba(239,68,68,0.18)' })
        })
      });
      this.miniBaseLayer = new TileLayer({ source: this.mapManager.createBaseSource(this.mapManager.baseLayerType) });

      this.miniMap = new Map({
        target: 'mini-map',
        layers: [this.miniBaseLayer, this.miniLayer],
        view: new View({ center: fromLonLat([32.8541, 39.9208]), zoom: 6, maxZoom: 20 }),
        controls: []
      });
      this.mapManager.applyMapSettings(this.miniMap, this.miniBaseLayer, null);

      if (geoJson) {
        const geom = GEOJSON.readGeometry(geoJson, MAP_PROJ) as Polygon;
        this.miniSource.addFeature(new Feature({ geometry: geom }));
        this.miniMap.getView().fit(geom.getExtent(), { padding: [40, 40, 40, 40], maxZoom: 18 });
        this.drawnPointCount = 4;
      } else {
        this.startDrawing();
      }
    };

    setTimeout(() => tryInit(), 50);
  }

  /** Haritada tam 4 nokta tıklanınca poligon otomatik kapanır */
  startDrawing(): void {
    if (!this.miniMap || !this.miniSource) return;
    if (this.drawInteraction) this.miniMap.removeInteraction(this.drawInteraction);

    this.miniSource.clear();
    this.propertyForm.get('koordinat')!.setValue('');
    this.drawnPointCount = 0;

    this.drawInteraction = new Draw({ source: this.miniSource, type: 'Polygon', maxPoints: 4, minPoints: 4 });

    this.drawInteraction.on('drawstart', e => {
      const geom = e.feature.getGeometry() as Polygon;
      geom.on('change', () => {
        // Son koordinat imleci takip eder; kapanış noktası hariç tıklanan nokta sayısı
        const ring = geom.getCoordinates()[0] || [];
        this.drawnPointCount = Math.max(0, Math.min(4, ring.length - 2));
      });
    });

    this.drawInteraction.on('drawend', e => {
      const geom = e.feature.getGeometry() as Polygon;
      const json = GEOJSON.writeGeometry(geom, { ...MAP_PROJ, decimals: 7 });
      this.drawnPointCount = 4;
      this.propertyForm.get('koordinat')!.setValue(json);
      this.propertyForm.get('koordinat')!.markAsTouched();
      if (this.drawInteraction) this.miniMap?.removeInteraction(this.drawInteraction);
      this.drawInteraction = null;
    });

    this.miniMap.addInteraction(this.drawInteraction);
  }

  undoLastPoint(): void {
    this.drawInteraction?.removeLastPoint();
  }

  private destroyMiniMap(): void {
    if (this.miniMap) {
      this.miniMap.setTarget(undefined);
    }
    this.miniMap = null;
    this.miniSource = null;
    this.miniLayer = null;
    this.miniBaseLayer = null;
    this.drawInteraction = null;
    this.drawnPointCount = 0;
  }

  /** Seçilen mahalleye mini haritayı yaklaştırır (OSM Nominatim, yalnızca konumlama amaçlı) */
  private focusMiniMapOnMahalle(mahalleId: number): void {
    const mah = this.mahalleler.find(m => m.id === mahalleId);
    const ilce = mah && this.ilceler.find(i => i.id === mah.ilceId);
    const il = ilce && this.iller.find(i => i.id === ilce.ilId);
    if (!mah || !ilce || !il) return;

    const q = encodeURIComponent(`${mah.mahalleAdi}, ${ilce.ilceAdi}, ${il.ilAdi}, Türkiye`);
    this.http.get<any[]>(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`).subscribe({
      next: res => {
        if (res?.length && this.miniMap) {
          this.miniMap.getView().animate({ center: fromLonLat([Number(res[0].lon), Number(res[0].lat)]), zoom: 16, duration: 700 });
        }
      },
      error: () => { /* konumlama isteğe bağlıdır */ }
    });
  }

  // ---------------------------------------------------------------- detay + galeri

  openDetails(p: TasinmazDto): void {
    this.detailProperty = p;
    this.isDetailOpen = true;
    this.loadGallery(p.id);
  }

  closeDetails(): void {
    this.isDetailOpen = false;
    this.detailProperty = null;
    this.previewImage = null;
    this.revokeGallery();
  }

  canManagePhotos(p: TasinmazDto | null): boolean {
    return !!p && !this.isAdmin;
  }

  private loadGallery(id: number): void {
    this.revokeGallery();
    this.isGalleryLoading = true;
    this.tasinmazService.getImages(id).subscribe({
      next: images => {
        this.gallery = images.map(i => ({ ...i }));
        this.isGalleryLoading = false;
        this.gallery.forEach(img => {
          this.tasinmazService.getImageBlob(img.id).subscribe({
            next: blob => (img.url = URL.createObjectURL(blob))
          });
        });
      },
      error: err => {
        this.isGalleryLoading = false;
        this.openInfoAlert('Hata', getErrorMessage(err, 'Fotoğraflar yüklenemedi.'));
      }
    });
  }

  private revokeGallery(): void {
    this.gallery.forEach(g => g.url && URL.revokeObjectURL(g.url));
    this.gallery = [];
  }

  onGalleryPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.detailProperty) return;
    const hata = this.validateImageFile(file);
    if (hata) {
      this.openInfoAlert('Hata', hata);
      return;
    }
    this.isUploadingPhoto = true;
    const id = this.detailProperty.id;
    this.tasinmazService.uploadImage(id, file).subscribe({
      next: () => {
        this.isUploadingPhoto = false;
        this.loadGallery(id);
        this.loadPage();
      },
      error: err => {
        this.isUploadingPhoto = false;
        this.openInfoAlert('Hata', getErrorMessage(err, 'Fotoğraf yüklenemedi.'));
      }
    });
  }

  deletePhoto(img: GaleriResmi): void {
    if (!this.detailProperty) return;
    const id = this.detailProperty.id;
    this.tasinmazService.deleteImage(img.id).subscribe({
      next: () => {
        this.previewImage = null;
        this.loadGallery(id);
        this.loadPage();
      },
      error: err => this.openInfoAlert('Hata', getErrorMessage(err, 'Fotoğraf silinemedi.'))
    });
  }

  // ---------------------------------------------------------------- silme

  openDeleteConfirm(p: TasinmazDto): void {
    if (this.isAdmin) return;
    this.propertyToDelete = p;
    this.isDeleteConfirmOpen = true;
  }

  closeDeleteConfirm(): void {
    this.isDeleteConfirmOpen = false;
    this.propertyToDelete = null;
  }

  confirmDelete(): void {
    const p = this.propertyToDelete;
    this.closeDeleteConfirm();
    if (!p) return;
    this.tasinmazService.delete(p.id).subscribe({
      next: () => {
        if (this.selectedProperty?.id === p.id) this.selectedProperty = null;
        this.reload();
        this.openInfoAlert('Başarılı', 'Taşınmaz başarıyla silindi.');
      },
      error: err => this.openInfoAlert('Hata', getErrorMessage(err, 'Silme işlemi sırasında hata oluştu.'))
    });
  }

  togglePropertySelection(id: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedPropertyIds = checked
      ? [...new Set([...this.selectedPropertyIds, id])]
      : this.selectedPropertyIds.filter(x => x !== id);
  }

  isPropertySelected(id: number): boolean {
    return this.selectedPropertyIds.includes(id);
  }

  toggleAllProperties(event: Event): void {
    this.selectedPropertyIds = (event.target as HTMLInputElement).checked ? this.properties.map(p => p.id) : [];
  }

  isAllPropertiesSelected(): boolean {
    return this.properties.length > 0 && this.properties.every(p => this.selectedPropertyIds.includes(p.id));
  }

  openBulkDeleteConfirm(): void {
    if (!this.isAdmin && this.selectedPropertyIds.length > 0) this.isBulkDeleteConfirmOpen = true;
  }

  closeBulkDeleteConfirm(): void {
    this.isBulkDeleteConfirmOpen = false;
  }

  confirmBulkDelete(): void {
    const ids = [...this.selectedPropertyIds];
    this.closeBulkDeleteConfirm();
    this.tasinmazService.bulkDelete(ids).subscribe({
      next: () => {
        this.selectedPropertyIds = [];
        this.reload();
        this.openInfoAlert('Başarılı', `${ids.length} taşınmaz başarıyla silindi.`);
      },
      error: err => this.openInfoAlert('Hata', getErrorMessage(err, 'Toplu silme işlemi gerçekleştirilemedi.'))
    });
  }

  // ---------------------------------------------------------------- içe / dışa aktarma

  export(format: 'excel' | 'pdf'): void {
    if (this.totalCount === 0) {
      this.openInfoAlert('Bilgi', 'Dışa aktarılacak taşınmaz kaydı bulunamadı.');
      return;
    }
    const flag = format === 'excel' ? 'isExportingExcel' : 'isExportingPdf';
    this[flag] = true;
    this.tasinmazService.export(format, this.appliedFilter).subscribe({
      next: blob => {
        this[flag] = false;
        downloadBlob(blob, `Tasinmazlar_${new Date().toISOString().slice(0, 10)}.${format === 'excel' ? 'xlsx' : 'pdf'}`);
      },
      error: () => {
        this[flag] = false;
        this.openInfoAlert('Hata', 'Dışa aktarma başarısız oldu. (Failed to export.)');
      }
    });
  }

  downloadImportTemplate(): void {
    this.tasinmazService.getImportTemplate().subscribe({
      next: blob => downloadBlob(blob, 'Tasinmaz_Ice_Aktarma_Sablonu.xlsx'),
      error: err => this.openInfoAlert('Hata', getErrorMessage(err, 'Şablon indirilemedi.'))
    });
  }

  onExcelFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.isAdmin) return;

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      this.openInfoAlert('Hata', 'Yalnızca .xlsx formatındaki Excel dosyaları içe aktarılabilir.');
      return;
    }

    this.isImportingExcel = true;
    this.tasinmazService.importExcel(file).subscribe({
      next: res => {
        this.isImportingExcel = false;
        this.page = 1;
        this.reload(); // SRS 3.2.8 REQ-7
        this.openInfoAlert('İçe Aktarma Başarılı', res.message);
      },
      error: err => {
        this.isImportingExcel = false;
        this.openInfoAlert('İçe Aktarma Başarısız', getErrorMessage(err, 'İçe aktarma başarısız. Lütfen dosya biçimini ve verileri kontrol edin.'));
      }
    });
  }

  // ---------------------------------------------------------------- bilgi penceresi

  openInfoAlert(title: string, message: string): void {
    this.infoAlertTitle = title;
    this.infoAlertMessage = message;
    this.isInfoAlertOpen = true;
  }

  closeInfoAlert(): void {
    this.isInfoAlertOpen = false;
  }

  formatArea(m2: number): string {
    return m2.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' m²';
  }
}
