/**
 * Human-First Rewriting Engine v2.0 (AGGRESSIVE)
 * 
 * This service transforms AI-generated text to minimize AI-like statistical patterns
 * by mimicking human cognitive writing behavior.
 * 
 * Key improvements:
 * - Much higher transformation rates
 * - Sentence structure randomization
 * - Word-level synonym replacement
 * - Clause reordering
 * - Natural speech patterns
 * - Varied punctuation
 * - Parenthetical asides
 */

export interface HumanizeOptions {
  intensity?: number
  preserveTechnicalTerms?: boolean
  style?: 'casual' | 'academic' | 'professional'
  enableDrift?: boolean
  enableRhythmChaos?: boolean
}

export interface HumanizeResult {
  originalText: string
  humanizedText: string
  transformationsApplied: string[]
  stats: {
    originalWordCount: number
    finalWordCount: number
    sentencesModified: number
    stanceInjectionsAdded: number
    driftsAdded: number
  }
}

// ============================================================================
// MASSIVE AI SIGNAL PATTERN LIST - Remove these aggressively
// ============================================================================

const AI_SIGNAL_PATTERNS: [RegExp, string][] = [
  // Transition markers AI overuses - replace with nothing or casual alternatives
  [/\bIn conclusion,?\s*/gi, ''],
  [/\bFurthermore,?\s*/gi, ''],
  [/\bMoreover,?\s*/gi, ''],
  [/\bAdditionally,?\s*/gi, 'Also, '],
  [/\bConsequently,?\s*/gi, 'So '],
  [/\bTherefore,?\s*/gi, 'So '],
  [/\bThus,?\s*/gi, ''],
  [/\bHence,?\s*/gi, ''],
  [/\bNevertheless,?\s*/gi, 'Still, '],
  [/\bNonetheless,?\s*/gi, 'But '],
  [/\bHowever,?\s*/gi, 'But '],
  [/\bAccordingly,?\s*/gi, ''],
  
  // Verbose constructions
  [/\bIt is important to note that\s*/gi, ''],
  [/\bIt should be noted that\s*/gi, ''],
  [/\bIt is worth mentioning that\s*/gi, ''],
  [/\bIt goes without saying that\s*/gi, ''],
  [/\bIt is evident that\s*/gi, ''],
  [/\bIt is clear that\s*/gi, ''],
  [/\bIt can be seen that\s*/gi, ''],
  [/\bIt is widely known that\s*/gi, ''],
  [/\bIt is generally accepted that\s*/gi, ''],
  [/\bThis demonstrates that\s*/gi, ''],
  [/\bThis illustrates that\s*/gi, ''],
  [/\bThis shows that\s*/gi, ''],
  [/\bThis indicates that\s*/gi, ''],
  [/\bThis suggests that\s*/gi, ''],
  [/\bThis highlights that\s*/gi, ''],
  [/\bThis underscores that\s*/gi, ''],
  [/\bThis emphasizes that\s*/gi, ''],
  
  // Wordy phrases
  [/\bIn order to\b/gi, 'To'],
  [/\bDue to the fact that\b/gi, 'Because'],
  [/\bAs a result of\b/gi, 'From'],
  [/\bFor the purpose of\b/gi, 'For'],
  [/\bWith regard to\b/gi, 'About'],
  [/\bWith respect to\b/gi, 'About'],
  [/\bIn regard to\b/gi, 'About'],
  [/\bIn terms of\b/gi, 'For'],
  [/\bOn the basis of\b/gi, 'Based on'],
  [/\bIn the event that\b/gi, 'If'],
  [/\bAt this point in time\b/gi, 'Now'],
  [/\bAt the present time\b/gi, 'Now'],
  [/\bPrior to\b/gi, 'Before'],
  [/\bSubsequent to\b/gi, 'After'],
  
  // AI clichés
  [/\bFirst and foremost\b/gi, 'First'],
  [/\bLast but not least\b/gi, 'Finally'],
  [/\bIn today's world\b/gi, 'Today'],
  [/\bIn the modern era\b/gi, 'Now'],
  [/\bIn this day and age\b/gi, 'Today'],
  [/\bplays a crucial role\b/gi, 'matters'],
  [/\bplays a vital role\b/gi, 'matters'],
  [/\bplays a pivotal role\b/gi, 'is key'],
  [/\bplays a key role\b/gi, 'matters'],
  [/\bplays an important role\b/gi, 'matters'],
  [/\bis essential for\b/gi, 'helps with'],
  [/\bis crucial for\b/gi, 'helps with'],
  [/\bis vital for\b/gi, 'matters for'],
  [/\bis imperative for\b/gi, 'is needed for'],
  [/\bhas become increasingly important\b/gi, 'now matters more'],
  [/\bhas become increasingly prevalent\b/gi, 'is more common now'],
  [/\bhas become increasingly common\b/gi, 'happens more often'],
  
  // Hedging AI uses mechanically
  [/\bIt can be said that\s*/gi, ''],
  [/\bOne might say that\s*/gi, ''],
  [/\bThere is no doubt that\s*/gi, ''],
  [/\bUndoubtedly,?\s*/gi, ''],
  [/\bIndeed,?\s*/gi, ''],
  [/\bCertainly,?\s*/gi, ''],
  [/\bClearly,?\s*/gi, ''],
  [/\bObviously,?\s*/gi, ''],
  [/\bOf course,?\s*/gi, ''],
  
  // Overly formal verbs
  [/\butilize\b/gi, 'use'],
  [/\butilization\b/gi, 'use'],
  [/\bfacilitate\b/gi, 'help'],
  [/\bfacilitation\b/gi, 'help'],
  [/\bleverage\b/gi, 'use'],
  [/\boptimize\b/gi, 'improve'],
  [/\bsynergize\b/gi, 'combine'],
  [/\bstreamline\b/gi, 'simplify'],
  [/\bimplement\b/gi, 'use'],
  [/\bimpact\b(?= )/gi, 'affect'],
  [/\bcommence\b/gi, 'start'],
  [/\bterminate\b/gi, 'end'],
  [/\bprocure\b/gi, 'get'],
  [/\bascertain\b/gi, 'find out'],
  [/\bendeavor\b/gi, 'try'],
  [/\bpossess\b/gi, 'have'],
  [/\brequire\b/gi, 'need'],
  [/\bdemonstrate\b/gi, 'show'],
  [/\billustrate\b/gi, 'show'],
  [/\bindicate\b/gi, 'show'],
  [/\bexhibit\b/gi, 'show'],
  [/\bdisplay\b/gi, 'show'],
  [/\bcomprise\b/gi, 'include'],
  [/\bconstitute\b/gi, 'make up'],
  [/\bpertain to\b/gi, 'relate to'],
  
  // Remove intensifiers AI overuses
  [/\bvery\s+/gi, ''],
  [/\bextremely\s+/gi, ''],
  [/\bhighly\s+/gi, ''],
  [/\bsignificantly\s+/gi, ''],
  [/\bparticularly\s+/gi, ''],
  [/\bremarkably\s+/gi, ''],
  [/\bexceptionally\s+/gi, ''],
  [/\bincredibly\s+/gi, ''],
  [/\btruly\s+/gi, ''],
  [/\breally\s+/gi, ''],
  [/\babsolutely\s+/gi, ''],
  [/\bentirely\s+/gi, ''],
  [/\bcompletely\s+/gi, ''],
  [/\bthoroughly\s+/gi, ''],
  [/\bfundamentally\s+/gi, ''],
  [/\bsimply\s+/gi, ''],
]

// ============================================================================
// HUMAN INJECTION PHRASES - Add these to sound more human
// ============================================================================

const SENTENCE_STARTERS = {
  academic: [
    "Looking at the data,",
    "From what we can see,",
    "Based on this,",
    "The findings here show",
    "What stands out is",
    "One thing to note:",
    "Interestingly,",
    "Here's what matters:",
    "The evidence points to",
    "When examined closely,",
    "A closer look reveals",
    "The pattern suggests",
    "What emerges from this is",
    "Notably,",
    "On closer inspection,",
  ],
  professional: [
    "Here's the thing:",
    "What we're seeing is",
    "The takeaway here is",
    "In practice,",
    "From experience,",
    "What works is",
    "The reality is",
    "Looking at this practically,",
    "On the ground,",
    "Day to day,",
    "What actually happens is",
    "The catch is",
    "Worth knowing:",
    "Quick note:",
    "Something to consider:",
  ],
  casual: [
    "So basically,",
    "The thing is,",
    "Here's what's up:",
    "Look,",
    "Okay so",
    "Real talk:",
    "Honestly,",
    "Here's the deal:",
    "Point is,",
    "Long story short,",
    "Bottom line:",
    "Fun fact:",
    "Plot twist:",
    "Spoiler:",
    "Pro tip:",
  ]
}

const PARENTHETICAL_ASIDES = {
  academic: [
    "(which is worth examining)",
    "(a point often missed)",
    "(see discussion below)",
    "(though this varies)",
    "(with some exceptions)",
    "(as expected)",
    "(somewhat surprisingly)",
    "(upon closer examination)",
    "(in most cases)",
    "(generally speaking)",
  ],
  professional: [
    "(and this matters)",
    "(more on this later)",
    "(trust me on this)",
    "(learned this the hard way)",
    "(common mistake here)",
    "(quick sidebar)",
    "(important distinction)",
    "(often overlooked)",
    "(worth the extra effort)",
    "(your mileage may vary)",
  ],
  casual: [
    "(seriously)",
    "(I know, right?)",
    "(wild, I know)",
    "(bear with me)",
    "(stay with me here)",
    "(no joke)",
    "(for real)",
    "(and yes, it matters)",
    "(weird but true)",
    "(plot twist incoming)",
  ]
}

const DISCOURSE_CONNECTORS = {
  academic: [
    "That said,",
    "With that in mind,",
    "Building on this,",
    "Taking this further,",
    "On a related note,",
    "Shifting focus slightly,",
    "To expand on this point,",
    "Returning to the main thread,",
  ],
  professional: [
    "Now,",
    "So,",
    "Alright,",
    "Moving on,",
    "Next up,",
    "Related to this,",
    "On that note,",
    "Circling back,",
  ],
  casual: [
    "Anyway,",
    "So yeah,",
    "But here's the thing,",
    "Oh and,",
    "Also,",
    "Speaking of which,",
    "Random but related,",
    "Side note:",
  ]
}

const SENTENCE_ENDERS = {
  academic: [
    "— a distinction that matters.",
    "— though more research is needed.",
    "— at least in this context.",
    "— with important caveats.",
    "; the implications are significant.",
    ", which raises further questions.",
    ", pointing to larger patterns.",
  ],
  professional: [
    "— and that's key.",
    "— keep that in mind.",
    "— worth remembering.",
    "— don't skip this.",
    "; that's the important part.",
    ", which changes things.",
    ", and it shows.",
  ],
  casual: [
    "— just saying.",
    "— take it or leave it.",
    "— your call.",
    "— wild, right?",
    "; make of that what you will.",
    ", surprisingly enough.",
    ", which is kinda cool.",
  ]
}

// ============================================================================
// SYNONYM REPLACEMENT - Word level variation
// ============================================================================

const SYNONYM_MAP: Record<string, string[]> = {
  // Common AI words to replace
  'important': ['key', 'notable', 'relevant', 'meaningful', 'significant'],
  'significant': ['notable', 'meaningful', 'substantial', 'real', 'marked'],
  'effective': ['useful', 'practical', 'working', 'solid', 'good'],
  'efficient': ['quick', 'smooth', 'streamlined', 'fast', 'lean'],
  'comprehensive': ['full', 'complete', 'thorough', 'broad', 'wide'],
  'numerous': ['many', 'lots of', 'several', 'a bunch of', 'plenty of'],
  'various': ['different', 'several', 'multiple', 'a range of', 'assorted'],
  'specific': ['particular', 'certain', 'exact', 'precise', 'given'],
  'particular': ['specific', 'certain', 'given', 'individual', 'distinct'],
  'essential': ['key', 'core', 'basic', 'needed', 'central'],
  'critical': ['key', 'vital', 'major', 'serious', 'urgent'],
  'substantial': ['big', 'real', 'solid', 'major', 'meaningful'],
  'considerable': ['big', 'major', 'real', 'notable', 'sizeable'],
  'appropriate': ['right', 'fitting', 'proper', 'suitable', 'good'],
  'sufficient': ['enough', 'adequate', 'plenty', 'ample', 'acceptable'],
  'necessary': ['needed', 'required', 'essential', 'must-have', 'key'],
  'primary': ['main', 'key', 'chief', 'central', 'core'],
  'secondary': ['other', 'additional', 'extra', 'backup', 'supporting'],
  'initial': ['first', 'early', 'starting', 'opening', 'beginning'],
  'subsequent': ['later', 'following', 'next', 'after', 'ensuing'],
  'previous': ['earlier', 'past', 'prior', 'last', 'before'],
  'current': ['present', 'existing', 'ongoing', 'now', "today's"],
  'potential': ['possible', 'likely', 'probable', 'expected', 'would-be'],
  'additional': ['more', 'extra', 'further', 'added', 'other'],
  'overall': ['general', 'total', 'broad', 'net', 'complete'],
  'generally': ['usually', 'mostly', 'typically', 'often', 'normally'],
  'typically': ['usually', 'normally', 'often', 'mostly', 'commonly'],
  'specifically': ['exactly', 'precisely', 'particularly', 'namely', 'especially'],
  'particularly': ['especially', 'notably', 'specifically', 'mainly', 'chiefly'],
  'approximately': ['about', 'around', 'roughly', 'nearly', 'close to'],
  'significantly': ['notably', 'markedly', 'clearly', 'meaningfully', 'really'],
  'effectively': ['well', 'properly', 'successfully', 'efficiently', 'smoothly'],
  'immediately': ['right away', 'instantly', 'at once', 'now', 'straight away'],
  'consequently': ['so', 'therefore', 'thus', 'as a result', 'hence'],
  'alternatively': ['or', 'instead', 'otherwise', 'on the other hand', 'else'],
  'simultaneously': ['at once', 'together', 'at the same time', 'concurrently', 'in parallel'],
  'regarding': ['about', 'on', 'concerning', 'for', 'around'],
  'concerning': ['about', 'regarding', 'on', 'around', 'for'],
  'involving': ['with', 'including', 'using', 'featuring', 'containing'],
  'including': ['with', 'like', 'such as', 'featuring', 'containing'],
  'according': ['based on', 'following', 'per', 'as per', 'by'],
  'provide': ['give', 'offer', 'supply', 'deliver', 'bring'],
  'obtain': ['get', 'gain', 'acquire', 'secure', 'find'],
  'achieve': ['reach', 'get', 'attain', 'hit', 'make'],
  'maintain': ['keep', 'hold', 'sustain', 'preserve', 'retain'],
  'establish': ['set up', 'create', 'form', 'build', 'start'],
  'determine': ['find', 'figure out', 'decide', 'work out', 'identify'],
  'identify': ['find', 'spot', 'recognize', 'pinpoint', 'detect'],
  'analyze': ['look at', 'examine', 'study', 'review', 'assess'],
  'evaluate': ['assess', 'judge', 'review', 'check', 'weigh'],
  'consider': ['think about', 'look at', 'weigh', 'examine', 'review'],
  'examine': ['look at', 'study', 'review', 'check', 'inspect'],
  'investigate': ['look into', 'explore', 'study', 'check out', 'probe'],
  'demonstrate': ['show', 'prove', 'reveal', 'display', 'illustrate'],
  'indicate': ['show', 'suggest', 'point to', 'signal', 'mean'],
  'suggest': ['hint', 'imply', 'point to', 'indicate', 'show'],
  'represent': ['show', 'stand for', 'mean', 'symbolize', 'reflect'],
  'contribute': ['add to', 'help', 'give', 'bring', 'play a part in'],
  'address': ['deal with', 'tackle', 'handle', 'cover', 'look at'],
  'approach': ['method', 'way', 'technique', 'strategy', 'tactic'],
  'method': ['way', 'approach', 'technique', 'process', 'system'],
  'process': ['method', 'procedure', 'steps', 'system', 'way'],
  'system': ['setup', 'framework', 'structure', 'method', 'arrangement'],
  'framework': ['structure', 'system', 'model', 'setup', 'outline'],
  'structure': ['setup', 'framework', 'layout', 'form', 'arrangement'],
  'component': ['part', 'piece', 'element', 'section', 'module'],
  'element': ['part', 'piece', 'component', 'factor', 'aspect'],
  'factor': ['element', 'aspect', 'part', 'variable', 'thing'],
  'aspect': ['part', 'side', 'element', 'facet', 'angle'],
  'feature': ['trait', 'quality', 'characteristic', 'aspect', 'property'],
  'characteristic': ['trait', 'feature', 'quality', 'property', 'attribute'],
  'environment': ['setting', 'context', 'situation', 'surroundings', 'conditions'],
  'context': ['setting', 'situation', 'background', 'circumstances', 'conditions'],
  'situation': ['case', 'scenario', 'context', 'condition', 'circumstance'],
  'scenario': ['situation', 'case', 'example', 'instance', 'possibility'],
  'instance': ['case', 'example', 'occurrence', 'situation', 'time'],
  'occurrence': ['event', 'instance', 'case', 'incident', 'happening'],
  'outcome': ['result', 'effect', 'end', 'consequence', 'product'],
  'result': ['outcome', 'effect', 'finding', 'end', 'product'],
  'impact': ['effect', 'influence', 'result', 'consequence', 'mark'],
  'influence': ['effect', 'impact', 'sway', 'pull', 'bearing'],
  'benefit': ['advantage', 'plus', 'gain', 'perk', 'upside'],
  'advantage': ['benefit', 'plus', 'edge', 'strength', 'upside'],
  'challenge': ['problem', 'issue', 'difficulty', 'hurdle', 'obstacle'],
  'issue': ['problem', 'matter', 'concern', 'question', 'point'],
  'problem': ['issue', 'challenge', 'difficulty', 'trouble', 'snag'],
  'solution': ['answer', 'fix', 'resolution', 'remedy', 'way out'],
}

// ============================================================================
// CORE TRANSFORMATION FUNCTIONS
// ============================================================================

function getRandomElement<T>(arr: T[], random: () => number): T {
  return arr[Math.floor(random() * arr.length)]
}

/**
 * Aggressively remove AI signal patterns
 */
function destroyAIPatterns(text: string): string {
  let result = text
  
  for (const [pattern, replacement] of AI_SIGNAL_PATTERNS) {
    result = result.replace(pattern, replacement)
  }
  
  // Clean up artifacts
  result = result
    .replace(/\s{2,}/g, ' ')
    .replace(/\.\s*\./g, '.')
    .replace(/,\s*,/g, ',')
    .replace(/^\s+/gm, '')
    .trim()
  
  return result
}

/**
 * Replace words with synonyms to break vocabulary patterns
 */
function applySynonymReplacement(text: string, intensity: number, random: () => number): string {
  let result = text
  
  for (const [word, synonyms] of Object.entries(SYNONYM_MAP)) {
    const regex = new RegExp(`\\b${word}\\b`, 'gi')
    result = result.replace(regex, (match) => {
      // Higher intensity = more replacements
      if (random() < intensity * 0.7) {
        const synonym = getRandomElement(synonyms, random)
        // Preserve capitalization
        if (match[0] === match[0].toUpperCase()) {
          return synonym.charAt(0).toUpperCase() + synonym.slice(1)
        }
        return synonym
      }
      return match
    })
  }
  
  return result
}

/**
 * Segment text into sentences
 */
function segment(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(s => s.trim().length > 0)
    .map(s => s.trim())
}

/**
 * Add human-like sentence starters
 */
function addSentenceStarters(
  sentences: string[], 
  style: 'casual' | 'academic' | 'professional',
  intensity: number,
  random: () => number
): string[] {
  const starters = SENTENCE_STARTERS[style]
  
  return sentences.map((sentence, index) => {
    // Higher probability for transformation
    // Skip first sentence, higher chance for every 2-3 sentences
    if (index === 0) return sentence
    if (random() < intensity * 0.5) {
      const starter = getRandomElement(starters, random)
      // Lowercase the first letter of the sentence
      const lowered = sentence.charAt(0).toLowerCase() + sentence.slice(1)
      return `${starter} ${lowered}`
    }
    return sentence
  })
}

/**
 * Add parenthetical asides mid-sentence
 */
function addParentheticalAsides(
  sentences: string[],
  style: 'casual' | 'academic' | 'professional',
  intensity: number,
  random: () => number
): string[] {
  const asides = PARENTHETICAL_ASIDES[style]
  
  return sentences.map(sentence => {
    if (random() < intensity * 0.35 && sentence.split(' ').length > 8) {
      const words = sentence.split(' ')
      const insertPos = Math.floor(words.length * 0.4) + Math.floor(random() * (words.length * 0.3))
      const aside = getRandomElement(asides, random)
      words.splice(insertPos, 0, aside)
      return words.join(' ')
    }
    return sentence
  })
}

/**
 * Add discourse connectors between sentences
 */
function addDiscourseConnectors(
  sentences: string[],
  style: 'casual' | 'academic' | 'professional',
  intensity: number,
  random: () => number
): string[] {
  const connectors = DISCOURSE_CONNECTORS[style]
  
  return sentences.map((sentence, index) => {
    if (index > 0 && random() < intensity * 0.3) {
      const connector = getRandomElement(connectors, random)
      const lowered = sentence.charAt(0).toLowerCase() + sentence.slice(1)
      return `${connector} ${lowered}`
    }
    return sentence
  })
}

/**
 * Add sentence enders for emphasis
 */
function addSentenceEnders(
  sentences: string[],
  style: 'casual' | 'academic' | 'professional',
  intensity: number,
  random: () => number
): string[] {
  const enders = SENTENCE_ENDERS[style]
  
  return sentences.map(sentence => {
    if (random() < intensity * 0.25 && sentence.endsWith('.')) {
      const ender = getRandomElement(enders, random)
      return sentence.slice(0, -1) + ender
    }
    return sentence
  })
}

/**
 * Reorder clauses within sentences
 */
function reorderClauses(sentences: string[], intensity: number, random: () => number): string[] {
  return sentences.map(sentence => {
    // Only reorder sentences with commas (likely have clauses)
    if (random() < intensity * 0.3 && sentence.includes(',')) {
      const parts = sentence.split(/,\s*/)
      if (parts.length === 2 && parts[0].length > 10 && parts[1].length > 10) {
        // Swap the two parts
        const first = parts[1].charAt(0).toUpperCase() + parts[1].slice(1)
        const second = parts[0].charAt(0).toLowerCase() + parts[0].slice(1)
        // Remove period from what was the end, add to new end
        const cleanSecond = second.replace(/\.$/, '')
        const cleanFirst = first.replace(/\.$/, '')
        return `${cleanFirst}, ${cleanSecond}.`
      }
    }
    return sentence
  })
}

/**
 * Split long sentences into shorter ones
 */
function splitLongSentences(sentences: string[], intensity: number, random: () => number): string[] {
  const result: string[] = []
  
  for (const sentence of sentences) {
    const words = sentence.split(' ')
    
    // Split sentences longer than 20 words
    if (words.length > 20 && random() < intensity * 0.5) {
      const midpoint = Math.floor(words.length / 2)
      // Find a good break point near the middle
      let breakPoint = midpoint
      for (let i = midpoint - 3; i <= midpoint + 3; i++) {
        if (i > 0 && i < words.length && 
            (words[i-1].endsWith(',') || ['and', 'but', 'or', 'which', 'that', 'where', 'when'].includes(words[i].toLowerCase()))) {
          breakPoint = i
          break
        }
      }
      
      const first = words.slice(0, breakPoint).join(' ').replace(/,$/, '') + '.'
      const secondPart = words.slice(breakPoint).join(' ')
      const second = secondPart.charAt(0).toUpperCase() + secondPart.slice(1)
      
      result.push(first)
      result.push(second)
    } else {
      result.push(sentence)
    }
  }
  
  return result
}

/**
 * Merge short adjacent sentences
 */
function mergeShortSentences(sentences: string[], intensity: number, random: () => number): string[] {
  const result: string[] = []
  let i = 0
  
  while (i < sentences.length) {
    const current = sentences[i]
    const next = sentences[i + 1]
    
    // Merge if both are short
    if (next && 
        current.split(' ').length < 8 && 
        next.split(' ').length < 8 &&
        random() < intensity * 0.4) {
      const connectors = ['— ', ' and ', '; ', ', and so ']
      const connector = getRandomElement(connectors, random)
      const merged = current.replace(/\.$/, '') + connector + next.charAt(0).toLowerCase() + next.slice(1)
      result.push(merged)
      i += 2
    } else {
      result.push(current)
      i++
    }
  }
  
  return result
}

/**
 * Create rhythm variation (burstiness)
 */
function createRhythmVariation(sentences: string[], intensity: number, random: () => number): string[] {
  const result: string[] = []
  
  for (let i = 0; i < sentences.length; i++) {
    const sentence = sentences[i]
    
    // Occasionally add a very short interjection
    if (random() < intensity * 0.2) {
      const interjections = [
        "Right.",
        "Exactly.",
        "See?",
        "Point taken.",
        "Fair.",
        "Noted.",
        "Clear?",
        "Got it?",
        "Makes sense.",
        "Key point.",
        "Big deal.",
        "Worth noting.",
        "Important.",
        "True.",
        "Interesting.",
      ]
      result.push(getRandomElement(interjections, random))
    }
    
    result.push(sentence)
    
    // Occasionally add a reflective short sentence after
    if (random() < intensity * 0.15) {
      const reflections = [
        "Think about that.",
        "Let that sink in.",
        "Worth considering.",
        "That's the key.",
        "Remember this.",
        "Don't forget this.",
        "This matters.",
        "Big difference.",
        "Subtle but important.",
        "Easy to miss.",
      ]
      result.push(getRandomElement(reflections, random))
    }
  }
  
  return result
}

/**
 * Add contractions to sound more natural
 */
function addContractions(text: string, style: 'casual' | 'academic' | 'professional', random: () => number): string {
  // More contractions for casual, some for professional, few for academic
  const contractionProbability = style === 'casual' ? 0.9 : style === 'professional' ? 0.6 : 0.2
  
  const contractions: [RegExp, string][] = [
    [/\bdo not\b/gi, "don't"],
    [/\bdoes not\b/gi, "doesn't"],
    [/\bdid not\b/gi, "didn't"],
    [/\bwill not\b/gi, "won't"],
    [/\bcannot\b/gi, "can't"],
    [/\bcan not\b/gi, "can't"],
    [/\bwould not\b/gi, "wouldn't"],
    [/\bshould not\b/gi, "shouldn't"],
    [/\bcould not\b/gi, "couldn't"],
    [/\bis not\b/gi, "isn't"],
    [/\bare not\b/gi, "aren't"],
    [/\bwas not\b/gi, "wasn't"],
    [/\bwere not\b/gi, "weren't"],
    [/\bhave not\b/gi, "haven't"],
    [/\bhas not\b/gi, "hasn't"],
    [/\bhad not\b/gi, "hadn't"],
    [/\bwould have\b/gi, "would've"],
    [/\bcould have\b/gi, "could've"],
    [/\bshould have\b/gi, "should've"],
    [/\bmight have\b/gi, "might've"],
    [/\bmust have\b/gi, "must've"],
    [/\bit is\b/gi, "it's"],
    [/\bthat is\b/gi, "that's"],
    [/\bthere is\b/gi, "there's"],
    [/\bwhat is\b/gi, "what's"],
    [/\bwho is\b/gi, "who's"],
    [/\bwhere is\b/gi, "where's"],
    [/\bhow is\b/gi, "how's"],
    [/\bI am\b/gi, "I'm"],
    [/\bI have\b/gi, "I've"],
    [/\bI will\b/gi, "I'll"],
    [/\bI would\b/gi, "I'd"],
    [/\bI had\b/gi, "I'd"],
    [/\byou are\b/gi, "you're"],
    [/\byou have\b/gi, "you've"],
    [/\byou will\b/gi, "you'll"],
    [/\byou would\b/gi, "you'd"],
    [/\bwe are\b/gi, "we're"],
    [/\bwe have\b/gi, "we've"],
    [/\bwe will\b/gi, "we'll"],
    [/\bwe would\b/gi, "we'd"],
    [/\bthey are\b/gi, "they're"],
    [/\bthey have\b/gi, "they've"],
    [/\bthey will\b/gi, "they'll"],
    [/\bthey would\b/gi, "they'd"],
    [/\blet us\b/gi, "let's"],
  ]
  
  let result = text
  for (const [pattern, replacement] of contractions) {
    if (random() < contractionProbability) {
      result = result.replace(pattern, replacement)
    }
  }
  
  return result
}

/**
 * Create paragraph structure with variation
 */
function paragraphize(sentences: string[], intensity: number, random: () => number): string {
  const paragraphs: string[] = []
  let buffer: string[] = []
  
  for (const sentence of sentences) {
    buffer.push(sentence)
    
    // Variable paragraph length (2-5 sentences typically)
    const minLen = 2
    const breakChance = 0.2 + (intensity * 0.2)
    
    if (buffer.length >= minLen && random() < breakChance) {
      paragraphs.push(buffer.join(' '))
      buffer = []
    }
  }
  
  if (buffer.length > 0) {
    paragraphs.push(buffer.join(' '))
  }
  
  return paragraphs.join('\n\n')
}

// ============================================================================
// MAIN EXPORT: MAXIMUM HUMANIZE
// ============================================================================

export function maximumHumanize(aiText: string, options: HumanizeOptions = {}): HumanizeResult {
  const {
    intensity = 0.85, // Default much higher now
    preserveTechnicalTerms = false,
    style = 'professional',
    enableDrift = true,
    enableRhythmChaos = true,
  } = options
  
  const random = Math.random
  
  const stats = {
    originalWordCount: aiText.split(/\s+/).length,
    finalWordCount: 0,
    sentencesModified: 0,
    stanceInjectionsAdded: 0,
    driftsAdded: 0,
  }
  
  const transformations: string[] = []
  
  // Step 1: Destroy AI patterns aggressively
  let text = destroyAIPatterns(aiText)
  transformations.push('AI pattern destruction')
  
  // Step 2: Apply synonym replacement
  if (!preserveTechnicalTerms) {
    text = applySynonymReplacement(text, intensity, random)
    transformations.push('Synonym replacement')
  }
  
  // Step 3: Segment into sentences
  let sentences = segment(text)
  
  // Step 4: Reorder clauses within sentences
  sentences = reorderClauses(sentences, intensity, random)
  transformations.push('Clause reordering')
  
  // Step 5: Split long sentences
  sentences = splitLongSentences(sentences, intensity, random)
  transformations.push('Sentence splitting')
  
  // Step 6: Merge short sentences occasionally
  sentences = mergeShortSentences(sentences, intensity, random)
  transformations.push('Sentence merging')
  
  // Step 7: Add human-like sentence starters
  sentences = addSentenceStarters(sentences, style, intensity, random)
  stats.stanceInjectionsAdded = sentences.filter((s, i) => i > 0).length
  transformations.push('Human sentence starters')
  
  // Step 8: Add parenthetical asides
  if (enableDrift) {
    sentences = addParentheticalAsides(sentences, style, intensity, random)
    transformations.push('Parenthetical asides')
  }
  
  // Step 9: Add discourse connectors
  sentences = addDiscourseConnectors(sentences, style, intensity, random)
  transformations.push('Discourse connectors')
  
  // Step 10: Add sentence enders for emphasis
  sentences = addSentenceEnders(sentences, style, intensity, random)
  transformations.push('Emphasis enders')
  
  // Step 11: Create rhythm variation
  if (enableRhythmChaos) {
    sentences = createRhythmVariation(sentences, intensity, random)
    transformations.push('Rhythm variation')
  }
  
  // Step 12: Paragraphize
  let finalText = paragraphize(sentences, intensity, random)
  transformations.push('Paragraph structuring')
  
  // Step 13: Add contractions
  finalText = addContractions(finalText, style, random)
  transformations.push('Contraction injection')
  
  // Final cleanup
  finalText = finalText
    .replace(/\s{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim()
  
  stats.finalWordCount = finalText.split(/\s+/).length
  stats.sentencesModified = sentences.length
  
  return {
    originalText: aiText,
    humanizedText: finalText,
    transformationsApplied: transformations,
    stats,
  }
}

export function quickHumanize(aiText: string): string {
  return maximumHumanize(aiText, {
    intensity: 0.6,
    preserveTechnicalTerms: true,
    style: 'professional',
    enableDrift: false,
    enableRhythmChaos: false,
  }).humanizedText
}

export function academicHumanize(aiText: string): string {
  return maximumHumanize(aiText, {
    intensity: 0.75,
    preserveTechnicalTerms: true,
    style: 'academic',
    enableDrift: true,
    enableRhythmChaos: true,
  }).humanizedText
}
