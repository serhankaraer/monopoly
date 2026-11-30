# Emlak Ticareti: İstanbul

İstanbul semtlerinden oluşan, tarayıcıda çok oyunculu oynanan Monopoly tarzı masa oyunu.
Bağımlılık yok: yalnızca Node.js 20+ gerekir (WebSocket sunucusu yerleşik yazıldı).
Önyüz three.js ile 3 boyutludur; three.js'in minimize sürümü `packages/client/public/vendor/` altında yerel olarak durur.

## Çalıştırma

    npm start            # http://localhost:3000   (PORT=8080 npm start ile port değişir)
    npm test             # motor, bot ve sunucu testleri

Oda kur, kodu/bağlantıyı arkadaşlarına gönder. Boş koltuklara oyun başlarken karakterli botlar oturur.
Aynı ağdan oynamak için sunucu makinenin IP'sini kullan (örn. http://192.168.1.20:3000).

## Yapı

    packages/engine   Saf oyun motoru (sunucu otoriteli). applyAction(state, oyuncu, eylem) -> yeni durum + olaylar
    packages/ai       Bot karakterleri (10 özellik, 1-100, 5 seviye, E-A sınıfı, 12 arketip), bütüncül takas değerlemesi
    packages/server   HTTP + yerleşik WebSocket, oda/lobi, süreler, bot sürücüsü, yeniden bağlanma
    packages/client   Vanilla JS: 3B sahne (three.js) + 2B tuval görünümü, HUD, lobi (build gerekmez)

## Önyüz

- **3B / 2B**: Oyun 3B açılır; sağ üstteki 3B/2B düğmesiyle değiştirilir (seçim hatırlanır). WebGL yoksa 2B'ye düşer.
- **Kamera menüsü**: hazır açılar, yön / yükseklik / yakınlık kaydırıcıları, sıradaki oyuncuyu takip, sıfırla.
  Tahtada basılı tutup sürükleyince yatayda döner, dikeyde yükseklik değişir; iki parmakla ya da tekerlekle yakınlaşır.
- **Log**: sağ üstte her zaman son satır; tıklayınca tüm olaylar açılır. **Tam ekran** düğmesi sağ üsttedir.
- **Tahta**: tren/vapur istasyonu, elektrik/su, Kodes, Ücretsiz Otopark grafikleri; Jost yazı tipi. Satın alınan mülkün
  fiyat alanı sahibinin rengiyle boyanır; evler/otel renk bandının içinde durur (2B ve 3B). Otopark havuzu ortada para destesi olarak görünür.
- **Piyonlar**: lobide seçilen küçük kurşun oyuncaklar (silindir şapka, yüksük, ördek, penguen, araba, köpek, kedi, para çantası).
- **Üst çubuk**: tur (en öndeki oyuncunun Başlangıç'tan geçiş sayısı) ve geçen oyun süresi, bankada kalan ev/otel, sıra, çarpan, oda, havuz. Sol: oyuncu kartları. Alt: eylem paneli.
- **Piyon takibi**: her piyonun üstünde oyuncu adı ve rengi yazan etiket durur; sırası gelenin etiketi altın renkli ve ▶ işaretlidir. Oyuncu kartının üstüne gelince (ya da dokununca) piyonundan ışık huzmesi çıkar.
- **Satın alınmamış mülkler**: her semtin yanında renk kutusu gösterilir.
- **Zarlar** kemik renklidir. İflas olduğunda ekranda duyuru çıkar (borç, varlık, devralan oyuncu).

## Süreler

Botlar her hamleden önce 2-5 sn düşünür (gizli karakter özelliği; ekranda gösterilmez).

Zar/karar 30 sn · takas teklifi hazırlama 60 sn · gelen teklifi değerlendirme 60 sn.
Teklif hazırlanırken ve teklif beklerken tur süresi durur; teklif bitince kalan süreden devam eder.

## Botlar

Her bot 10 özelliğe (nakit, risk, borç yönetimi, set odağı, yapılaşma, demiryolu/kurumlar, takas esnekliği, engelleme,
taktik, istikrar) ve örnek başına küçük sapmalara sahiptir. Lobide Rıfkı tarzı koltuk listesi: arketip, seviye göstergesi,
özellik çubukları (ÇZ/Z/O/G/ÇG), toplu doldurma bantları. Takas önerileri ve cevapları mülk değerinin yanında set
tamamlama, gelir potansiyeli, engelleme, nakit baskısı, ipotek bedeli ve Kodes kartlarını da hesaba katar.

    node packages/ai/tools/sim.js [oyun=40] [oyuncu=4] [turSınırı=400] [özellik]   # özelliklerin oyun sonuna etkisi

## Ayarlar (lobide)

Oyuncu sayısı 2-6 · başlangıç parası · para çarpanı (varsayılan ×50.000) · oyun süresi
(süresiz ya da 10 + (oyuncu-1)×5 dakikadan 120'ye, 5'er dk) · bina stoku (ev 32-48, otel 12-18; standardın en fazla 1,5 katı) · ev kuralları.

Ev kuralları: Ücretsiz Otopark havuzu · Kodes'tekiler kira alır · Başlangıç'a tam inene çift maaş · eşit yapılaşma ·
ilk turda mülk almama · müzayede · takas kilidi · **ayak basılan renk grubuna yapılaşma (varsayılan açık)** ·
**kart tutarı bina çarpanı** (ev yok ×1, 1 ev ×1,5, 2 ev ×2 … otel ×3,5, varsayılan kapalı) · **takasta kira muafiyeti** (en fazla 5 tur, varsayılan kapalı) · **ek Şans/Kamu Fonu kartları** (her desteye 16 ek kart, varsayılan kapalı; saklanan kira/vergi/indirim kartları, borsa, bina ruhsatı, servet vergisi vb.).

Borcunu tüm varlığıyla (nakit + ipotek + bina satışı) bile ödeyemeyen oyuncu kademeli satış olmadan anında iflas eder; varlıkları
alacaklıya (banka ise müzayedeye) devredilir ve ekranda duyurulur.

## Sunucu ortam değişkenleri

PORT (3000), BOT_DELAY_SCALE (bot düşünme süresi çarpanı, test için), TIME_SCALE (oyun süresi çarpanı, test için)

Takasta ev/otel olan bir renk grubu ancak grubun tüm mülkleri birlikte konarak takas edilebilir; binalar mülklerle birlikte el değiştirir.
