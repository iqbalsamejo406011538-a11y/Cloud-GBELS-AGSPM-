import { QuestionItem } from '../types';

// Standard Sindh Textbook Board (STBB) Academic Dictionary
const SINDHI_TERMS_DICTIONARY: Record<string, string> = {
  // Class 6 General Science - Sense Organs (Chapter: Sensory Organs)
  'How many main sense organs do humans have?': 'انسانن وٽ ڪيترا مکيه حسي عضوا (Sense Organs) آهن؟',
  'Which sense organ is used for seeing?': 'ڏسڻ لاءِ ڪهڙو حسي عضوو استعمال ٿئي ٿو؟',
  'Which sense organ helps us to hear sounds?': 'آواز ٻڌڻ ۾ ڪهڙو حسي عضوو اسان جي مدد ڪري ٿو؟',
  'Which organ helps us to smell different things?': 'مختلف شين کي سنگھڻ (بوءِ وٺڻ) ۾ ڪهڙو عضوو مدد ڪري ٿو؟',
  'Which sense organ helps us to taste food?': 'کاڌي جو ذائقو يا سواد چکندڙ حسي عضوو ڪهڙو آهي؟',
  'Which sense organ helps us to feel touch?': 'ڇُهڻ يا لمس جو احساس محسوس ڪرڻ لاءِ ڪهڙو حسي عضوو ڪم اچي ٿو؟',
  'Which part of the eye controls the amount of light entering the eye?': 'اک جو ڪهڙو حصو اک اندر داخل ٿيندڙ روشنيءَ جي مقدار کي ضابطي ۾ رکي ٿو؟',
  'Which part of the eye receives the image of an object?': 'اک جو ڪهڙو حصو ڪنهن به شئي جو عڪس (تصوير) حاصل ڪري ٿو؟',
  'The opening in the centre of the iris is called the:': 'آئرس (Iris) جي وچ واري سوراخ کي ڇا چئبو آهي؟',
  'Which part of the eye focuses light on the retina?': 'اک جو ڪهڙو حصو روشنيءَ کي ريٽينا (Retina) تي فوڪس ڪري ٿو؟',
  'What protects the eye from dust and excessive light?': 'اک کي مٽيءَ، ڌوڙ ۽ تيز روشنيءَ کان ڇا بچائي ٿو؟',
  'Which sense organ is mainly responsible for detecting sound?': 'آواز جي سڃاڻپ ۽ حاصل ڪرڻ لاءِ ڪهڙو مکيه حسي عضوو ذميوار آهي؟',
  'Which part of the ear collects sound waves?': 'ڪن جو ڪهڙو حصو ٻاهران آواز جون لهرون گڏ ڪري ٿو؟',
  'Sound travels through the ear as:': 'آواز ڪن مان ڪهڙي صورت ۾ اڳتي سفر ڪري ٿو؟',
  'Which part of the tongue contains taste receptors?': 'زبان جي ڪهڙي حصي ۾ ذائقي کي محسوس ڪندڙ ريسيپٽرز هوندا آهن؟',
  'Taste buds help us to detect:': 'ٽيسٽ بڊز (Taste buds) اسان کي ڇا معلوم ڪرڻ ۾ مدد ڪن ٿا؟',
  'Which of the following is a basic taste?': 'هيٺين مان ڪهڙو هڪ بنيادي ذائقو (سواد) آهي؟',
  'Which organ helps us detect the smell of perfume?': 'عطر يا پرفيوم جي خوشبو محسوس ڪرڻ ۾ ڪهڙو عضوو مدد ڪري ٿو؟',
  'The sense of smell can help us to identify:': 'سنگھڻ جي حس اسان کي ڇا سڃاڻڻ ۾ مدد ڪري ٿي؟',
  'Which sense organ is the largest organ of the human body?': 'انساني جسم جو سڀ کان وڏو حسي عضوو ڪهڙو آهي؟',
  'The skin helps us to feel:': 'چمڙي اسان کي ڇا محسوس ڪرڻ ۾ مدد ڪري ٿي؟',
  'Which receptors in the skin help detect changes in temperature?': 'چمڙي ۾ ڪهڙا ريسيپٽرز درجو حرارت (گرمي پد) جي تبديلي محسوس ڪن ٿا؟',
  'Which sense helps us identify whether an object is hot or cold?': 'ڪا شئي گرم آهي يا ٿڌي، اها خبر ڪهڙي حس مان پوي ٿي؟',
  'Which sense organ helps us recognize the colour of a flower?': 'گل جو رنگ سڃاڻڻ ۾ ڪهڙو حسي عضوو اسان جي مدد ڪري ٿو؟',
  'Which sense organ helps us know that a bell is ringing?': 'گهنٽي وڄڻ جي خبر اسان کي ڪهڙي حسي عضوي ذريعي پوي ٿي؟',
  'Which sense organ helps us know that a lemon tastes sour?': 'ليمي جي کٽاڻ (کٽي هجڻ) جي خبر ڪهڙي حسي عضوي ذريعي پوي ٿي؟',
  'Our sense organs send information to the:': 'اسان جا حسي عضوا معلومات ڪنهن ڏانهن موڪلين ٿا؟',
  'The brain helps us to:': 'دماغ اسان کي ڇا ڪرڻ ۾ مدد ڪري ٿو؟',
  'Which of the following is NOT a sense organ?': 'هيٺين مان ڪهڙو حسي عضوو ناهي؟',
  'Why are sense organs important?': 'حسي عضوا ڇو اهم ۽ ضروري آهن؟',

  // Class 6 Math - Whole Numbers & Operations
  'Which is the smallest whole number?': 'سڀ کان ننڍو پورڻ عدد (Whole Number) ڪهڙو آهي؟',
  'Natural numbers start from:': 'قدرتي عدد (Natural Numbers) ڪٿان شروع ٿين ٿا؟',
  'Whole numbers are:': 'پورڻ عدد (Whole Numbers) ڪهڙا آهن؟',
  'Which number is a whole number but is not a natural number?': 'ڪهڙو عدد پورڻ عدد آهي پر قدرتي عدد ناهي؟',
  'The predecessor of 8 is:': '8 جو اڳيون عدد (Predecessor) ڪهڙو آهي؟',
  'The successor of 15 is:': '15 جو ايندڙ / پويون عدد (Successor) ڪهڙو آهي؟',
  'The predecessor of 100 is:': '100 جو اڳيون عدد (Predecessor) ڪهڙو آهي؟',
  'The successor of 99 is:': '99 جو ايندڙ عدد (Successor) ڪهڙو آهي؟',
  'What is the successor of 0?': '0 جو ايندڙ عدد (Successor) ڪهڙو آهي؟',
  'What is the predecessor of 20?': '20 جو اڳيون عدد (Predecessor) ڪهڙو آهي؟',
  'Which of the following is a whole number?': 'هيٺين مان ڪهڙو پورڻ عدد (Whole Number) آهي؟',
  'Which law is shown by 4 + 5 = 5 + 4?': '4 + 5 = 5 + 4 مان ڪهڙو قانون ثابت ٿئي ٿو؟',
  'Which law is shown by 3 × 5 = 5 × 3?': '3 × 5 = 5 × 3 مان ڪهڙو قانون ظاهر ٿئي ٿو؟',
  'Which is an example of associative law?': 'هنن مان سنگتي قانون (Associative Law) جو ڪهڙو مثال آهي؟',
  'Which operation is commutative?': 'هنن مان ڪهڙو عمل مٽاسٽا وارو (Commutative) آهي؟',
  'Which operation is also commutative?': 'هنن مان ٻيو ڪهڙو عمل مٽاسٽا وارو (Commutative) آهي؟',
  'Which law is used in 2 × (3 + 4) = (2 × 3) + (2 × 4)?': '2 × (3 + 4) = (2 × 3) + (2 × 4) ۾ ڪهڙو قانون استعمال ٿيل آهي؟',
  'Using distributive law, 5 × (2 + 3) equals:': 'ونڊيل قانون (Distributive Law) موجب، 5 × (2 + 3) برابر هوندو:',
  
  // English questions Class 8
  'Choose the correct synonym of the word "Diligent":': 'لفظ "Diligent" جو درست هم معنيٰ (Synonym) لفظ چونڊيو:',
  'Identify the part of speech of the underlined word in "She sang *sweetly*.":': 'جمعي "She sang sweetly" ۾ ليڪيل لفظ جي گرامر واري حيثيت (Part of Speech) سڃاڻيو:',
  'Choose the correct antonym of the word "Ancient":': 'لفظ "Ancient" جو صحيح متضاد / ابتو (Antonym) لفظ چونڊيو:',
  'Fill in the blank with correct form: "They _____ to school yesterday."': 'خالي جاءِ ڀريو: "They _____ to school yesterday."',
  'Change into passive voice: "He wrote an interesting letter."': 'هن جملي کي مجهول فعل (Passive Voice) ۾ تبديل ڪريو: "He wrote an interesting letter."',
  'Write an application to the Headmaster of your school requesting three days sick leave.': 'پنهنجي اسڪول جي هيڊماستر صاحب ڏانهن ٽن ڏينهن جي بيماري واري موڪل جي درخواست لکو.',

  // Science questions
  'What is Photosynthesis? Explain the process with diagram.': 'روشنيءَ ذريعي غذا ٺاهڻ جي عمل (فوٽوسنٿيسس) مان ڇا مراد آهي؟ شڪل جي مدد سان سمجهايو.',
  'Define cell and describe its main parts.': 'سيل (گھرڙو) جي تعريف ڪريو ۽ ان جي مکيه حصن جي وضاحت ڪريو.',
  'What is the difference between plant cell and animal cell?': 'ٻوٽي جي سيل ۽ جاندار جي سيل ۾ ڪهڙو فرق آهي؟',
  'What is energy? Name three forms of energy.': 'توانائي (Energy) ڇا آهي؟ توانائي جي ٽن قسمن جا نالا لکو.',
  'What is the function of the human heart?': 'انساني دل جو بنيادي ڪم ڪهڙو آهي؟'
};

/**
 * Checks if a string contains actual Arabic / Sindhi script characters
 */
export function isArabicOrSindhiScript(text?: string): boolean {
  if (!text) return false;
  return /[\u0600-\u06FF]/.test(text);
}

/**
 * Intelligent algorithmic pattern translator for STBB questions
 */
export function translateWithRulePatterns(text: string): string {
  const trimmed = text.trim();
  if (SINDHI_TERMS_DICTIONARY[trimmed]) {
    return SINDHI_TERMS_DICTIONARY[trimmed];
  }

  // Predecessor / Successor regex
  const predMatch = trimmed.match(/^the predecessor of\s+(\d+)\s+is:?$/i);
  if (predMatch) {
    return `${predMatch[1]} جو اڳيون عدد (Predecessor) ڪهڙو آهي؟`;
  }
  const succMatch = trimmed.match(/^the successor of\s+(\d+)\s+is:?$/i);
  if (succMatch) {
    return `${succMatch[1]} جو ايندڙ / پويون عدد (Successor) ڪهڙو آهي؟`;
  }

  // Sense organs patterns
  if (/which sense organ is used for\s+(.+)\?/i.test(trimmed)) {
    const action = trimmed.match(/which sense organ is used for\s+(.+)\?/i)?.[1];
    return `${action} لاءِ ڪهڙو حسي عضوو استعمال ٿئي ٿو؟`;
  }

  // Find / Solve patterns
  if (/^find:\s*/i.test(trimmed)) {
    return trimmed.replace(/^find:\s*/i, 'حل ڪريو / معلوم ڪريو: ');
  }
  if (/^solve:\s*/i.test(trimmed)) {
    return trimmed.replace(/^solve:\s*/i, 'حل ڪريو: ');
  }
  if (/^calculate:\s*/i.test(trimmed)) {
    return trimmed.replace(/^calculate:\s*/i, 'حساب ڪري معلوم ڪريو: ');
  }
  if (/^simplify:\s*/i.test(trimmed)) {
    return trimmed.replace(/^simplify:\s*/i, 'آسان / سادي صورت ۾ لکو: ');
  }
  if (/^evaluate:\s*/i.test(trimmed)) {
    return trimmed.replace(/^evaluate:\s*/i, 'قيمت معلوم ڪريو: ');
  }
  if (/^convert:\s*/i.test(trimmed)) {
    return trimmed.replace(/^convert:\s*/i, 'تبديل ڪريو: ');
  }
  if (/^define:\s*/i.test(trimmed)) {
    return trimmed.replace(/^define:\s*/i, 'تعريف لکو: ');
  }
  if (/^what is\s+(.+)\?/i.test(trimmed)) {
    const term = trimmed.match(/^what is\s+(.+)\?/i)?.[1] || '';
    if (term) return `${term} ڇا آهي؟`;
  }
  if (/^write a note on\s+(.+)/i.test(trimmed)) {
    const term = trimmed.match(/^write a note on\s+(.+)/i)?.[1] || '';
    if (term) return `${term} تي مختصر نوٽ لکو.`;
  }

  return '';
}

/**
 * Translate a single QuestionItem to pure Sindhi
 * @param q Question item
 * @param force If true, overrides existing translation
 */
export async function translateQuestionToSindhi(q: QuestionItem, force = false): Promise<string> {
  // If already has genuine Sindhi script and not forcing fresh translation, return it
  if (!force && q.sindhiUrduText && isArabicOrSindhiScript(q.sindhiUrduText)) {
    return q.sindhiUrduText;
  }

  // 1. Check exact dictionary & rule-based patterns
  const ruleMatch = translateWithRulePatterns(q.questionText);
  if (ruleMatch && !force) {
    return ruleMatch;
  }

  // 2. Call AI endpoint for 100% complete exact translation
  try {
    const res = await fetch('/api/translate-sindhi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          {
            id: q.id,
            text: q.questionText,
            subject: q.subject,
            targetClass: q.targetClass,
            options: q.options
          }
        ]
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data.translations && Array.isArray(data.translations) && data.translations.length > 0) {
        const result = data.translations[0].sindhiText;
        if (result && isArabicOrSindhiScript(result)) {
          return result.trim();
        }
      }
    }
  } catch (err) {
    console.warn('AI translation failed, using dictionary/rule match:', err);
  }

  return ruleMatch || '';
}

/**
 * Batch translate multiple QuestionItems to authentic Sindhi
 * @param questions List of questions
 * @param forceAll If true, re-translates all questions even if they have old text
 */
export async function batchTranslateQuestionsToSindhi(
  questions: QuestionItem[],
  forceAll = false
): Promise<QuestionItem[]> {
  const targetItems = forceAll
    ? questions
    : questions.filter(q => !q.sindhiUrduText || !isArabicOrSindhiScript(q.sindhiUrduText));

  if (targetItems.length === 0) return questions;

  const translationMap = new Map<string, string>();

  // 1. Process instant offline dictionary and rules first
  const remainingForAi: QuestionItem[] = [];
  for (const q of targetItems) {
    const offline = translateWithRulePatterns(q.questionText);
    if (offline) {
      translationMap.set(q.id, offline);
    } else {
      remainingForAi.push(q);
    }
  }

  // 2. Call AI endpoint for the remaining questions (in chunks of 25 for reliability)
  if (remainingForAi.length > 0) {
    const chunkSize = 25;
    for (let i = 0; i < remainingForAi.length; i += chunkSize) {
      const chunk = remainingForAi.slice(i, i + chunkSize);
      try {
        const res = await fetch('/api/translate-sindhi', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: chunk.map(q => ({
              id: q.id,
              text: q.questionText,
              subject: q.subject,
              targetClass: q.targetClass,
              options: q.options
            }))
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data.translations && Array.isArray(data.translations)) {
            for (const item of data.translations) {
              if (item.id && item.sindhiText && isArabicOrSindhiScript(item.sindhiText)) {
                translationMap.set(item.id, item.sindhiText.trim());
              }
            }
          }
        }
      } catch (err) {
        console.error('Batch AI translation error for chunk:', err);
      }
    }
  }

  // Return updated list
  return questions.map(q => {
    if (translationMap.has(q.id)) {
      return {
        ...q,
        sindhiUrduText: translationMap.get(q.id)!
      };
    }
    // If no Sindhi script was found, check offline rule match
    if (!isArabicOrSindhiScript(q.sindhiUrduText)) {
      const rule = translateWithRulePatterns(q.questionText);
      if (rule) {
        return {
          ...q,
          sindhiUrduText: rule
        };
      }
    }
    return q;
  });
}
