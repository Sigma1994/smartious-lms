/**
 * spineSpanish.js — Spanish for Cambridge Primary.
 *
 * Cambridge publishes no Spanish framework for Primary (Cambridge IGCSE
 * Spanish 0530 is the board syllabus, and it lives with the IGCSE spines).
 * This is a Smartious scheme for Spanish as a foreign language, Stages 1-6,
 * built to lead towards IGCSE 0530.
 *
 * Every stage follows the same four strands: Escuchar y Hablar (listening
 * and speaking), Leer (reading), Escribir (writing) and Gramática (grammar).
 * Each subtopic is one teachable topic with two suggested lessons, giving
 * about 34 lessons a year. Topic names give the Spanish with an English gloss.
 */

// Build topics from compact lists: [topic, code, [lesson names]].
const build = (rows, perTopic) => rows.map(([topic, code, lessons]) => ({
  topic, code,
  subtopics: lessons.map((name, i) => ({ name, code: `${code}.${i + 1}`, suggestedLessons: perTopic })),
}))

// ── PRIMARY: Stages 1-6 ─────────────────────────────────────────────
export const SPANISH_PRIMARY = build([
  // Stage 1
  ['Stage 1 · Escuchar y Hablar (Listening & Speaking)', 'S1-EH', [
    'Saludos: Hola, Buenos días, Adiós (Greetings and goodbyes)',
    'Me llamo…: ¿Cómo te llamas? (Saying my name)',
    'Los números del 1 al 10 (Numbers 1 to 10)',
    'Los colores (Colours)',
    'Canciones y juegos (Songs and action games)',
  ]],
  ['Stage 1 · Leer (Reading)', 'S1-LE', [
    'Las vocales: a, e, i, o, u (The five vowels)',
    'El abecedario (The alphabet and letter names)',
    'Palabras con dibujos (Matching words to pictures)',
    'Leer nombres y etiquetas de la clase (Reading names and classroom labels)',
  ]],
  ['Stage 1 · Escribir (Writing)', 'S1-ES', [
    'Trazar y copiar letras (Tracing and copying letters)',
    'Escribir mi nombre (Writing my name)',
    'Copiar palabras cortas (Copying short words)',
    'Escribir los números del 1 al 10 (Writing numbers 1 to 10 in words)',
  ]],
  ['Stage 1 · Gramática (Grammar)', 'S1-GR', [
    'El y la: sustantivos masculinos y femeninos (Masculine and feminine nouns)',
    'Un y una (A and an)',
    'Sí y no: respuestas cortas (Yes and no answers)',
    'Soy…: frases muy cortas (I am…: very short sentences)',
  ]],

  // Stage 2
  ['Stage 2 · Escuchar y Hablar (Listening & Speaking)', 'S2-EH', [
    'Mi familia: madre, padre, hermano, hermana (My family)',
    'Los números del 11 al 31 y mi edad (Numbers 11 to 31 and my age)',
    'Los días de la semana (Days of the week)',
    'El cuerpo y la cara (The body and the face)',
    'Órdenes de la clase: siéntate, escucha, mira (Classroom instructions)',
  ]],
  ['Stage 2 · Leer (Reading)', 'S2-LE', [
    'Sílabas: ma, me, mi, mo, mu (Reading by syllables)',
    'Los sonidos ñ, ll, ch y rr (Special Spanish sounds)',
    'Frases cortas con dibujos (Short sentences with pictures)',
    'Rimas y poemas cortos (Rhymes and short poems)',
  ]],
  ['Stage 2 · Escribir (Writing)', 'S2-ES', [
    'Escribir palabras de la familia (Writing family words)',
    'Mayúsculas y punto final (Capital letters and full stops)',
    'Completar frases (Completing sentences)',
    'Una tarjeta de presentación (A card about me)',
  ]],
  ['Stage 2 · Gramática (Grammar)', 'S2-GR', [
    'Los plurales: -s y -es (Plurals)',
    'Los, las, unos, unas (Plural articles)',
    'Tengo y tienes (I have and you have)',
    'Mi y tu (My and your)',
  ]],

  // Stage 3
  ['Stage 3 · Escuchar y Hablar (Listening & Speaking)', 'S3-EH', [
    'Los animales y las mascotas (Animals and pets)',
    'La comida y la bebida: me gusta, no me gusta (Food and drink, likes and dislikes)',
    'Los meses y mi cumpleaños (Months and my birthday)',
    'El tiempo: hace sol, llueve (The weather)',
    'Preguntar y contestar: ¿Qué? ¿Quién? ¿Dónde? (Asking and answering questions)',
  ]],
  ['Stage 3 · Leer (Reading)', 'S3-LE', [
    'Textos cortos sobre la familia y las mascotas (Short texts on family and pets)',
    'Leer un menú y una lista de la compra (Reading a menu and a shopping list)',
    'Los acentos y los signos ¿? ¡! (Accents and Spanish punctuation marks)',
    'Un cuento ilustrado (An illustrated story)',
  ]],
  ['Stage 3 · Escribir (Writing)', 'S3-ES', [
    'Describir una mascota (Describing a pet)',
    'Escribir lo que me gusta (Writing about what I like)',
    'Una invitación de cumpleaños (A birthday invitation)',
    'Ortografía: palabras frecuentes (Spelling common words)',
  ]],
  ['Stage 3 · Gramática (Grammar)', 'S3-GR', [
    'Los adjetivos y la concordancia (Adjectives and agreement)',
    'Ser: soy, eres, es (The verb to be)',
    'Gustar: me gusta y me gustan (Using gustar)',
    'No: frases negativas (Negative sentences)',
  ]],

  // Stage 4
  ['Stage 4 · Escuchar y Hablar (Listening & Speaking)', 'S4-EH', [
    'Mi casa y mi habitación (My home and my bedroom)',
    'El colegio y las asignaturas (School and subjects)',
    'La hora: ¿Qué hora es? (Telling the time)',
    'La ropa (Clothes)',
    'Mi rutina diaria (My daily routine)',
  ]],
  ['Stage 4 · Leer (Reading)', 'S4-LE', [
    'Un horario escolar (A school timetable)',
    'Descripciones de casas y personas (Descriptions of homes and people)',
    'Un correo de un amigo (An email from a friend)',
    'Comprender las ideas principales (Finding the main ideas)',
  ]],
  ['Stage 4 · Escribir (Writing)', 'S4-ES', [
    'Describir mi casa (Describing my home)',
    'Mi día en el colegio (My day at school)',
    'Unir frases con y, pero, porque (Joining sentences)',
    'Un párrafo sobre mí (A paragraph about myself)',
  ]],
  ['Stage 4 · Gramática (Grammar)', 'S4-GR', [
    'El presente de los verbos en -ar (Present tense of -ar verbs)',
    'El presente de los verbos en -er e -ir (Present tense of -er and -ir verbs)',
    'Estar y las preposiciones de lugar (Estar and prepositions of place)',
    'Hay y no hay (There is and there are)',
  ]],

  // Stage 5
  ['Stage 5 · Escuchar y Hablar (Listening & Speaking)', 'S5-EH', [
    'Mi ciudad y las direcciones (My town and directions)',
    'Ir de compras: precios y cantidades (Shopping, prices and quantities)',
    'Los deportes y el tiempo libre (Sports and free time)',
    'La salud: me duele… (Health and saying what hurts)',
    'Los países hispanohablantes (Spanish-speaking countries)',
  ]],
  ['Stage 5 · Leer (Reading)', 'S5-LE', [
    'Carteles, anuncios y folletos (Signs, adverts and leaflets)',
    'Un texto sobre un país hispanohablante (A text about a Spanish-speaking country)',
    'Una leyenda o cuento tradicional (A legend or traditional tale)',
    'Buscar información específica (Finding specific information)',
  ]],
  ['Stage 5 · Escribir (Writing)', 'S5-ES', [
    'Describir mi ciudad (Describing my town)',
    'Una postal desde las vacaciones (A holiday postcard)',
    'Dar opiniones con razones (Giving opinions with reasons)',
    'Un diálogo en una tienda (A shop dialogue)',
  ]],
  ['Stage 5 · Gramática (Grammar)', 'S5-GR', [
    'Verbos irregulares: ir, hacer, tener (Irregular verbs)',
    'El futuro próximo: voy a… (The near future)',
    'Los verbos reflexivos (Reflexive verbs)',
    'Comparar: más que, menos que (Comparatives)',
  ]],

  // Stage 6
  ['Stage 6 · Escuchar y Hablar (Listening & Speaking)', 'S6-EH', [
    'Las vacaciones pasadas (Talking about past holidays)',
    'Los planes para el futuro (Plans for the future)',
    'Las fiestas y tradiciones (Festivals and traditions)',
    'El medio ambiente (The environment)',
    'Una presentación oral (A short spoken presentation)',
  ]],
  ['Stage 6 · Leer (Reading)', 'S6-LE', [
    'Un artículo corto (A short article)',
    'Un diario o blog (A diary or blog)',
    'Un fragmento de un cuento (An extract from a story)',
    'Deducir el significado por el contexto (Working out meaning from context)',
  ]],
  ['Stage 6 · Escribir (Writing)', 'S6-ES', [
    'Contar lo que hice ayer (Writing about what I did yesterday)',
    'Una carta a un amigo por correspondencia (A letter to a pen friend)',
    'Un texto de 80 palabras sobre un tema conocido (An 80-word text on a familiar topic)',
    'Revisar y corregir mi trabajo (Checking and correcting my work)',
  ]],
  ['Stage 6 · Gramática (Grammar)', 'S6-GR', [
    'El pretérito de los verbos regulares (Preterite of regular verbs)',
    'El pretérito de ir, ser y hacer (Preterite of ir, ser and hacer)',
    'Los pronombres de objeto directo: lo, la, los, las (Direct object pronouns)',
    'Repaso: presente, pasado y futuro (Review of present, past and future)',
  ]],
], 2)

export const SPANISH_SOURCES = {
  primary: '102 topics, 204-lesson Smartious scheme (Stages 1-6)',
}

export const SPANISH_MATCH = /\b(spanish|espa[nñ]ol)\b/i
