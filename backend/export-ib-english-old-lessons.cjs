/**
 * export-ib-english-old-lessons.cjs
 * ============================================================
 * READ ONLY. Lists every IB subject whose name contains "English" and, for each one, dumps the
 * spine, every live lesson and the classes (with recordings) to one JSON file, so the
 * old-lesson -> new-lesson mapping for the IB English A: Language and Literature notes import
 * can be reviewed in full. find/count queries only: no insert, update, delete or index change.
 *
 * Usage (Render shell, from backend/):
 *   node export-ib-english-old-lessons.cjs                 # writes /tmp/ib_english_old_lessons.json
 *   OUT=/tmp/x.json SUBJECT_ID=<id>[,<id>] node export-ib-english-old-lessons.cjs
 */
'use strict';

const fs = require('fs');

const env = (k) => String(process.env[k] || '').trim();
const sid = (x) => String(x);
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function main() {
  require('dotenv').config();
  const mongoose = require('mongoose');
  const Subject = require('./src/models/Subject');
  const SyllabusTopic = require('./src/models/SyllabusTopic');
  const Lesson = require('./src/models/Lesson');
  const LiveClass = require('./src/models/LiveClass');
  const TimetableEntry = require('./src/models/TimetableEntry');

  const uri = env('MONGODB_URI');
  if (!uri) throw new Error('MONGODB_URI is not set.');
  await mongoose.connect(uri);
  console.log('Connected to Mongo (read only).');

  try {
    let subjects;
    if (env('SUBJECT_ID')) subjects = await Subject.find({ _id: { $in: env('SUBJECT_ID').split(',').map((x) => x.trim()).filter(Boolean) } }).lean();
    else subjects = await Subject.find({ curriculum: { $in: ['IBDP', 'IB'] }, subjectName: /english/i }).lean();
    if (!subjects.length) throw new Error('No IB subject with "English" in its name was found.');
    const all = [];
    for (const subject of subjects) {
    console.log(`\nSubject: ${subject.subjectName} (${subject.curriculum}) ${subject._id}`);

    const topics = await SyllabusTopic.find({ subjectId: subject._id }).sort({ topicOrder: 1 }).lean();
    const spine = topics.map((t) => ({
      topicName: t.topic || '', code: t.code || '',
      subtopics: (t.subtopics || []).map((s) => ({ code: s.code || '', name: s.name || '' })),
    }));

    const lessons = await Lesson.collection.find({ subjectId: subject._id }).sort({ order: 1, _id: 1 }).toArray();
    const out = lessons.map((d) => {
      const vids = (d.videos || []).map((v) => ({
        source: v.source || '', title: v.title || '', embedId: v.embedId || '', r2Url: v.r2Url || '', durationMins: v.durationMins || 0,
      }));
      const yt = d.videoEmbedId || '';
      return {
        id: sid(d._id),
        order: d.order,
        title: d.title || '',
        subtopicName: String(d.subtopicName || '').trim(),
        status: d.status || '',
        hasNotesPdf: !!(d.notesPdfUrl || d.notesPdfPublicId),
        videoEmbedId: yt,
        videoUrl: d.videoUrl || '',
        videos: vids,
        videoCount: vids.length + (yt && !vids.some((v) => v.embedId === yt) ? 1 : 0) + (!yt && d.videoUrl ? 1 : 0),
        hasVideo: !!(yt || d.videoUrl || vids.length),
        hasRecording: vids.some((v) => v.source === 'recording'),
        teacherId: d.teacherId ? sid(d.teacherId) : null,
      };
    });

    // Class recordings (what the importer would attach to lessons as videos), by stamped subtopic.
    const entries = await TimetableEntry.find({ subjectId: subject._id }).select('_id').lean();
    const classes = await LiveClass.find({
      $or: [
        { timetableEntryId: { $in: entries.map((e) => e._id) } },
        { subject: new RegExp('^\\s*' + escRe(subject.subjectName) + '\\s*$', 'i'), curriculum: subject.curriculum },
      ],
    }).select('title scheduledAt status syllabusTopicName syllabusSubtopicName preparationLessonId recordings').lean();
    const classRows = classes.map((c) => ({
      id: sid(c._id), title: c.title || '', scheduledAt: c.scheduledAt || null, status: c.status || '',
      syllabusTopicName: c.syllabusTopicName || '', syllabusSubtopicName: c.syllabusSubtopicName || '',
      preparationLessonId: c.preparationLessonId ? sid(c.preparationLessonId) : null,
      recordings: (c.recordings || []).length,
      featuredRecordings: (c.recordings || []).filter((r) => r.featured && r.url).length,
    }));

    const by = (f) => out.filter(f).length;
    console.log(`  Spine topics: ${spine.length}; subtopics: ${spine.reduce((a, t) => a + t.subtopics.length, 0)}`);
    console.log(`  Lessons: ${out.length} (published ${by((l) => l.status === 'published')}, draft ${by((l) => l.status === 'draft')}); with any video: ${by((l) => l.hasVideo)}; with notes PDF: ${by((l) => l.hasNotesPdf)}`);
    console.log(`  Classes: ${classRows.length}; with featured recordings: ${classRows.filter((c) => c.featuredRecordings).length}`);
    all.push({ subject: { id: sid(subject._id), subjectName: subject.subjectName, curriculum: subject.curriculum, grades: subject.grades || subject.gradeLevels || null }, spine, lessons: out, classes: classRows });
    }

    const file = env('OUT') || '/tmp/ib_english_old_lessons.json';
    fs.writeFileSync(file, JSON.stringify({ exportedAt: new Date().toISOString(), subjects: all }, null, 1));
    console.log(`\nWrote ${file}`);
    console.log('Next: gzip -c ' + file + ' | base64 -w0   and send the output back.');
  } finally {
    await mongoose.disconnect();
  }
}

main().then(() => process.exit(0), (e) => { console.error('FAILED: ' + e.message); process.exit(1); });
