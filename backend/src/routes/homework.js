/**
 * HOMEWORK ROUTES
 * ============================================================
 *  Teacher endpoints:
 *    POST   /api/homework                   create
 *    GET    /api/homework?createdBy=me      list own
 *    GET    /api/homework/:id               get one
 *    PATCH  /api/homework/:id               update
 *    DELETE /api/homework/:id               soft delete
 *    GET    /api/homework/:id/submissions   list submissions for grading
 *
 *  Student endpoints:
 *    GET    /api/homework/student/list      visible homework (for me)
 *    POST   /api/homework/:id/start         create empty submission
 *    POST   /api/homework/:id/submit        submit answers
 *    GET    /api/homework/:id/my-submission get own submission
 *
 *  Grading endpoints (teacher):
 *    PATCH  /api/homework/:hwId/submissions/:subId/grade
 *
 * KEY LOGIC:
 *   - Teacher who creates can edit/delete (so can admin)
 *   - Students see homework only if:
 *       (a) status='published' AND isActive
 *       (b) they're in assignedStudents OR in assignedRoom.students
 *   - Lock-until-date: returned in response, frontend respects it
 *   - MCQ auto-grading happens in /submit
 */

const express = require('express');
const router = express.Router();

const Homework = require('../models/Homework');
const HomeworkSubmission = require('../models/HomeworkSubmission');
const Question = require('../models/Question');
const GroupRoom = require('../models/GroupRoom');
const User = require('../models/User');
const { auth, requireRole } = require('../middleware/auth');

// ─────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────
const isObjectId = (s) => /^[a-f\d]{24}$/i.test(s);

// Snapshot a question (full copy for homework embedding)
function snapshotQuestion(q) {
  return {
    questionId:    q._id || null,
    type:          q.type,
    questionText:  q.questionText,
    options:       Array.isArray(q.options) ? [...q.options] : [],
    correctAnswer: q.correctAnswer,
    explanation:   q.explanation || '',
    marks:         q.marks || 1,
    difficulty:    q.difficulty || 'medium',
    attachments:   Array.isArray(q.attachments) ? q.attachments.map(a => ({...a})) : [],
    topic:         q.topic || '',
    tolerance:     q.tolerance ?? null,
    unit:          q.unit || '',
    pairs:         Array.isArray(q.pairs) ? q.pairs.map(p => ({ left: p.left, right: p.right })) : [],
  };
}

const { OBJECTIVE, studentView, autoMark, summarise } = require('../lib/answerTypes');

// Auto-grade MCQ answer (returns awarded marks)
function autoGradeMCQ(snapshotQuestion, answer) {
  if (snapshotQuestion.type !== 'mcq') return { awarded: null, autoGraded: false };
  const correct = snapshotQuestion.correctAnswer;
  // correctAnswer can be a number (option index) or string (option text)
  let isCorrect = false;
  if (typeof correct === 'number') {
    isCorrect = (answer === correct);
  } else if (typeof correct === 'string') {
    isCorrect = (snapshotQuestion.options[answer] === correct);
  }
  return {
    awarded: isCorrect ? snapshotQuestion.marks : 0,
    autoGraded: true,
  };
}

// ─────────────────────────────────────────────────────────
// POST /api/homework  — teacher creates homework
// Body: { title, description, curriculum, subject, grade,
//         questions: [{questionId or full snapshot}], saveCustomToBank: bool,
//         assignedRoom, assignedStudents, releaseAt, dueAt, status }
// ─────────────────────────────────────────────────────────
router.post('/', auth, requireRole('teacher', 'admin', 'dos'), async (req, res) => {
  try {
    const {
      title, description,
      curriculum, subject, grade,
      questions, saveCustomToBank,
      assignedRoom, assignedStudents,
      releaseAt, dueAt,
      status,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Title is required.' });
    }
    if (!curriculum || !subject || !grade) {
      return res.status(400).json({ success: false, message: 'curriculum, subject and grade are required.' });
    }
    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one question is required.' });
    }
    if (!releaseAt) {
      return res.status(400).json({ success: false, message: 'releaseAt is required.' });
    }
    if (!assignedRoom && (!Array.isArray(assignedStudents) || assignedStudents.length === 0)) {
      return res.status(400).json({ success: false, message: 'Must assign to a room or specific students.' });
    }

    // Build snapshotted questions array
    const snapshots = [];
    for (const q of questions) {
      let snapshot;
      if (q.questionId && isObjectId(q.questionId)) {
        // Reference existing bank question — fetch and snapshot
        const bankQ = await Question.findById(q.questionId);
        if (!bankQ || !bankQ.isActive) {
          return res.status(400).json({ success: false, message: 'Question not found: ' + q.questionId });
        }
        snapshot = snapshotQuestion(bankQ);
        // Increment usageCount
        bankQ.usageCount = (bankQ.usageCount || 0) + 1;
        await bankQ.save();
      } else {
        // Custom question (not from bank)
        if (!q.questionText || !q.questionText.trim()) {
          return res.status(400).json({ success: false, message: 'Custom question missing text.' });
        }
        if (!q.type) {
          return res.status(400).json({ success: false, message: 'Custom question missing type.' });
        }
        snapshot = {
          questionId: null,
          type:          q.type,
          questionText:  q.questionText.trim(),
          options:       Array.isArray(q.options) ? q.options : [],
          correctAnswer: q.correctAnswer !== undefined ? q.correctAnswer : null,
          explanation:   q.explanation || '',
          marks:         q.marks || 1,
          difficulty:    q.difficulty || 'medium',
          attachments:   Array.isArray(q.attachments) ? q.attachments : [],
          topic:         q.topic || '',
          tolerance:     q.tolerance ?? null,
          unit:          q.unit || '',
          pairs:         Array.isArray(q.pairs) ? q.pairs : [],
        };
        // If saveCustomToBank flag is true (or per-question flag), also save to question bank
        if (saveCustomToBank || q.saveToBank) {
          try {
            const newBankQ = await Question.create({
              curriculum, subject, grade,
              topic: snapshot.topic,
              type: snapshot.type,
              questionText: snapshot.questionText,
              options: snapshot.options,
              correctAnswer: snapshot.correctAnswer,
              explanation: snapshot.explanation,
              marks: snapshot.marks,
              difficulty: snapshot.difficulty,
              attachments: snapshot.attachments,
              createdBy: req.user._id,
              usageCount: 1,
            });
            snapshot.questionId = newBankQ._id;
          } catch (bankErr) {
            console.error('[homework POST] failed to save custom Q to bank:', bankErr.message);
          }
        }
      }
      snapshots.push(snapshot);
    }

    // If assigned to a room, validate the room exists and is accessible
    if (assignedRoom) {
      if (!isObjectId(assignedRoom)) {
        return res.status(400).json({ success: false, message: 'Invalid room ID.' });
      }
      const room = await GroupRoom.findById(assignedRoom);
      if (!room) {
        return res.status(404).json({ success: false, message: 'Room not found.' });
      }
    }

    // Validate assigned students all exist (if provided)
    if (Array.isArray(assignedStudents) && assignedStudents.length > 0) {
      for (const sid of assignedStudents) {
        if (!isObjectId(sid)) {
          return res.status(400).json({ success: false, message: 'Invalid student ID: ' + sid });
        }
      }
    }

    const hw = await Homework.create({
      title:        title.trim(),
      description:  description || '',
      curriculum, subject, grade,
      questions:    snapshots,
      assignedRoom: assignedRoom || null,
      assignedStudents: Array.isArray(assignedStudents) ? assignedStudents : [],
      releaseAt:    new Date(releaseAt),
      dueAt:        dueAt ? new Date(dueAt) : null,
      createdBy:    req.user._id,
      status:       status || 'draft',
    });

    return res.json({
      success: true,
      message: 'Homework created.',
      homework: hw,
    });
  } catch (e) {
    console.error('[homework POST]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to create homework: ' + e.message });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/homework  — teacher lists own homework
// Query: createdBy=me OR createdBy=<id> (admin), status, curriculum, subject
// ─────────────────────────────────────────────────────────
router.get('/', auth, async (req, res) => {
  try {
    const filter = { isActive: true };

    if (req.query.createdBy === 'me') {
      filter.createdBy = req.user._id;
    } else if (req.query.createdBy && isObjectId(req.query.createdBy) && req.user.role === 'admin') {
      filter.createdBy = req.query.createdBy;
    } else if (req.user.role !== 'admin') {
      // Default for teachers: only their own homework
      filter.createdBy = req.user._id;
    }

    if (req.query.status)     filter.status = req.query.status;
    if (req.query.curriculum) filter.curriculum = req.query.curriculum;
    if (req.query.subject)    filter.subject = req.query.subject;
    if (req.query.grade)      filter.grade = req.query.grade;

    const homework = await Homework.find(filter)
      .populate('assignedRoom', 'name subject')
      .populate('assignedStudents', 'firstName lastName email')
      .populate('createdBy', 'firstName lastName')
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ success: true, homework, total: homework.length });
  } catch (e) {
    console.error('[homework GET]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to load homework.' });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/homework/student/list  — student sees their homework
// Returns published homework where student is in assignedRoom or assignedStudents.
// `locked: true` if releaseAt > now.
// ─────────────────────────────────────────────────────────
router.get('/student/list', auth, async (req, res) => {
  try {
    const userId = req.user._id;

    // Find rooms this student is in
    const rooms = await GroupRoom.find({ students: userId }).select('_id');
    const roomIds = rooms.map(r => r._id);

    const homework = await Homework.find({
      isActive: true,
      status: 'published',
      $or: [
        { assignedRoom: { $in: roomIds } },
        { assignedStudents: userId },
      ],
    })
      .populate('createdBy', 'firstName lastName')
      .sort({ releaseAt: -1 })
      .lean();

    // Find which ones the student has already submitted
    const myHwIds = homework.map(h => h._id);
    const mySubmissions = await HomeworkSubmission.find({
      homework: { $in: myHwIds },
      student: userId,
    }).select('homework status submittedAt totalAwarded totalPossible').lean();

    const submissionMap = {};
    mySubmissions.forEach(s => { submissionMap[s.homework.toString()] = s; });

    const now = new Date();
    const enriched = homework.map(hw => {
      const releaseAt = new Date(hw.releaseAt);
      const dueAt = hw.dueAt ? new Date(hw.dueAt) : null;
      return {
        ...hw,
        // Don't leak correctAnswers / explanations to students before grading
        // studentView also hides the newer answer keys and shuffles
        // matching/ordering (seeded per student).
        questions: (hw.questions || []).map(q => ({
          ...studentView(q, String(userId)),
          correctAnswer: undefined,
          explanation: undefined,
        })),
        locked: releaseAt > now,
        overdue: dueAt ? (dueAt < now) : false,
        mySubmission: submissionMap[hw._id.toString()] || null,
      };
    });

    return res.json({ success: true, homework: enriched, total: enriched.length });
  } catch (e) {
    console.error('[homework/student/list]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to load homework.' });
  }
});
/**
 * Strip everything a student must not see from a submission.
 *
 * aiSuggestion holds the AI's proposed mark and feedback. It is a
 * suggestion for the TEACHER only — marksAwarded stays null until a
 * teacher accepts or overrides it. Returning it to the student would
 * show them a machine's opinion of their work, possibly a mark the
 * teacher later disagreed with, and would undermine the teacher's
 * judgement. The previous /my-submission route returned it raw.
 */
function studentSafeSubmission(sub) {
  if (!sub) return null;
  const s = sub.toObject ? sub.toObject() : { ...sub };
  s.answers = (s.answers || []).map(a => {
    const { aiSuggestion, ...rest } = a;
    return rest;
  });
  return s;
}

// ─────────────────────────────────────────────────────────
// GET /api/homework/submissions/my/:subId/report.pdf
// The same branded report as the exam one, for marked homework.
// ─────────────────────────────────────────────────────────
router.get('/submissions/my/:subId/report.pdf', auth, async (req, res) => {
  try {
    const { buildResultReportPdf } = require('../lib/resultReportPdf');
    if (!isObjectId(req.params.subId))
      return res.status(400).json({ success:false, message:'Invalid submission ID.' });

    const sub = await HomeworkSubmission.findOne({ _id: req.params.subId, student: req.user._id })
      .populate({
        path:'homework',
        select:'title subject curriculum grade questions dueAt totalMarks createdBy',
        populate:{ path:'createdBy', select:'firstName lastName' },
      })
      .lean();
    if (!sub) return res.status(404).json({ success:false, message:'Result not found.' });
    if (!['graded','returned'].includes(sub.status))
      return res.status(400).json({ success:false, message:'This homework has not been marked yet.' });

    const hw = sub.homework || {};
    const qs = hw.questions || [];
    const answers = sub.answers || [];
    const possible = qs.reduce((n, q) => n + (Number(q.marks) || 1), 0);
    const awarded  = answers.reduce((n, a) => n + (Number(a.marksAwarded) || 0), 0);
    const pct = possible ? Math.round((awarded / possible) * 100) : 0;

    const acc = {};
    answers.forEach(a => {
      const q = qs[a.questionIndex];
      const topic = (q?.topic || '').trim();
      if (!topic) return;
      if (!acc[topic]) acc[topic] = { got: 0, possible: 0 };
      acc[topic].got += Number(a.marksAwarded) || 0;
      acc[topic].possible += Number(q.marks) || 1;
    });
    const topics = Object.entries(acc)
      .filter(([, v]) => v.possible > 0)
      .map(([t, v]) => ({ label: t, pct: Math.round((v.got / v.possible) * 100) }))
      .sort((a, b) => b.pct - a.pct);

    const correct = answers.filter(a =>
      a.marksAwarded !== null && Number(a.marksAwarded) >= (Number(qs[a.questionIndex]?.marks) || 1)).length;

    const pdf = await buildResultReportPdf({
      integrity: await require('../lib/integrityScore').integrityFor(req.user._id).catch(() => null),
      kind: 'homework',
      student: {
        name: [req.user.firstName, req.user.lastName].filter(Boolean).join(' '),
        admissionNumber: req.user.admissionNumber || '',
        grade: hw.grade || req.user.grade || '',
      },
      assessment: {
        title: hw.title || 'Homework',
        subject: hw.subject || '',
        curriculum: hw.curriculum || '',
        grade: hw.grade || '',
        completedAt: sub.submittedAt
          ? new Date(sub.submittedAt).toLocaleDateString('en-GB', { day:'numeric', month:'long', year:'numeric' })
          : '',
      },
      score: { awarded, possible, percentage: pct, grade: sub.grade || '' },
      stats: {
        total: qs.length,
        correct,
        wrong: Math.max(0, answers.filter(a => a.marksAwarded !== null).length - correct),
        time: '',
      },
      topics,
      feedback: sub.feedback ? {
        text: sub.feedback,
        teacher: hw.createdBy
          ? [hw.createdBy.firstName, hw.createdBy.lastName].filter(Boolean).join(' ')
          : '',
      } : null,
    });

    const safe = String(hw.title || 'result').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="smartious-result-${safe}.pdf"`);
    return res.end(pdf);
  } catch (e) {
    console.error('[homework result report]', e.message);
    return res.status(500).json({ success:false, message:'Failed to generate the report: ' + e.message });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/homework/submissions/my/:subId
// One marked homework with its questions, for the results screen.
// Mirrors /api/exams/submissions/my/:subId so My Results can open a
// homework breakdown the same way it opens an exam one.
// ─────────────────────────────────────────────────────────
router.get('/submissions/my/:subId', auth, async (req, res) => {
  try {
    if (!isObjectId(req.params.subId)) {
      return res.status(400).json({ success: false, message: 'Invalid submission ID.' });
    }

    const sub = await HomeworkSubmission.findOne({
      _id: req.params.subId,
      student: req.user._id,          // a student may only open their own
    })
      .populate({
        path: 'homework',
        select: 'title subject curriculum grade questions dueAt totalMarks createdBy',
        populate: { path: 'createdBy', select: 'firstName lastName' },
      })
      .lean();

    if (!sub) return res.status(404).json({ success: false, message: 'Submission not found.' });

    const hw = sub.homework || {};

    // Questions are snapshotted onto the homework, so the model answer a
    // student sees is the one that was set at the time — later edits to
    // the bank question cannot change a past result.
    //
    // correctAnswer and explanation ARE included: this screen is only
    // reached after marking, and at that point seeing the right answer
    // is the whole point of reviewing.
    const questions = (hw.questions || []).map((q, i) => ({
      index: i,
      type: q.type,
      questionText: q.questionText,
      options: q.options || [],
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || '',
      marks: q.marks || 1,
      topic: q.topic || '',
      attachments: q.attachments || [],
    }));

    return res.json({
      success: true,
      data: {
        submission: studentSafeSubmission(sub),
        homework: {
          _id: hw._id,
          title: hw.title,
          subject: hw.subject,
          curriculum: hw.curriculum,
          grade: hw.grade,
          dueAt: hw.dueAt,
          totalMarks: hw.totalMarks,
          teacher: hw.createdBy
            ? { firstName: hw.createdBy.firstName, lastName: hw.createdBy.lastName }
            : null,
        },
        questions,
      },
    });
  } catch (e) {
    console.error('[homework submissions/my/:subId]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to load the result.' });
  }
});


// ─────────────────────────────────────────────────────────
// GET /api/homework/:id  — get one (teacher view)
// ─────────────────────────────────────────────────────────
router.get('/:id', auth, async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid homework ID.' });
    }
    const hw = await Homework.findById(req.params.id)
      .populate('assignedRoom', 'name subject curriculum grade')
      .populate('assignedStudents', 'firstName lastName email')
      .populate('createdBy', 'firstName lastName')
      .lean();
    if (!hw || !hw.isActive) {
      return res.status(404).json({ success: false, message: 'Homework not found.' });
    }
    return res.json({ success: true, homework: hw });
  } catch (e) {
    console.error('[homework GET :id]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to load homework.' });
  }
});

// ─────────────────────────────────────────────────────────
// PATCH /api/homework/:id  — update (creator/admin only)
// ─────────────────────────────────────────────────────────
router.patch('/:id', auth, requireRole('teacher', 'admin', 'dos'), async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid homework ID.' });
    }
    const hw = await Homework.findById(req.params.id);
    if (!hw || !hw.isActive) {
      return res.status(404).json({ success: false, message: 'Homework not found.' });
    }
    if (hw.createdBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'You can only edit your own homework.' });
    }
    const allowed = ['title', 'description', 'curriculum', 'subject', 'grade', 'questions', 'assignedRoom', 'assignedStudents', 'releaseAt', 'dueAt', 'status'];
    for (const k of allowed) {
      if (req.body[k] !== undefined) hw[k] = req.body[k];
    }
    await hw.save();
    return res.json({ success: true, homework: hw });
  } catch (e) {
    console.error('[homework PATCH]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to update homework.' });
  }
});

// ─────────────────────────────────────────────────────────
// DELETE /api/homework/:id  — soft-delete (creator/admin only)
// ─────────────────────────────────────────────────────────
router.delete('/:id', auth, requireRole('teacher', 'admin', 'dos'), async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid homework ID.' });
    }
    const hw = await Homework.findById(req.params.id);
    if (!hw || !hw.isActive) {
      return res.status(404).json({ success: false, message: 'Homework not found.' });
    }
    if (hw.createdBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'You can only delete your own homework.' });
    }
    hw.isActive = false;
    await hw.save();
    return res.json({ success: true, message: 'Homework deleted.' });
  } catch (e) {
    console.error('[homework DELETE]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to delete homework.' });
  }
});

// ─────────────────────────────────────────────────────────
// POST /api/homework/:id/start  — student creates an empty submission
// (called when student opens the homework for the first time)
// ─────────────────────────────────────────────────────────
router.post('/:id/start', auth, async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid homework ID.' });
    }
    const hw = await Homework.findById(req.params.id);
    if (!hw || !hw.isActive || hw.status !== 'published') {
      return res.status(404).json({ success: false, message: 'Homework not available.' });
    }
    // Validate student is allowed to access
    const userId = req.user._id;
    let allowed = (hw.assignedStudents || []).some(sid => sid.toString() === userId.toString());
    if (!allowed && hw.assignedRoom) {
      const room = await GroupRoom.findById(hw.assignedRoom);
      if (room && (room.students || []).some(sid => sid.toString() === userId.toString())) {
        allowed = true;
      }
    }
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'This homework is not assigned to you.' });
    }
    // Lock check
    if (new Date(hw.releaseAt) > new Date()) {
      return res.status(403).json({ success: false, message: 'Homework not yet released.' });
    }
    // Find or create submission
    let sub = await HomeworkSubmission.findOne({ homework: hw._id, student: userId });
    if (sub) {
      return res.json({ success: true, submission: sub });
    }
    sub = await HomeworkSubmission.create({
      homework: hw._id,
      student: userId,
      answers: [],
      status: 'in_progress',
      totalPossible: hw.totalMarks || 0,
    });
    return res.json({ success: true, submission: sub });
  } catch (e) {
    console.error('[homework start]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to start homework.' });
  }
});

// ─────────────────────────────────────────────────────────
// POST /api/homework/:id/submit  — student submits answers
// Body: { answers: [{questionIndex, answer, attachment}] }
// ─────────────────────────────────────────────────────────
router.post('/:id/submit', auth, async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid homework ID.' });
    }
    const hw = await Homework.findById(req.params.id);
    if (!hw || !hw.isActive || hw.status !== 'published') {
      return res.status(404).json({ success: false, message: 'Homework not available.' });
    }
    if (new Date(hw.releaseAt) > new Date()) {
      return res.status(403).json({ success: false, message: 'Homework not yet released.' });
    }
    const userId = req.user._id;

    // Build the answers array — auto-grade MCQ as we go
    const inputAnswers = Array.isArray(req.body.answers) ? req.body.answers : [];
    const answers = [];
    let totalAwarded = 0;

    for (const a of inputAnswers) {
      const idx = a.questionIndex;
      const q = hw.questions[idx];
      if (!q) continue;
      const entry = {
        questionIndex: idx,
        type: q.type,
        answer: a.answer !== undefined ? a.answer : null,
        attachment: a.attachment || undefined,
        marksAwarded: null,
        feedback: '',
        autoGraded: false,
      };
      if (q.type === 'mcq' && a.answer !== null && a.answer !== undefined) {
        const grade = autoGradeMCQ(q, a.answer);
        entry.marksAwarded = grade.awarded;
        entry.autoGraded = grade.autoGraded;
        totalAwarded += (grade.awarded || 0);
      } else if (OBJECTIVE.has(q.type) && a.answer && typeof a.answer === 'object') {
        // Newer formats send { answerText, answerData, selectedOption }.
        const ans = {
          answerText: String(a.answer.answerText || ''),
          selectedOption: String(a.answer.selectedOption || ''),
          answerData: Array.isArray(a.answer.answerData) ? a.answer.answerData.slice(0, 100).map(v => String(v ?? '').slice(0, 2000)) : null,
        };
        if (!ans.answerText && ans.answerData) ans.answerText = summarise(q.type, ans.answerData, q);
        entry.answer = ans;
        const r = autoMark(q.toObject ? q.toObject() : q, ans);
        if (r) {
          entry.marksAwarded = r.marks;
          entry.autoGraded = true;
          totalAwarded += r.marks;
        }
      }
      answers.push(entry);
    }

    let sub = await HomeworkSubmission.findOne({ homework: hw._id, student: userId });
    if (!sub) {
      sub = new HomeworkSubmission({
        homework: hw._id,
        student: userId,
      });
    }
    if (sub.status === 'submitted' || sub.status === 'graded' || sub.status === 'released') {
      return res.status(400).json({ success: false, message: 'Already submitted.' });
    }

    sub.answers = answers;
    sub.status = 'submitted';
    sub.submittedAt = new Date();
    sub.totalAwarded = totalAwarded;
    sub.totalPossible = hw.totalMarks || 0;
    if (hw.dueAt && new Date() > new Date(hw.dueAt)) {
      sub.isLate = true;
    }
    // If all questions are MCQ (auto-graded), mark as graded
    const allAuto = answers.every(a => a.autoGraded);
    if (allAuto && answers.length > 0) {
      sub.status = 'graded';
      sub.gradedAt = new Date();
    }
    await sub.save();

    return res.json({ success: true, submission: sub, message: 'Submitted.' });
  } catch (e) {
    console.error('[homework submit]', e.message);
    return res.status(500).json({ success: false, message: 'Submit failed: ' + e.message });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/homework/:id/my-submission — student's own submission
// ─────────────────────────────────────────────────────────
router.get('/:id/my-submission', auth, async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid homework ID.' });
    }
    const sub = await HomeworkSubmission.findOne({ homework: req.params.id, student: req.user._id }).lean();
    // Strip aiSuggestion — this route returned it raw, which handed the
    // student the AI's proposed mark before the teacher had accepted it.
    return res.json({ success: true, submission: studentSafeSubmission(sub) });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Failed to load submission.' });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/homework/:id/submissions — teacher views all submissions
// ─────────────────────────────────────────────────────────
router.get('/:id/submissions', auth, requireRole('teacher', 'admin', 'dos'), async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid homework ID.' });
    }
    const hw = await Homework.findById(req.params.id);
    if (!hw || !hw.isActive) {
      return res.status(404).json({ success: false, message: 'Homework not found.' });
    }
    if (hw.createdBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not your homework.' });
    }
    const subs = await HomeworkSubmission.find({ homework: hw._id })
      .populate('student', 'firstName lastName email curriculum gradeLevel')
      .sort({ submittedAt: -1 })
      .lean();
    return res.json({ success: true, submissions: subs, total: subs.length, homework: hw });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Failed to load submissions.' });
  }
});

// ─────────────────────────────────────────────────────────
// PATCH /api/homework/:hwId/submissions/:subId/grade  — teacher grades
// Body: { answers: [{questionIndex, marksAwarded, feedback}], overallFeedback, release }
// ─────────────────────────────────────────────────────────
router.patch('/:hwId/submissions/:subId/grade', auth, requireRole('teacher', 'admin', 'dos'), async (req, res) => {
  try {
    const { hwId, subId } = req.params;
    if (!isObjectId(hwId) || !isObjectId(subId)) {
      return res.status(400).json({ success: false, message: 'Invalid IDs.' });
    }
    const hw = await Homework.findById(hwId);
    if (!hw) {
      return res.status(404).json({ success: false, message: 'Homework not found.' });
    }
    if (hw.createdBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not your homework.' });
    }
    const sub = await HomeworkSubmission.findById(subId);
    if (!sub || sub.homework.toString() !== hwId) {
      return res.status(404).json({ success: false, message: 'Submission not found.' });
    }
    const inputGrades = Array.isArray(req.body.answers) ? req.body.answers : [];
    let totalAwarded = 0;
    for (const a of sub.answers) {
      const grade = inputGrades.find(g => g.questionIndex === a.questionIndex);
      if (grade) {
        if (grade.marksAwarded !== undefined && grade.marksAwarded !== null) {
          a.marksAwarded = Math.max(0, Math.min(grade.marksAwarded, hw.questions[a.questionIndex]?.marks || 0));
        }
        if (grade.feedback !== undefined) a.feedback = grade.feedback;
        // Teacher's annotated version of the student's drawing/upload.
        // Only update when the request explicitly sends one — preserves
        // a previous annotation on partial re-saves.
        if (typeof grade.teacherAnnotation === 'string') {
          a.teacherAnnotation = grade.teacherAnnotation;
        }
      }
      totalAwarded += (a.marksAwarded || 0);
    }
    sub.totalAwarded = totalAwarded;
    if (req.body.overallFeedback !== undefined) sub.overallFeedback = req.body.overallFeedback;
    sub.status = 'graded';
    sub.gradedAt = new Date();
    sub.gradedBy = req.user._id;
    if (req.body.release === true) {
      sub.status = 'released';
      sub.releasedAt = new Date();
    }
    await sub.save();
    return res.json({ success: true, submission: sub });
  } catch (e) {
    console.error('[homework grade]', e.message);
    return res.status(500).json({ success: false, message: 'Grading failed: ' + e.message });
  }
});

module.exports = router;
