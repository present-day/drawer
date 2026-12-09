// Writes every frame of a screen recording as a PNG scaled to a given width.
// usage: swift frames.swift <video> <out dir> <width>
import AVFoundation
import CoreImage
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count == 4, let width = Double(args[3]) else {
  FileHandle.standardError.write("usage: swift frames.swift <video> <out dir> <width>\n".data(using: .utf8)!)
  exit(2)
}
let asset = AVURLAsset(url: URL(fileURLWithPath: args[1]))
guard let track = asset.tracks(withMediaType: .video).first,
  let reader = try? AVAssetReader(asset: asset)
else {
  FileHandle.standardError.write("no video track in \(args[1])\n".data(using: .utf8)!)
  exit(1)
}
let output = AVAssetReaderTrackOutput(
  track: track,
  outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
reader.add(output)
reader.startReading()

let context = CIContext()
let outDir = URL(fileURLWithPath: args[2], isDirectory: true)
var index = 0
while let sample = output.copyNextSampleBuffer() {
  guard let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }
  var image = CIImage(cvPixelBuffer: buffer)
  let scale = width / image.extent.width
  image = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
  guard let cg = context.createCGImage(image, from: image.extent) else { continue }
  index += 1
  let url = outDir.appendingPathComponent(String(format: "%05d.png", index))
  guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)
  else { continue }
  CGImageDestinationAddImage(dest, cg, nil)
  CGImageDestinationFinalize(dest)
}
print(index)
