/* eslint-disable */
/**
 * services.js — extracted from LandingPage.jsx for maintainability.
 * Edit this file when adding/updating data; it's the canonical source.
 */

export const SERVICES = [
  {
    slug: 'homeschool-at-home',
    h: 'Homeschool at Home',
    svg: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    desc: 'A qualified tutor visits your home (Nairobi) or connects via video. Structured, accredited curriculum in your own environment. Weekly lesson planning, monthly reports, parent portal. All curricula available.',
    tags: ['1-on-1 Tutor', 'Flexible Schedule', 'All Curricula', 'Written Reports'],
    seoTitle: 'In-Home Tutors in Nairobi: Homeschool at Home | Smartious',
    seoDesc: 'Structured homeschooling in Nairobi and online with qualified tutors: Cambridge IGCSE, A-Level, IB and CBC, weekly reports and a full parent portal.',
    detail: {
      tagline: 'Accredited home education, delivered by a dedicated tutor',
      summary: 'One-on-one schooling at home — a tutor visits in Nairobi, or teaches live by video anywhere.',
      overview: 'Homeschool at Home is the Smartious flagship service: a complete, accredited education delivered one-on-one in the comfort of your own home. A qualified subject teacher either visits your home in Nairobi or connects through live video, following a structured curriculum with proper lesson planning, assessment and reporting. It gives families the flexibility of home education without sacrificing academic rigour or accreditation.',
      sections: [
        { h: 'How it works', p: 'After enrolment and a placement assessment, your child is matched with a dedicated tutor for each subject. Lessons follow a weekly timetable agreed with your family. Tutors plan every lesson, set and mark work, and submit written lesson reports. A parent portal keeps you informed of progress, attendance and upcoming assessments.' },
        { h: 'Curricula available', p: 'Every curriculum Smartious offers is available through this service — Cambridge IGCSE and A-Level, the IB Diploma, Pearson Edexcel, the British National Curriculum, the American Curriculum, Kenya\'s CBC, and the Smartious Blended programme. Your child\'s pathway is built around their age, ability and goals.' },
        { h: 'Who it suits', p: 'Home education suits families who want a tailored, distraction-free learning environment, children who benefit from individual attention, and households with schedules that a conventional school cannot accommodate — including travelling and diaspora families.' },
      ],
      whySmartious: 'Smartious has delivered home education in Nairobi since 2018, building a roster of qualified, vetted subject teachers and a structured system of lesson planning, reporting and parent communication that few independent tutors can match. Families choose Smartious because home learning here is genuinely accredited, properly assessed, and backed by a real school — not informal tutoring.',
    },
  },
  {
    slug: 'learning-centre',
    h: 'Smartious Learning Centre',
    svg: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>',
    desc: 'Our supervised study centre at Diamond Plaza I Parklands Annex, 3rd Floor, Nairobi. Professional environment with peer interaction and specialist teachers on-site.',
    tags: ['Parklands & Karen West', 'Supervised', 'Science Laboratory', 'Peer Learning', 'Specialist Teachers'],
    seoTitle: 'Homeschooling Centre in Nairobi, Kenya | Parklands & Karen',
    seoDesc: 'Homeschool learning centre in Parklands and Karen, Nairobi: supervised study, specialist teachers and a modern science lab for hands-on practicals.',
    detail: {
      tagline: 'A supervised study centre in the heart of Parklands',
      summary: 'In-centre learning at Diamond Plaza I Parklands Annex — specialist teachers and a focused, professional environment.',
      overview: 'The Smartious Learning Centre offers homeschooling families a professional, supervised study environment outside the home. Located at Diamond Plaza I Parklands Annex (3rd Floor), Nairobi, the centre brings students together for structured learning with specialist teachers on-site — combining the individual attention of homeschooling with the focus and social interaction of a dedicated learning space.',
      sections: [
        { h: 'The environment', p: 'The centre provides a calm, well-equipped study setting designed for concentration and learning. Students work with specialist teachers across subjects, with supervision throughout the day. It removes the distractions of learning at home while keeping class sizes small and attention personal.' },
        { h: 'Peer interaction', p: 'A key benefit of the centre is structured peer learning. Students interact with others on similar pathways, building the social confidence and collaboration skills that fully isolated home study can lack — without the crowding of a conventional classroom.' },
        { h: 'Who it suits', p: 'The Learning Centre suits Nairobi families who want the structure of homeschooling but prefer their child learn outside the home, students who focus better in a dedicated environment, and parents who value the social dimension of in-person learning.' },
        { h: 'A modern science laboratory', p: 'Science at the centre is hands-on. The laboratory has white work benches, a sink and storage, and the equipment that real practical work needs: a compound microscope, digital balances, Bunsen burners, retort stands with burettes and clamps, beakers, conical flasks, measuring cylinders and test tubes, pipette fillers, wash bottles, indicator solutions and universal indicator paper with its colour chart, and meters and components for electrical circuits. Students carry out the practicals their courses assess, such as titrations, rates of reaction, food tests, microscopy, osmosis, density and circuits, and record, graph and write up their results under a teacher\'s supervision. Students learning online practise the same experiments in the Smartious Virtual Lab, so the two fit together.' },
        { h: 'Two centres in Nairobi', p: 'The head office and learning centre is at Diamond Plaza I Parklands Annex, 3rd Floor. The second centre is in Karen West, on Mokoyeti Road past Galleria Mall, with small classrooms and a garden for breaks. Families choose the centre closer to home, and visits can be arranged through admissions on +254 745 021 212.' },
      ],
      whySmartious: 'Few homeschool providers in Nairobi operate a genuine, supervised learning centre with specialist teachers on-site. The Smartious centre at Parklands gives families a real physical home for their child\'s education — a professional middle ground between home tutoring and conventional school that Smartious is uniquely positioned to offer.',
      // Photographs of the centres (frontend/public/centre). Shown on the
      // page and in the static HTML; width/height avoid layout shift.
      photos: [
        { src: '/centre/smartious-science-laboratory.webp', w: 1400, h: 1050, alt: 'The Smartious science laboratory: benches with a microscope, digital balances, Bunsen burners, a burette on a retort stand, glassware and indicator solutions', caption: 'The science laboratory: microscope, digital balances, burners, titration and electrical equipment.' },
        { src: '/centre/smartious-parklands-centre-corridor.webp', w: 1400, h: 1050, alt: 'The Smartious learning centre entrance at Diamond Plaza I Parklands Annex, 3rd floor, Nairobi', caption: 'Diamond Plaza I Parklands Annex, 3rd floor: the head office and learning centre.' },
        { src: '/centre/smartious-classroom.webp', w: 1280, h: 960, alt: 'A quiet small-group classroom at a Smartious centre in Nairobi', caption: 'A small-group classroom: quiet, bright and set up for focused work.' },
        { src: '/centre/smartious-karen-west-centre-gate.webp', w: 752, h: 1000, alt: 'The gate of the Smartious Karen West centre on Mokoyeti Road, Nairobi', caption: 'Karen West centre, Mokoyeti Road, past Galleria Mall.' },
        { src: '/centre/smartious-karen-west-centre-garden.webp', w: 1000, h: 750, alt: 'A shaded garden table for study breaks at the Smartious Karen West centre', caption: 'The garden at Karen West: space to take a break outdoors.' },
      ],
    },
  },
  {
    slug: 'virtual-classroom',
    h: 'Our Virtual Classroom',
    svg: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M6 13l3-4 3 3 2-2 4 3"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
    desc: 'The Smartious live classroom: a real teacher on video, a shared whiteboard with maths instruments, practical science simulations, chat and raise-hand, and a Data Saver for weak internet.',
    tags: ['Live Teacher', 'Interactive Whiteboard', 'Science Simulations', 'Data Saver', 'Laptop or Desktop'],
    seoTitle: 'Inside Our Virtual Classroom | Live Online Lessons — Smartious',
    seoDesc: 'See how Smartious live online lessons work: a real teacher on video, a shared whiteboard, science simulations, chat, and a Data Saver for slow internet.',
    detail: {
      tagline: 'A real learning experience, designed by Smartious for learners anywhere',
      summary: 'Our own live classroom, built for small groups: a real teacher, a shared whiteboard, practicals on screen, and a connection that copes with slow internet.',
      overview: 'Every Smartious lesson takes place in our own virtual classroom, built by Smartious for teaching rather than borrowed from a meeting app. Students join from a laptop or desktop browser, with nothing to install. They see and hear a qualified teacher in real time, work on the same whiteboard, run science practicals on screen, ask questions in chat or by raising a hand, and get homework the moment the lesson ends. Classes are small (4-6 students), so every student is seen and heard.',
      sections: [
        { h: 'A live teacher, not a video', p: 'Every lesson is taught live. Students see and hear their teacher, and the teacher sees and hears them, so questions are answered on the spot and nobody hides at the back. Students raise a hand, unmute to speak, or type in the class chat, and the teacher can see who is present, who is speaking and who needs help.' },
        { h: 'A whiteboard everyone shares', p: 'The whiteboard is the centre of the lesson. The teacher writes, draws and solves problems on it with pen, shapes, text and colours, and can let students write on it too, or lock it while explaining. It has a ruler, a protractor and a compass for geometry and construction questions, and the teacher can put a picture or a page from the Smartious Library straight onto the board to work through it together. Students who join late see everything already written.' },
        { h: 'Science practicals on screen', p: 'Practical work does not stop online. The classroom opens Smartious practical simulations, including vernier callipers, food tests, an acid-base titration taken through to the calculation, and an electricity practical where students build the circuit and take readings, alongside science simulations from PhET at the University of Colorado for physics, chemistry and biology. Each student runs their own copy, so everyone practises rather than just watching.' },
        { h: 'Screen sharing and presentations', p: 'Teachers share their screen, with sound when they play a video, and the classroom switches every student to the presentation view automatically. A meeting view shows everyone together for discussions, assemblies and club sessions.' },
        { h: 'Built for slow and unreliable internet', p: 'Many of our families live where the internet is slow or drops. The classroom always gives the teacher\'s voice and the whiteboard priority over video. Data Saver sends your own camera smaller, stops downloading other students\' cameras, and keeps the teacher\'s video at low quality; it switches on by itself when a connection stays weak, and anyone can turn it on with one tap. Each video tile shows a connection light, the classroom names who has slow internet so nobody wonders whose side it is, and if a connection drops, it reconnects automatically while the student stays on the page.' },
        { h: 'Lessons recorded, homework sent', p: 'Lessons can be recorded so students can watch them again for revision. When the teacher closes the lesson, the homework for that lesson goes to each student automatically, and parents see attendance and weekly reports in the parent portal.' },
        { h: 'What you need', p: 'A laptop or desktop computer with a recent Chrome, Edge, Firefox or Safari browser, a webcam and microphone (most laptops have both), and headphones if possible. A steady connection of 1 Mbps or more is comfortable; with Data Saver on, a lesson works on much less, because voice and the whiteboard use very little data.' },
      ],
      whySmartious: 'Most online schools teach through a general meeting app. Smartious built its own classroom for teaching: a whiteboard with real maths instruments, practical simulations, small live groups, automatic homework, and a Data Saver designed for the connections our families actually have.',
      photos: [
        { src: '/classroom/smartious-virtual-classroom.webp', w: 1280, h: 720, alt: 'A student in a Smartious live lesson on a laptop, with the teacher on video and a biology whiteboard on natural selection, shown larger on a screen behind', caption: 'A live Biology lesson on natural selection: the teacher on video, the shared whiteboard, and class tools in one screen.' },
      ],
    },
  },
  {
    slug: 'virtual-school',
    h: 'Virtual School (Online)',
    svg: '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
    desc: '100% online — available worldwide. Live weekly classes, full recorded library, interactive quizzes, mock exams and real-time parent dashboards. Mshauri AI included.',
    tags: ['Global Access', 'Live + Recorded', 'Mshauri AI', 'Parent Dashboard'],
    seoTitle: 'Online School for Diaspora Families | Virtual Homeschooling — Smartious',
    seoDesc: 'Smartious Virtual School — 100% online education for families worldwide. Live classes, recorded lessons, mock exams and the Mshauri AI tutor, with Cambridge, IB and Edexcel curricula.',
    detail: {
      tagline: 'A complete online school, available anywhere in the world',
      summary: '100% online schooling with live classes and recorded lessons — built for diaspora and internationally mobile families.',
      overview: 'Smartious Virtual School is a fully online education, delivered to families wherever they are in the world. It combines live, scheduled classes with a complete library of recorded lessons, interactive practice, regular assessment, and real-time progress dashboards for parents. For African diaspora families in the UK, the UAE, the USA and Canada, it offers a genuine school experience with no geographic limit.',
      sections: [
        { h: 'Live and recorded learning', p: 'Students attend live online classes on a weekly timetable and have unlimited access to a recorded lesson library for revision and catch-up. This blend means learning continues across time zones and around travel — nothing is missed.' },
        { h: 'Assessment and the Mshauri AI tutor', p: 'The Virtual School includes interactive quizzes, regular mock examinations with proper marking, and access to Mshauri, the Smartious AI tutor, for revision support at any hour. Parents follow everything through a real-time dashboard.' },
        { h: 'Who it suits', p: 'Virtual School suits diaspora and expatriate families who want an African-rooted, internationally-accredited education, families who move frequently, and any household, anywhere, that wants a complete online school rather than piecemeal online lessons.' },
      ],
      whySmartious: 'Smartious built its Virtual School specifically for diaspora African families — combining internationally-recognised curricula, live teaching, and the Mshauri AI tutor in one platform. It is not a loose collection of online lessons but a structured, accredited online school, designed and run from Nairobi for families who want exactly that connection.',
    },
  },
  {
    slug: 'private-tuition',
    h: 'Private Tuition',
    svg: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    desc: 'One-on-one expert tuition for any subject, any level, any curriculum — online worldwide or home visits in Nairobi. Tutors bring all materials and submit session notes.',
    tags: ['Any Subject', 'Online or Home Visit', 'Specialist Tutors', 'Session Notes'],
    seoTitle: 'Private Tutors in Nairobi & Online | One-on-One Tuition — Smartious',
    seoDesc: 'Smartious private tuition — one-on-one expert tutors for any subject and curriculum, online worldwide or home visits in Nairobi. IGCSE, A-Level, IB, KCSE and more.',
    detail: {
      tagline: 'Expert one-on-one tuition, in any subject, at any level',
      summary: 'Specialist private tutors — online worldwide or visiting your home in Nairobi.',
      overview: 'Smartious Private Tuition provides focused, one-on-one teaching in any subject, for any level and any curriculum. Whether a student needs to strengthen a weak area, prepare intensively for an examination, or study a subject not offered at their school, a specialist tutor works with them directly — online from anywhere in the world, or in person at home in Nairobi.',
      sections: [
        { h: 'How it works', p: 'Tell us the subject, level and goal, and Smartious matches a specialist tutor. Sessions are booked flexibly around your schedule. Tutors prepare every session, bring or share all materials, and submit a written note after each lesson so parents see exactly what was covered.' },
        { h: 'Subjects and curricula', p: 'Tuition is available across all curricula Smartious supports and every core and optional subject — from primary literacy and numeracy to A-Level Further Mathematics, IB sciences and KCSE preparation. Rates are confirmed at enrolment based on level.' },
        { h: 'Who it suits', p: 'Private tuition suits students who need targeted help in specific subjects, those preparing for important examinations, learners studying a subject independently, and families who want supplementary support alongside school or homeschooling.' },
      ],
      whySmartious: 'Smartious tuition is delivered by vetted, specialist teachers — not generalist tutors — and is backed by the same lesson-planning, materials and written-reporting standards as the full school programmes. Families get the accountability of a real school behind every private session, whether online or at home in Nairobi.',
    },
  },
  {
    slug: 'mshauri-ai',
    h: 'Mshauri AI Tutor',
    svg: '<rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/>',
    desc: 'Mshauri is the Smartious AI tutor — available 24/7 in English and Swahili. Uses the Socratic method: guiding questions, not direct answers. Creates study plans, flashcards, quizzes and lesson summaries.',
    tags: ['24/7 Available', 'English & Swahili', 'Socratic Method', 'Study Tools'],
    seoTitle: 'Mshauri — AI Tutor for Students in English & Swahili | Smartious',
    seoDesc: 'Mshauri is the Smartious AI tutor — available 24/7 in English and Swahili, using guided Socratic questioning to help students revise, with study plans, flashcards and quizzes.',
    detail: {
      tagline: 'A 24/7 AI study companion, in English and Swahili',
      summary: 'The Smartious AI tutor — guided revision support, any hour, in English and Swahili.',
      overview: 'Mshauri is the Smartious AI tutor, available to students at any hour of the day. Rather than simply handing out answers, Mshauri uses the Socratic method — asking guiding questions that lead students to understand a concept themselves. It supports revision, builds study materials, and gives students a patient, always-available learning companion in both English and Swahili.',
      sections: [
        { h: 'How Mshauri teaches', p: 'Mshauri is built to guide, not to shortcut learning. When a student is stuck, it asks questions, offers hints, and works through reasoning step by step — the way a good tutor does. This develops genuine understanding rather than dependence on supplied answers.' },
        { h: 'Study tools', p: 'Beyond answering questions, Mshauri creates personalised study plans, generates flashcards and practice quizzes, and produces clear summaries of lessons and topics — turning revision from a vague task into a structured one.' },
        { h: 'Who it suits', p: 'Mshauri supports every Smartious student as a revision aid between lessons. It is especially valuable for independent learners, students revising for examinations, and anyone who benefits from being able to ask for help at any time, day or night.' },
      ],
      whySmartious: 'Mshauri is not a generic chatbot bolted onto a website — it is a purpose-built tutor, designed around sound teaching method and available bilingually in English and Swahili for the students Smartious serves. It is included with Smartious programmes as part of a genuinely modern, AI-literate education.',
    },
  },
  {
    slug: 'exam-preparation',
    h: 'Exam Preparation',
    svg: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    desc: 'Intensive preparation for IGCSE, Cambridge A-Level, IB, KCSE, SAT, ACT and Edexcel. Full past paper library, official marking schemes, weekly mock exams with expert marking.',
    tags: ['Past Papers', 'Mock Exams', 'Expert Marking', 'All Major Exams'],
    seoTitle: 'IGCSE, A-Level & IB Exam Preparation | Past Papers & Mocks — Smartious',
    seoDesc: 'Smartious exam preparation — intensive coaching for IGCSE, A-Level, IB, KCSE, SAT and ACT, with a full past paper library, official marking schemes and weekly mock exams.',
    detail: {
      tagline: 'Intensive, exam-focused coaching for every major qualification',
      summary: 'Targeted preparation for IGCSE, A-Level, IB, KCSE, SAT and ACT — past papers, mocks and expert marking.',
      overview: 'Smartious Exam Preparation is a focused, intensive service for students approaching major examinations. It concentrates on exam technique, past paper practice and realistic mock examinations — the specific work that turns subject knowledge into strong results. It covers IGCSE, Cambridge A-Level, the IB, Kenya\'s KCSE, and the SAT and ACT.',
      sections: [
        { h: 'How it works', p: 'Preparation centres on practice and feedback. Students work through an extensive past paper library, sit weekly mock examinations under timed conditions, and receive expert marking against official mark schemes — with clear analysis of where marks are won and lost.' },
        { h: 'Exam technique', p: 'Beyond content, the service drills the skills examiners reward: reading questions precisely, structuring answers, managing time, and showing working. Each student\'s weak areas are identified and targeted directly.' },
        { h: 'Who it suits', p: 'Exam Preparation suits students in their final examination year, those resitting to improve a grade, and any learner who knows their subject but wants to sharpen performance under exam conditions.' },
      ],
      whySmartious: 'Smartious exam preparation is built on a deep library of past papers and official marking schemes, and is delivered by teachers who know how each examination is marked. Students are coached not just in their subjects but in the precise craft of the exam — which is what separates a good grade from a great one.',
    },
  },
]
