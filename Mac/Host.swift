import Foundation
import AVFoundation
import Translation
import Speech
import Darwin
import NaturalLanguage

private struct Failure: Error {
    let message: String
    init(_ message:String) { self.message = message }
}

private extension Data {
    mutating func put<T: FixedWidthInteger>(_ value: T) {
        var n = value.littleEndian
        Swift.withUnsafeBytes(of:&n) { append(contentsOf:$0) }
    }
}

// Each utterance has its own capture object. The synthesizer can deliver a final
// zero-frame buffer on a different queue, including after a cancellation.
private final class Recording: @unchecked Sendable {
    private let lock = NSLock()
    private var completion: CheckedContinuation<Data, Error>?
    private var pcm = [Int16]()
    private var sampleRate = 0
    init(_ completion: CheckedContinuation<Data, Error>) { self.completion = completion }
    func receive(_ raw: AVAudioBuffer?) {
        lock.lock()
        defer { lock.unlock() }
        guard let done = completion else { return }
        guard let buffer = raw as? AVAudioPCMBuffer else {
            completion = nil
            done.resume(throwing: Failure("Ses üretimi zaman aşımına uğradı."))
            return
        }
        let n = Int(buffer.frameLength)
        if n == 0 {
            completion = nil
            guard sampleRate > 0, let first = pcm.firstIndex(where:{ abs(Int($0)) > 48 }),
                  let last = pcm.lastIndex(where:{ abs(Int($0)) > 48 }) else {
                done.resume(throwing:Failure("Mac boş bir ses döndürdü."))
                return
            }
            let samples = pcm[max(0, first - sampleRate/50)..<min(pcm.count,last + sampleRate/14)]
            let size = UInt32(samples.count * 2)
            var wav = Data("RIFF".utf8)
            wav.put(UInt32(36) + size)
            wav.append(contentsOf:"WAVEfmt ".utf8)
            wav.put(UInt32(16)); wav.put(UInt16(1)); wav.put(UInt16(1))
            wav.put(UInt32(sampleRate)); wav.put(UInt32(sampleRate * 2))
            wav.put(UInt16(2)); wav.put(UInt16(16))
            wav.append(contentsOf:"data".utf8); wav.put(size)
            samples.withUnsafeBytes { wav.append(contentsOf:$0) }
            done.resume(returning:wav)
            return
        }
        guard pcm.count + n <= 4_800_000 else {
            completion = nil
            done.resume(throwing:Failure("Ses parçası çok uzun."))
            return
        }
        sampleRate = Int(buffer.format.sampleRate)
        let step = buffer.stride
        if let floats = buffer.floatChannelData?[0] {
            for i in 0..<n { pcm.append(Int16(max(-1,min(1,floats[i*step])) * 32767)) }
        } else if let shorts = buffer.int16ChannelData?[0] {
            for i in 0..<n { pcm.append(shorts[i*step]) }
        } else {
            completion = nil
            done.resume(throwing:Failure("Desteklenmeyen ses biçimi."))
        }
    }
}

@MainActor private final class Engine {
    private var synth = AVSpeechSynthesizer()
    private var translator: TranslationSession?
    func translate(_ input:String) async throws -> String {
        if translator == nil, let strategy = await Dubbing.strategy() {
            translator = TranslationSession(installedSource:Dubbing.source, target:Dubbing.target, preferredStrategy:strategy)
        }
        guard let translator else { throw Failure("Dublaj uygulamasından İngilizce ve Türkçeyi indirin.") }
        let result = try await translator.translate(input)
        let tr = result.targetText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !tr.isEmpty else { throw Failure("Çeviri alınamadı.") }
        return tr
    }
    func speak(_ text:String, voice:AVSpeechSynthesisVoice) async throws -> Data {
        // Some system voices end long writes after a few sentences. Split at
        // natural boundaries and join PCM, never concatenating RIFF headers.
        var remaining = text[...]
        var joined = Data()
        while !remaining.isEmpty {
            var end = remaining.endIndex
            if remaining.count > 155 {
                let region = remaining.prefix(155)
                let cut = region.lastIndex(where:{ ".!?…".contains($0) })
                    ?? region.lastIndex(where:{ ", ".contains($0) })
                end = cut.map { region.index(after:$0) } ?? region.endIndex
            }
            let part = String(remaining[..<end]).trimmingCharacters(in:.whitespacesAndNewlines)
            remaining = remaining[end...]
            if part.isEmpty { continue }
            let audio = try await single(part,voice:voice)
            if joined.isEmpty { joined = audio }
            else {
                guard joined[24..<28] == audio[24..<28] else { throw Failure("Ses hızı değişti.") }
                let rate = audio.withUnsafeBytes { $0.loadUnaligned(fromByteOffset:24,as:UInt32.self) }
                joined.append(Data(count:2 * Int(rate/12)))
                joined.append(audio.dropFirst(44))
            }
        }
        guard joined.count > 44 else { throw Failure("Ses üretilemedi.") }
        for (i, size) in [(4, joined.count-8),(40, joined.count-44)] {
            var bytes = Data()
            bytes.put(UInt32(size))
            joined.replaceSubrange(i..<(i+4),with:bytes)
        }
        return joined
    }
    private func single(_ text:String, voice:AVSpeechSynthesisVoice) async throws -> Data {
        let sentence = Dubbing.utterance(text,voice:voice)
        do {
            return try await withCheckedThrowingContinuation { cont in
                let sink = Recording(cont)
                synth.write(sentence) { buffer in sink.receive(buffer) }
                DispatchQueue.global().asyncAfter(deadline: .now()+12) { [weak sink] in sink?.receive(nil) }
            }
        } catch {
            synth.stopSpeaking(at:.immediate)
            synth = AVSpeechSynthesizer()
            throw error
        }
    }
}

private func recognize(_ bytes:Data) async throws -> String {
    guard bytes.count >= 4_000, bytes.count <= 480_000, bytes.count % 2 == 0,
          let fmt = AVAudioFormat(commonFormat:.pcmFormatInt16,sampleRate:16_000,channels:1,interleaved:false),
          let audio = AVAudioPCMBuffer(pcmFormat:fmt,frameCapacity:AVAudioFrameCount(bytes.count/2)),
          let dst = audio.int16ChannelData?[0] else { throw Failure("Geçersiz ses örneği.") }
    audio.frameLength = audio.frameCapacity
    _ = bytes.copyBytes(to:UnsafeMutableBufferPointer(start:dst,count:bytes.count/2))
    let module = Dubbing.speechModule()
    guard await Dubbing.hasSpeech() else { throw Failure("Dublaj uygulamasından konuşma tanımayı yükleyin.") }
    let analyzer = SpeechAnalyzer(modules:[module],options:.init(priority:.userInitiated,modelRetention:.whileInUse))
    let output = Task<String, Error> {
        var lines = [String]()
        for try await result in module.results where result.isFinal {
            lines.append(String(result.text.characters))
        }
        return lines.joined(separator:" ").trimmingCharacters(in:.whitespacesAndNewlines)
    }
    let stream = AsyncStream<AnalyzerInput> { sink in
        sink.yield(AnalyzerInput(buffer:audio))
        sink.finish()
    }
    do {
        _ = try await analyzer.analyzeSequence(stream)
        try await analyzer.finalizeAndFinishThroughEndOfInput()
        return try await output.value
    } catch {
        output.cancel()
        await analyzer.cancelAndFinishNow()
        throw error
    }
}

private struct Request: Decodable {
    let id: Int
    let op: String
    let text: String?
    let pcm: String?
    let lang: String?
    let voice: String?
}

@main struct Host {
    static func read(_ count:Int) -> Data? {
        var data = Data()
        while data.count < count {
            let part = FileHandle.standardInput.readData(ofLength:count-data.count)
            guard !part.isEmpty else { return nil }
            data.append(part)
        }
        return data
    }
    private static func next() -> Request? {
        guard let header = read(4) else { return nil }
        let n = Int(header.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) })
        guard n > 0 && n <= 780_000, let body = read(n) else { return nil }
        return try? JSONDecoder().decode(Request.self,from:body)
    }
    static func send(_ packet:[String:Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject:packet), data.count < 1_048_576 else { exit(2) }
        var frame = Data()
        frame.put(UInt32(data.count)); frame.append(data)
        do { try FileHandle.standardOutput.write(contentsOf:frame) } catch { exit(0) }
    }
    @MainActor static func main() async {
        guard CommandLine.arguments.count > 1, CommandLine.arguments[1] == Dubbing.origin else { exit(1) }
        signal(SIGPIPE, SIG_IGN)
        if URL(fileURLWithPath:CommandLine.arguments[0]).deletingLastPathComponent().standardizedFileURL.path == Dubbing.root.path {
            // No browsing information is kept. Only mark that Chrome reached the host.
            let pulse = Dubbing.root.appendingPathComponent("connected")
            if !FileManager.default.fileExists(atPath:pulse.path) { try? Data().write(to:pulse,options:.atomic) }
        }
        let engine = Engine()
        while let q = await Task.detached(operation:{next()}).value {
            do {
                let voice = Dubbing.voice(q.voice)
                if q.op == "language", let text = q.text, text.count <= 180 {
                    let detector = NLLanguageRecognizer()
                    detector.processString(text)
                    let score = detector.languageHypotheses(withMaximum:3)[.english] ?? 0
                    send(["id":q.id,"ok":true,"english":score >= 0.80])
                    continue
                }
                if q.op == "status" {
                    let strategy = await Dubbing.strategy()
                    let asr = await Dubbing.hasSpeech()
                    send(["id":q.id,"ok":true,"voice":voice.map(Dubbing.label) ?? "",
                          "translate":strategy != nil,"asr":asr,"version":"1.0.0"])
                    continue
                }
                guard let voice else { throw Failure("Türkçe bir macOS sesi yükleyin.") }
                var source = ""
                if q.op == "listen", let raw = q.pcm, let data = Data(base64Encoded:raw) {
                    source = try await recognize(data)
                    if source.isEmpty { send(["id":q.id,"ok":true,"silent":true]); continue }
                } else if q.op == "render", let input = q.text, q.lang == "tr" || q.lang == "en" {
                    source = input.trimmingCharacters(in:.whitespacesAndNewlines)
                } else { throw Failure("Geçersiz istek.") }
                guard !source.isEmpty, source.utf8.count <= 1600 else { throw Failure("Geçersiz cümle uzunluğu.") }
                let text = q.lang == "tr" && q.op == "render" ? source : try await engine.translate(source)
                let audio = try await engine.speak(text,voice:voice)
                // Chrome accepts at most one MiB per native frame.
                for start in stride(from:0,to:audio.count,by:510_000) {
                    let end = min(audio.count,start+510_000)
                    send(["id":q.id,"ok":true,"text":text,"source":source,
                          "voice":Dubbing.label(voice),"part":audio.subdata(in:start..<end).base64EncodedString(),
                          "more":end<audio.count])
                }
            } catch {
                send(["id":q.id,"ok":false,"error":(error as? Failure)?.message ?? "macOS işlemi tamamlayamadı. Dublaj uygulamasını kontrol edin."])
            }
        }
    }
}
