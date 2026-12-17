# Dublaj user guide

Dublaj plays English YouTube videos in your chosen language in Google Chrome. Select the included Turkish AI voice or use a voice from macOS. Your Mac translates and reads each line locally.

[Install](#install-dublaj) · [Change language](#change-the-language-or-voice) · [Playback](#playback-controls) · [Troubleshooting](#troubleshooting) · [Update](#update-dublaj) · [Remove](#remove-dublaj)

## Install Dublaj

### 1. Open the Mac app

1. Open **Apple menu → About This Mac**. Check that your Mac has an Apple Silicon chip and runs macOS 26.4 or later.
2. Install [Google Chrome](https://www.google.com/chrome/) if needed.
3. Download [Dublaj 1.3.0 for Apple Silicon](https://github.com/feyzilim/dublaj/releases/download/v1.3.0/Dublaj-1.3.0-macOS-arm64.zip). On the release page, choose **Dublaj-1.3.0-macOS-arm64.zip**. The source archives are for developers.
4. Open the ZIP file, then drag **Dublaj** into **Applications**. Open the app from Applications. The ZIP includes **START-HERE.txt**, the Chrome extension and the complete Turkish voice engine. You can set up Dublaj without Terminal, Xcode, Python, an account or an API key.

#### First launch on macOS

Dublaj is locally signed. Apple has not notarized it, so macOS may block the first launch.

- **If macOS cannot verify the developer**, check that you downloaded the file from the [official release](https://github.com/feyzilim/dublaj/releases/tag/v1.3.0). Review [Apple’s instructions](https://support.apple.com/en-us/102445). Only if you trust the download and are sure it is intact, look for **Dublaj** under **System Settings → Privacy & Security** after attempting to open it. If **Open Anyway** is available for Dublaj, it lets you review a one-time exception for this app.
- **If macOS reports damage, malware or a security threat**, stop. Do not override that warning. Keep system protections enabled. On a managed device, ask the administrator whether this installation is permitted.

### 2. Choose what you want to hear

The first time you open Dublaj, it shows a three-step guide. Use the globe button in the top right to switch to **English** if needed.

- In **Dub language**, choose the language you want to hear. A check mark means the translation pack is already installed.
- For Turkish AI dubbing, select **Turkish · Türkçe** and choose **EMA Lightning · Local AI** under **Voice**. Click **Listen** to hear it before continuing. **Automatic** uses a macOS voice when one is available.
- Click **Continue**. If the translation pack is missing, click **Download language**. In Apple’s window, start the downloads for the languages shown. They can take several minutes. You can dismiss the Apple window while the downloads continue.
- To dub videos without captions, also click **Download speech recognition** if offered. This optional step prepares English speech recognition.
- When you see **Translation ready**, click **Continue**.

### 3. Connect Chrome

The extension is distributed with the app, outside the Chrome Web Store. Chrome requires you to load the extension once in each profile you use.

1. Click **Open Chrome** in Dublaj. If the Extensions page does not open, type `chrome://extensions` in Chrome’s address bar and press Return.
2. Turn on **Developer mode** at the top right. Click **Load unpacked** at the top left.
3. Return to Dublaj and click **Show in Finder**. Finder highlights a folder named **Chrome**. Drag that folder into the file picker that Chrome opened, then click **Select** or **Open**.
4. If dragging is inconvenient, click **Copy folder path** in Dublaj. In Chrome’s file picker, press **Shift–Command–G**, then **Command–V**, then Return. Select the folder.

   The correct folder is `~/Library/Application Support/Dublaj/Chrome`.

5. Click the puzzle piece in Chrome’s toolbar. Pin **Dublaj** for quick access. If the Mac window is still waiting, click the Dublaj icon in Chrome to check the connection.
6. When Dublaj shows **Ready to listen**, click **Open YouTube**. Reload any YouTube tabs that were open during setup. You can quit the Mac app.

See [Chrome’s guide to loading an unpacked extension](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) for screenshots of the Chrome controls.

### 4. Check your first video

Play an English video with captions on YouTube. Click **Dublaj** in the Chrome toolbar. If you picked the Turkish AI voice, look for **Mac connected · EMA Lightning**. If automatic dubbing is off, click **Start dubbing**. Pause the video and check that speech stops, then press Play to resume. Click **TR** on the player whenever you want to hear the original track.

## Change the language or voice

**From Chrome** — Click the Dublaj icon, then choose **Dub language**. Languages under **Ready to use** take effect immediately. Choices under **Download on Mac** open Dublaj to finish installation. Your existing choice remains active until the new language is ready and you click **Continue**.

**From the Mac app** — Choose a language and voice, click **Listen**, then **Save**. If you see **Set up language**, follow the download prompts and click **Continue**. Voice preferences are remembered separately for each language. You can install additional Apple voices in **System Settings → Accessibility → Read & Speak**. Reopen Dublaj to refresh the voice list.

The output language applies across YouTube tabs on this Mac. Changing it discards speech prepared in the previous language. Allow a few seconds for the new voice to start. The English and Turkish interface buttons change the menu language independently of the voice.

### Switch to the Turkish AI voice

1. In the Mac app, select **Turkish** and choose **EMA Lightning · Local AI** under **Voice**.
2. Click **Listen** to preview it. Choose **Save**, or **Continue** if you are still in setup.
3. Open an English video in Chrome. The Dublaj popup should show **Mac connected · EMA Lightning**. You can quit the Mac app. All Chrome profiles connected to this Mac helper share the same voice selection.

EMA has one Turkish voice. It uses the same translation and speech recognition as the other voices. The model is included with the Mac app and requires no account, Python installation or separate download. For a different speaking style, select a macOS voice such as **Cem** or **Yelda** and save. Other languages still use their own macOS voices.

If the AI model cannot load, Dublaj tries an available Turkish system voice. Reopen the Mac app to repair missing model files. The original audio may play for several seconds while speech recognition processes the first phrase of a video without usable captions.

## Playback controls

| To do this | Use this control |
| --- | --- |
| Restore the original audio | Click the language badge near the top left of the video, such as **TR** or **ES**. Click again to resume dubbing. |
| Pause or resume | Use YouTube’s controls or press **K** while the player has focus. |
| Seek | Drag YouTube’s timeline. Playback may briefly wait for the new sentence. |
| Show the translation | Turn on **Show translated captions** in the extension. |
| Adjust the volume | Use YouTube’s volume slider or **Dub volume** in the extension. |
| Start only on selected videos | Turn off **Dub automatically**. Play a video, click the Dublaj icon in Chrome and choose **Start dubbing**. You can also click the badge on the video. |
| Revisit setup | Open Dublaj on the Mac and click **Setup guide**. |

## What to expect

You can quit the Mac app after setup. Chrome starts a separate local helper when you open the extension menu or request dubbing. It closes after about 45 seconds without a request. **Mac connected** means the helper responded. The video badge and the status above the playback button tell you when speech starts, when the player is paused and when the sound is muted.

For captioned videos, the extension prefers a supplied translation in your language. Otherwise your Mac translates English captions, including automatically generated ones. Speech follows the video’s position and playback speed. The original audio may play briefly while the first line loads.

EMA Lightning adjusts the length of longer words when a sentence has little time. Dublaj uses nearby pauses and can delay the next line by up to 0.28 seconds when it has time to spare. Small timing errors are corrected gradually. Very dense translations can still sound faster. For the most natural pace, start at normal YouTube speed. Timing follows the caption track, so inaccurate captions can still put speech out of sync with the picture.

For videos without usable captions, including long gaps in a partial caption track, Dublaj can recognize English speech from the video. You hear the original while it prepares the first line. Recognition runs a few seconds behind. Seeking clears the old queue and resumes captions where available. At the end of a video, the last words may be cut off. Very short clips, live streams, noisy recordings and overlapping speakers are more difficult.

Dublaj replaces the full soundtrack. Music and effects are muted along with the original speech. The selected narrator has its own voice and does not imitate the speaker. Check important names, numbers and technical terms against the source.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| The download contains code or a folder called Mac | Download **Dublaj-1.3.0-macOS-arm64.zip** from the [release page](https://github.com/feyzilim/dublaj/releases/tag/v1.3.0). |
| Chrome says the manifest is missing | Use **Show in Finder** in the Mac app. Choose the highlighted **Chrome** folder containing `manifest.json` in Chrome’s **Load unpacked** dialog. |
| The voice still sounds like the old narrator | In the Mac app, select **Turkish → EMA Lightning · Local AI → Save**. Reopen the extension popup. If it still lists a macOS voice, follow [Update Dublaj](#update-dublaj). |
| No language badge | Open the video directly on YouTube in Chrome and reload it. Embedded videos on other websites are outside the extension’s scope. |
| Chrome keeps waiting for the Mac | Open Dublaj, check the downloads, then open the extension popup. If needed, reload the Dublaj card at `chrome://extensions` and refresh the video. |
| The language you want is missing | Check that Apple supports translating English into that language on your Mac. Languages other than Turkish also require a matching macOS voice. Install the voice and reopen Dublaj. |
| A download takes a long time | Check your internet connection. **Stop waiting** lets you leave the screen while Apple manages its download. Reopen the app to check progress. |
| The video is in English but dubbing did not start | Select the English audio track in YouTube. Click the language badge to start manually. |
| No sound | Press Play and check the message above the button in the Chrome extension. Check the Chrome tab, YouTube mute control and **Dub volume**. If playback stalls, Dublaj tries to restart the audio once, then restores the original track if playback still fails. |
| Speech is delayed or missing | Use a video with English captions if possible. For videos without captions, check the speech recognition download in **Setup guide**. |
| The extension is disabled | Check the Dublaj switch at `chrome://extensions`. Managed Chrome profiles may restrict unpacked extensions. |

## Privacy and cost

Translation, speech recognition and voice synthesis run on your Mac. Dublaj requires no account, API key or payment. YouTube supplies the video and caption tracks over the network. Apple supplies language packs and system voices. The Turkish AI model ships inside the app and runs without contacting a voice service. Normal YouTube and browser history settings still apply.

The extension runs only on `www.youtube.com` and `m.youtube.com`. It communicates with the local helper through Chrome’s native messaging interface. It uses the video’s own audio when needed and does not request your microphone or a screen recording. Dublaj buffers captions and generated audio in memory. It does not keep a transcript or save the video. It stores settings, setup status and its installed files locally.

## Update Dublaj

Quit the old Mac app, replace it in the same Applications folder and open it. Keep your existing language and voice or choose a new one.

**Upgrading from 1.2.0 or earlier**

1. Open `chrome://extensions` in each Chrome profile where you use Dublaj.
2. On the Dublaj card, click the circular **Reload** arrow. Check that the version reads **1.3.0** and that the switch is on. Use **Load unpacked** only if the card is missing.
3. Refresh open YouTube tabs. Play a captioned video, then pause it. The new voice should stop immediately.

If you still see **1.1.1** on the card, check that you opened the new copy from Applications, then reload the card again.

## Remove Dublaj

Remove Dublaj from `chrome://extensions`, reload YouTube tabs and quit the Mac app. In Finder, use **Go → Go to Folder** to locate the following items. Move only these Dublaj items to the Trash.

- The **Dublaj.app** you installed in Applications
- `~/Library/Application Support/Dublaj`
- `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/local.dublaj.mac.json`

Apple language packs and voices are shared with other apps. You can leave them installed.

[Personal use license](https://github.com/feyzilim/dublaj/blob/main/LICENSE) · [Project home](https://github.com/feyzilim/dublaj)
