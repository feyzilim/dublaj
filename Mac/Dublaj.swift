import AppKit
import SwiftUI
import AVFoundation
import Translation
import Speech

enum Setup {
    static let chromeHosts = Dubbing.base.appendingPathComponent("Google/Chrome/NativeMessagingHosts")
    static let pulse = Dubbing.root.appendingPathComponent("connected")
    static func install() throws {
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
        let registration:[String:Any] = ["name":Dubbing.host,"description":"Dublaj · Mac ses motoru",
                                         "type":"stdio","path":dest.path,"allowed_origins":[Dubbing.origin]]
        let json=try JSONSerialization.data(withJSONObject:registration,options:[.prettyPrinted,.sortedKeys,.withoutEscapingSlashes])
        try fm.createDirectory(at:chromeHosts,withIntermediateDirectories:true)
        let file=chromeHosts.appendingPathComponent(Dubbing.host+".json")
        if (try? Data(contentsOf:file)) != json {try json.write(to:file,options:.atomic)}
    }
}
private let ink=Color(red:0.066,green:0.109,blue:0.112)
private let mint=Color(red:0.54,green:0.95,blue:0.76)
private let muted=Color(red:0.71,green:0.77,blue:0.75)

struct MainView: View {
    @State private var voices=[AVSpeechSynthesisVoice]()
    @State private var selected=""
    @State private var translator=false
    @State private var speech=false
    @State private var checking=true
    @State private var fetching=false
    @State private var installed=false
    @State private var connected=false
    @State private var speaking=false
    @State private var error=""
    @State private var config: TranslationSession.Configuration?
    @State private var synth=AVSpeechSynthesizer()
    @State private var copied=false
    @State private var details=false
    private let sample="Merhaba. Bu videoyu artık Türkçe dinleyebilirsiniz. Videoyu durdurduğunuzda ben de duracağım."
    private func update() async {
        voices=Dubbing.voices
        selected=(try? String(contentsOf:Dubbing.prefs,encoding:.utf8)) ?? ""
        if !voices.contains(where:{$0.identifier==selected}) {selected=""}
        translator=await Dubbing.strategy() != nil
        speech=await Dubbing.hasSpeech()
        checking=false
    }
    private func register() {
        do {try Setup.install();installed=true;error=""}
        catch { installed=false; self.error="Chrome bağlantısı kurulamadı. "+error.localizedDescription }
    }
    private func preview() {
        if synth.isSpeaking { synth.stopSpeaking(at:.immediate);speaking=false;return }
        guard let v=Dubbing.voice(selected) else {error="Sistem Ayarları’ndan bir Türkçe ses indirin.";return}
        synth.speak(Dubbing.utterance(sample,voice:v))
        speaking=true
    }
    private func download() {
        fetching=true;error=""
        Task {
            do {try await Dubbing.prepareSpeech()}
            catch {self.error="Konuşma tanıma indirilemedi. "+error.localizedDescription}
            await update();fetching=false
        }
    }
    private func row(_ symbol:String,_ title:String,_ detail:String,_ ok:Bool) -> some View {
        HStack(spacing:12) {
            Image(systemName:symbol).font(.system(size:16,weight:.medium)).frame(width:24).foregroundStyle(mint)
            Text(title).font(.custom("AvenirNext-Medium",size:14))
            Spacer()
            Text(detail).font(.custom("AvenirNext-Medium",size:12)).foregroundStyle(ok ? mint:Color.orange)
        }.frame(height:25)
    }
    private func openChrome() {
        if let chrome=NSWorkspace.shared.urlForApplication(withBundleIdentifier:"com.google.Chrome") {
            NSWorkspace.shared.open([URL(string:"chrome://extensions/")!],withApplicationAt:chrome,configuration:NSWorkspace.OpenConfiguration())
        } else {error="Google Chrome bulunamadı."}
    }
    private var voiceCard: some View {
        VStack(alignment:.leading,spacing:14) {
            HStack {
                Text("TÜRKÇE SES").font(.custom("Menlo-Bold",size:11)).kerning(1.2).foregroundStyle(mint)
                Spacer()
                Text("macOS").font(.custom("Menlo",size:11)).foregroundStyle(muted)
            }
            HStack(spacing:12) {
                Picker("Ses",selection:$selected) {
                    Text("Otomatik · "+(Dubbing.voice("")?.name.components(separatedBy:" (").first ?? "Türkçe")).tag("")
                    ForEach(voices,id:\.identifier) { v in Text(Dubbing.label(v)).tag(v.identifier) }
                }.labelsHidden().controlSize(.large).frame(maxWidth:.infinity)
                Button(action:preview) {
                    Label(speaking ? "Durdur" : "Dinle",systemImage:speaking ? "stop.fill":"play.fill")
                        .font(.custom("AvenirNext-DemiBold",size:13)).foregroundStyle(ink)
                        .frame(width:94,height:31).background(mint,in:Capsule())
                }.buttonStyle(.plain).disabled(voices.isEmpty)
            }
            Text(sample).font(.custom("AvenirNext-Regular",size:13)).lineSpacing(2).foregroundStyle(muted).fixedSize(horizontal:false,vertical:true)
        }.padding(19).background(Color(red:0.126,green:0.198,blue:0.198),in:RoundedRectangle(cornerRadius:18))
    }
    @ViewBuilder private var footer: some View {
        if !connected || details {
            Text("Chrome’da Geliştirici modu’nu açın. “Paketlenmemiş öğe yükle” ile aşağıdaki klasörü seçin. Açık YouTube sekmelerini yenileyin.")
                .font(.custom("AvenirNext-Regular",size:13)).foregroundStyle(muted).lineSpacing(2).fixedSize(horizontal:false,vertical:true).padding(.vertical,13)
            HStack {
                Button("Chrome’u aç",action:openChrome)
                Button(copied ? "Yol kopyalandı" : "Klasör yolunu kopyala") {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(Dubbing.chrome.path,forType:.string)
                    copied=true
                    DispatchQueue.main.asyncAfter(deadline:.now()+2) {copied=false}
                }
                Button("Finder") { NSWorkspace.shared.activateFileViewerSelecting([Dubbing.chrome]) }
                if connected {Button("Bitti"){details=false}}
            }.controlSize(.regular)
        } else {
            HStack {
                Text("YouTube’da TR düğmesiyle orijinal sese dönebilirsiniz. Uygulama kapalıyken de çalışır.")
                    .font(.custom("AvenirNext-Regular",size:13)).foregroundStyle(muted).fixedSize(horizontal:false,vertical:true)
                Spacer()
                Button("Kurulum") {details=true}
            }.padding(.top,16)
        }
    }
    var body: some View {
        VStack(alignment:.leading,spacing:0) {
            HStack(spacing:12) {
                Image(nsImage:NSApp.applicationIconImage).resizable().frame(width:53,height:53)
                Text("Dublaj").font(.custom("Georgia-Bold",size:32)).kerning(-1.3).foregroundStyle(Color(red:1,green:0.98,blue:0.9))
                Spacer()
                Text("EN  →  TR").font(.custom("Menlo-Bold",size:12)).foregroundStyle(mint)
            }.padding(.bottom,19)
            voiceCard
            VStack(spacing:9) {
                row("translate","İngilizce → Türkçe",checking ? "Kontrol ediliyor" : translator ? "Cihazda hazır" : "İndirme gerekli",translator)
                row("waveform","Konuşma tanıma",fetching ? "İndiriliyor" : checking ? "Kontrol ediliyor" : speech ? "Cihazda hazır":"İndirme gerekli",speech)
                row("puzzlepiece.extension","Chrome uzantısı",connected && installed ? "Bağlantı doğrulandı" : installed ? "Bağlantı bekleniyor":"Kurulum gerekli",connected && installed)
            }.padding(.horizontal,4).padding(.vertical,18)
            if !checking && (!translator || !speech || !installed) {
                HStack {
                    if !translator {
                        Button("Dilleri indir") { config = .init(source:Dubbing.source,target:Dubbing.target,preferredStrategy:.lowLatency) }
                    }
                    if !speech { Button("Konuşmayı indir",action:download).disabled(fetching) }
                    if !installed {Button("Bağlantıyı kur",action:register)}
                }.padding(.bottom,12)
            }
            Divider()
            if !error.isEmpty {Text(error).font(.callout).foregroundStyle(.orange).fixedSize(horizontal:false,vertical:true).padding(.top,10)}
            footer
        }
        .padding(.horizontal,26).padding(.vertical,24).frame(width:476)
        .foregroundStyle(Color.white).background(ink.ignoresSafeArea()).preferredColorScheme(.dark)
        .onChange(of:selected) { _,value in
            if synth.isSpeaking {synth.stopSpeaking(at:.immediate)}
            do { try value.write(to:Dubbing.prefs,atomically:true,encoding:.utf8) }
            catch {self.error="Ses seçimi kaydedilemedi."}
        }
        .translationTask(config) { session in
            do {try await session.prepareTranslation();error=""}
            catch {self.error="Dil paketlerini kontrol edin."}
            await update();config=nil
        }
        .task {
            register();await update()
            while !Task.isCancelled {
                connected=FileManager.default.fileExists(atPath:Setup.pulse.path)
                speaking=synth.isSpeaking
                try? await Task.sleep(for:.milliseconds(460))
            }
        }
        .onReceive(NotificationCenter.default.publisher(for:NSApplication.didBecomeActiveNotification)) { _ in Task { await update() } }
        .onDisappear {synth.stopSpeaking(at:.immediate)}
    }
}
@main struct DublajApp: App {
    var body: some Scene {
        Window("Dublaj",id:"main") { MainView() }
            .windowResizability(.contentSize).windowStyle(.hiddenTitleBar)
    }
}
