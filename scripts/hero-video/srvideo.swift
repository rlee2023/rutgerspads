// Upscales a clip with VideoToolbox's ML super-resolution (macOS 26), loops it seamlessly,
// and writes web encodes.
//
//   srvideo <input.mp4> <outDir> <start> <end> [--test N]
//
// Output order is S[fade..N-fade) then dissolve(S[N-fade+k] -> S[k]), so the last frame flows
// straight into the first: a seamless loop that only ever buffers `fade` frames.
import AVFoundation
import AppKit
import CoreImage
import VideoToolbox

let args = CommandLine.arguments
let input = URL(fileURLWithPath: args[1])
let outDir = args[2]
let start = Double(args[3])!, end = Double(args[4])!
let testFrames: Int? = args.firstIndex(of: "--test").map { Int(args[$0 + 1])! }
let fadeSeconds = 1.0
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
let ci = CIContext(options: [.workingColorSpace: sRGB, .cacheIntermediates: false])

func pool(_ attrs: [String: Any]) -> CVPixelBufferPool {
  var p: CVPixelBufferPool?
  CVPixelBufferPoolCreate(nil, nil, attrs as CFDictionary, &p)
  return p!
}
func buffer(_ p: CVPixelBufferPool) -> CVPixelBuffer {
  var b: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, p, &b)
  return b!
}
func bgraPool(_ w: Int, _ h: Int) -> CVPixelBufferPool {
  pool([kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h,
        kCVPixelBufferIOSurfacePropertiesKey as String: [:]])
}
func scaled(_ img: CIImage, to width: CGFloat) -> CIImage {
  let s = width / img.extent.width
  return img.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: s, kCIInputAspectRatioKey: 1.0])
}
func render(_ img: CIImage, into p: CVPixelBufferPool, _ w: Int, _ h: Int) -> CVPixelBuffer {
  let b = buffer(p)
  ci.render(img, to: b, bounds: CGRect(x: 0, y: 0, width: w, height: h), colorSpace: sRGB)
  return b
}
func saveJPEG(_ img: CIImage, _ path: String, quality: Double = 0.88) {
  let cg = ci.createCGImage(img, from: img.extent, format: .RGBA8, colorSpace: sRGB)!
  let rep = NSBitmapImageRep(cgImage: cg)
  try! rep.representation(using: .jpeg, properties: [.compressionFactor: quality])!.write(to: URL(fileURLWithPath: path))
}

final class Encode {
  let writer: AVAssetWriter
  let input: AVAssetWriterInput
  let adaptor: AVAssetWriterInputPixelBufferAdaptor
  let w: Int, h: Int
  let pool: CVPixelBufferPool
  init(_ path: String, _ w: Int, _ h: Int, hevc: Bool, bitrate: Int) throws {
    self.w = w; self.h = h
    try? FileManager.default.removeItem(atPath: path)
    writer = try AVAssetWriter(outputURL: URL(fileURLWithPath: path), fileType: .mp4)
    writer.shouldOptimizeForNetworkUse = true
    let color: [String: Any] = [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
                                AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
                                AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2]
    var props: [String: Any] = [AVVideoAverageBitRateKey: bitrate, AVVideoExpectedSourceFrameRateKey: 30,
                                AVVideoMaxKeyFrameIntervalKey: 60]
    props[AVVideoProfileLevelKey] = hevc ? kVTProfileLevel_HEVC_Main_AutoLevel as String : AVVideoProfileLevelH264HighAutoLevel
    input = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: hevc ? AVVideoCodecType.hevc : AVVideoCodecType.h264,
      AVVideoWidthKey: w, AVVideoHeightKey: h, AVVideoColorPropertiesKey: color,
      AVVideoCompressionPropertiesKey: props])
    input.expectsMediaDataInRealTime = false
    adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: nil)
    writer.add(input)
    writer.startWriting()
    writer.startSession(atSourceTime: .zero)
    pool = bgraPool(w, h)
  }
  func append(_ img: CIImage, index: Int) {
    let b = render(img.extent.width == CGFloat(w) ? img : scaled(img, to: CGFloat(w)), into: pool, w, h)
    while !input.isReadyForMoreMediaData { usleep(2000) }
    adaptor.append(b, withPresentationTime: CMTime(value: CMTimeValue(index) * 1001, timescale: 30000))
  }
  func finish() async {
    input.markAsFinished()
    await writer.finishWriting()
    if writer.status != .completed { print("writer failed:", writer.error as Any) }
  }
}

let sem = DispatchSemaphore(value: 0)
Task {
  do {
    let asset = AVURLAsset(url: input)
    let track = try await asset.loadTracks(withMediaType: .video)[0]
    let size = try await track.load(.naturalSize)
    let sw = Int(size.width), sh = Int(size.height)
    let reader = try AVAssetReader(asset: asset)
    reader.timeRange = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600),
                                   end: CMTime(seconds: end, preferredTimescale: 600))
    let out = AVAssetReaderTrackOutput(track: track, outputSettings: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferIOSurfacePropertiesKey as String: [:]])
    reader.add(out)
    reader.startReading()

    guard let cfg = VTSuperResolutionScalerConfiguration(frameWidth: sw, frameHeight: sh, scaleFactor: 4, inputType: .video,
                                                         usePrecomputedFlow: false, qualityPrioritization: .normal,
                                                         revision: VTSuperResolutionScalerConfiguration.defaultRevision)
    else { print("no SR config"); exit(1) }
    let proc = VTFrameProcessor()
    try proc.startSession(configuration: cfg)
    let srcPool = pool(cfg.sourcePixelBufferAttributes)
    let dstPool = pool(cfg.destinationPixelBufferAttributes)

    // Read every frame of the segment up front (12.7 s of 720p BGRA is ~1.4 GB; fine here).
    var frames: [CVPixelBuffer] = []
    while let s = out.copyNextSampleBuffer() {
      if let b = CMSampleBufferGetImageBuffer(s) { frames.append(b) }
      if let t = testFrames, frames.count >= t { break }
    }
    let n = frames.count
    let fade = Int((fadeSeconds * 29.97).rounded())
    print("frames:", n, "fade:", fade, "loop:", String(format: "%.2fs", Double(n - fade) / 29.97))

    let masterW = 2560, masterH = 1440
    let masterPool = bgraPool(masterW, masterH)
    var encodes: [Encode] = []
    if testFrames == nil {
      encodes = [try Encode("\(outDir)/hero-1440.mp4", 2560, 1440, hevc: true, bitrate: 4_500_000),
                 try Encode("\(outDir)/hero-1080.mp4", 1920, 1080, hevc: false, bitrate: 4_200_000),
                 try Encode("\(outDir)/hero-720.mp4", 1280, 720, hevc: false, bitrate: 1_800_000)]
    }
    var head: [CVPixelBuffer] = []
    var outIndex = 0
    var prevSrc: VTFrameProcessorFrame?, prevDst: VTFrameProcessorFrame?
    let t0 = Date()

    for i in 0..<n {
      let src = buffer(srcPool)
      ci.render(CIImage(cvPixelBuffer: frames[i]), to: src, bounds: CGRect(x: 0, y: 0, width: sw, height: sh), colorSpace: sRGB)
      let dst = buffer(dstPool)
      let pts = CMTime(value: CMTimeValue(i) * 1001, timescale: 30000)
      let sf = VTFrameProcessorFrame(buffer: src, presentationTimeStamp: pts)!
      let df = VTFrameProcessorFrame(buffer: dst, presentationTimeStamp: pts)!
      let params = VTSuperResolutionScalerParameters(sourceFrame: sf, previousFrame: prevSrc, previousOutputFrame: prevDst,
                                                     opticalFlow: nil, submissionMode: .sequential, destinationFrame: df)!
      _ = try await proc.process(parameters: params)
      prevSrc = sf; prevDst = df

      let big = CIImage(cvPixelBuffer: dst, options: [.colorSpace: sRGB])
      // The model's output runs ~3% darker than its input; nudge it back to match the source.
      let matched = scaled(big, to: CGFloat(masterW)).applyingFilter("CIExposureAdjust", parameters: [kCIInputEVKey: 0.05])
      let master = render(matched, into: masterPool, masterW, masterH)
      let masterImg = CIImage(cvPixelBuffer: master, options: [.colorSpace: sRGB])

      if let t = testFrames, i == t - 1 {
        // A/B: plain Lanczos upscale of the source frame vs. the super-resolved frame, same size.
        let plain = scaled(CIImage(cvPixelBuffer: frames[i]), to: CGFloat(masterW))
        saveJPEG(plain, "\(outDir)/ab-plain.jpg")
        saveJPEG(masterImg, "\(outDir)/ab-sr.jpg")
        print(String(format: "test done: %.2fs/frame", Date().timeIntervalSince(t0) / Double(t)))
        break
      }
      if testFrames != nil { continue }

      if i < fade {
        head.append(master)                       // held until the loop closes
      } else if i < n - fade {
        if outIndex == 0 { saveJPEG(masterImg, "\(outDir)/hero-poster.jpg", quality: 0.86) }
        for e in encodes { e.append(masterImg, index: outIndex) }
        outIndex += 1
      } else {
        let k = i - (n - fade)
        let headImg = CIImage(cvPixelBuffer: head[k], options: [.colorSpace: sRGB])
        let mixed = masterImg.applyingFilter("CIDissolveTransition", parameters: [
          kCIInputTargetImageKey: headImg, kCIInputTimeKey: Double(k + 1) / Double(fade + 1)])
        for e in encodes { e.append(mixed, index: outIndex) }
        outIndex += 1
      }
      if i % 30 == 0 { print(String(format: "  %d/%d  %.1fs", i, n, Date().timeIntervalSince(t0))) }
    }
    proc.endSession()
    for e in encodes { await e.finish() }
    if testFrames == nil { print("wrote", outIndex, "frames in", String(format: "%.0fs", Date().timeIntervalSince(t0))) }
  } catch {
    print("error:", error)
  }
  sem.signal()
}
sem.wait()
