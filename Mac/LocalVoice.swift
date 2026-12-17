import Foundation
import CryptoKit
import JavaScriptCore

extension Data {
    mutating func put<T: FixedWidthInteger>(_ value: T) {
        var n = value.littleEndian
        Swift.withUnsafeBytes(of:&n) { append(contentsOf:$0) }
    }
    static func monoWAV(_ samples: ArraySlice<Int16>, rate: Int) -> Data {
        let size = UInt32(samples.count * 2)
        var wav = Data("RIFF".utf8)
        wav.put(UInt32(36) + size)
        wav.append(contentsOf:"WAVEfmt ".utf8)
        wav.put(UInt32(16)); wav.put(UInt16(1)); wav.put(UInt16(1))
        wav.put(UInt32(rate)); wav.put(UInt32(rate * 2))
        wav.put(UInt16(2)); wav.put(UInt16(16))
        wav.append(contentsOf:"data".utf8); wav.put(size)
        samples.withUnsafeBytes { wav.append(contentsOf:$0) }
        return wav
    }
}

private enum VoiceError: Error { case files, engine, text, audio }

struct VoiceAssets {
    static let library = "libonnxruntime.1.dylib"
    static let installed = Dubbing.root.appendingPathComponent("EMA")
    let directory: URL
    let runtime: URL

    init(contents: URL) {
        directory = contents.appendingPathComponent("Resources/EMA")
        runtime = contents.appendingPathComponent("Frameworks/"+Self.library)
    }
    init(installedAt url: URL) {
        directory = url
        runtime = url.appendingPathComponent(Self.library)
    }
    static var current: VoiceAssets {
        let parent = URL(fileURLWithPath:CommandLine.arguments[0]).deletingLastPathComponent().standardizedFileURL
        if parent.path == Dubbing.root.path { return VoiceAssets(installedAt:installed) }
        return VoiceAssets(contents:parent.deletingLastPathComponent())
    }
    // Neither a caption nor a native message can supply the executable or model path.
    func check() throws {
        for (name, expected) in VoiceFiles.sha256 {
            let file = name == Self.library ? runtime : directory.appendingPathComponent(name)
            let bytes = try Data(contentsOf:file,options:.mappedIfSafe)
            let hash = SHA256.hash(data:bytes).map {String(format:"%02x",$0)}.joined()
            guard hash == expected else { throw VoiceError.files }
        }
    }
    func install() throws {
        let fm = FileManager.default
        let target = Self.installed
        if (try? VoiceAssets(installedAt:target).check()) != nil,
           fm.fileExists(atPath:target.appendingPathComponent("Licenses/NOTICE").path) { return }
        // Chrome launches a standalone copy of the host even after the Mac app quits.
        let staging = Dubbing.root.appendingPathComponent(UUID().uuidString)
        defer { try? fm.removeItem(at:staging) }
        try fm.copyItem(at:directory,to:staging)
        try fm.copyItem(at:runtime,to:staging.appendingPathComponent(Self.library))
        try VoiceAssets(installedAt:staging).check()
        if fm.fileExists(atPath:target.path) {
            guard renamex_np(staging.path,target.path,UInt32(RENAME_SWAP)) == 0 else { throw VoiceError.files }
        } else {
            try fm.moveItem(at:staging,to:target)
        }
    }
}

// Run the pinned normalizer-tr module in an isolated JavaScriptCore context
// with no imports, network, DOM, file system, or native callbacks.
private final class TurkishText {
    private let expand: JSValue
    private let alphabet: [Character:Int64]
    init(_ directory: URL) throws {
        let bytes = try Data(contentsOf:directory.appendingPathComponent("normalizer.wasm"))
        let metadata = try Data(contentsOf:directory.appendingPathComponent("meta.json"))
        struct Info: Decodable {let vocab:[String]}
        let vocab = try JSONDecoder().decode(Info.self,from:metadata).vocab
        alphabet = Dictionary(uniqueKeysWithValues:vocab.enumerated().compactMap { i,s in
            s.count == 1 ? (Character(s),Int64(i)) : nil
        })
        guard alphabet[" "] == 2, let context=JSContext(),
              let load=context.evaluateScript("""
                (encoded => {
                  const module = new WebAssembly.Module(Uint8Array.fromBase64(encoded));
                  const api = new WebAssembly.Instance(module, {}).exports;
                  return value => {
                    const input = Uint8Array.fromBase64(value);
                    const p = api.alloc(input.length);
                    try {
                      new Uint8Array(api.memory.buffer, p, input.length).set(input);
                      api.normalize(p, input.length);
                      return new Uint8Array(api.memory.buffer, api.result_ptr(), api.result_len()).toBase64();
                    } finally { api.dealloc(p, input.length); }
                  };
                })
                """), let fn=load.call(withArguments:[bytes.base64EncodedString()]),
              fn.isObject, context.exception == nil else {throw VoiceError.engine}
        expand = fn
    }

    func normalize(_ raw:String) throws -> String {
        guard !raw.isEmpty, raw.utf8.count <= 8192,
              let encoded=expand.call(withArguments:[Data(raw.utf8).base64EncodedString()])?.toString(),
              let utf8=Data(base64Encoded:encoded), let text=String(data:utf8,encoding:.utf8),
              !text.isEmpty, text.count <= 5000 else {throw VoiceError.text}
        let tr = Locale(identifier:"tr_TR")
        let symbols:[Character:String] = ["’":"'","‘":"'","“":"\"","”":"\"","—":"-","–":"-","…":"..."]
        var clean = ""
        for c in text.lowercased(with:tr).precomposedStringWithCanonicalMapping {
            if alphabet[c] != nil {clean.append(c)}
            else if let sub=symbols[c] {clean += sub}
            else if c.isWhitespace {clean.append(" ")}
            else {
                let plain=String(c).folding(options:.diacriticInsensitive,locale:tr)
                if plain.allSatisfy({alphabet[$0] != nil}) {clean += plain}
                else if c.isLetter || c.isNumber {throw VoiceError.text}
                else {clean.append(" ")}
            }
        }
        return clean.split(separator:" ").joined(separator:" ")
    }

    func chunks(_ raw: String) throws -> [[Int64]] {
        var tail = try normalize(raw)[...]
        var result = [[Int64]]()
        while !tail.isEmpty {
            let part = tail.prefix(160)
            var end = part.endIndex
            if end < tail.endIndex {
                let split = part.lastIndex(where:{".!?".contains($0)})
                    ?? part.lastIndex(where:{",;:".contains($0)})
                    ?? part.lastIndex(of:" ")
                if let split {end = part.index(after:split)}
            }
            var phrase = String(tail[..<end]).trimmingCharacters(in:.whitespaces)
            tail = tail[end...]
            guard phrase.contains(where:\.isLetter) else {continue}
            if let ending=phrase.last, ",;:".contains(ending) {
                phrase.removeLast()
                phrase += tail.isEmpty ? "." : ","
            } else if let ending=phrase.last, !".!?".contains(ending) {phrase += "."}
            result.append(phrase.compactMap{alphabet[$0]})
        }
        guard !result.isEmpty, result.count<=32 else {throw VoiceError.text}
        return result
    }
}

private final class EMAModel {
    let frontend: TurkishText
    let handle: UnsafeMutableRawPointer
    init() throws {
        let assets=VoiceAssets.current
        try assets.check()
        frontend=try TurkishText(assets.directory)
        guard let ptr=DublajEMACreate(assets.runtime.path,assets.directory.path) else {throw VoiceError.engine}
        handle=ptr
    }
    deinit {DublajEMAFree(handle)}

    func speak(_ text:String, seconds:Double) throws -> Data {
        let rate=48_000
        let chunks=try frontend.chunks(text)
        let gap=rate/8
        let available=max(0,seconds-Double(chunks.count-1)*Double(gap)/Double(rate))
        let total=chunks.reduce(0) { $0+$1.count }
        var pcm=[Int16]()
        var buffer=[Float](repeating:0,count:rate*20)
        for ids in chunks {
            let capacity=buffer.count
            let budget=available*Double(ids.count)/Double(total)
            let count=DublajEMASpeak(handle,ids,ids.count,budget,&buffer,capacity)
            guard count>0, count<=capacity, pcm.count+count<=rate*150 else {throw VoiceError.audio}
            let samples=buffer.prefix(count)
            var power:Double=0, peak:Float=0
            for value in samples {
                guard value.isFinite else {throw VoiceError.audio}
                power += Double(value*value)
                peak=max(peak,abs(value))
            }
            let rms=sqrt(power/Double(count))
            guard rms>0.001 && peak>0.01 else {throw VoiceError.audio}
            // Preserve the dynamics within each phrase and leave headroom.
            let gain=min(2.5,0.90/peak,Float(0.097/rms))
            if !pcm.isEmpty {pcm.append(contentsOf:repeatElement(0,count:gap))}
            for (i,value) in samples.enumerated() {
                let fade=min(1,Float(min(i,count-1-i))/144)
                pcm.append(Int16((value*gain*fade*32767).rounded()))
            }
        }
        return .monoWAV(pcm[...],rate:rate)
    }
}

// A single reusable graph set per process. The actor serializes the native
// sessions and keeps both cold starts and synthesis off the UI thread.
actor LocalVoice {
    static let shared=LocalVoice()
    static let id="local.ema-lightning.tr"
    static let name="EMA Lightning"
    private var model: EMAModel?
    private var unavailable=false

    static func selected(_ target:OutputLanguage, _ voice:String) -> Bool {
        target == .turkish && voice == id
    }
    func prepare() -> Bool {
        if model != nil {return true}
        guard !unavailable else {return false}
        do {model=try EMAModel();return true}
        catch {unavailable=true;return false}
    }
    func speak(_ text:String, seconds:Double=0) throws -> Data {
        guard prepare(), let model else {throw VoiceError.engine}
        return try model.speak(text,seconds:seconds)
    }
}
