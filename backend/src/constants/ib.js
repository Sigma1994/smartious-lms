/**
 * constants/ib.js — the IB Projects module: the kinds of coursework an IB
 * student manages, their states, and the templates the school starts with.
 *
 * A template describes one piece of coursework (the Extended Essay, a
 * subject's internal assessment, the Visual Arts artworks, the MYP Personal
 * Project): its weighting, word limit, criteria and milestones. Templates
 * are stored in the database (models/IbTemplate.js) and the IB coordinator
 * edits them there, so the figures below are a starting point only. They
 * were written from published summaries of the guides for first assessment
 * in 2027 and must be checked against the school's own copy of each guide.
 *
 * Labels for the keys live in the website's copy (frontend/src/data/ib.js);
 * test/ib.test.js checks that the two lists of keys stay identical.
 */
const PROGRAMMES = ['DP', 'MYP']

// What kind of work a project is. It decides which panels the page shows.
const KINDS = ['ia', 'ee', 'tok_exhibition', 'tok_essay', 'cas', 'va_portfolio', 'va_external', 'va_artworks', 'personal_project', 'community_project', 'eportfolio', 'other']

const PROJECT_STATUSES = ['not_started', 'in_progress', 'submitted', 'returned', 'complete']
const MILESTONE_STATUSES = ['todo', 'submitted', 'changes', 'approved']
const FILE_KINDS = ['draft', 'final', 'evidence', 'artwork', 'journal']
const LEVELS = ['SL', 'HL', '']
const MARKED_BY = ['teacher', 'examiner', 'school']

// Extended Essay: the two pathways, and the five frameworks an
// interdisciplinary essay is placed in (IB Extended essay guide, 2027).
const EE_PATHWAYS = ['subject', 'interdisciplinary']
const EE_FRAMEWORKS = ['power', 'culture', 'movement', 'evidence', 'sustainability']

// Bump when DEFAULT_TEMPLATES change: starting templates the coordinator has
// not edited are refreshed, and new ones are added (routes/ib.js ensureTemplates).
const SEED_VERSION = 13

// CAS: the three strands and the seven learning outcomes.
const CAS_STRANDS = ['creativity', 'activity', 'service']
const CAS_OUTCOMES = ['strengths', 'challenges', 'initiative', 'commitment', 'collaboration', 'global', 'ethics']
const CAS_STAGES = ['investigation', 'preparation', 'action', 'reflection', 'demonstration']
const EXPERIENCE_STATUSES = ['planned', 'ongoing', 'completed', 'approved']

// Who runs the module: the Dean (dos / ops_manager) and the Admin.
const COORDINATOR_ROLES = ['admin', 'dos', 'ops_manager']
const STAFF_ROLES = [...COORDINATOR_ROLES, 'teacher', 'qa']

// Uploads
const DOC_MIME = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain', 'text/csv']
const IMAGE_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MEDIA_MIME = ['video/mp4', 'video/webm', 'video/quicktime', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-m4a']
const MAX_BYTES = { doc: 30 * 1024 * 1024, image: 20 * 1024 * 1024, media: 500 * 1024 * 1024 }
const MAX_FILES = 150                         // per project

const ms = (...labels) => labels.map((label, i) => ({ key: 'm' + (i + 1), label }))
const crit = (...rows) => rows.map(([key, label, max]) => ({ key, label, max }))
const CHECK = 'Starting figures only: check them against the current IB guide.'

const DEFAULT_TEMPLATES = [
  // ── Diploma Programme: the core ──
  // Checked against the IB Extended essay guide (first assessment 2027), both
  // parts: the word limits and what counts towards them, the marks for
  // criteria A to E, the three reflection sessions, the reflection and progress
  // form (RPF), the supervisor's one round of comments, the supervision time,
  // the two pathways, the five frameworks and the formatting rules.
  { key: 'dp_ee', programme: 'DP', kind: 'ee', name: 'Extended Essay', weighting: 'Core (with TOK, up to 3 points)', wordLimit: 4000, markedBy: 'examiner', maxMark: 30,
    criteria: crit(['A', 'Framework for the essay', 6], ['B', 'Knowledge and understanding', 6], ['C', 'Analysis and line of argument', 6], ['D', 'Discussion and evaluation', 8], ['E', 'Reflection', 4]),
    milestones: ms('Pathway, subject and topic chosen', 'Research question agreed', 'First reflection session', 'Outline and sources', 'Interim reflection session', 'Full draft', 'Supervisor feedback on the draft', 'Final essay', 'Final reflection session (viva voce)', 'Reflective statement on the RPF'),
    features: { reflections: true, reflectionLimit: 500, meetings: 3, researchQuestion: true, pathway: true },
    guidance: 'A formal piece of academic writing of no more than 4,000 words, on a topic you choose with your supervisor, taking about 40 hours of work. It is either subject-focused (one DP subject) or interdisciplinary (two DP subjects, placed in one of five frameworks). '
      + 'Word count: the introduction, main body, conclusion, quotations and any footnotes that are not references count. The contents page, headers, maps, charts, diagrams, tables, equations and calculations, citations and references, the bibliography and the RPF do not. Examiners do not read beyond 4,000 words. '
      + 'Reflection: you must attend three reflection sessions with your supervisor: the first, the interim, and the final session or viva voce, which is held after you hand in the final essay; no changes may be made to the essay after that. You then write a reflective statement of no more than 500 words on the reflection and progress form (RPF), which is assessed under criterion E. A blank or missing RPF scores zero for criterion E. Keeping a researcher’s reflection space (RRS) throughout is strongly recommended. '
      + 'Supervision: three to five hours in total, including the three sessions. Your supervisor reads and comments on one full draft only, after the interim session and before the final one, and may not edit it. '
      + 'Format: font size 12, 1.5 line spacing, numbered pages, a file smaller than 10 MB, and no student, supervisor or school name anywhere in the file. '
      + 'The essay is marked by an IB examiner out of 30, a grade of D or higher is needed for the diploma, and it must not duplicate work submitted for another IB component.' },
  // TOK: the weightings, the three objects with commentaries, the six prescribed
  // titles, the hours and who marks each task are from the IB subject brief
  // (first assessment 2022). The word limits, the marks out of 10 and the three
  // interactions are from published summaries: the brief does not give them.
  { key: 'dp_tok_exhibition', programme: 'DP', kind: 'tok_exhibition', name: 'TOK Exhibition', weighting: '1/3 (33%) of TOK', wordLimit: 950, markedBy: 'teacher', maxMark: 10,
    criteria: crit(['X', 'Exhibition', 10]),
    milestones: ms('Prompt chosen', 'Three objects chosen', 'Draft commentary', 'Teacher feedback', 'Final exhibition file'),
    features: { researchQuestion: true, gallery: true, selectCount: 3 },
    guidance: 'An exhibition of three objects with accompanying commentaries, exploring how TOK manifests in the world around us, based on one of the IB’s exhibition prompts. About 8 hours of class time. It is marked by the teacher and moderated by the IB at the end of the course, and counts for one third (33%) of the TOK grade. The commentary limit of 950 words in total and the mark out of 10 are not stated in the subject brief: check them against the TOK guide.' },
  { key: 'dp_tok_essay', programme: 'DP', kind: 'tok_essay', name: 'TOK Essay', weighting: '2/3 (67%) of TOK', wordLimit: 1600, markedBy: 'examiner', maxMark: 10,
    criteria: crit(['X', 'Essay', 10]),
    milestones: ms('Prescribed title chosen', 'First interaction with the teacher', 'Outline', 'Second interaction', 'Full draft', 'Third interaction', 'Final essay'),
    features: { meetings: 3, researchQuestion: true },
    guidance: 'An essay in response to one of the six prescribed titles the IB issues for each examination session. About 10 hours of class time. It is marked by IB examiners and counts for two thirds (67%) of the TOK grade. The limit of 1,600 words, the mark out of 10 and the three recorded interactions with the teacher are not stated in the subject brief: check them against the TOK guide.' },
  // CAS: the seven learning outcomes, the five stages, the three interviews and
  // the "weekly for at least 18 months" expectation were checked against a
  // school CAS handbook for 2025 to 2027 that quotes the IB CAS guide, not
  // against the IB guide itself. That handbook asks for a project of four
  // months, which is that school's own rule; one month is kept here.
  { key: 'dp_cas', programme: 'DP', kind: 'cas', name: 'CAS: Creativity, Activity, Service', weighting: 'Required for the Diploma (not graded)', wordLimit: null, markedBy: 'school', maxMark: null, criteria: [],
    milestones: ms('First CAS interview (start of Year 1)', 'CAS project planned', 'Second CAS interview (end of Year 1)', 'CAS project completed', 'Third CAS interview (end of the programme)', 'Portfolio complete: all seven outcomes evidenced'),
    features: { experiences: true, outcomes: true, reflections: true, meetings: 3 },
    guidance: 'CAS runs alongside your subjects, ideally every week, for at least 18 months, with a balance of creativity, activity and service. It is not graded: you complete it by showing, from your portfolio, that you have achieved each of the seven learning outcomes at least once. '
      + 'An experience should be based on a personal interest or a chance to grow, be active, have a purpose or a new challenge, and have an adult supervisor who is not a parent and who confirms it. It must not be work you already do for a Diploma subject. '
      + 'A series of experiences and the CAS project follow the five CAS stages: investigation, preparation, action, reflection and demonstration. A single one-off experience does not need them. '
      + 'You must complete at least one CAS project: collaborative, at least partly your own initiative, sustained for a month or more (your coordinator may ask for longer), in one strand or several. '
      + 'There are three interviews with your CAS coordinator: at the start, at the end of the first year, and a final one where you explain how you achieved the outcomes. Reflect at significant moments, not after every session; what matters is what you learned, not the hours counted.' },
  // ── Diploma Programme: internal assessments ──
  { key: 'dp_ia', programme: 'DP', kind: 'ia', name: 'Internal Assessment', weighting: 'About 20% of the subject', wordLimit: null, markedBy: 'teacher', maxMark: null, criteria: [],
    milestones: ms('Topic proposal', 'Plan approved', 'Research or data collection', 'Full draft', 'Teacher feedback', 'Final submission'),
    features: { researchQuestion: true },
    guidance: 'The coursework for one subject, marked by the teacher and moderated by the IB. Set the word limit and criteria for the subject from its guide. ' + CHECK },
  // Sciences (first assessment 2025): checked against a school's Chemistry IA
  // guide for the 2025 syllabus, which quotes the IB guide: one investigation
  // of about ten hours, a report of no more than 3,000 words, the four criteria
  // of 6 marks each, the kinds of investigation allowed and the rule on
  // collaboration. The 20% weighting is from published summaries.
  { key: 'dp_ia_sciences', programme: 'DP', kind: 'ia', name: 'Sciences IA: Scientific Investigation', weighting: '20% of the subject', wordLimit: 3000, markedBy: 'teacher', maxMark: 24,
    criteria: crit(['RD', 'Research design', 6], ['DA', 'Data analysis', 6], ['CO', 'Conclusion', 6], ['EV', 'Evaluation', 6]),
    milestones: ms('Topic, background and research question', 'Method, materials and risk assessment approved', 'Research design written, data tables prepared', 'Data collected', 'Data analysed', 'Conclusion and evaluation', 'Full draft', 'Teacher feedback', 'Final report'),
    features: { researchQuestion: true },
    guidance: 'The internal assessment for Biology, Chemistry and Physics is one scientific investigation, taking about ten hours, presented in a report of no more than 3,000 words. Standard and Higher Level are marked on the same four criteria, each out of 6: research design, data analysis, conclusion and evaluation. The investigation needs a purposeful research question and the scientific reasoning behind it. It may be a hands-on laboratory investigation, fieldwork, analysis and modelling with spreadsheets, work from a database, a simulation, or a mix of these; all the data may come from secondary sources. You may collaborate in a group of up to three on a similar topic or technique, but each student must carry out a unique, individual investigation (a different independent or dependent variable, or different data from a shared set) and write the whole report alone; a group report is not permitted. The report must be your own work. Marked by your teacher out of 24 and moderated by the IB.' },
  // Mathematics (first examination 2021): checked against the IB teacher
  // support material for Mathematics: analysis and approaches, which also
  // refers to the applications and interpretation guide: the five criteria and
  // their marks, 20 in total, the 20% weighting, the 12 to 20 pages, the class
  // time and the single round of feedback on a draft.
  { key: 'dp_ia_maths', programme: 'DP', kind: 'ia', name: 'Mathematics IA: Mathematical Exploration', weighting: '20% of the subject', wordLimit: null, markedBy: 'teacher', maxMark: 20,
    criteria: crit(['A', 'Presentation', 4], ['B', 'Mathematical communication', 4], ['C', 'Personal engagement', 3], ['D', 'Reflection', 3], ['E', 'Use of mathematics', 6]),
    milestones: ms('Topic chosen and discussed with the teacher', 'Aim and plan agreed', 'Mathematics developed', 'Draft of the written exploration', 'Teacher feedback on the draft (given once)', 'Final exploration'),
    features: { researchQuestion: true, reflections: true },
    guidance: 'The exploration is the internal assessment for both Mathematics courses, at Standard and Higher Level, and counts for 20% of the grade. It is a short report on a topic you choose, focused on the mathematics of that area: mathematical communication (formulae, diagrams, graphs), with commentary, good mathematical writing and thoughtful reflection. You explore an idea; it is not the formal research of an extended essay. About 12 to 20 pages is appropriate, and it may be shorter; repetition is penalized for lack of conciseness. Expect 10 to 15 hours of class time and about the same again of your own. It is marked on five criteria, 20 marks in total: presentation, mathematical communication, personal engagement, reflection and use of mathematics; the last is judged differently at Standard and Higher Level. Choose a topic the criteria can be applied to: a purely descriptive historical topic is not appropriate. Your teacher reads and advises on one draft only, without heavily annotating or editing it; the next version you hand in is the final one. All sources must be acknowledged. Marked by your teacher and moderated by the IB.' },
  // Design Technology (first assessment 2027): checked against a school's IA
  // booklet for 2025-26 that cites the IB Design technology guide (2025), and
  // the IB's curriculum update page: the five criteria and their marks, the
  // page and word limits, the hours and the weightings. The pages and words
  // suggested for each criterion are the booklet's.
  { key: 'dp_ia_design_technology', programme: 'DP', kind: 'ia', name: 'Design Technology IA: Design Project', weighting: 'SL 40% · HL 30%', wordLimit: 3500, markedBy: 'teacher', maxMark: 33,
    criteria: crit(['A', 'Empathize', 9], ['B', 'Defining the problem', 6], ['C', 'Ideation and modelling', 6], ['D', 'Designing a solution', 6], ['E', 'Presenting a solution', 6]),
    milestones: ms('Product, user and problem chosen', 'A Empathize: persona, task-analysis storyboard, existing products evaluated', 'B Define: problem statement and design specifications', 'C Ideate and model: three ideas, tested with the user', 'D Design the solution: fidelity model and drawings for a manufacturer', 'E Present the solution: key features and comparison with the existing product', 'Full draft', 'Teacher feedback (given once)', 'Final design project'),
    features: { researchQuestion: true, gallery: true, reflections: true },
    guidance: 'The design project is the internal assessment for Design Technology at both levels: about 50 hours, 40% of the grade at Standard Level and 30% at Higher Level, marked by your teacher out of 33 and moderated by the IB. You identify, analyse, evaluate and redesign an existing product for a specific user who has a real problem with it, working iteratively through the five stages of the design process: empathize, define, ideate and model, design the solution, present the solution. '
      + 'Limits: no more than 35 A4 pages and 3,500 words, not counting annotations. An annotation is schematic and no longer than 10 words; anything longer or descriptive counts towards the word limit. Use A4 portrait, except for dimensioned drawings, with legible annotations (about Arial 11) and scanned, not photographed, drawings. A cover, contents page and appendices are not read. '
      + 'A common split is A 9 pages and 900 words, B 4 pages and 1,200 words, C 8 pages and 900 words, D 10 pages and 300 words, E 4 pages and 200 words. '
      + 'Your teacher gives feedback on one draft only. The work must be your own, and may not be reused in your Extended Essay. Use the gallery for sketches, models and test photographs.' },
  // ── Diploma Programme: Visual Arts (no written examination) ──
  // Checked against the IB Visual arts subject brief (first assessment 2027):
  // the three tasks, their weightings and marks at each level, the screens,
  // word limits and files to submit. The brief does not name the criteria, so
  // each task carries its total mark only.
  { key: 'dp_va_portfolio', programme: 'DP', kind: 'va_portfolio', name: 'Visual Arts: Art-making Inquiries Portfolio', weighting: 'SL 40% · HL 30% (external)', wordLimit: 3000, markedBy: 'examiner', maxMark: 32, criteria: [],
    milestones: ms('Lines of inquiry chosen: inquiry questions or generative statements', 'Investigations and experiments documented', 'Critical reflections written', 'Portfolio curated: draft of up to 15 screens', 'Teacher feedback', 'List of sources', 'Final portfolio'),
    features: { gallery: true, reflections: true, researchQuestion: true },
    guidance: 'Task 1, for Standard and Higher Level. You select and organize visual evidence of your personal investigations, discoveries and creations, supported by critical reflections, to show your art-making as inquiry in a variety of art-making forms and creative strategies. The portfolio shows how you developed and refined your visual language through one or more lines of inquiry, and must explicitly include the inquiry questions or generative statements you worked with. Submit two files: one PDF of up to 15 screens of visual evidence with written materials, with no more than 3,000 words in total, and one separate text file listing your sources. Marked by an IB examiner out of 32.' },
  { key: 'dp_va_connections', programme: 'DP', kind: 'va_external', name: 'Visual Arts SL: Connections Study', weighting: 'SL 20% (external)', level: 'SL', wordLimit: 2500, markedBy: 'examiner', maxMark: 24, criteria: [],
    milestones: ms('Resolved artwork chosen from your five', 'Your own context(s) explored', 'At least two artworks by different artists researched', 'Draft of up to 10 screens', 'Teacher feedback', 'List of sources', 'Final study'),
    features: { gallery: true, researchQuestion: true },
    guidance: 'Task 2 at Standard Level only. You situate in context one of your resolved artworks, chosen from the five you submit for internal assessment. The study presents curated visual and written evidence of the connections between your chosen artwork and your own context(s), and between it and at least two artworks by different artists. The connections must be informed by research, and you must show that you understand the cultural significance of the two artworks by other artists. Submit two files: one PDF of up to 10 screens, with no more than 2,500 words in total, and one separate text file listing your sources. Marked by an IB examiner out of 24.' },
  { key: 'dp_va_artist_project', programme: 'DP', kind: 'va_external', name: 'Visual Arts HL: Artist Project', weighting: 'HL 30% (external)', level: 'HL', wordLimit: 2500, markedBy: 'examiner', maxMark: 40, criteria: [],
    milestones: ms('Project of your choice proposed', 'Context investigated', 'Connections with at least two artworks by different artists', 'Dialogues held and recorded', 'Project artwork realized in its context', 'Video of up to three minutes', 'Draft of up to 12 screens', 'Teacher feedback', 'List of sources', 'Final project'),
    features: { gallery: true, researchQuestion: true, reflections: true },
    guidance: 'Task 2 at Higher Level only, a stand-alone task. You create and situate in context an artwork that you ideate and realize as part of a project of your choice. Curated evidence shows how your work was informed by investigations of context, by connections with at least two artworks by different artists, and by dialogues. Submit three files: one PDF of up to 12 screens, with no more than 2,500 words in total and the exact word count set for each section; one video of up to three minutes presenting the project artwork realized in the chosen context, with the artwork details and a short text of your finalized artistic intentions (100 words maximum); and one separate text file listing your sources. Marked by an IB examiner out of 40.' },
  { key: 'dp_va_artworks', programme: 'DP', kind: 'va_artworks', name: 'Visual Arts SL: Resolved Artworks', weighting: 'SL 40% (internal)', level: 'SL', wordLimit: null, markedBy: 'teacher', maxMark: 32, criteria: [],
    milestones: ms('Artwork 1 resolved', 'Artwork 2 resolved', 'Artwork 3 resolved', 'Artwork 4 resolved', 'Artwork 5 resolved', 'Rationale written', 'Teacher feedback', 'Final submission'),
    features: { gallery: true, selectCount: 5, rationale: true, rationaleLimit: 700 },
    guidance: 'Task 3 at Standard Level, the internal assessment. You submit five resolved artworks that show your best achievements in communicating your artistic intentions coherently, with evidence of the synthesis of concept and form and of your competence in resolving artworks. You also write a rationale that sets out your artistic intentions and the choices that informed the making of your coherent body of artworks. Submit six files: five image or video files of the artworks (a video may be up to three minutes), each with a title and details of medium and size, with up to two optional supporting images per artwork to show details or other views; and one PDF of up to two screens for the rationale, which must not exceed 700 words. Marked by your teacher out of 32 and moderated by the IB.' },
  { key: 'dp_va_artworks_hl', programme: 'DP', kind: 'va_artworks', name: 'Visual Arts HL: Selected Resolved Artworks', weighting: 'HL 40% (internal)', level: 'HL', wordLimit: null, markedBy: 'teacher', maxMark: 40, criteria: [],
    milestones: ms('At least eight works made', 'Five resolved artworks selected', 'Rationale written: how the selection realizes your intentions', 'Five artwork texts written', 'Teacher feedback', 'Final submission'),
    features: { gallery: true, selectCount: 5, selectFrom: 8, rationale: true, rationaleLimit: 700, artworkTexts: true, artworkTextLimit: 1000 },
    guidance: 'Task 3 at Higher Level, the internal assessment. You submit five selected resolved artworks, chosen from at least eight of your works, that show your best achievements in communicating your artistic intentions coherently. You write a rationale explaining how you realized your artistic intentions through the selection process, and five artwork texts that situate each selected artwork, through critical analysis, in a wider artistic context and in relation to your practice. Submit six files: five image or video files of the artworks (a video may be up to three minutes), each with a title and details of medium and size, with up to two optional supporting images per artwork; and one PDF of up to eight screens holding the rationale (no more than 700 words) and the five artwork texts (no more than 1,000 words in total). Marked by your teacher out of 40 and moderated by the IB.' },
  // ── Middle Years Programme ──
  // Personal Project: checked against a school handbook dated December 2024
  // that reproduces the current IB guide: the three criteria of 8 marks and
  // their strands, about 25 hours, the learning goal and the product, the
  // evidence of the process, and the report's formatting rules. The table of
  // maximum pages and recording minutes did not survive in that copy.
  { key: 'myp_personal_project', programme: 'MYP', kind: 'personal_project', name: 'MYP Personal Project', weighting: 'Required in MYP Year 5', wordLimit: null, markedBy: 'teacher', maxMark: 24,
    criteria: crit(['A', 'Planning', 8], ['B', 'Applying skills', 8], ['C', 'Reflecting', 8]),
    milestones: ms('Learning goal and intended product', 'Success criteria for the product', 'Action plan', 'First meeting with the supervisor', 'ATL skills applied, evidence of the process gathered', 'Second meeting with the supervisor', 'Product complete', 'Product evaluated against the success criteria', 'Reflection on the impact of the project', 'Report draft', 'Third meeting with the supervisor', 'Final report and bibliography'),
    features: { reflections: true, meetings: 3, gallery: true, researchQuestion: true },
    guidance: 'An independent project on something that personally interests you, taking about 25 hours including meetings with your supervisor. It has two linked parts: a learning goal (what you want to learn) and a product (what you want to create); both may change as you go. You set a goal, an action plan and success criteria for the product, apply approaches to learning (ATL) skills throughout and gather evidence of how you applied them, evaluate the product against your success criteria, reflect on the impact of the project, and write a report. '
      + 'It is marked on three criteria of 8 marks each, one for each section of the report. Planning: state the learning goal and how a personal interest led to it, state the product and its success criteria, and present a clear, detailed plan. Applying skills: explain how ATL skills helped you achieve the learning goal and the product. Reflecting: explain the impact of the project on you or your learning, and evaluate the product against the success criteria. '
      + 'Evidence of the process can be mind maps, lists, charts, short paragraphs, notes, timelines and action plans, annotated illustrations, photographs and sketches, up to 30 seconds of audio or video, screenshots, and self or peer feedback. Use the gallery and the reflection log for it. '
      + 'The report may be written, recorded, or both; its maximum length is set by a table in the guide that trades pages for minutes. Written pages need at least an 11-point font and 2 cm margins. The bibliography is uploaded separately and does not count towards the page limit; do not add a title page, because it would count. Marked by your supervisor and moderated by the IB.' },
  // Community Project: checked against a school handbook dated November 2024
  // that quotes the IB projects guide: the four objectives and their strands,
  // groups of up to three, the proposal for action, the process journal
  // extracts, the presentation times and what is handed in with it. The marks
  // (8 for each criterion) are from published summaries. That handbook's
  // 15 hours and groups of four are its school's own arrangements.
  { key: 'myp_community_project', programme: 'MYP', kind: 'community_project', name: 'MYP Community Project', weighting: 'MYP Year 3 or 4', wordLimit: null, markedBy: 'teacher', maxMark: 32,
    criteria: crit(['A', 'Investigating', 8], ['B', 'Planning', 8], ['C', 'Taking action', 8], ['D', 'Reflecting', 8]),
    milestones: ms('Need in a community and goal defined', 'Global context chosen', 'Research and prior learning recorded', 'Proposal for action agreed with the supervisor', 'Service as action carried out', 'Process journal extracts selected', 'Presentation prepared', 'Presentation given', 'Reflection, academic honesty form and sources handed in'),
    features: { reflections: true, meetings: 3, gallery: true, researchQuestion: true },
    guidance: 'A sustained inquiry that leads to service as action in a community, done alone or in a group of up to three. You develop awareness of a need in a community and address it through service: direct service, indirect service, advocacy or research. Choose one global context to show why the project matters. '
      + 'It is assessed on four objectives. Investigating: define a goal to address a need in a community, based on personal interests; identify relevant prior learning; show research skills. Planning: develop a proposal for action; plan and record the development of the project; show self-management. Taking action: show service as action; show thinking, communication and social skills. Reflecting: evaluate the service against the proposal; reflect on what you learned about service learning and on your approaches to learning skills. '
      + 'Keep a process journal throughout; each student keeps their own, even in a group. Select extracts from it as evidence: no more than 10 for a student working alone, or 15 for a group. Use the gallery and the reflection log for them. '
      + 'The project ends with an oral presentation: 6 to 10 minutes for one student, 10 to 14 minutes for a group, in which every member speaks. With it you hand in a completed academic honesty form for each student, the proposal for action, the process journal extracts, any visual aids, and a bibliography or list of sources.' },
  // MYP Arts and Design ePortfolios: four criteria of 8 marks each, marked by the
  // teacher and moderated by the IB. The Design criteria were confirmed in
  // published rubrics; the Arts names are those of the 2022 Arts guide (the
  // earlier guide used Knowing and understanding, Developing skills, Thinking
  // creatively, Responding).
  { key: 'myp_arts_eportfolio', programme: 'MYP', kind: 'eportfolio', name: 'MYP Arts ePortfolio', weighting: 'MYP Year 5 coursework', wordLimit: null, markedBy: 'teacher', maxMark: 32,
    criteria: crit(['A', 'Investigating', 8], ['B', 'Developing', 8], ['C', 'Creating or performing', 8], ['D', 'Evaluating', 8]),
    milestones: ms('Unit and statement of inquiry introduced', 'Investigation of artists, works or movements', 'Ideas and skills developed in the process journal', 'Artwork or performance created', 'Evaluation written', 'Draft portfolio', 'Teacher feedback', 'Final portfolio'),
    features: { gallery: true, reflections: true, researchQuestion: true },
    guidance: 'The Year 5 coursework for Visual Arts, Music, Drama, Dance, Media or Theatre: an investigation, the development of ideas and skills recorded in a process journal, a finished artwork or performance, and an evaluation. Use the gallery for artworks, recordings and journal pages. Marked by the teacher and moderated by the IB. If your school still uses the earlier criteria names, change them in the template. ' + CHECK },
  // The Design milestones follow the strands of the four criteria, in the order
  // a complete 2025 Design ePortfolio works through them.
  { key: 'myp_design_eportfolio', programme: 'MYP', kind: 'eportfolio', name: 'MYP Design ePortfolio', weighting: 'MYP Year 5 coursework', wordLimit: null, markedBy: 'teacher', maxMark: 32,
    criteria: crit(['A', 'Inquiring and analysing', 8], ['B', 'Developing ideas', 8], ['C', 'Creating the solution', 8], ['D', 'Evaluating', 8]),
    milestones: ms('A: Need for a solution explained and justified', 'A: Research plan made and research carried out', 'A: Existing products analysed', 'A: Design brief', 'B: Design specification', 'B: Range of design ideas', 'B: Chosen design presented and justified', 'B: Planning drawings', 'C: Plan for making', 'C: Solution made, with a dated record of the process', 'C: Changes to the plan justified', 'D: Testing methods designed', 'D: Solution evaluated against the specification', 'D: Improvements and impact explained', 'Teacher feedback', 'Final portfolio'),
    features: { gallery: true, reflections: true, researchQuestion: true },
    guidance: 'The Year 5 coursework for Design, following the design cycle. Inquiring and analysing: explain and justify the need for a solution to a problem for a specific client or audience, plan and carry out research, analyse existing products, and write a design brief. Developing ideas: write a design specification, develop a range of feasible ideas, present the chosen design and justify it against the specification, and make planning drawings. Creating the solution: make a logical plan, show your technical skills, follow the plan, keep a dated record of making, and justify any changes. Evaluating: design testing methods, evaluate the solution against the specification, and explain how it could be improved and its impact on the client or audience. Use the gallery for sketches, drawings, photographs of making and test results, and give every source. Marked by the teacher and moderated by the IB. ' + CHECK },
  { key: 'myp_eportfolio', programme: 'MYP', kind: 'eportfolio', name: 'MYP ePortfolio (other subjects)', weighting: 'MYP Year 5 coursework', wordLimit: null, markedBy: 'teacher', maxMark: 32,
    criteria: crit(['A', 'Criterion A', 8], ['B', 'Criterion B', 8], ['C', 'Criterion C', 8], ['D', 'Criterion D', 8]),
    milestones: ms('Unit introduced', 'Research and planning', 'Work in progress', 'Draft portfolio', 'Teacher feedback', 'Final portfolio'),
    features: { gallery: true, reflections: true },
    guidance: 'Coursework portfolio for Physical and Health Education or Language Acquisition. Rename the criteria for the subject. ' + CHECK },
]

module.exports = {
  PROGRAMMES, KINDS, PROJECT_STATUSES, MILESTONE_STATUSES, FILE_KINDS, LEVELS, MARKED_BY,
  CAS_STRANDS, CAS_OUTCOMES, CAS_STAGES, EXPERIENCE_STATUSES, COORDINATOR_ROLES, STAFF_ROLES, EE_PATHWAYS, EE_FRAMEWORKS, SEED_VERSION,
  DOC_MIME, IMAGE_MIME, MEDIA_MIME, MAX_BYTES, MAX_FILES, DEFAULT_TEMPLATES,
}
