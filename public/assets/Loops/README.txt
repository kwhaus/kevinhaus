Home page motion loops
======================

Put a loop here with the SAME name as the still it replaces, ending in .mp4:

  Stills/deny01.webp  ->  Loops/deny01.mp4

Names are case-sensitive (somethingintheWay01.mp4, not somethingintheway01.mp4).
No matching loop -> the still shows as before. The still is also shown while
the loop loads, and for anyone with reduced motion or data saver turned on.

Only stills that appear on the home page matter: a project's "featured stills"
in the admin, or all its stills if none are featured.

Export settings
  - H.264 (High profile), .mp4, NO audio track
  - 4:3, same framing as the still: 960x720 (or 800x600)
  - 24 or 25 fps, 3-6 seconds, cut so the end flows into the start
  - Target 1-2 MB per loop (about 2-3 Mbps); keep each under 3 MB
  - "Fast start" / "Optimize for web" ON (moov atom at the front)

ffmpeg equivalent:
  ffmpeg -i in.mov -an -vf "scale=960:720:force_original_aspect_ratio=increase,crop=960:720" \
    -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 24 -preset slow \
    -movflags +faststart deny01.mp4
