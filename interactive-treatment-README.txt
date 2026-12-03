INTERACTIVE TREATMENT — README
kevinhaus.com · pitch decks as click-through web pages
=========================================================

WHAT IT IS
----------
One web page per pitch: the InDesign deck as full-screen slides, a song
playing underneath, muted video loops placed where you drew them, and an
animated title card. Click, arrow keys, or swipe to advance. Lives at
kevinhaus.com/pitch/<name>/ behind a password.

The pipeline:
  InDesign  ->  Export Pitch Assets.jsx  ->  folder of images + pitch-layout.json
  + video clips (converted to web loops)  + song file
  ->  public/pitch/<name>/  ->  one shared page template reads the folder.

A new pitch = a new folder. The page template never changes.


1. INDESIGN DOCUMENT SETUP
--------------------------
- File > Document Setup:
    Units: Pixels
    Page size: 1440 x 1080 px (4:3)
    Facing Pages: OFF
    Bleed: 0
- One slide = one page. Page order = slide order.
- Placed images should hold up at 2x (2880 x 2160). Anything smaller
  will look soft on a laptop or projector.
- Type is baked into the slide images, so check small text at 100%.
  If a slide is mostly type, consider PNG export (see section 4).


2. LAYERS
---------
InDesign layers are document-wide, so name them for what they do.
Top of the Layers panel = front. Suggested stack:

    notes        <- HIDDEN. Guides, 9:16 safe area, comments. Never exported.
    video        <- video placeholder frames, every page. Never baked in.
    title-type   <- title page: arrives last
    title-logo   <- title page: arrives second
    content      <- everything on slides 2+ (can be several layers)
    title-photo  <- title page background: shows first

Rules:
- PAGE 1 IS THE TITLE PAGE. Each visible layer that has something ON
  PAGE 1 becomes its own image, stacked bottom-to-top in the order they
  animate in. The bottom one is the background.
- Keep title layers empty on other pages, and keep page-1 items off the
  content layers, or they'll animate in as an extra element.
- Any layer that's HIDDEN when you run the script is skipped. That's
  how the notes layer stays out.
- Everything on pages 2+ is flattened into one image per page (except
  the video layer).
- Want three things to arrive separately (logo, title, subtitle)?
  Three layers.


3. VIDEO PLACEHOLDERS
---------------------
- On the "video" layer, draw a frame where each clip should play. Drop
  a still from the clip inside so the layout reads while you design.
- In the Layers panel, expand "video" and rename each frame to the
  clip's web filename, lowercase, no spaces:  verve-walk.mp4
- Draw the frame at the CLIP'S shape, or it will crop to fill:
    16:9 clip, full width on a 1440 x 1080 page = 1440 x 810
    4:3 clip, full page                          = 1440 x 1080
- Several clips on one page is fine. Each needs its own name.

Clip guidelines:
- 3-10 seconds reads as a loop; 11-12s is fine if the shot keeps moving.
  If a slide feels like it's waiting, trim it.
- Send source files as-is (MOV/ProRes/MP4) with a note if only part
  of a clip is wanted ("4s-10s"). They get converted to:
    H.264 MP4, ~1280px wide, no audio, fast-start, 1-2 MB each,
    plus a poster .jpg that shows while it loads.
- Clips play muted, inline, looping, no controls. Muted is required
  for autoplay in every browser, and the song is the soundtrack anyway.
- Bake-in black bars get cropped off (the JAMC test clip was 4:3 inside
  16:9; it's now a clean 960 x 720 4:3 loop).


4. EXPORTING
------------
One-time install:
  Window > Utilities > Scripts > right-click "User" > Reveal in Finder.
  Drop "Export Pitch Assets.jsx" into that folder.

Each export:
  1. Hide the notes layer. Leave everything else visible.
  2. Double-click "Export Pitch Assets" in the Scripts panel.
  3. Pick an EMPTY folder.

You get:
  title-0-title-photo.jpg      background
  title-1-title-logo.png       full-page, transparent
  title-2-title-type.png       full-page, transparent
  slide-02.jpg, slide-03.jpg   one per page
  pitch-layout.json            slide order + every video frame's position

Settings at the top of the script (edit in any text editor):
  SCALE         2       2x retina. Don't go lower.
  TITLE_PAGE    1       which page animates
  SLIDE_FORMAT  "jpg"   "png" for type-heavy decks (bigger files)
  VIDEO_LAYER   "video"

Re-exporting after changes: export to a fresh folder and replace the
old one. Filenames are tied to page numbers, so inserting a page shifts
every slide after it. That's expected.


5. THE SONG
-----------
- One file: song.mp3 (or .m4a), 192-256 kbps.
- Starts on the "Enter" click on the opening screen. Browsers block
  sound until a visitor clicks, so the click is unavoidable.
- Plays continuously while clicking through. A mute button stays in
  the corner. It plays once through by default; looping is a switch.
- Title card timing: background fades up with the first note, logo
  ~1.5s later, title ~0.6s after that. Adjustable per pitch.
- Rights: a commercial track in a private, password-protected pitch
  is common practice as a temp track, but it's still hosting a copy.
  Keep it behind the password, out of search, and take it down after
  the pitch.


6. WHERE FILES GO IN THE SITE
-----------------------------
  public/pitch/<name>/            <- everything for one pitch
      title-0-...jpg
      title-1-...png
      slide-02.jpg ...
      pitch-layout.json
      verve-walk.mp4  verve-walk.jpg
      jamc.mp4        jamc.jpg
      song.mp3
      pitch.json                  <- title, password hint, timing (optional)

  src/pitch.html                  <- the shared page template (built once)
  src/js/pitch.js                 <- slide logic
  netlify/edge-functions/pitch-auth.js   <- password gate

Files in public/ are copied to the live site as-is, which keeps the
filenames the JSON points to intact.

The template uses the site's own styles: Albertus, the light/dark
tokens, #fe0000 accent, logo.

Because the site builds each page from a list, pitch.html must be added
to vite.config.js > build > rollupOptions > input:
    pitch: resolve(__dirname, 'src/pitch.html'),
And any classes pitch.js adds at runtime need the PurgeCSS safelist
(the same way kh-preloader is listed now).

netlify.toml gets a rewrite so /pitch/<name>/ serves the template:
    [[redirects]]
      from   = "/pitch/:name/"
      to     = "/pitch.html"
      status = 200


7. PASSWORD
-----------
Netlify's built-in password protection needs a paid plan. Instead, a
small Edge Function guards everything under /pitch/: the page, the
slide images, the clips, and the song. Without the password, none of
the files load, not just the page.

- Password lives in Netlify env vars:  PITCH_PASSWORD
  (one shared password, or PITCH_PASSWORD_<NAME> per pitch)
- Visitor enters it once; a cookie keeps them in for ~30 days.
- /pitch/ also sends "X-Robots-Tag: noindex" so it never shows in search.
- Optional: hook into the existing notify.js so you get an email when
  the client opens it (first view only).


8. TESTING
----------
Local:
  npm run dev, then open  localhost:5173/pitch.html?p=<name>
  (The /pitch/<name>/ address and the password only work on Netlify,
  or locally with `netlify dev`.)

Before sending a link, check:
  [ ] Enter screen > song starts > title card animates
  [ ] Every slide in order; arrow keys, click, and swipe all work
  [ ] Each clip sits exactly on its placeholder and loops cleanly
  [ ] Phone (portrait): slide letterboxes cleanly, clips play inline
  [ ] Wrong password is blocked; image/video URLs blocked without it
  [ ] Mute button works; song doesn't restart when clicking back


9. TAKING A PITCH DOWN
----------------------
Delete public/pitch/<name>/ and push. The link stops working and the
files are gone. Change the password env var to cut off access without
deleting anything.
