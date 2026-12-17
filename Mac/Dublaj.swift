import AppKit
import SwiftUI
import AVFoundation
import Translation
import Speech

enum Setup {
    static let chromeHosts = Dubbing.base.appendingPathComponent("Google/Chrome/NativeMessagingHosts")
    static func install() throws -> Bool {
        let fm=FileManager.default
        let app=Bundle.main.bundleURL.appendingPathComponent("Contents")
        let files=app.appendingPathComponent("Resources/Chrome")
        let tool=app.appendingPathComponent("Helpers/DublajHost")
        let dest=Dubbing.root.appendingPathComponent("DublajHost")
        try fm.createDirectory(at:Dubbing.chrome,withIntermediateDirectories:true)
        for url in try fm.contentsOfDirectory(at:files,includingPropertiesForKeys:nil) where !url.lastPathComponent.hasPrefix(".") {
            let target=Dubbing.chrome.appendingPathComponent(url.lastPathComponent)
            if !fm.contentsEqual(atPath:url.path,andPath:target.path) {
                try Data(contentsOf:url).write(to:target,options:.atomic)
            }
        }
        if !fm.contentsEqual(atPath:tool.path,andPath:dest.path) {
            let tmp=Dubbing.root.appendingPathComponent(UUID().uuidString)
            try fm.copyItem(at:tool,to:tmp)
            try fm.setAttributes([.posixPermissions:0o755],ofItemAtPath:tmp.path)
            if rename(tmp.path,dest.path) != 0 { throw CocoaError(.fileWriteUnknown) }
        }
        let registration:[String:Any] = ["name":Dubbing.host,"description":"Dublaj · Mac voice engine",
                                         "type":"stdio","path":dest.path,"allowed_origins":[Dubbing.origin]]
        let json=try JSONSerialization.data(withJSONObject:registration,options:[.prettyPrinted,.sortedKeys,.withoutEscapingSlashes])
        try fm.createDirectory(at:chromeHosts,withIntermediateDirectories:true)
        let file=chromeHosts.appendingPathComponent(Dubbing.host+".json")
        if (try? Data(contentsOf:file)) != json {try json.write(to:file,options:.atomic)}
        // A damaged optional model must never prevent Apple voices from working.
        do {try VoiceAssets(contents:app).install(); return true}
        catch {return false}
    }
}
private let ink=Color(red:0.066,green:0.109,blue:0.112)
private let mint=Color(red:0.54,green:0.95,blue:0.76)
private let muted=Color(red:0.71,green:0.77,blue:0.75)
private let panel=Color(red:0.124,green:0.196,blue:0.194)

struct MainView: View {
    @AppStorage("englishUI") private var en = !(Locale.preferredLanguages.first?.hasPrefix("tr") ?? true)
    @State private var catalog=[LanguageOption]()
    @State private var selected=Dubbing.current
    @State private var preferred=Dubbing.current.chosenVoice
    @State private var choice:LanguageOption?
    @State private var voices=[AVSpeechSynthesisVoice]()
    @State private var page=0
    @State private var initialized=false
    @State private var speech=false
    @State private var fetching=false
    @State private var installed=false
    @State private var connected=false
    @State private var speaking=false
    @State private var error=""
    @State private var config: TranslationSession.Configuration?
    @State private var synth=AVSpeechSynthesizer()
    @State private var localInstalled=false
    @State private var localPlayer:AVAudioPlayer?
    @State private var previewTask:Task<Void,Never>?
    @State private var copied=false
    @State private var revisit=false
    @State private var dirty=false
    @State private var refreshing=false
    @State private var pendingDownload:OutputLanguage?
    private var canUseAI:Bool {selected == .turkish && localInstalled}
    private var usesAI:Bool {LocalVoice.selected(selected,preferred)}
    private var hasVoice:Bool {usesAI ? canUseAI : !voices.isEmpty}
    private var ready:Bool {choice?.ready==true && hasVoice}
    private var busy:Bool {config != nil || fetching}
    private let chromeID="com.google.Chrome"
    private func t(_ turkish:String,_ english:String) -> String {en ? english:turkish}
    private func name(_ item:OutputLanguage) -> String {
        if !en {return item.name}
        if item.id=="zh-Hans" {return "Chinese (Simplified)"}
        if item.id=="zh-Hant" {return "Chinese (Traditional)"}
        return Locale(identifier:"en").localizedString(forLanguageCode:item.id) ?? item.native
    }
    private func menu(_ item:OutputLanguage) -> String {
        let base=name(item)
        return item.native.lowercased()==base.lowercased() ? base : base+" · "+item.native
    }
    private var isChromeInstalled:Bool {NSWorkspace.shared.urlForApplication(withBundleIdentifier:chromeID) != nil}
    private var autoVoice:String {voices.first?.name.components(separatedBy:" (").first ?? "—"}
    private func select(_ target:OutputLanguage,edited:Bool=true) {
        stopPreview()
        selected=target
        voices=target.voices
        preferred=target.chosenVoice
        if !(canUseAI && usesAI) && !voices.contains(where:{$0.identifier==preferred}) {
            preferred=voices.isEmpty && canUseAI ? LocalVoice.id : ""
        }
        choice=catalog.first{$0.id==target.id}
        dirty=edited
        if installed {error=""}
    }
    private func receiveRequest() {
        guard !busy,let key=try? String(contentsOf:Dubbing.request,encoding:.utf8),
              let item=OutputLanguage.find(key) else {return}
        try? FileManager.default.removeItem(at:Dubbing.request)
        select(item)
        page=1
        NSApplication.shared.activate(ignoringOtherApps:true)
    }
    private func update() async {
        guard !refreshing else {return}
        refreshing=true
        defer {refreshing=false}
        catalog=await Dubbing.catalog()
        catalog.sort { a,b in
            if a.ready != b.ready {return a.ready}
            return name(a.target).localizedCaseInsensitiveCompare(name(b.target)) == .orderedAscending
        }
        speech=await Dubbing.hasSpeech()
        if !dirty {
            let current=Dubbing.current
            select(catalog.contains(where:{$0.id==current.id}) ? current : (catalog.first?.target ?? current),edited:false)
        } else {
            voices=selected.voices
            choice=catalog.first{$0.id==selected.id}
        }
        if !initialized {
            initialized=true
            connected=FileManager.default.fileExists(atPath:Dubbing.pulse.path)
            if ready && installed {
                if connected && FileManager.default.fileExists(atPath:Dubbing.completed.path) {page=4}
                else if ["1.1.1","1.1.0"].contains(where:{FileManager.default.fileExists(atPath:Dubbing.root.appendingPathComponent("setup-complete-"+$0).path)}) {
                    // A patch update only needs Chrome to load the new extension.
                    page=connected ? 3 : 2
                }
            }
        }
        receiveRequest()
    }
    private func register() {
        do {localInstalled=try Setup.install();installed=true;error=""}
        catch {installed=false;self.error=t("Bağlantı kurulamadı. ","Setup failed. ")+error.localizedDescription}
    }
    private func stopPreview() {
        previewTask?.cancel()
        previewTask=nil
        localPlayer?.stop()
        localPlayer=nil
        synth.stopSpeaking(at:.immediate)
        speaking=false
    }
    private func preview() {
        if speaking {stopPreview();return}
        if usesAI {
            let sample=selected.sample
            error=""
            speaking=true
            previewTask=Task {
                do {
                    let wav=try await LocalVoice.shared.speak(sample)
                    guard !Task.isCancelled else {return}
                    let player=try AVAudioPlayer(data:wav)
                    guard player.play() else {throw CocoaError(.fileReadUnknown)}
                    localPlayer=player
                } catch {
                    guard !Task.isCancelled else {return}
                    self.error=t("EMA önizlemesi açılamadı. Bir macOS sesi seçebilirsiniz.","Could not play EMA. You can choose a macOS voice.")
                    speaking=false
                }
                previewTask=nil
            }
            return
        }
        guard let voice=selected.voice(preferred) else {return}
        synth.speak(Dubbing.utterance(selected.sample,voice:voice))
        speaking=true
    }
    private func downloadSpeech() {
        fetching=true;error=""
        Task {
            do {try await Dubbing.prepareSpeech()}
            catch {self.error=t("Konuşma tanıma indirilemedi. ","Speech download failed. ")+error.localizedDescription}
            speech=await Dubbing.hasSpeech()
            fetching=false
        }
    }
    private func downloadTranslation() {
        guard let choice else {return}
        error=""
        pendingDownload=selected
        config = .init(source:Dubbing.source,target:selected.language,preferredStrategy:choice.strategy)
    }
    private func save() {
        stopPreview()
        guard ready else {page=1;return}
        do {
            try Dubbing.save(selected,voice:preferred)
            dirty=false
            if !installed {register()}
            if page==4 && installed && connected {error="";return}
            page=connected && installed && !revisit ? 3 : 2
        } catch {self.error=t("Seçim kaydedilemedi.","Could not save your selection.")}
    }
    private func finish() {
        do {
            try Data().write(to:Dubbing.completed,options:.atomic)
            page=4;revisit=false;error=""
        } catch {self.error=error.localizedDescription}
    }
    private func openChrome(_ extensions:Bool) {
        let ws=NSWorkspace.shared
        guard let chrome=ws.urlForApplication(withBundleIdentifier:chromeID) else {
            ws.open(URL(string:"https://www.google.com/chrome/")!)
            return
        }
        let link=extensions ? "chrome://extensions/" : "https://www.youtube.com/"
        ws.open([URL(string:link)!],withApplicationAt:chrome,configuration:NSWorkspace.OpenConfiguration())
    }
    private func copyFolder() {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(Dubbing.chrome.path,forType:.string)
        copied=true
        DispatchQueue.main.asyncAfter(deadline:.now()+3) {copied=false}
    }
    private func title(_ text:String,_ help:String) -> some View {
        VStack(alignment:.leading,spacing:6) {
            Text(text).font(.custom("Georgia-Bold",size:25)).kerning(-0.5).foregroundStyle(Color(red:1,green:0.98,blue:0.91))
            Text(help).font(.custom("AvenirNext-Medium",size:14)).foregroundStyle(muted).fixedSize(horizontal:false,vertical:true)
        }
    }
    private func action(_ text:String,_ icon:String,enabled:Bool=true,run:@escaping ()->Void) -> some View {
        Button(action:run) {
            HStack(spacing:8) {
                Text(text)
                Image(systemName:icon).font(.system(size:13,weight:.semibold))
            }
            .font(.custom("AvenirNext-DemiBold",size:14)).padding(.horizontal,21).frame(height:39)
            .foregroundStyle(ink).background(mint,in:Capsule()).contentShape(Capsule())
        }.buttonStyle(.plain).disabled(!enabled).opacity(enabled ? 1:0.45)
    }
    private var header:some View {
        HStack(spacing:9) {
            Image(nsImage:NSApp.applicationIconImage).resizable().frame(width:44,height:44)
            Text("Dublaj").font(.custom("Georgia-Bold",size:27)).kerning(-1)
            Text(Dubbing.version).font(.custom("Menlo",size:11)).foregroundStyle(muted)
            Spacer()
            Button {en.toggle();Task {await update()}} label:{
                Label(en ? "Türkçe" : "English",systemImage:"globe")
                    .font(.custom("AvenirNext-Medium",size:13)).foregroundStyle(muted)
            }.buttonStyle(.plain)
            if page==4 {
                Divider().frame(height:15)
                Button(t("Kolay kurulum","Setup guide")){page=0;revisit=true;error=""}.buttonStyle(.plain).foregroundStyle(mint)
            }
        }
    }
    private var progress:some View {
        HStack(spacing:10) {
            ForEach(0..<3,id:\.self) { n in
                let done=page>n
                HStack(spacing:7) {
                    ZStack {
                        Circle().fill(n<=page ? mint:panel).frame(width:22,height:22)
                        if done { Image(systemName:"checkmark").foregroundStyle(ink).font(.system(size:11,weight:.bold)) }
                        else {Text(String(n+1)).foregroundStyle(n==page ? ink:muted).font(.custom("Menlo-Bold",size:11))}
                    }
                    Text([t("Dil ve ses","Language"),t("Dil paketleri","Downloads"),"Chrome"][n])
                        .font(.custom("AvenirNext-DemiBold",size:13)).foregroundStyle(n<=page ? mint:muted).fixedSize()
                }
                if n<2 {Rectangle().fill(done ? mint.opacity(0.7):Color.white.opacity(0.14)).frame(height:1)}
            }
        }
    }
    private func row(_ symbol:String,_ heading:String,_ note:String,_ ok:Bool) -> some View {
        HStack(spacing:12) {
            Image(systemName:symbol).font(.system(size:17,weight:.medium)).frame(width:22).foregroundStyle(mint)
            VStack(alignment:.leading,spacing:2) {
                Text(heading).font(.custom("AvenirNext-DemiBold",size:14))
                Text(note).font(.custom("AvenirNext-Regular",size:13)).foregroundStyle(muted).fixedSize(horizontal:false,vertical:true)
            }
            Spacer()
            Image(systemName:ok ? "checkmark.circle.fill":"arrow.down.circle").font(.system(size:19)).foregroundStyle(ok ? mint:Color.orange)
        }.frame(minHeight:40)
    }
    private var languageCard:some View {
        VStack(alignment:.leading,spacing:14) {
            HStack {
                Text(t("Dublaj dili","Dub language")).font(.custom("AvenirNext-Medium",size:14))
                Spacer()
                Picker(t("Dublaj dili","Dub language"),selection:Binding(get:{selected.id},set:{id in
                    if let option=catalog.first(where:{$0.id==id}) {select(option.target)}
                })) {
                    ForEach(catalog) { opt in
                        Text(menu(opt.target)+(opt.ready ? "  ✓":"")).tag(opt.id)
                    }
                }.labelsHidden().controlSize(.large).frame(width:300,alignment:.trailing)
            }
            HStack {
                Text(t("Ses","Voice")).font(.custom("AvenirNext-Medium",size:14))
                Spacer()
                Picker(t("Ses","Voice"),selection:Binding(get:{preferred},set:{newValue in
                    stopPreview(); preferred=newValue;dirty=true;error=""
                })) {
                    if canUseAI {
                        Text(LocalVoice.name+t(" · Yerel yapay zekâ"," · Local AI")).tag(LocalVoice.id)
                    }
                    if !voices.isEmpty {
                        Text(t("Otomatik","Automatic")+" · "+autoVoice).tag("")
                    }
                    ForEach(voices,id:\.identifier) { v in
                        Text(Dubbing.label(v,english:en)+"  ("+v.language+")").tag(v.identifier)
                    }
                }.labelsHidden().controlSize(.large).frame(width:300,alignment:.trailing)
            }
            if usesAI {
                Label(t("Türkçe ses bu Mac’te ücretsiz üretilir.","Turkish speech runs locally on this Mac for free."),systemImage:"waveform")
                    .font(.custom("AvenirNext-Medium",size:13)).foregroundStyle(mint)
            } else if selected == .turkish && installed && !localInstalled {
                Text(t("EMA yüklenemedi. macOS seslerini kullanabilirsiniz.","EMA is unavailable. You can use macOS voices."))
                    .font(.callout).foregroundStyle(.orange)
            }
            Divider()
            HStack(spacing:16) {
                Text(selected.sample).font(.system(size:14)).foregroundStyle(.white.opacity(0.9))
                    .fixedSize(horizontal:false,vertical:true).frame(maxWidth:.infinity,alignment:.leading)
                Button(action:preview) {
                    Label(speaking ? t("Durdur","Stop") : t("Dinle","Listen"),systemImage:speaking ? "stop.fill":"play.fill")
                }.controlSize(.large).disabled(!hasVoice)
            }
        }.padding(20).background(panel,in:RoundedRectangle(cornerRadius:19))
    }
    private var languageScreen:some View {
        VStack(alignment:.leading,spacing:19) {
            title(page==4 ? t("Dublaj ayarları","Dubbing settings"):t("Hangi dilde dinlemek istersiniz?","Choose your listening language"),
                  t("İngilizce YouTube videoları seçtiğiniz dilde seslendirilir.","Hear English YouTube videos in the language you choose."))
            languageCard
            if !hasVoice || catalog.isEmpty {
                Text(t("Sistem Ayarları → Erişilebilirlik → Oku ve Seslendir bölümünden bir ses ekleyin.","Add a voice in System Settings → Accessibility → Read & Speak.")).foregroundStyle(.orange)
            } else if page==4 {
                HStack(spacing:7) {
                    Image(systemName:ready ? "checkmark.circle.fill":"arrow.down.circle")
                    Text(ready ? t("Chrome ayarlandı. Dublaj penceresini kapatabilirsiniz.","Chrome is set up. You can close this window.") : t("Bu dil için bir kez paket indirmeniz gerekiyor.","This language needs a one-time download."))
                }.font(.custom("AvenirNext-Medium",size:13)).foregroundStyle(ready ? mint:Color.orange)
            } else {
                Text(t("✓ işaretli diller hazır. Diğerlerini sonraki adımda indirebilirsiniz.","A check mark means the language is ready. You can download others in the next step."))
                    .foregroundStyle(muted).font(.custom("AvenirNext-Regular",size:13)).fixedSize(horizontal:false,vertical:true)
            }
        }
    }
    private var downloads:some View {
        VStack(alignment:.leading,spacing:18) {
            title(t("Mac’inizi hazırlayın","Prepare your Mac"),t("Apple’ın dil paketleri cihazınızda çalışır. Üyelik gerekmez.","Apple’s language packs run on your Mac. No account required."))
            VStack(spacing:13) {
                row("translate",t("İngilizce","English")+" → "+name(selected),ready ? t("Çeviri hazır","Translation ready") :
                        config != nil ? t("Apple indirmesi sürüyor…","Downloading from Apple…"):t("Bir kez indirmeniz gerekiyor.","One-time download required."),ready)
                Divider()
                row("waveform",t("İngilizce konuşma tanıma","English speech recognition"),speech ? t("Altyazısız videolar için hazır","Ready for videos without captions"):
                        fetching ? t("İndiriliyor…","Downloading…"):t("İsteğe bağlı. Altyazısız videolar için kullanılır.","Optional. Used for videos without captions."),speech)
                if !speech && !fetching {
                    Button(t("Konuşma tanımayı indir","Download speech recognition"),action:downloadSpeech).disabled(config != nil)
                }
            }.padding(20).background(panel,in:RoundedRectangle(cornerRadius:19))
            if busy {
                HStack {
                    ProgressView().controlSize(.small)
                    Text(t("İndirme birkaç dakika sürebilir.","Downloads can take several minutes."))
                        .font(.custom("AvenirNext-Regular",size:13)).foregroundStyle(muted)
                    if config != nil {
                        Button(t("Beklemeyi bırak","Stop waiting")) {config=nil;pendingDownload=nil}
                    }
                }
            }
            else if !ready {
                Text(t("İndirme penceresi açıldığında Apple’ın yönergelerini izleyin. Dil hazır olunca bu ekran güncellenir.","Follow Apple’s download prompt. This screen updates when the language is ready."))
                    .font(.custom("AvenirNext-Regular",size:13)).foregroundStyle(muted).fixedSize(horizontal:false,vertical:true)
            }
        }
    }
    private func instruction(_ number:String,_ label:String) -> some View {
        HStack(alignment:.top,spacing:11) {
            Text(number).font(.custom("Menlo-Bold",size:13)).foregroundStyle(mint).frame(width:18)
            Text(label).font(.custom("AvenirNext-Medium",size:14)).fixedSize(horizontal:false,vertical:true)
            Spacer(minLength:0)
        }
    }
    private var chromeScreen:some View {
        let old=connected || ["connected","connected-1.1.0","connected-1.1.1"].contains {FileManager.default.fileExists(atPath:Dubbing.root.appendingPathComponent($0).path)}
        return VStack(alignment:.leading,spacing:14) {
            title(t("Chrome’u bağlayın","Connect Chrome"),old ?
                t("Dublaj zaten yüklüyse uzantı kartındaki ↻ düğmesine basın.","Already installed? Click ↻ on the Dublaj extension card.") :
                t("Bu adımı yalnızca bir kez yapmanız gerekir.","You only need to do this once."))
            VStack(alignment:.leading,spacing:12) {
                instruction("1",t("Chrome’u açın. Sağ üstte Geliştirici modu’nu açın.","Open Chrome and turn on Developer mode at the top right."))
                instruction("2",t("Paketlenmemiş öğe yükle (Load unpacked) düğmesine basın.","Click Load unpacked at the top left."))
                instruction("3",t("Finder’da göster’e tıklayın. Seçili Chrome klasörünü seçim penceresine sürükleyip Seç’e basın.","Click Show in Finder. Drag the selected Chrome folder into the file picker, then click Select."))
                Divider()
                HStack {
                    Button(t("Finder’da göster","Show in Finder")){NSWorkspace.shared.activateFileViewerSelecting([Dubbing.chrome])}
                    Button(copied ? t("Yol kopyalandı","Path copied"):t("Klasör yolunu kopyala","Copy folder path"),action:copyFolder)
                }.controlSize(.large)
            }.padding(17).background(panel,in:RoundedRectangle(cornerRadius:19))
            Text(t("Bağlantı otomatik kontrol edilir. Gerekirse Chrome’da Dublaj simgesine tıklayın.","We check the connection automatically. If needed, click the Dublaj icon in Chrome."))
                .font(.custom("AvenirNext-Regular",size:13)).foregroundStyle(muted).fixedSize(horizontal:false,vertical:true)
        }
    }
    private var complete:some View {
        VStack(spacing:15) {
            Image(systemName:"checkmark.circle.fill").font(.system(size:48)).foregroundStyle(mint)
            Text(t("Dublaj hazır","Ready to listen")).font(.custom("Georgia-Bold",size:28))
            Text(t("İngilizce","English")+" → "+name(selected)+"   ·   "+(usesAI ? LocalVoice.name : selected.voice(preferred)?.name.components(separatedBy:" (").first ?? ""))
                .font(.custom("AvenirNext-DemiBold",size:15)).foregroundStyle(mint)
            Text(t("Açık YouTube sekmelerini yenileyin. Videodaki dil düğmesiyle orijinal sese dönebilirsiniz. Uygulamayı açık tutmanız gerekmez.",
                   "Reload any open YouTube tabs. Use the language button on the video to restore the original audio. You can close the Mac app."))
                .multilineTextAlignment(.center).font(.custom("AvenirNext-Medium",size:14)).foregroundStyle(muted)
                .fixedSize(horizontal:false,vertical:true).frame(maxWidth:400)
        }.frame(maxWidth:.infinity).padding(.top,16)
    }
    @ViewBuilder private var footer:some View {
        HStack {
            if page>0 && page<3 {
                Button(t("Geri","Back")) {page-=1;error=""}.controlSize(.large).disabled(busy)
            } else if page==3 {
                Button(t("Ayarlar","Settings"),action:finish).controlSize(.large)
            } else if page==4 && dirty {
                Button(t("Vazgeç","Cancel")) {select(Dubbing.current,edited:false)}.controlSize(.large)
            } else {
                Label(t("Bu Mac’te","On this Mac"),systemImage:"lock.fill").foregroundStyle(muted).font(.custom("AvenirNext-Medium",size:12))
            }
            Spacer()
            switch page {
            case 0: action(t("Devam","Continue"),"arrow.right",enabled:choice != nil && hasVoice) {stopPreview();page=1}
            case 1:
                if ready {action(t("Devam","Continue"),"arrow.right",enabled:!busy,run:save)}
                else {action(t("Dil paketini indir","Download language"),"arrow.down.circle",enabled:!busy && choice != nil,run:downloadTranslation)}
            case 2:
                if connected && installed {
                    Button(t("Devam","Continue")){page=3}.controlSize(.large)
                }
                if !installed {action(t("Yeniden dene","Try again"),"arrow.clockwise",run:register)}
                else {action(isChromeInstalled ? t("Chrome’u aç","Open Chrome") : t("Chrome’u indir","Get Chrome"),"arrow.up.right"){openChrome(true)}}
            case 3: action(t("YouTube’u aç","Open YouTube"),"arrow.up.right"){finish();openChrome(false)}
            default:
                if dirty || !ready {
                    action(ready ? t("Kaydet","Save"):t("Dili hazırla","Set up language"),"arrow.right",enabled:choice != nil,run:save)
                } else {action(t("YouTube’u aç","Open YouTube"),"arrow.up.right"){openChrome(false)}}
            }
        }
    }
    var body:some View {
        VStack(alignment:.leading,spacing:17) {
            header
            if initialized {
                if page<4 {progress.padding(.bottom,4)}
                switch page {
                case 1: downloads
                case 2: chromeScreen
                case 3: complete
                default: languageScreen
                }
                if !error.isEmpty {Text(error).font(.callout).foregroundStyle(.orange).fixedSize(horizontal:false,vertical:true)}
                Spacer(minLength:0)
                Divider()
                footer
            } else {
                Spacer()
                ProgressView(t("Dil seçenekleri kontrol ediliyor…","Checking available languages…")).frame(maxWidth:.infinity)
                Spacer()
            }
        }
        .padding(.horizontal,30).padding(.top,24).padding(.bottom,23).frame(width:566).frame(minHeight:540)
        .foregroundStyle(Color.white).background(ink.ignoresSafeArea()).preferredColorScheme(.dark)
        .translationTask(config) { session in
            guard let target=pendingDownload else {return}
            do {try await session.prepareTranslation();error=""}
            catch {
                if pendingDownload==target {
                    self.error=t("İndirme sürüyorsa bekleyin. Başlamadıysa yeniden deneyin.","If the download is running, wait for it to finish. Otherwise try again.")
                }
            }
            guard pendingDownload==target else {return}
            config=nil
            await update()
            if selected.id==target.id && ready {pendingDownload=nil;error=""}
        }
        .task {
            register()
            await update()
            var ticks=0
            while !Task.isCancelled {
                ticks+=1
                speaking=synth.isSpeaking || previewTask != nil || localPlayer?.isPlaying==true
                let verified=FileManager.default.fileExists(atPath:Dubbing.pulse.path)
                if verified && !connected && page==2 && installed {page=3}
                connected=verified
                if initialized {receiveRequest()}
                if ticks%7==0 && page==1 && !ready && !refreshing {
                    let target=selected
                    let result=await Dubbing.option(target)
                    if target==selected && page==1 {choice=result}
                    if ready {pendingDownload=nil;config=nil;error="";await update()}
                }
                try? await Task.sleep(for:.milliseconds(400))
            }
        }
        .onReceive(NotificationCenter.default.publisher(for:NSApplication.didBecomeActiveNotification)) { _ in
            if initialized && !busy {Task {await update()}}
        }
        .onChange(of:page) { _,_ in stopPreview() }
        .onDisappear {stopPreview()}
    }
}
private final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

@main struct DublajApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    var body: some Scene {
        Window("Dublaj",id:"main") { MainView() }
            .windowResizability(.contentSize).windowStyle(.hiddenTitleBar)
    }
}
