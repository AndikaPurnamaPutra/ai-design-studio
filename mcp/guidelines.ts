export const guidance = {
  quick: [
    'Workflow: brief, direction card, design system, composition, blueprint, render, critique. Call module index for design-knowledge modules; load only those the brief needs. Before the direction card, call get_design_references once with the brief unless the style is fixed; borrow principles, never layouts. After the direction card, call search_assets only when the design needs photography.',
    'Call create_design with {blueprint:{version:1,name,palette,styles,root}}; for a multi-section page add each next section with appendTo:<previous root or pageId> (same width). Read existing layers with inspect_design; fix session layers in place with edit_design (text, colour, spacing, alignment, order, radius, stroke, icon colour); before rebuilding a section, call get_blueprint for its source and logged edits. Palette maps aliases to #RRGGBB (or $alias). Styles map aliases to {font:{family,style},fontSize,lineHeight,color:paletteAlias}.',
    'Root is {kind:"stack",width:1440,children:[…]}. Stacks accept axis, gap, pad, align, justify, fill and ordered children. Default vertical, zero gap/pad, start alignment. Pad is a number or [top,right,bottom,left]. wrap:true (horizontal) wraps with rowGap; clip:true clips.',
    'Use {kind:"text",text,style} or specify font,fontSize,lineHeight,color inline. Use {kind:"rect",fill} for rules or blocks and {kind:"image",height,asset?} where asset is an ID from search_assets or omitted for the bundled placeholder. Icons: {kind:"icon",icon:"crown-simple",color,size?,weight?} with Phosphor names (thin|light|regular|bold|fill|duotone); prefer them to text glyphs. Glass and scrims on stack/rect: fillOpacity (fill only), blur (background blur), gradient {angle?,stops:[{color,opacity?,at?}]}, shadow {color,opacity?,x?,y?,blur?,spread?} or an array of two. Fill/color use palette aliases.',
    'Sizes are pixels, fill or hug. Default width is fill except text (hug). Stack/text height hugs, rect height is 1 and image height is required. Fill needs a fixed/fill parent on that axis. Hug-width text must hug height. Any node can set a name, stable key, opacity (0-1) and min/max Width/Height on fill or hug axes.',
    'Text/styles: tracking (% of size), case (upper|lower|title), textAlign (left|center|right|justify); valign needs fixed/fill height. Stacks, rects, images: radius (n or [tl,tr,br,bl]), stroke alias, strokeWidth (n or [t,r,b,l]), strokeAlign (inside|center|outside). Prefer gap/pad/strokes over spacer stacks.',
    'Overlap sparingly: x,y (from parent top-left) make a node absolute, pin:[left|right|center|stretch|scale, top|bottom|center|stretch|scale] sets constraints; pixel/hug sizes only; later siblings draw on top; clip:true crops. Mixed styles: text:["plain ",{text,style?,font?,fontSize?,lineHeight?,color?,tracking?,case?,underline?}].',
  ],
  layout: ['Stack axis is vertical or horizontal. Align controls the cross axis (start, center, end). Justify controls the main axis and also accepts space-between. Fill requires a fixed or fill parent on the same axis. Rectangles and images cannot hug.'],
  schema: [
    'Blueprint v1 accepts name, palette?, styles?, components?, variables? (collection name: binds palette colours to Figma variables color/<alias>), figmaComponents? (true: stack components become native main components and instances), root. Node fields: kind, key?, name?, width?, height?. Every node adds opacity?, rotate? (degrees clockwise), minWidth?, maxWidth?, minHeight?, maxHeight?, x?, y?, pin?. Stack adds children, axis?, gap?, pad?, align?, justify?, fill?, wrap?, rowGap?, clip?, grid? ({columns,gutter,margin,baseline?} layout guide; add one to every root). Stack, rect and image add radius?, stroke?, strokeWidth?, strokeAlign?, strokeOpacity?. Stack and rect add fillOpacity?, blur?, gradient?, shadow? (one {color,opacity?,x?,y?,blur?,spread?} or an array of two) (rect needs fill or gradient). Text adds text (string or array of strings and runs), style?, valign? and inline font/fontSize/lineHeight/color/tracking/case/textAlign overrides. Rect requires fill. Image adds asset? (placeholder or an asset-… ID from search_assets), crop? (fill or fit). Icon adds icon (Phosphor name), color, size? (default 24), weight? (default regular); no radius or stroke.',
    'Component definitions are concrete nodes. An instance is {kind:"use",component,key?,overrides?,texts?}; texts {childKey:text} replaces keyed nested text ("tag.city" reaches a nested instance by key or component); overrides accept only fields of the component root except kind, children and key. Set root keys on instances. Nested instances are allowed within stacks. Components cannot recurse.',
    'Keys and aliases use lowercase letters, digits and hyphens, start with a letter and have at most 48 characters. IDs are deterministic and component descendants are scoped per instance. Rendered tree limits: 200 nodes and 12 levels. Legacy create_design {design} accepts the existing v0.1 DesignDocument.',
  ],
} as const;

export const blueprintExample = {
  version: 1, name: 'Listening Room',
  palette: { paper: '#F6EBDD', ink: '#261A13', clay: '#8D4338' },
  styles: { title: { font: { family: 'Inter', style: 'Regular' }, fontSize: 84, lineHeight: 90, color: 'ink' } },
  root: { kind: 'stack', name: 'Listening Room / Desktop hero', width: 1440, pad: 56, gap: 28, fill: 'paper', children: [
    { kind: 'rect', name: 'Masthead divider', fill: 'clay' },
    { kind: 'text', key: 'headline', text: 'Make time for sound.', style: 'title' },
    { kind: 'stack', name: 'Image and programme', axis: 'horizontal', gap: 32, align: 'end', children: [
      { kind: 'image', name: 'Venue image placeholder', height: 420, crop: 'fit' },
      { kind: 'text', text: 'Friday nights in the listening room', style: 'title', fontSize: 24, lineHeight: 32, width: 264 },
    ] },
  ] },
};
