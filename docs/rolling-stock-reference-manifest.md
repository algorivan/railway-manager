# Sepur Simulator — Rolling Stock Reference Manifest (V2)

Dokumen ini mencatat sumber acuan desain industri perkeretaapian Indonesia, dimensi fisik target, arsitektur komponen per generasi, serta asumsi teknis yang digunakan pada **Visual Overhaul V2** untuk seluruh 14 sarana di `LOCO_CATALOG` dan `CARRIAGE_CATALOG`.

Seluruh aset menggunakan **livery orisinal tanpa merek resmi** (*unbranded*): **tidak ada logo KAI, tidak ada tulisan KAI, tidak ada simbol korporasi operator resmi, dan tidak ada nomor registrasi asli**.

---

## 1. Standar Koordinat & Dimensi Global

| Parameter | Nilai Standar V2 | Catatan |
|---|---|---|
| Sistem Unit Blender | Metrik (`1 BU = 1,0 m`, `+Z` atas, `-Y` depan) | Dikonversi otomatis saat ekspor glTF (`export_yup=True` → `+Y` atas, `+Z` depan di Three.js) |
| Lebar Sepur (*Track Gauge*) | **1.067 mm** (*Indonesian Cape Gauge*) | Seluruh profil tapak dan flens roda (`wheelsets.py`) disejajarkan presisi ke `±0,5335 m` |
| Elevasi Kepala Rel (*Railhead*) | `RAIL_TOP_Z = 0,31 m` | Konsisten 100% dengan rel Vignoles R54 pada diorama 3D stasiun (`gambir_station.glb`, `stationScene3D.ts`) |
| Radius Roda Standar | `0,44 m` (diameter `880 mm`) | Titik pusat rotasi `WheelSet_*` berada pada `Z = 0,75 m` sehingga seluruh roda menapak seragam pada garis kepala rel |
| Tinggi Pusat Coupler | `COUPLER_HEIGHT_Z = 1,09 m` (`0,78 m` di atas rel) | Dipakai untuk penempatan `coupler_front` / `coupler_rear` dan proyeksi metrik sprite |
| Skala Sprite Samping Ortografis | **40 px/m** (runtime), tinggi kamera `5,2 m` | Menjamin perbedaan panjang fisik nyata antara lokomotif (13,4–15,8 m) dan kereta (20,0 m) terlihat akurat |

---

## 2. Manifest Referensi per Sarana (14 Unit)

### A. Lokomotif Diesel (4 Unit)

| ID Game | Kode | Acuan Desain Industri | Panjang Overall / Bodi | Konfigurasi Bogie | Ciri Visual & Livery Orisinal V2 |
|---|---|---|---|---|---|
| `CC201` | CC 201 | Keluarga GE U18C Indonesia (*asymmetric short-hood + long-hood*) | `14,2 m` / `13,8 m` | 2× **Co-Co 3-gandar** (`loco_cc_ge`, 6 gandar total) | Kap pendek depan, kabin oktagonal ber-chamfer, 2 kaca depan terpisah + wiper + jendela sudut, lampu atap kembar, *cowcatcher* merah `#BC2926`, bodi off-white `#ECEDE5`, panel samping oranye `#E87824`, aksen diagonal biru-abu `#304863`, 2 kipas radiator atap, *walkway* + pegangan tangan samping. |
| `CC203` | CC 203 | Keluarga GE U20C Indonesia (*aerodynamic sloped-nose*) | `15,2 m` / `14,8 m` | 2× **Co-Co 3-gandar** (`loco_cc_ge`, 6 gandar total) | Hidung miring aerodinamis, kaca kabin miring terpisah, kap mesin panjang berkisi radiator, pilot merah `#BC2926`, bodi `#ECEDE5` + oranye `#E87824` + biru baja `#33587C`. |
| `CC206` | CC 206 | Keluarga GE CM20EMP Indonesia (*full-width dual-cab*) | `15,8 m` / `15,4 m` | 2× **Co-Co 3-gandar** (`loco_cc_ge`, 6 gandar total) | Bodi *full-width* dua kabin simetris di depan dan belakang, kaca kabin ganda miring, 3 kipas radiator atap di atas *blister* tengah, bodi `#ECEDE5`, panel oranye `#E87824`, sayap diagonal navy `#263B59`, pilot merah `#BC2926` di kedua ujung. |
| `BB304` | BB 304 | Keluarga Krupp M1500BB diesel-hidrolik Indonesia (tahan banjir) | `13,4 m` / `13,0 m` | 2× **Bo-Bo 2-gandar** (`loco_bb_krupp`, 4 gandar total) | Bodi kompak, kabin terangkat *offset*, dua kap mesin rendah depan-belakang, *snorkel* udara tahan banjir di kap belakang, pilot merah `#BC2926`, aksen `#E87824` + teal-navy `#2E5B5E`. |

### B. Kereta Penumpang & Layanan (10 Unit)

| ID Game | Kode | Acuan Desain Industri (PT INKA) | Panjang Overall / Bodi | Bogie & Pintu | Jendela, Atap & Livery Orisinal V2 |
|---|---|---|---|---|---|
| `K3_STD` | K3 106 | Ekonomi Gen 1 *mild steel* 106 kursi | `20,0 m` / `19,6 m` | **K5 klasik** (pegas koil + *damper*) · Pintu ayun manual + tangga | 10 jendela persegi sempit bersekat atas (*transom*) dengan seal karet; 7 tutup ventilasi bulat atap + 3 kondensor AC kolong perak; bodi `#EDEDE7`, pintu oranye `#ED7923`, pita melengkung oranye `#F1842B` + biru-abu `#526F88`. |
| `K3_PREM` | K3 80 | Ekonomi Premium Gen 2 *stainless steel* 80 kursi | `20,0 m` / `19,6 m` | **K10 modern** (pegas udara pneumatik + *yaw damper*) · Pintu manual berbingkai putih | 9 jendela gelap modern; bodi **perak metalik** *brushed stainless* `#C8CDD0`/`#E1E5E8` bergelombang halus di skirt bawah; pita mengalir oranye `#F47C20` + abu `#81919D`; 2 unit HVAC atap + rel pipa stainless. |
| `K3_NEWGEN` | K3 NG 72 | Ekonomi Gen 3 *Stainless New Generation* 72 kursi | `20,0 m` / `19,65 m` | **K10 modern** · Pintu geser otomatis (*flush sliding*) | Pita kaca gelap panoramik besar + 2 housing LED PID; 2 pod HVAC ramping + manifold tengah berpipa U; **satin stainless perak** `#D6DBDE`/`#EDF0F2` dengan aksen modern oranye `#F47D25` & abu `#9AA8AF` (*original game class identifier*). |
| `K1_GEN1` | K1 Gen 1 | Eksekutif Gen 1 *mild steel* klasik 52 kursi | `20,0 m` / `19,6 m` | **K5 klasik** · Pintu ayun manual + tangga | 8 jendela eksekutif lebar & tinggi berbingkai logam (berbeda jelas dari `K3 106`); 2 unit AC atap klasik; bodi krem bersih `#ECEEEB`, pintu biru-abu `#566D83`, pita melengkung biru-abu `#566D83` + oranye `#EB7A28`. |
| `K1_GEN2` | K1 Gen 2 | Eksekutif Gen 2 *Stainless Steel* (*New Image / Jendela Pesawat*) 50 kursi | `20,0 m` / `19,6 m` | **K10 modern** · Pintu manual berbingkai putih | **10 jendela oval membulat bergaya kabin pesawat (*jendela pesawat*)** dalam panel gelap horizontal — identitas visual utama Gen 2; **perak metalik** `#C8CED2`/`#E7EBED`, pita mengalir oranye `#FF7922` + abu `#75828C`; 2 pod HVAC + pipa atap. |
| `K1_EXEC` | K1 Gen 3 | Eksekutif Gen 3 *Stainless New Generation* 50 kursi | `20,0 m` / `19,65 m` | **K10 modern** · Pintu geser otomatis berfaset | Pita kaca gelap panoramik modern + 2 housing LED PID; 2 pod HVAC + manifold tengah berpipa U; **satin stainless** `#D7DDE1`/`#EFF2F4` dengan aksen biru modern `#3199C5`, garis tipis oranye `#E88132` & abu `#A1AFB9` (*original game class identifier*). |
| `K1_LUXURY` | LX 22 | Kereta Luxury / Suite Sleeper 22 kompartemen | `20,0 m` / `19,65 m` | **K10 modern** · Pintu geser metalik + indikator hijau | **6 jendela lebar kompartemen privat** dengan jarak antar-jendela lebih lega & bingkai perunggu redup `#8A7247`; stainless perak `#D5D8DB`/`#EDEFF0`, pita emas redup `#C6A35D` + sampanye `#E5D2A3`; HVAC New Gen + manifold pipa U. |
| `M1_DINING` | M1 | Kereta Makan / Restorasi Indonesia | `20,0 m` / `19,6 m` | **K10 modern** · Pintu vestibule oranye | **Asimetris sisi kiri vs kanan**: zona depan ruang makan (5 jendela kafe lebar di kiri / 4 jendela + *bar hatch* di kanan), zona belakang dapur (jendela dapur kecil di kiri / kisi ventilasi dapur di kanan), *exhaust hood* dapur di atap belakang; stainless `#D4D8DB` + oranye `#E77A29` + abu `#82909B`. |
| `MP_DINING_POWER` | MP1 | Kereta Campuran Restorasi + Pembangkit | `20,0 m` / `19,6 m` | **K10 modern** · Pintu depan oranye + pintu belakang industrial | **Terbagi 2 zona fungsional asimetris**: Zona A (depan) ruang restoran dengan 3–4 jendela kafe + pita oranye `#EF7924`; Zona B (belakang) ruang genset dengan 2 bay kisi louver 3D dalam, panel abu industrial `#6F7B84`, cerobong knalpot & radiator atap, tanpa jendela penumpang. |
| `P_POWER` | P | Kereta Pembangkit (*Power Car*) | `20,0 m` / `19,6 m` | **K5 klasik** · Pintu kru depan oranye + pintu belakang arang | Bodi industrial perak `#D8DADB` dengan **3 bay kisi radiator/generator besar 3D berbilah** (asimetris kiri-kanan), jendela kru terbatas, 2 kotak radiator & 2 *muffler* knalpot atap, tangki solar kolong besar, aksen oranye `#E67B25` & abu `#7E858A`. |

---

## 3. Sumber Referensi & Asumsi Teknis

- **Referensi desain**: Dokumentasi publik PT INKA (K3 Mild Steel, K3/K1 Stainless Steel, Stainless New Generation, Luxury, Kereta Makan & Pembangkit), spesifikasi publik lokomotif GE U18C (`CC201`), GE U20C (`CC203`), GE CM20EMP (`CC206`), Krupp M1500BB (`BB304`), serta foto referensi arsitektur yang diunggah pengguna.
- **Asumsi proporsi & kompatibilitas gameplay**:
  1. Panjang gameplay pada [javaData.ts](file:///home/synx/Sepur-Simulator/src/sim/javaData.ts) (`20,0 m` untuk seluruh kereta; `14,2 / 15,2 / 15,8 / 13,4 m` untuk lokomotif) dipertahankan 100% agar kalkulasi panjang peron, jarak antar-coupler 3D, dan *saved games* tetap kompatibel penuh. Panjang bodi (`carbodyLengthMeters`) dibuat `0,35–0,40 m` lebih pendek dari panjang *overall* agar ruang coupler dan gangway realistis.
  2. Jumlah jendela mengikuti referensi eksterior kelas sarana (mis. `K3 106` = 10 jendela transom, `K1 Gen 1` = 8 jendela lebar, `K1 Gen 2` = 10 jendela pesawat, `LX 22` = 6 jendela kompartemen privat) dan tidak diturunkan secara mekanis dari kapasitas kursi.
  3. Kode identifikasi pada stensil pelat samping menggunakan kode fiktif seri `S-*` / generik dan **tidak mereproduksi nomor registrasi resmi operator mana pun**.
