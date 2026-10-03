# Hero film

The home page film is Tverdov's golden-hour flyover of downtown New Brunswick
(`https://tvdhousing.com/wp-content/uploads/2025/02/New-Brunswick_.mp4`, 1280×720), 0–12.7 s:
the continuous push over downtown, ending before the cut to the RWJ cranes at 12.9 s.

The source is only 720p, so `srvideo.swift` upscales it with VideoToolbox's ML super-resolution
(`VTSuperResolutionScaler`, macOS 26 on Apple silicon). It upscales 4× and then scales the result
down to a 2560×1440 master. The last second dissolves into the first, so the loop never jumps.
It writes:

- `nb-golden-hour-1440.mp4`: HEVC 2560×1440, for large screens (Safari, and Chrome/Edge on Mac and Windows)
- `nb-golden-hour-1080.mp4`: H.264 1920×1080, for browsers without HEVC
- `nb-golden-hour-720.mp4`: H.264 1280×720, for phones
- `hero-poster.jpg`: the loop's first frame, used as the still (`public/images/hero/nb-golden-hour.jpg`)

To rebuild (takes about 6–12 minutes; macOS downloads the model on first run):

```bash
cd scripts/hero-video
swiftc -O srvideo.swift -o srvideo
curl -o nb.mp4 https://tvdhousing.com/wp-content/uploads/2025/02/New-Brunswick_.mp4
./srvideo nb.mp4 ./out 0 12.7
```

Then copy the outputs into `public/video/` (renamed `nb-golden-hour-*.mp4`) and
`public/images/hero/nb-golden-hour.jpg`. If a 1080p or 4K master turns up, use it as the input:
the model will have real detail to work from.
