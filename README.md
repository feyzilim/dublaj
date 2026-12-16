<p align="center"><img src="Chrome/icon128.png" width="88" height="88" alt="Dublaj ses dalgası"></p>

# Dublaj

İngilizce YouTube videolarını Mac’inizde Türkçe dinleyin. Dublaj, Chrome’da videonun orijinal sesini kapatır ve Türkçe konuşmayı video ile birlikte oynatır. Duraklattığınızda ses de durur. İleri ya da geri sardığınızda yeni konumdan devam eder.

**Apple Silicon · macOS 26.4 ve üzeri · Google Chrome · İngilizce → Türkçe**

> **Yalnızca kişisel kullanım.** Ticari ve kurumsal kullanım yasaktır. [Lisansı okuyun](LICENSE).
>
> **Personal use only.** This source-available Mac app and Chrome extension dub English YouTube videos into Turkish on your device. Commercial and organizational use is prohibited. [Read the license in English](LICENSE).

[Kurulum](#kurulum) · [Kullanım ve sorun giderme](KULLANIM.md) · [Derleme ve testler](CONTRIBUTING.md) · [Lisans](LICENSE)

## Nasıl çalışır?

1. Varsa videoya eklenmiş Türkçe altyazıyı seslendirir.
2. Türkçe altyazı yoksa İngilizce altyazıyı cümlelere ayırır ve Mac’te Türkçeye çevirir.
3. Kullanılabilir altyazı bulamazsa videodaki İngilizce konuşmayı Mac’te tanımayı dener. Bu modda ses birkaç saniye geriden gelir.

Apple’ın cihazdaki seslerini kullanır. Ücretli API, API anahtarı veya ayrı bir sunucu gerekmez. İnternet bağlantısı YouTube ve ilk kurulumda eksik Apple dil paketlerini indirmek için gereklidir.

## Kurulum

Apple Silicon işlemcili bir Mac, Google Chrome ve macOS 26.4 veya daha yeni bir SDK içeren tam Xcode kurulumu gerekir. İlk sürüm Xcode 27.1 ile derlendi. Uygulama ve uzantı kaynak koddan birlikte hazırlanır.

### 1. Mac uygulamasını derleyin

Terminal’de aşağıdaki komutları çalıştırın.

```sh
git clone https://github.com/feyzilim/dublaj.git
cd dublaj
./build.sh
open build/Dublaj.app
```

Derleme betiği uygulamayı yerel olarak imzalar. Uygulamayı kalıcı olarak saklamak için Finder ile kendi Uygulamalar klasörünüze taşıyabilirsiniz.

### 2. Dilleri ve sesi hazırlayın

Dublaj’da İngilizce → Türkçe çeviri ile konuşma tanıma durumlarını kontrol edin. Eksik paketlerin indirme düğmelerine basın. Bir Türkçe ses seçin ve **Dinle** ile deneyin. Geliştirilmiş Yelda ve Cem seslerini macOS’in Erişilebilirlik ayarlarından indirebilirsiniz.

### 3. Chrome uzantısını yükleyin

1. Chrome’da `chrome://extensions` sayfasını açın.
2. **Geliştirici modu** seçeneğini açıp **Paketlenmemiş öğe yükle** düğmesine basın.
3. Dosya penceresinde **⇧⌘G** tuşlarına basın. Aşağıdaki klasör yolunu girin ve klasörü seçin.

   ```text
   ~/Library/Application Support/Dublaj/Chrome
   ```

4. Chrome araç çubuğundan Dublaj’ı açın. **Mac bağlı** yazısını gördüğünüzde açık YouTube sekmelerini yenileyin.

İngilizce bir video açın. Oynatıcıdaki **TR** düğmesiyle orijinal ses ve Türkçe arasında geçiş yapabilirsiniz. Dublaj’ın Mac penceresini kapatsanız da uzantı çalışır.

## Gizlilik ve sınırlar

- Uzantı yalnızca `www.youtube.com` ve `m.youtube.com` sayfalarında çalışır. Mikrofon veya ekran kaydı izni istemez.
- Çeviri, konuşma tanıma ve ses üretimi cihazda yapılır. Dublaj, video sesini ve altyazı metnini ayrı bir çeviri hizmetine göndermez.
- Dublaj orijinal kanalın tamamını kapatır. Müzik ve efektler de sessize alınır. Duyduğunuz ses seçtiğiniz macOS sesidir.
- Otomatik altyazılar ve çeviriler hata yapabilir. Altyazısız modda video bitince son sözlerin bir kısmı duyulamayabilir. Ayrıntılar için [kullanım kılavuzuna](KULLANIM.md) bakın.

## Lisans

[Dublaj Kişisel Kullanım Lisansı 1.0](LICENSE) bireylere kişisel ve ticari olmayan amaçlarla kodu inceleme, çalıştırma, değiştirme ve aynı koşullarla ücretsiz kaynak kodu paylaşma izni verir. Şirket içinde kullanım, müşteri işleri ve gelir getiren içerik üretimi yasaktır. Derlenmiş kopyaların yeniden dağıtımına izin verilmez.

Kaynak kodu herkese açıktır. Ticari kullanım kısıtlaması nedeniyle proje [Open Source Initiative’ın açık kaynak tanımının](https://opensource.org/osd) dışında kalır.
