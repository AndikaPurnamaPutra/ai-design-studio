# POC 01 — JSON to Figma

Goal: click one button and generate a native, editable FORMA architecture studio hero from a local static fixture. No AI call yet.

Visual brief: 1440 px desktop; warm off-white #F3F0E8, ink #242620, muted olive #838976; editorial architecture; expressive serif headings if available, neutral sans body; generous spacing; asymmetric text/image composition; minimal navigation; headline “Spaces with intention.”; description and CTA; architecture photo area. Use a locally supplied licensed image or a clearly labelled placeholder until one is available. Do not misrepresent placeholder as finished asset.

Milestones:
1. Inspect environment and existing workspace, initialize minimal plugin, manifest and build scripts.
2. Implement typed and validated fixture schema and recursive renderer for frames/text/rectangles/images.
3. Implement nested auto layout, gap, padding, fixed/hug/fill sizing, readable layer names and safe font loading.
4. Add simple plugin UI with Generate demo button, progress/errors, fixture and image support. Run tests, typecheck and build; give import instructions.
5. User manually runs plugin in Figma Desktop; checks screenshot and layer panel; changes headline, resizes frame, replaces image, closes/reopens file. Fix discovered problems.
6. Only after gate passes, add backend and AI provider experiments.

Definition of done for milestones 1–4: clean build, schema tests including invalid nodes, actual bundled manifest paths, documented run instructions, no credentials, no external paid calls. Milestone 5 is separate and must not be marked complete until tested in Figma. Visual quality needs human review.
