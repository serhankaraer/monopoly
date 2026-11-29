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
- **Üst çubuk**: oda, tur, sıra, çarpan, havuz, süre. Sol: oyuncu kartları. Alt: eylem paneli.

## Süreler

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
(süresiz ya da 10 + (oyuncu-1)×5 dakikadan 120'ye, 5'er dk) · ev kuralları.

## Sunucu ortam değişkenleri

PORT (3000), BOT_DELAY_SCALE (bot düşünme süresi çarpanı, test için), TIME_SCALE (oyun süresi çarpanı, test için)
