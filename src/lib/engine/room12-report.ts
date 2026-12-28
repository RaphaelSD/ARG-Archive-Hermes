// Short answers only. Do not treat a keyword inside a contradictory sentence as a verdict.
function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^а-я0-9a-z]+/gu, ' ')
    .trim();
}

function matchesCause(input: string) {
  const cause = input
    .replace(/^(?:причина смерти|клара умерла|клара погибла|смерть наступила|умерла|погибла) /, '')
    .replace(/^от /, '');
  if (/^(?:клару |ее |клара )?(?:была )?(?:задушили|задушена)(?: руками)?$/.test(cause)) return true;
  if (/^(?:удушени[ея](?: руками)?|удушье|удушья)$/.test(cause)) return true;
  // Accept the examiner's own wording as well as the short cause of death.
  const asphyxia = /^(?:(?:механическ(?:ая|ой)|странгуляционн(?:ая|ой)) )?асфикси[яи]/;
  if (cause.match(asphyxia)?.[0] === cause) return true;
  const detail = cause.replace(asphyxia, '').replace(/^ (?:в результате |из за |от )?/, '');
  return /^(?:сдавлени[ея]|сдавливани[ея]) шеи(?: тупым предметом)?$/.test(detail);
}

export const reportQuestions = [
  {
    text: 'От чего погибла Клара?',
    format: 'Причина смерти, коротко',
    source: 'D02',
    label: 'Акт вскрытия',
    hint: 'Назовите причину смерти из заключения эксперта.',
    accepts: matchesCause,
  },
  {
    text: 'Какое украшение Клара обычно носила на правой руке?',
    format: 'Название предмета',
    source: 'D02',
    label: 'Заключение эксперта',
    hint: 'Сверьте след на пальце Клары с описью вещей.',
    accepts: (s: string) =>
      /^(?:(?:она |клара )?носила |пропало |исчезло |не было )?(?:(?:тонкое|серебряное|тонкого|серебряного) ){0,2}(?:кольцо|колечко|кольца|перстень)(?: из серебра| на (?:правой руке|безымянном пальце))?$/.test(
        s,
      ),
  },
  {
    text: 'На каких отметках остановлены часы, от самого раннего дела до дела Клары?',
    format: 'Три цифры по порядку',
    source: 'A01',
    label: 'Карточка A-118',
    hint: 'Начните с более старой карточки. Последняя отметка — на часах Клары.',
    accepts: (s: string) =>
      /^(?:1 ?2 ?3|один два три|раз два три|от 1 до 3|на 1 на 2 на 3)$/.test(s.replace(/ и /g, ' ')),
  },
  {
    text: 'Достаточно ли доказательств, чтобы назвать убийцу?',
    format: 'Да или нет',
    source: 'D10',
    label: 'Хронология',
    hint: 'Можно ли по этим данным доказать вину конкретного человека? Ответьте одним словом.',
    accepts: (s: string) =>
      /^(?:нет|нет недостаточно|нет доказательств недостаточно|нет нельзя|нет невозможно|нет не достаточно|не хватает|недостаточно|не достаточно|доказательств недостаточно|недостаточно доказательств|нельзя|невозможно|неизвестно|не установлен|личность не установлена|не установлена|не знаем)$/.test(
        s,
      ),
  },
];

export function checkReport(answers: string[]) {
  return reportQuestions.map((q, i) => q.accepts(normalize(answers[i] ?? '')));
}
