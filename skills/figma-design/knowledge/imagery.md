# Photography and imagery direction
Load when: the design includes images.

Images come from `search_assets` or the placeholder; add any required `attribution`. Download directly only from open APIs: Openverse and Wikimedia Commons, which holds pre-2017 CC0 Unsplash photos at full size ("… (Unsplash).jpg"). Never bypass a bot check or download where terms forbid it (Lummi, Unsplash pages); ask the user to place images on the canvas (for example with the Lummi Figma plugin) and select one, then call `import_canvas_image` with an honest title, source, licence and subjects.

**Choose the photo for the layout, not the layout for the photo.** Sketch where the text goes first; the photo needs a calm field there (shadow, sky, wall, soft ground, flat colour) at least as large as the text block. Reject photos that are busy everywhere (nets, crowds, lines, signage) even if the subject is right.

**Text lives in the calm field.** The photo's own shadow or flat colour gives the contrast (Granger: white text in the court's shadow). Never fix a busy photo with a mid-frame band, heavy scrim or a blur box over a flaw; that greys the image and reads as a filter. Allowed: an almost invisible edge vignette (≤ 30 %) behind a header row. If the text is still unreadable, the photo is wrong: crop differently or choose another.

**Colour comes from the photo, and every photo shares it.** The photo's ground is the brand's ground; the accent echoes one object in it (a yellow ball). Every later photo, including small crops in headlines, repeats 2–3 dominant hues of the hero photo (VOLLÉ: sky blue, court green, ball yellow). A photo sharing none (a flat cobalt crop) makes sections look random. Match value too: a texture as light as a stock court beside a dark photo reads cheap. Colour matching is for photos; a small UI drawing keeps one deep real surface, not new photo-matched bands.

**One subject, big and close.** The subject fills 40–60 % of the frame, in hard directional light with a real shadow. Flat or distant shots read as stock. The wordmark interacts with the subject: the subject passes in front of it (a clipped repeat of the photo over the letters) or the letters align with a line in the photo.

**Restraint on the photo.** At most one UI element on a hero photo (a chip or one annotation), placed in the calm field. Widgets, stats and cards belong to the next section.

**Change only what was criticised.** Keep the photo, layout and concept and fix that one thing; swapping the concept was rated much worse.

Selecting: never settle for a weak asset. Search the library; if nothing fits, propose 3–5 exact candidates (Lummi, Unsplash, Openverse) and import the user's picks. Preview at most two; crop with `fill`.

Name images "Image — subject, framing, light, palette, crop".

Roles: hero object, atmosphere, evidence or human; one dominant image per viewport.

Avoid: stock handshakes, laptops, 3D blobs, people at screens, third-party logos. Check full-resolution crops for faint watermarks (Unsplash+ is paid); reject them.
