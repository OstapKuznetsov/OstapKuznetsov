// Высота, которую закрывает экранная клавиатура (iOS не меняет размер страницы, меняется только visualViewport).
export function keyboardInset(innerHeight, vvHeight, vvOffsetTop = 0) {
  const covered = innerHeight - vvHeight - vvOffsetTop;
  return covered > 80 ? Math.round(covered) : 0; // меньшее считаем дрожанием адресной строки
}
