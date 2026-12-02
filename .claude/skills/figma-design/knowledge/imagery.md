# Photography and imagery direction
Load when: the design includes images.

Images come from the local asset library (`search_assets`) or the placeholder. Respect rights: use only returned assets and add any required `attribution`. Download directly only from open APIs: Openverse and Wikimedia Commons, which holds pre-2017 CC0 Unsplash photos at full size ("… (Unsplash).jpg"). Never bypass a bot check or download where terms forbid it (Lummi, Unsplash pages); ask the user to place images on the canvas (for example with the Lummi Figma plugin) and select one, then call `import_canvas_image` with an honest title, source, licence and subjects.

**Choose the photo for the layout, not the layout for the photo.** Before searching, sketch where the text and wordmark go. The photo must have a calm field there: shadow, sky, wall, out-of-focus ground or one flat colour, at least as large as the text block. Reject photos that are busy everywhere (nets, crowds, lines, signage) even if the subject is right.

**Text lives in the calm field.** The photo's own shadow or flat colour gives the contrast, as in the Granger hero (white text in the court's shadow, the ball on the other side). Never fix a busy photo with a mid-frame band, heavy scrim or a blur box over a flaw; that greys the image and reads as a filter. Allowed: an almost invisible edge vignette (≤ 30 %) behind a header row. If the text is still unreadable, the photo is wrong: crop differently or choose another.

**Colour comes from the photo.** The ground of the photo should be the brand's ground, and the accent should echo one object in it (a yellow ball, an orange line). A green photo above a blue UI breaks the page; pick the photo to match the palette, or derive the palette from the photo.

**One subject, big and close.** The subject fills 40–60 % of the frame, in hard directional light with a real shadow. Flat, distant or overcast shots read as stock. The wordmark interacts with the subject: the subject passes in front of it (a clipped repeat of the photo over the letters) or the letters align with a line in the photo.

**Restraint on the photo.** At most one UI element on a hero photo (a chip or one annotation), placed in the calm field. Widgets, stats and cards belong to the next section.

**Change only what was criticised.** When the user says a design is good except one thing, keep the photo, layout and concept and fix that one thing. Swapping the concept (for example, the court scene for a generic ball close-up) was rated much worse.

Selecting: never settle for a weak asset. Search the library; if nothing fits, propose 3–5 exact candidates (Lummi, Unsplash, Openverse) and import the user's picks. Preview at most two; crop with `fill`.

Name images "Image — subject, framing, light, palette, crop".

Roles: hero object, atmosphere, evidence or human; one dominant image per viewport.

Avoid: stock handshakes, laptops, 3D blobs, people looking at screens, third-party logos. Check full-resolution crops for faint watermarks (Unsplash+ is paid); reject them.
