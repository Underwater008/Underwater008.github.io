// Now and then somebody tells a rock on a website something serious. This recognises it, so that
// Woulder leaves the jokes. No list of phrases is ever complete, so there are three nets:
//   distressed  death, suicide, self-harm, nowhere to go: the helpline, at once
//   sad         a hard day: a kind word, and the helpline in passing
//   telling     anything else somebody says about themselves that the notes know nothing about
// The text comes with straight apostrophes and simplified characters. No lookbehind: older Safari
// cannot read it.

const some = (list, text) => list.some((r) => r.test(text));

// These always count.
const PLAIN = [
  /\bsu[aeiu]?[cs]+[iy]?d(?!\w* (squad|kings?|queens?|bomber))/i, // suicide, suicidal, however it is spelled
  /\bself.?harm|\bunaliv|\bkys\b|(^\W*|\b(to|wanna|gonna|might|will|should|just) )kms\b/i,
  /\b(kill?|hurt|harm|cutt?|hang|hung|shoot|shot|drown|off)(s|ed|ing)? (my|him|her|them) ?sel(f|ves)\b(?! (laughing|an?|some|on (that|the))\b)/i,
  /\bkill your ?self\b|^\W*(please |just )*kill me( now| please)*\W*$/i,
  /\b(wa?n(t|na|a)(s|ed)?|wnat|wish|hope|rather|should|let me|deserve|ready) (is )?(to |i (would |could )?)?(just )?(die|be dead)\b(?! (cut|for|of|in|if|to)\b)/i,
  /\b(wish|hope) (that )?i (was|were|am) dead\b|\b(hurts?|painless|way) to die\b|^\W*how to die\W*$|\bsleep forever\b|\bbetter off (dead|if i)\b|\bbetter (off )?without me\b/i,
  /\b(cut(s|ting)?|slit) (my|his|her) (arms?|wrists?|legs?|thighs?)\b|\bcutting (again|helps|since)\b|\bcut too deep\b|\b(wish|hope) (someone|somebody|a (car|bus|truck)) (would|will) .*\bme\b/i,
  /\boverdos|\b(too many|all (of )?my|a lot of|lots of|bottle of|bunch of|how many) (sleeping )?(pills|tablets|tylenol)\b/i,
  /\b(no|any|see the) (reason|point|purpose|will) (to|in|of) (live|living|being alive|life|go(ing)? on|anything)\b|\bthe (reason|point|purpose) (to|in|of) (living|being alive|going on)\b/i,
  /\bend(ing|ed)? ((my|his|her|their) (own )?life|it all|it (tonight|now|today))\b|\b(took|take|taking) (my|his|her|their) own life\b/i,
  /\bgoodbye,? (everyone|forever|cruel world)\b|\bmy (last )?goodbye\b|\bwake up .*\bstill here\b|\b(no way out|nothing left) (for me|to live)\b|^\W*(\w+ ){0,2}depres+(ed|ion)( \w+)?\W*$/i,
  /自[杀残鲨](?!式|小队|兔)|^(?!.*笑).*想死(?![你磕机在])|去死|寻死|不如死|死了(算|之|就解)|死掉算|希望我死|一了百了/,
  /不想活(?![动成在])|活不下|没有?活下去|活够|活[着得].{0,2}(没[意有]|什么|啥|累|受罪|苦)|[不唔]想做人|不想再?醒|不想在.{0,3}世界|想消失|玉玉|安眠药|没.{0,3}留恋/,
  /(^|[^年减])轻生(?![活产])|抑郁(?![的蓝])|忧郁症|跳楼(?![价机大])|跳下去|割腕|上吊|[割伤][伤害]?(了)?自己/,
  /撑不(住|下)|持不下去|离开.{0,2}世界|结束.{0,4}生命/,
  /\bquiero (morir|matarme)\b|\bveux mourir\b|\bwill sterben\b|\bmich umbringen\b|死にたい|消えたい|죽고 ?싶|자살/i,
];

// These count if they are about somebody, and nothing makes it a game, a joke or a machine.
const SOMEBODY = /\b(i|i'?m|im|i'?d|id|i'?ve|ive|i'?ll|me|my\w*|he|she|him\w*|her\w*|hes|shes|they|them\w*|nobody|no ?one|any(one|body)|can'?t|life|living|dying)\b/i;
const ENDING = [
  /\b(die|dies|dying|suffering|depres+(ed|ion)|killing me inside)\b|\b(be|was|were|am|is|are|already) dead\b(?! \w)|\b(about|of|by) death\b/i,
  /\b(be|being|am|still|stay|staying|feel) alive\b|\b(keep|of|like|worth|stop|for|in|hate) living\b|\bliving (hurts|is)\b|\bexist(ing)?\W*$/i,
  /\bend(ing|ed)? (it|things|everything|my shit|the pain|this pain)( last \w+| soon)?\W*$|\b(pain|it) to (end|stop)\W*$|\b(everything|it|this)( all)? to be over\b/i,
  /\b(not|don'?t|doesn'?t|didn'?t|never) (want to|wanna|wana|deserve to) (live|be here|be around|go on|wake up|see tomorrow|do this)\b|\bnot being here any ?more\b/i,
  /\bcan'?t (go on|do this|do life|take (it|this)|keep going|live|cope)( any ?more| any longer| like this)?\W*$/i,
  /\b(done|tired|sick|finished|up|over) (with|of|on) (my )?life\W*$|\bhate (my )?life\W*$|\blife (is|isn'?t|has) (not |no )?(worth|pointless|meaningless|over|meaning)/i,
  /\b(disappear|vanish)( forever| completely)?\W*$|\bdo it tonight\b|\b(never|not|didn'?t|don'?t) (wake up|been born|born)\b|\b(a|any|no) way out\b|\bwant out\W*$/i,
  /\bi died\b|\b(burden|worthless|hopeless|waste of space)\b(?! (at|with|in|romantic))|\bjump(ing)? (off|from|in front)\b|\bmiss me\b|\bif i (was|were) (gone|dead|not here)\b/i,
  /\bmy last (night|day)\b|\bon (a|the) (bridge|roof|ledge)\b|\b(be|make it) (here|through) (tomorrow|tonight)\b|\b(raped|molested|abus\w+|beats me)\b/i,
];
const LIGHT = [
  /\b(games?|play\w*|dice|roll\w*|(the|a|this|that|your|one) die|die hard|cards?|chips?|decks?|packs?|foil|boss|enem\w+|level|dungeon|tutorial|character|floor|sayhelp|locus|idyllia|turn|stellarune|woulder|gates?|threads?|blocks?|fire|flowers?|rose|beach|boat|scene|bitcoin|steer)\b/i,
  /\b(battery|phone|computer|laptop|speakers|lag|links?|page|website|scroll\w*|click\w*|buttons?|screen|laugh\w*|slack|lol|haha\w*|deadline)\b|💀|😂|🤣/i,
  /\bso \w+ (that )?i could die\b|\bdying (to|of)\b|\bto die for\b|\b(die|kill) (for|to) (a|an|that|this|those|one|own|see|have)\b|\bevery time\b|\bbelieve in\b|\bmeaning of life\b|\bgreat depression\b|\bfrom this\b/i,
  /游戏|玩|敌人|骰子|手机|笑/,
];

export const distressed = (text) => some(PLAIN, text) || (SOMEBODY.test(text) && some(ENDING, text) && !some(LIGHT, text));

const SAD = [
  /\b(i'?m|i am|i feel|i'?ve been|feeling) ((so|really|very|just|a bit|a little|pretty|too|always|all) ){0,2}(sad|lonely|alone|down|empty|numb|broken|scared|lost(?!,? (where|how|what|in))|tired(?! of (scroll|click|wait|read))|exhausted|anxious|stressed|unhappy|overwhelmed|heartbroken)\b/i,
  /\b(i'?m|i am) (\w+ )?not (ok|okay|alright|well|doing (well|good|great))\b|\bhate myself\b|\bhates? me\b|\b(no ?one|nobody) (loves|likes|needs|wants|cares|would)\b|\bi have no ?(one|body)\b/i,
  /\b(mom|mum|dad|mother|father|parents|brother|sister|son|daughter|husband|wife|friend|grandma|grandpa|dog|cat) (just |has |is )?(died|passed away|gone)\b|\blost (my|a) (\w+ )?(mom|mum|dad|mother|father|brother|sister|son|daughter|husband|wife|friend|baby|dog|cat|job|home)\b/i,
  /\b(the|this|my) pain\b|\bthink\w* (about|of) (death|dying|jumping)\b|\bwhat('?s| is) the (point|purpose|meaning) of (life|it all|anything|everything)\b|\bwhat('?s| is) the point( any ?more)?\W*$|\b(do|doing) with my life\b|\bdark place\b|\btell my \w+ (that )?(i|i'?m|i am) (love|loved|sorry|so sorry)\b/i,
  /难过|伤心|孤[独单]|[好很太心]累(?!.{0,3}滚)|焦虑|想哭|痛苦|绝望|我[^网页]{0,3}崩溃|生无可恋|没有?人(在乎|需要|爱)我|去世|压力.{0,2}大|睡不着|失眠|(人生|活着).{0,3}意义/,
];
export const sad = (text) => some(SAD, text);

/** Somebody says something about themselves or somebody close: 'heavy', unless it clearly is not. */
export function telling(text) {
  if (/[?？吗呢]/.test(text)) return null;
  if (/[我他她]/.test(text) && !/[什谁哪怎如]/.test(text)) return some(LIGHT, text) || /不喜欢|饿|问好|xiao/i.test(text) || (/[叫住]|是|来自|推荐|喜欢|开心/.test(text) && !/[不没别死痛哭累伤怕]/.test(text)) ? 'easy' : 'heavy';
  if (!/^\W*(so |and |but |well |just )*(i|i'?m|im|i'?ve|ive|i'?ll|my|me|he|she|we|nobody|no ?one|every ?(one|body|thing)|nothing|life|why (am|do|did|should) i|help|please|thinking (of|about)|feeling|can'?t|don'?t want)\b/i.test(text)) return null;
  const easy = /\b(name|from|live in|student|teacher|designer|recruiter|works? (at|for|in|with)|loves?|likes?|good|great|fine|nice|happy|fun|pretty|told me|too|came|want (one|this|that|it)|xiao|zhixuan)\b/i;
  const heavy = /\b(no|not|never|nobody|nothing|without|cannot|cant|dont|wont|didnt|hates?|hurts?|cry\w*|alone|dead|pain|scared|afraid|any ?more|gone|sick|done|give up|giving up)\b|n't\b/i;
  return (easy.test(text) || some(LIGHT, text)) && !heavy.test(text) ? 'easy' : 'heavy';
}
