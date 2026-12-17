<p align="center"><img src="Chrome/icon128.png" width="88" height="88" alt="Dublaj waveform"></p>

# Dublaj — YouTube video translator for Mac

Dublaj pairs a YouTube dubbing extension for Chrome with a Mac app. Listen to English tutorials, lectures and interviews in up to 24 languages, including Turkish and Spanish.

Choose a macOS voice or try the local Turkish AI voice in the 1.2.0 preview. The voice pauses when you pause YouTube. Translation and speech run on your Mac, with no subscription or API key.

**Apple Silicon · macOS 26.4 or later · Google Chrome**

[**Download Dublaj 1.1.1 for Mac**](https://github.com/feyzilim/dublaj/releases/download/v1.1.1/Dublaj-1.1.1-macOS-arm64.zip) · [User guide](USER_GUIDE.md) · [Build and test](CONTRIBUTING.md) · [Release notes](https://github.com/feyzilim/dublaj/releases)

> **Personal use only.** Commercial and organizational use is prohibited. Read the [Dublaj Personal Use License](LICENSE) before installing.

## How to translate YouTube videos in Chrome

The download includes the Mac app and Chrome extension. You can install both without Terminal or Xcode.

1. **Open the app.** Unzip the download, move **Dublaj** to Applications and open it. The app has a local signature and has not been notarized by Apple. If macOS blocks it, review [Apple’s guidance](https://support.apple.com/en-us/102445) and verify the source before continuing.
2. **Choose a language and voice.** Click **Listen** to preview the voice, then **Continue**. The default output language is Turkish. Use the globe button to switch the setup screen between English and Turkish.
3. **Prepare your Mac.** Follow the prompts for any missing language packs. English speech recognition is optional and helps with videos that have no usable captions.
4. **Connect Chrome.** Click **Open Chrome**, turn on **Developer mode** and click **Load unpacked**. In Dublaj, click **Show in Finder**. Drag the selected **Chrome** folder into the file picker and click **Select**. The [illustrated Chrome instructions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) show where to find the controls.

When you see **Ready to listen**, click **Open YouTube** or reload an existing YouTube tab. You can close the Mac app.

To watch an English YouTube video in Turkish, leave **Dub language** set to **Turkish** and press Play. You can switch between Turkish and the original audio at any time by clicking **TR** on the video.

Already using Dublaj? [Update the Mac app](USER_GUIDE.md#update-dublaj) to keep your voice preference.

## Supported languages and voices

In the **1.2.0 Mac preview**, set **Dub language** to **Turkish**, choose **EMA Lightning · Local AI**, click **Listen** and then **Save**. This option is included in the preview app and works with the existing 1.1.1 extension. The public 1.1.1 Mac download above offers Apple voices only.

Choose **Dub language** in the Chrome extension to switch languages during a video. The Mac app lets you pick and preview a different voice for each language. If a language needs a download, Dublaj opens the setup screen.

The catalog includes up to 25 choices across 24 languages. The list on your Mac depends on the available Apple voices and translation models.

Arabic, Chinese (Simplified and Traditional), Danish, Dutch, Finnish, French, German, Hebrew, Hindi, Indonesian, Italian, Japanese, Korean, Malay, Norwegian Bokmål, Polish, Portuguese, Russian, Spanish, Swedish, Thai, Turkish, Ukrainian and Vietnamese.

## Frequently asked questions

### Can I use Dublaj when YouTube auto dubbing is unavailable?

Yes. Dublaj generates the voice on your Mac as you watch. For example, you can follow a coding tutorial in Turkish even if the creator only published an English audio track. The original video stays unchanged.

### How does Dublaj translate YouTube subtitles?

If the video already has subtitles in your language, Dublaj reads them aloud. Otherwise, it groups English captions into phrases, translates them and times the speech to the video. The voice follows along when you change speed, skip ahead or rewind. Turn on **Show translated captions** to read along.

### Can I translate a YouTube video without captions?

Yes. Install **English speech recognition** in the Mac app’s **Setup guide**. When captions are missing, Dublaj recognizes speech from the video and translates it on your Mac. This mode runs a few seconds behind and may cut off the last words of a clip.

### Can I turn off automatic dubbing?

Turn off **Dub automatically**. Play a video, click Dublaj in the Chrome toolbar and choose **Start dubbing**. You can leave the Mac app closed. Chrome starts the local voice helper when needed. The selected voice replaces the entire soundtrack, including music and effects. Use the [playback controls](USER_GUIDE.md#playback-controls) to switch back at any time.

## Privacy and limitations

Dublaj processes captions and audio locally. It requires no account, microphone access or screen recording permission. You still need an internet connection to stream YouTube and download Apple language packs.

Speech recognition, captions and automatic translations can make mistakes, particularly with names and overlapping dialogue. See the [troubleshooting guide](USER_GUIDE.md#troubleshooting) if the voice is delayed or a language is missing.

## License

The source is public under the [Dublaj Personal Use License 1.0](LICENSE). Individuals may use, study and modify the software for personal, noncommercial purposes and share source code under the same terms. The license prohibits commercial and organizational use, redistribution of compiled copies and offering the software as a service.

The project is **source-available**. The commercial restriction places it outside the [Open Source Definition](https://opensource.org/osd).

The local voice uses [EMA Lightning](https://github.com/canberk7/ema-lightning), its [ONNX export](https://huggingface.co/ozcancelik/ema-lightning-onnx), [normalizer-tr](https://github.com/erdemtuna/normalizer-tr) and [ONNX Runtime](https://github.com/microsoft/onnxruntime). These components retain their own licenses. The Mac app includes their notices in `Contents/Resources/EMA/Licenses`.
