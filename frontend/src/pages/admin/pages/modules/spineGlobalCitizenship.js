/**
 * spineGlobalCitizenship.js — Global Citizenship, Edexcel International
 * Lower Secondary, Year 7.
 *
 * A one-year scheme of nine units, about one lesson a week. It is built
 * around the themes global citizenship courses share: identity and
 * community, rights and responsibilities, how decisions are made,
 * fairness, sustainability, global connections, media, and peace. Each
 * unit ends with something the student does, and the year ends in a
 * taking-action project.
 *
 * It is a school scheme written to fit the Pearson iLowerSecondary Global
 * Citizenship course. Check unit names against the specification the
 * school is using before progress tests are set from it.
 */

// Build topics from compact lists: [topic, code, [lesson names]].
const build = (rows, perTopic) => rows.map(([topic, code, lessons]) => ({
  topic, code,
  subtopics: lessons.map((name, i) => ({ name, code: `${code}.${i + 1}`, suggestedLessons: perTopic })),
}))

export const GLOBAL_CITIZENSHIP_Y7 = build([
  ['Year 7 · Unit 1: Identity and Belonging', 'Y7-ID', [
    'What Makes Me Who I Am: Personal Identity',
    'The Groups and Communities I Belong To',
    'Culture, Language and Tradition',
    'Similarities and Differences: Valuing Diversity',
    'What Is a Global Citizen?',
  ]],
  ['Year 7 · Unit 2: Rights and Responsibilities', 'Y7-RR', [
    'Needs and Wants: Where Rights Come From',
    'The Universal Declaration of Human Rights',
    'The Rights of the Child',
    'Rights Come with Responsibilities',
    'When Rights Are Not Respected: Case Studies',
    'Standing Up for the Rights of Others',
  ]],
  ['Year 7 · Unit 3: Rules, Laws and Decision Making', 'Y7-RL', [
    'Why Communities Need Rules and Laws',
    'How Decisions Are Made at School and in the Community',
    'Democracy: Voting and Representation',
    'Different Forms of Government',
    'Having a Voice: How Young People Take Part',
  ]],
  ['Year 7 · Unit 4: Fairness and Equality', 'Y7-FE', [
    'What Is Fair? Equality and Equity',
    'Stereotypes and Prejudice',
    'Discrimination and Its Effects',
    'Wealth and Poverty Around the World',
    'Access to Education, Health and Clean Water',
    'People Who Have Worked for Fairness',
  ]],
  ['Year 7 · Unit 5: Sustainability and the Environment', 'Y7-SE', [
    'What Sustainability Means',
    'The Sustainable Development Goals',
    'Climate Change: Causes and Effects',
    'Waste, Plastic and What We Consume',
    'Protecting Natural Habitats and Wildlife',
    'What We Can Do: Sustainable Choices',
  ]],
  ['Year 7 · Unit 6: A Connected World', 'Y7-CW', [
    'How Countries Depend on One Another',
    'Where Our Things Come From: Trade and Supply Chains',
    'Fair Trade',
    'Migration: Why People Move',
    'Refugees and Displaced People',
  ]],
  ['Year 7 · Unit 7: Media and Information', 'Y7-MI', [
    'Where We Get Our Information',
    'Fact, Opinion and Bias',
    'Checking Sources and Spotting Misinformation',
    'Being a Responsible Digital Citizen',
  ]],
  ['Year 7 · Unit 8: Peace and Conflict', 'Y7-PC', [
    'Why Conflicts Happen',
    'Resolving Disagreements: Listening, Negotiation and Compromise',
    'Peace Building in Communities',
    'International Organisations: The United Nations',
  ]],
  ['Year 7 · Unit 9: Taking Action', 'Y7-TA', [
    'Choosing an Issue That Matters Locally',
    'Researching the Issue: Questions, Sources and Evidence',
    'Considering Different Points of View',
    'Planning an Action',
    'Carrying Out and Presenting the Action',
    'Reflecting on What Changed and What I Learned',
  ]],
], 1)

export const GLOBAL_CITIZENSHIP_MATCH = /\bcitizenship\b/i
export const GLOBAL_CITIZENSHIP_Y7_LESSONS = GLOBAL_CITIZENSHIP_Y7.reduce((n, t) => n + t.subtopics.reduce((m, x) => m + x.suggestedLessons, 0), 0)
