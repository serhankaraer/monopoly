// Sans ve Kamu Fonu kartlari. Etkiler standart Hasbro setinden uyarlanmistir, metinler ozgundur.
// {a}: para tutari, {h}: ev basina tutar, {o}: otel basina tutar (carpanla olceklenip bicimlenir).
// Efekt turleri: go, to(sq), nearest(what), back(n), gain(amt), pay(amt), payEach(amt), collectEach(amt),
// jail, jailCard, repairs(house, hotel)

export const CHANCE = [
  { id: 'c1', eff: { k: 'go' }, text: "Vapur tam kalkarken yetiştin! Başlangıç'a ilerle ve maaşını al." },
  { id: 'c2', eff: { k: 'to', sq: 24 }, text: "Bağdat Caddesi'nde kahve molası canın çekti. Caddebostan'a ilerle; Başlangıç'tan geçersen maaşını al." },
  { id: 'c3', eff: { k: 'to', sq: 11 }, text: "İstiklal'de simit yemeye karar verdin. Beyoğlu'na ilerle; Başlangıç'tan geçersen maaşını al." },
  { id: 'c4', eff: { k: 'nearest', what: 'utility' }, text: 'Fatura günü! En yakın kamu kuruluşuna ilerle. Sahibi varsa zar at ve zarın 10 katını öde.' },
  { id: 'c5', eff: { k: 'nearest', what: 'station' }, text: 'Metrobüste oturacak yer buldun, bugün şanslısın! En yakın istasyona ilerle. Sahibi varsa kirayı iki katı öde.' },
  { id: 'c6', eff: { k: 'nearest', what: 'station' }, text: 'Dolmuşu kaçırdın, koşarak en yakın istasyona gidiyorsun. Sahibi varsa kirayı iki katı öde.' },
  { id: 'c7', eff: { k: 'gain', amt: 50 }, text: 'Çekmecede unuttuğun eski hisse senedi birden değerlendi. Bankadan {a} al.' },
  { id: 'c8', eff: { k: 'jailCard' }, text: "\"Kodes'ten Ücretsiz Çık\" kartı. \"Ben hiçbir şey yapmadım\" demene gerek kalmadı. Sakla ya da sat." },
  { id: 'c9', eff: { k: 'back', n: 3 }, text: 'Navigasyon seni yanlış sokağa soktu. 3 kare geri git.' },
  { id: 'c10', eff: { k: 'jail' }, text: "Trafikte makas atarken yakalandın. Doğruca Kodes'e git; Başlangıç'tan geçsen de maaş yok." },
  { id: 'c11', eff: { k: 'repairs', house: 10, hotel: 30 }, text: 'Apartman yönetimi çatı tamiri kararı aldı. Her evin için {h}, her otelin için {o} öde.' },
  { id: 'c12', eff: { k: 'pay', amt: 15 }, text: "Köprüden HGS'siz geçtin, ceza geldi. {a} öde." },
  { id: 'c13', eff: { k: 'to', sq: 5 }, text: "Haydarpaşa'da nostaljik tren turu! Haydarpaşa'ya ilerle; Başlangıç'tan geçersen maaşını al." },
  { id: 'c14', eff: { k: 'to', sq: 39 }, text: "Boğaz'da yalı bakmaya çıktın. Yeniköy'e ilerle; Başlangıç'tan geçersen maaşını al." },
  { id: 'c15', eff: { k: 'payEach', amt: 20 }, text: 'Site yöneticisi seçildin, çaylar senden. Her oyuncuya {a} öde.' },
  { id: 'c16', eff: { k: 'gain', amt: 150 }, text: 'Birikim hesabının vadesi doldu! Bankadan {a} al.' },
];

export const CHEST = [
  { id: 'h1', eff: { k: 'go' }, text: "Mahalle bakkalı veresiye defterini sildi, havalardasın! Başlangıç'a ilerle ve maaşını al." },
  { id: 'h2', eff: { k: 'gain', amt: 200 }, text: 'Banka hatası senin lehine çıktı. {a} al. (Teşekkür etmek zorunda değilsin.)' },
  { id: 'h3', eff: { k: 'pay', amt: 50 }, text: "Diş hekimi \"küçük bir dolgu\" demişti. Fatura {a}." },
  { id: 'h4', eff: { k: 'gain', amt: 50 }, text: 'Eski hisselerin satıldı. {a} al.' },
  { id: 'h5', eff: { k: 'jailCard' }, text: "\"Kodes'ten Ücretsiz Çık\" kartı. Her zaman işe yarar. Sakla ya da sat." },
  { id: 'h6', eff: { k: 'jail' }, text: "Dolmabahçe'de izinsiz piknik yaptın. Doğruca Kodes'e git; Başlangıç'tan geçsen de maaş yok." },
  { id: 'h7', eff: { k: 'gain', amt: 100 }, text: 'Tatil fonun vadesi doldu. {a} al ve bavulu hazırla.' },
  { id: 'h8', eff: { k: 'gain', amt: 20 }, text: 'Vergi iadesi sonunda yattı. {a} al.' },
  { id: 'h9', eff: { k: 'collectEach', amt: 40 }, text: 'Doğum günün! Her oyuncudan {a} al. Pasta yoksa hediye de yok.' },
  { id: 'h10', eff: { k: 'gain', amt: 100 }, text: 'Hayat sigortanın vadesi doldu. {a} al.' },
  { id: 'h11', eff: { k: 'pay', amt: 100 }, text: 'Hastane masrafları. {a} öde, geçmiş olsun.' },
  { id: 'h12', eff: { k: 'pay', amt: 50 }, text: 'Okul harcı dönemi geldi. {a} öde.' },
  { id: 'h13', eff: { k: 'gain', amt: 25 }, text: 'Danışmanlık ücretin yattı: {a} al. (Kimse tam olarak ne yaptığını bilmiyor.)' },
  { id: 'h14', eff: { k: 'repairs', house: 20, hotel: 80 }, text: 'Belediye yolu söküp yeniden yaptı. Her ev için {h}, her otel için {o} öde.' },
  { id: 'h15', eff: { k: 'gain', amt: 30 }, text: 'Güzellik yarışmasında ikinci oldun. {a} al.' },
  { id: 'h16', eff: { k: 'gain', amt: 100 }, text: 'Uzak bir akrabadan miras kaldı. {a} al ve yas tut (ya da tutma).' },
];

// ---- Ek kartlar (ev kurali "ek kartlar" aciksa desteye eklenir). Tutarlar baz birimdir; kart carpani varsa carpilir.
// Yeni efekt turleri: hold(kind: rentFree|rentHalf|taxFree|discount) saklanir, stock (borsa: oyuncu tutar secer),
// again, metro, fwd(n), pctLose/pctGain(pct, cap), perProp, build/demolish (renk grubu secimi), unmortgage, rentBoost,
// poorest(amt), wealthTax, strike, invest, propTax, heir, salaryBoost, lottery, amnesty, perRail, perFree, perMortgaged.
export const CHANCE_EXTRA = [
  { id: 'x1', eff: { k: 'hold', kind: 'rentFree' }, text: 'Mahalle muhtarı seni tanıyor! Bir rakibin mülküne düşünce kira ödememe hakkı kazandın. Sakla, uygun anda kullan.' },
  { id: 'x2', eff: { k: 'stock' }, text: 'Borsa tüyosu aldın. İstediğin tutarı yatır, bir zar at: çift gelirse yatırdığının iki katını bankadan al, tek gelirse yatırdığın gider.' },
  { id: 'x3', eff: { k: 'again' }, text: 'Şanslı günündesin! Bir kez daha zar at.' },
  { id: 'x4', eff: { k: 'metro' }, text: 'Yeni metro hattı açıldı! En yakın istasyona ilerle. Sahibi yoksa istasyon bedavaya senin; sahibi varsa kirayı öde.' },
  { id: 'x5', eff: { k: 'fwd', n: 5 }, text: 'Rüzgâr arkana aldı: 5 kare ileri git.' },
  { id: 'x8', eff: { k: 'pctLose', pct: 0.1, cap: 100 }, text: "Kalabalık vapurda cüzdanın çalındı. Nakdinin %10'unu kaybet (en fazla {c})." },
  { id: 'x9', eff: { k: 'pctGain', pct: 0.1, cap: 100 }, text: "Mevduat faizi yattı. Nakdinin %10'unu bankadan al (en fazla {c})." },
  { id: 'x10', eff: { k: 'perProp', amt: 20 }, text: 'Esnaf sponsorluk yağdırdı. Sahip olduğun her mülk için bankadan {a} al.' },
  { id: 'x11', eff: { k: 'build', amt: 20 }, text: 'Bina ruhsatın onaylandı! Tamamına sahip olduğun bir renk grubunu seç: her arsasına bedava birer ev (ya da otel) dikilir. Setin yoksa sahip olduğun her mülk için bankadan {a} al.' },
  { id: 'x12', eff: { k: 'demolish', amt: 20 }, text: 'Kaçak kat ihbarı! Tamamına sahip olduğun bir renk grubunu seç: her arsasından birer bina yıkılır. Binan yoksa {a} öde.' },
  { id: 'x14', eff: { k: 'unmortgage' }, text: 'Banka faiz affı çıkardı. İpotekli en değerli mülkünün ipoteği ücretsiz kalkar.' },
  { id: 'x15', eff: { k: 'rentBoost' }, text: 'Enflasyon farkı! Önümüzdeki 3 turunda aldığın kiralar %50 fazla.' },
  { id: 'x16', eff: { k: 'poorest', amt: 30 }, text: 'Hayırseverlik gecesi! Bankada en az nakdi olan oyuncuya {a} ver. (En az parası olan sensen ödeme yok.)' },
  { id: 'x17', eff: { k: 'hold', kind: 'discount' }, text: "Kapalıçarşı'da pazarlık ustasısın. Bir sonraki mülk satın alımında %50 indirim. Sakla." },
  { id: 'x19', eff: { k: 'freeProp', amt: 50 }, text: 'Belediye tapu dağıtıyor! Sahibi olmayan en ucuz mülk bedavaya senin. Sahipsiz mülk kalmadıysa {a} al.' },
  { id: 'x21', eff: { k: 'rentBack', amt: 80 }, text: 'Kira iadesi! En son ödediğin kira bankadan sana geri ödenir. Hiç kira ödemediysen {a} al.' },
];

export const CHEST_EXTRA = [
  { id: 'y1', eff: { k: 'wealthTax', pct: 0.2, cap: 200 }, text: "Servet vergisi! Nakdinin ve tüm mülklerinin %20'sini öde; ama en fazla {c} öde." },
  { id: 'y2', eff: { k: 'strike' }, text: "Kira grevi! Başlangıç'tan geçene kadar kimseden kira alamazsın." },
  { id: 'y3', eff: { k: 'invest', amt: 250 }, text: "Yatırım teşviki! Bankadan {a} kredi al; ama sonraki 2 Başlangıç geçişinde maaş yok." },
  { id: 'y4', eff: { k: 'propTax', amt: 25 }, text: 'Emlak vergisi dönemi. Sahip olduğun her mülk için {a} öde.' },
  { id: 'y6', eff: { k: 'poorestAll', amt: 150 }, text: 'Dayanışma fonu: bankada en az nakdi olan oyuncu (sen dahil) {a} alır.' },
  { id: 'y7', eff: { k: 'hold', kind: 'taxFree' }, text: 'Mali müşavirin harika çıktı! Bir sonraki vergi karesinde ödeme yapma. Sakla.' },
  { id: 'y8', eff: { k: 'hold', kind: 'rentHalf' }, text: 'Ev sahibi iyi niyetli çıktı. Bir sonraki kira ödemeni yarı fiyata öde. Sakla.' },
  { id: 'y9', eff: { k: 'heir', amt: 40 }, text: 'Zengin bir amcan seni hatırladı. Nakdi en çok olan rakipten {a} al.' },
  { id: 'y12', eff: { k: 'salaryBoost' }, text: "Maaşına zam geldi! Başlangıç'tan geçince 2 maaş; tam üstüne inersen 4 maaş al." },
  { id: 'y14', eff: { k: 'lottery', amt: 150 }, text: 'Piyango bileti aldın. Bir zar at: 6 gelirse bankadan {a} kazan.' },
  { id: 'y15', eff: { k: 'amnesty' }, text: 'Genel af ilan edildi! Kodes\'teki herkes serbest.' },
  { id: 'y16', eff: { k: 'perRail', amt: 40 }, text: 'Spor kulübüne sponsor oldun. Sahip olduğun her istasyon ve kamu hizmeti için {a} al.' },
  { id: 'y17', eff: { k: 'perFree', amt: 30 }, text: 'Gecekondu affı! Üzerinde bina olmayan her mülkün için {a} al.' },
  { id: 'y18', eff: { k: 'perMortgaged', amt: 10 }, text: 'Bina denetimi! İpotekli her mülkün için {a} öde.' },
  { id: 'y19', eff: { k: 'donate', amt: 40 }, text: 'Bağış kampanyası! {a} öde (Ücretsiz Otopark havuzu açıksa havuza, değilse bankaya).' },
  { id: 'y20', eff: { k: 'rentBack', amt: 150 }, text: 'Kira iadesi! En son ödediğin kira bankadan sana geri ödenir. Hiç kira ödemediysen {a} al.' },
];

export const DECKS = { chance: CHANCE, chest: CHEST };
export const EXTRA_DECKS = { chance: CHANCE_EXTRA, chest: CHEST_EXTRA };
export const CARD_BY_ID = Object.fromEntries([...CHANCE, ...CHEST, ...CHANCE_EXTRA, ...CHEST_EXTRA].map((c) => [c.id, c]));
