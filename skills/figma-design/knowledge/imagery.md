# Photography and imagery direction
Load when: the design includes images.

Images come from the user's local asset library (`search_assets`) or the bundled placeholder.

Selecting an asset (after the direction card, only when the design needs photography):
- Search once with the image role, subject and mood from the direction (for example "warm clinician portrait, window light"). Add `orientation` and `aspect` from the frame you plan, and `tone`/`temperature` when the palette depends on it. Refine at most once.
- Judge each result against the direction: subject and role, light and mood, orientation versus the planned frame, negative space where text or an overlap will sit, and coherence with the palette. Call `get_asset_preview` only when metadata cannot settle crop or mood, for at most two candidates.
- Size the frame to the asset's aspect when its composition matters; otherwise crop with `fill` and keep the subject inside the frame. Use `fit` only for cut-outs or diagrams.
- Respect rights: use only returned assets (they carry a licence). When a result has `attribution`, add that credit as a caption or tell the user where it must appear.
- When nothing fits, use the placeholder with an art-directed name and say in the report why no asset was suitable. Never stretch a mismatched image to fill a slot.

Image name pattern: Image — subject, framing, light, palette, crop. Example: "Image — concrete stair, low angle, raking 4pm light, warm grey, 4:5".

One strong photo carries a premium hero: object, shadow and setting in a single shot, full bleed, text placed on it. Never assemble a hero from flat shapes when a photo is the point. To put the photo's object in front of a wordmark, repeat the same image inside a circular clipped frame aligned exactly over the object, layered after the text.

Text on photos: add a rect scrim with a gradient (transparent to ink at 20–40 %) under the text. Labels and stat cards over photos use glass: white fill at fillOpacity 0.25 with blur 8–12.

Choose the image role: hero object, atmosphere, evidence (work, product, UI), or human. One dominant image per viewport; others support it.

Proportions carry tone: tall 4:5 or 3:4 is intimate and editorial; 16:9 and wider is cinematic; square is product and catalogue. Set height explicitly from width × ratio.

Personality cues: quiet → still, sparse, natural light; loud → close crops, saturated, motion; luxury → material detail, shadow, negative space; technical → real interface or diagram, not stock abstractions; ecommerce → consistent product backgrounds and angles.

Avoid: stock handshakes, generic laptops, abstract 3D blobs, people looking at screens. Prefer crop fill for photography; fit only for product cut-outs or diagrams.
