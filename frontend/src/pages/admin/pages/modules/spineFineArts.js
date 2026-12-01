/**
 * spineFineArts.js — Fine Arts for Kenya CBE Senior School (Grades 10-12).
 *
 * Fine Arts is a Senior School subject in the Arts and Sports Science
 * pathway. This scheme follows its three strands, Picture Making
 * Techniques, Multimedia Arts and Indigenous Crafts, and adds the art
 * appreciation and portfolio work that run through all three years.
 * Each grade builds on the one before: Grade 10 sets the foundations,
 * Grade 11 develops technique and personal style, and Grade 12 ends in
 * a sustained project and exhibition.
 *
 * The Grades 7-12 "Art and Design" scheme in spineData.js stays as it is,
 * because questions are filed against its lesson names. This scheme is
 * loaded into the separate Senior School subject "Fine Arts".
 */

// Build topics from compact lists: [topic, code, [lesson names]].
const build = (rows, perTopic) => rows.map(([topic, code, lessons]) => ({
  topic, code,
  subtopics: lessons.map((name, i) => ({ name, code: `${code}.${i + 1}`, suggestedLessons: perTopic })),
}))

export const CBE_FINE_ARTS_SENIOR = build([
  // ── Grade 10 ──
  ['Grade 10 · Foundations of Fine Arts', 'G10-F', [
    'Fine Arts in Senior School: Strands, Careers and the Creative Economy',
    'Elements of Art: Line, Shape, Form, Colour, Value, Texture and Space',
    'Principles of Art: Balance, Rhythm, Emphasis, Proportion and Unity',
    'Studio Safety, Tools and Care of Materials',
    'Keeping a Sketchbook and Process Journal',
  ]],
  ['Grade 10 · Picture Making Techniques', 'G10-PM', [
    'Drawing Media: Pencil, Charcoal, Pastel and Ink',
    'Observational Drawing: Still Life and Natural Forms',
    'Tonal Value and Rendering Form',
    'One-Point and Two-Point Perspective',
    'Colour Theory: The Colour Wheel, Harmonies and Mixing',
    'Painting with Watercolour: Washes and Layering',
    'Painting with Poster and Acrylic Colour',
    'Collage and Mosaic Picture Making',
  ]],
  ['Grade 10 · Multimedia Arts', 'G10-MA', [
    'What Multimedia Art Is: Combining Traditional and Digital Media',
    'Photography: Framing, Light and Composition',
    'Editing Photographs on a Phone or Computer',
    'Lettering and Typography',
    'Graphic Design: Posters and Layout',
    'Digital Drawing Tools',
  ]],
  ['Grade 10 · Indigenous Crafts', 'G10-IC', [
    'Indigenous Crafts of Kenyan Communities: an Overview',
    'Sourcing and Preparing Local Materials',
    'Pottery: Pinch, Coil and Slab Methods',
    'Basketry: Kiondo and Coiled Baskets',
    'Beadwork and Body Adornment',
    'Decorating Craft Items: Pattern and Motif',
  ]],
  ['Grade 10 · Art Appreciation and Portfolio', 'G10-AP', [
    'Describing, Analysing, Interpreting and Judging an Artwork',
    'Kenyan Artists and Their Work',
    'Traditional African Art: Function and Meaning',
    'Mounting and Presenting Work',
    'Grade 10 Portfolio Review',
  ]],

  // ── Grade 11 ──
  ['Grade 11 · Picture Making Techniques', 'G11-PM', [
    'Figure Drawing: Proportion, Gesture and Movement',
    'Portrait Drawing: Features and Expression',
    'Landscape and Townscape Composition',
    'Imaginative Composition from a Theme',
    'Painting with Acrylic: Impasto, Glazing and Texture',
    'Introduction to Oil Painting',
    'Relief Printing: Lino and Woodcut',
    'Screen Printing and Stencils',
    'Developing a Personal Style',
  ]],
  ['Grade 11 · Multimedia Arts', 'G11-MA', [
    'Mixed Media Artworks',
    'Graphic Design: Logos and Brand Identity',
    'Packaging and Advertising Design',
    'Illustration and Comic Art',
    'Digital Painting',
    'Animation Basics: Storyboards and Stop Motion',
    'Copyright, Ethics and Sharing Art Online',
  ]],
  ['Grade 11 · Indigenous Crafts', 'G11-IC', [
    'Weaving on a Simple Loom',
    'Fabric Decoration: Tie-Dye and Batik',
    'Wood Carving: Tools, Safety and Techniques',
    'Soapstone Carving (Kisii Stone)',
    'Leatherwork: Cutting, Stitching and Finishing',
    'Traditional Firing and Finishing of Pottery',
    'Designing Craft Products for a Market',
  ]],
  ['Grade 11 · Art History, Criticism and Portfolio', 'G11-AP', [
    'African Art Traditions: Masks, Sculpture and Textiles',
    'East African Contemporary Art',
    'Major Movements in World Art: an Outline',
    'Writing an Art Critique',
    'Researching an Artist: a Case Study',
    'Grade 11 Portfolio Review',
  ]],

  // ── Grade 12 ──
  ['Grade 12 · Picture Making Techniques', 'G12-PM', [
    'Mural Painting: Planning, Gridding and Scaling Up',
    'Painting a Series on One Theme',
    'Advanced Printmaking: Multi-Colour and Reduction Prints',
    'Experimental Drawing and Mark Making',
    'Refining Composition and Finish',
  ]],
  ['Grade 12 · Multimedia Arts', 'G12-MA', [
    'Installation Art and Assemblage',
    'Short Animation or Video Art Project',
    'Design for Social Messages: Campaign Graphics',
    'Building an E-Portfolio',
    'Presenting Work to an Audience Online',
  ]],
  ['Grade 12 · Indigenous Crafts and Enterprise', 'G12-IC', [
    'A Sustained Craft Project: From Design to Finished Product',
    'Blending Indigenous Crafts with Contemporary Design',
    'Costing, Pricing and Marketing Art and Craft',
    'Conserving Craft Heritage and Using Sustainable Materials',
    'Intellectual Property for Artists and Craft Makers',
  ]],
  ['Grade 12 · Final Project, Exhibition and Assessment', 'G12-FP', [
    'Choosing and Researching a Project Theme',
    'Experimenting, Developing and Refining Ideas',
    'Producing the Final Artwork',
    'Writing an Artist Statement',
    'Curating and Mounting an Exhibition',
    'Self and Peer Assessment of Artworks',
    'Careers and Further Study in Art and Design',
    'Final Portfolio Review',
  ]],
], 2)

export const CBE_FINE_ARTS_SENIOR_LESSONS = CBE_FINE_ARTS_SENIOR.reduce((n, t) => n + t.subtopics.reduce((m, x) => m + x.suggestedLessons, 0), 0)
