# Geliştirme ve testler

Önce [kişisel kullanım lisansını](LICENSE) okuyun. Bireysel olarak aynı lisansla değişiklik önerebilirsiniz. Hata bildirirken macOS ve Chrome sürümlerini, beklenen sonucu ve sorunu tekrarlama adımlarını yazın. Gizli videoları, çerezleri, imzalı altyazı bağlantılarını veya kişisel kayıtları paylaşmayın.

## Derleme

```sh
./build.sh
```

Varsayılan çıktı `build/Dublaj.app` konumundadır. Başka bir hedef için betiğe bir uygulama yolu verin. Özel hedefle tarayıcı testini çalıştırırken `DUBLAJ_APP` ortam değişkenini aynı yola ayarlayın.

Betik Swift kaynaklarını derler, simgeleri üretir, uzantı ile lisans metnini pakete kopyalar ve yerel kod imzasını doğrular. Mac uygulamasını yeniden açmak yerel yardımcıyı ve uzantı dosyalarını günceller. Chrome’daki Dublaj kartından uzantıyı yeniden yükleyip YouTube sekmelerini yenileyin.

## Bileşenler

| Dosya | Sorumluluk |
| --- | --- |
| [Mac/Dublaj.swift](Mac/Dublaj.swift) | Dil indirme, ses seçimi, önizleme ve Chrome bağlantısının kurulumu |
| [Mac/Shared.swift](Mac/Shared.swift) | Dil, ses, uygulama dizinleri ve uzantı kimliği |
| [Mac/Host.swift](Mac/Host.swift) | Yerel konuşma tanıma, çeviri ve parçalar halinde 16 bit tek kanallı WAV aktarımı |
| [Chrome/worker.js](Chrome/worker.js) | Uzantı ve yerel yardımcı arasında iletişim |
| [Chrome/youtube.js](Chrome/youtube.js) | Oynatıcı dilini ve zamanlı altyazıları bulma |
| [Chrome/timing.js](Chrome/timing.js) | Altyazıları konuşma birimlerine ayırma ve zamanlama |
| [Chrome/player.js](Chrome/player.js) | Dublaj kuyruğu, özgün ses, video olayları ve altyazısız mod |

Mac tarafı Apple’ın [TranslationSession](https://developer.apple.com/documentation/translation/translationsession), [SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber) ve [AVSpeechSynthesizer](https://developer.apple.com/documentation/avfaudio/avspeechsynthesizer) arayüzlerini kullanır. Chrome bağlantısı [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) üzerinden kurulur.

`manifest.json` içindeki `key` alanı uzantı kimliğini sabit tutan açık anahtardır. Kendi uzantı kimliğinizi kullanıyorsanız `Dubbing.origin` ile testlerdeki izin verilen kimlikleri de güncelleyin. Özel anahtarları depoya eklemeyin.

## Testler

Zamanlama testleri için Node.js yeterlidir.

```sh
node --test Tests/timing.test.cjs
```

Tam testler için Mac uygulamasını derleyin. Python 3, FFmpeg, Google Chrome for Testing, Samantha sesi, bir Türkçe ses ve İngilizce konuşma tanıma ile İngilizce–Türkçe çeviri paketleri gerekir.

```sh
python3 Tests/host.py build/Dublaj.app/Contents/Helpers/DublajHost "$(mktemp -d)"
python3 Tests/browser.py
```

- `host.py` geçersiz isteklerin reddini, çeviriyi, ses üretimini, uzun ses aktarımını, dil algılamayı, İngilizce konuşmayı ve sessiz girdiyi sınar.
- `browser.py` derlenmiş uzantının geçici bir kopyasını ve ayrı bir Chrome for Testing profilini kullanır. Yapay test videosu için yalnızca test sırasında yerel bir HTTP sunucusu açar. Oluşturduğu geçici Chrome for Testing bağlantı kaydını test sonunda kaldırır.
- Tarayıcı testi özgün sesin kapanmasını, duraklatmayı, iki yönde sarmayı, hız ve ses düzeyi değişikliklerini, reklam geçişini, sayfa değişimini, altyazısız tanımayı ve hata sonrasında orijinal sese dönüşü denetler.

Tarayıcı testi Chrome for Testing’i Playwright önbelleğinde arar. Başka bir konum için `CHROME_FOR_TESTING` değişkenini tarayıcının çalıştırılabilir dosyasının tam yoluna ayarlayın. Normal kullanımda test araçları gerekmez.

## Değişiklik önerme

Kendi GitHub kopyanızda bir dal oluşturun. Değişikliği ve çalıştırdığınız testleri açıklayan bir pull request açın. Kullanıcıya görünen davranış değiştiyse ilgili kılavuzu güncelleyin. Derlenmiş uygulamaları veya test sırasında üretilen sesleri eklemeyin.
