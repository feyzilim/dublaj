# Dublaj kullanım kılavuzu

[Kurulum](README.md#kurulum) · [Kişisel kullanım lisansı](LICENSE)

**Chrome’da İngilizce bir YouTube videosu açın.** TR düğmesinde yeşil ses dalgası göründüğünde Türkçe ses hazırdır. Kurulumdan önce açık olan YouTube sekmelerini bir kez yenileyin. Mac uygulamasını açık tutmanız gerekmez.

| Yapmak istediğiniz | Nasıl yapılır |
| --- | --- |
| Orijinal sesi geri getirmek | Videonun sol üst tarafındaki **TR** düğmesine basın. Yeniden bastığınızda Türkçe ses açılır. |
| Durdurmak ve devam etmek | YouTube’un oynatma düğmesini, boşluk tuşunu veya K tuşunu kullanın. |
| İleri geri sarmak | YouTube’un zaman çubuğunu kullanın. Yeni cümle hazır değilse oynatma kısa süre bekleyebilir. |
| Türkçeyi yazılı olarak da görmek | Chrome araç çubuğunda yeşil ses dalgası simgesinden **Türkçe metni göster** seçeneğini açın. |
| Ses düzeyini değiştirmek | YouTube’un ses kaydırıcısını veya uzantıdaki **Dublaj sesi** ayarını kullanın. |
| Her videoda otomatik başlamasını kapatmak | Uzantı menüsünde **Otomatik seslendir** seçeneğini kapatın. TR düğmesiyle video bazında açabilirsiniz. |
| Ses seçmek | Mac’te **Dublaj** uygulamasını açın. Yüklü bir Türkçe sesi seçip **Dinle** ile örneği çalın. Açık videoda ses değişikliğini hemen duymak için TR’yi kapatıp yeniden açın. |

## Ses ve çeviri

Dublaj öncelikle videoya eklenmiş Türkçe altyazıyı okur. Türkçe altyazı yoksa İngilizce altyazıyı cümlelere ayırıp Mac’te Türkçeye çevirir. Altyazıyla çalışan modda konuşmalar video saatini izler ve oynatma hızına uyum sağlar.

Kullanılabilir altyazı bulunmazsa Mac, oynatılan videonun sesinden İngilizceyi tanımaya çalışır. Bu modda çeviri birkaç saniye geriden gelir. Çok kısa kliplerin veya son cümlenin tamamı video bitmeden seslendirilemeyebilir. Oynatma durduğunda dublaj da durur. İleri geri sarınca eski konuşma kuyruğu silinir.

Dublaj tüm orijinal ses kanalının yerini alır. Arka plan müziği ve efektler de kapanır. Ses, seçtiğiniz Apple sesidir. Konuşmacının kendi sesini taklit etmez. Çeviri ve otomatik altyazı özellikle özel adlarda, teknik terimlerde, hızlı konuşmalarda ve birden fazla kişi aynı anda konuştuğunda hata yapabilir.

## Sorun giderme

- **TR görünmüyor.** Videoyu doğrudan YouTube’un Chrome sekmesinde açın ve sayfayı yenileyin. Başka sitelere gömülen videolar kapsam dışındadır.
- **Dil belirlenemedi.** Video İngilizceyse TR’ye bir kez basarak o videoda başlatın. Çok dilli videolarda YouTube ses parçasını İngilizce seçmek yardımcı olabilir.
- **Ses gelmiyor.** YouTube’un ve sekmenin sessizde olmadığını kontrol edin. Oynat’a basıp TR’yi tekrar açın. Chrome menüsündeki Dublaj simgesinde Mac bağlantı durumunu kontrol edin.
- **Mac bağlı değil.** Dublaj uygulamasını açın. Eksik dil veya konuşma paketi varsa indirme düğmesi görünür. Ardından YouTube sekmesini yenileyin.
- **Güncelleme sonrası.** Chrome’da `chrome://extensions` sayfasından Dublaj kartındaki yeniden yükleme düğmesine basın ve YouTube’u yenileyin.

## Gizlilik ve maliyet

Çeviri, konuşma tanıma ve ses üretimi bu Mac’te çalışır. Ücretli API, üyelik ve API anahtarı kullanılmaz. YouTube’un videoya ve altyazılara normal ağ erişimi gerekir. Mac’in dil ve ses paketleri ilk kurulumda Apple’dan indirilir.

Uzantı yalnızca `www.youtube.com` ve `m.youtube.com` sayfalarında çalışır. Mikrofon ve ekran kaydı izni istemez. Dublaj konuşma içeriğini, videoları veya altyazıları dosyaya kaydetmez. Geçici sesler bellekte kalır. Yalnızca tercihler ve Mac bağlantısının bir kez doğrulandığını gösteren boş bir dosya saklanır. YouTube’un kendi izleme geçmişi ve Chrome’un geçmiş ayarları geçerlidir.

## Yeniden kurulum veya kaldırma

Uygulamayı açtığınızda ses yardımcısını ve uzantı dosyalarını `~/Library/Application Support/Dublaj` altında hazırlar. Gerektiğinde yeniden kurmak için uygulamadaki **Kurulum** düğmesini kullanın. Chrome’da `chrome://extensions` sayfasında **Geliştirici modu** açıkken **Paketlenmemiş öğe yükle** düğmesiyle `~/Library/Application Support/Dublaj/Chrome` klasörünü seçin. Dosya penceresinde ⇧⌘G ile yolu girebilirsiniz.

Kaldırmak için Chrome’daki Dublaj kartından **Kaldır** seçeneğini kullanın ve YouTube sekmelerini yenileyin. Uygulamayı kapatıp yalnızca aşağıdaki üç öğeyi Çöp Sepeti’ne taşıyın.

- Derlediğiniz veya Uygulamalar klasörüne taşıdığınız `Dublaj.app`
- `~/Library/Application Support/Dublaj`
- `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/local.dublaj.mac.json`

Apple dil paketleri ve sesleri başka uygulamalarla ortaktır. Bunları kaldırmanız gerekmez.
