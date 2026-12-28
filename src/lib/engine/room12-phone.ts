// The notebook gives two independent clues. The exchange cannot identify a caller.
export function checkStationCall(time: string, number: string) {
  if (time <= '21:00') return 'Этот звонок сделан до девяти вечера. Сверьте время с блокнотом.';
  if (!number.endsWith('04')) return 'У этого номера другие последние цифры. Сверьте их с записью Клары.';
  return null;
}
