import AppKit
import Foundation

@main struct DrawIcon {
    static func main() throws {
        let set = URL(fileURLWithPath:CommandLine.arguments[1])
        let ext = URL(fileURLWithPath:CommandLine.arguments[2])
        try FileManager.default.createDirectory(at:set,withIntermediateDirectories:true)
        for n in [16,32,48,64,128,256,512,1024] {
            let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
            let gc = NSGraphicsContext(bitmapImageRep:rep)!
            NSGraphicsContext.saveGraphicsState()
            NSGraphicsContext.current=gc
            let ctx=gc.cgContext
            ctx.scaleBy(x:Double(n)/1024,y:Double(n)/1024)
            let inset:CGFloat = n<128 ? 12 : 70
            let shape=NSBezierPath(roundedRect:NSRect(x:inset,y:inset,width:1024-inset*2,height:1024-inset*2),xRadius:215,yRadius:215)
            NSGradient(starting:NSColor(srgbRed:0.07,green:0.135,blue:0.137,alpha:1), ending:NSColor(srgbRed:0.135,green:0.275,blue:0.266,alpha:1))!.draw(in:shape,angle:70)
            NSColor(white:1,alpha:0.16).setStroke()
            shape.lineWidth=7;shape.stroke()
            for (i,h) in [146,296,514,356,206,96].enumerated() {
                let x = CGFloat(204+i*110), height=CGFloat(h)
                (i<3 ? NSColor(srgbRed:0.55,green:0.97,blue:0.78,alpha:1) : NSColor(srgbRed:0.98,green:0.95,blue:0.84,alpha:1)).setFill()
                NSBezierPath(roundedRect:NSRect(x:x,y:512-height/2,width:78,height:height),xRadius:39,yRadius:39).fill()
            }
            NSGraphicsContext.restoreGraphicsState()
            let data=rep.representation(using:.png,properties:[:])!
            if [16,32,48,128].contains(n) { try data.write(to:ext.appendingPathComponent("icon\(n).png")) }
            for base in [16,32,128,256,512] where n==base || n==base*2 {
                let path="icon_\(base)x\(base)"+(n==base ? "" : "@2x")+".png"
                try data.write(to:set.appendingPathComponent(path))
            }
        }
    }
}
