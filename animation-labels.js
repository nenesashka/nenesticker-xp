const keys=['stop','motionOn','fps','motion','color','colorOn','letters','plates','cutouts','hue','speed','palette','paletteHint','stencil'];
const catalogs={
  ru:['Стоп-моушен','Двигать надписи и фото','Кадры/с','Размах','Смена цветов','Менять цвета','Буквы','Плашки','Вырезки','Сдвиг тона','Скорость','Резко, по палитре','Цвета из вкладки «Текст»','Чередовать вырезанные и обычные буквы'],
  en:['Stop motion','Animate text and photos','Frames/s','Amount','Color cycling','Cycle colors','Letters','Labels','Cutouts','Hue shift','Speed','Snap to palette colors','Uses colors from the Text tab','Alternate cutout and regular letters'],
  es:['Stop motion','Animar texto y fotos','Fotogramas/s','Intensidad','Ciclo de color','Alternar colores','Letras','Fondos','Recortes','Cambio de tono','Velocidad','Saltos de color de la paleta','Usa los colores de la pestaña Texto','Alternar letras recortadas y normales'],
  fr:['Stop motion','Animer texte et photos','Images/s','Amplitude','Cycle de couleurs','Faire varier les couleurs','Lettres','Étiquettes','Découpes','Décalage de teinte','Vitesse','Changer de couleur par à-coups','Couleurs de l’onglet Texte','Alterner lettres découpées et normales'],
  uk:['Стоп-моушен','Рухати написи й фото','Кадри/с','Розмах','Зміна кольорів','Змінювати кольори','Літери','Плашки','Вирізки','Зсув тону','Швидкість','Різко, за палітрою','Кольори з вкладки «Текст»','Чергувати вирізані й звичайні літери'],
  ja:['ストップモーション','文字と写真を動かす','フレーム/秒','動きの幅','色の変化','色を変える','文字','文字背景','切り抜き','色相シフト','速さ','パレットの色に切り替える','「テキスト」タブの色を使用','切り抜き文字と通常の文字を交互に表示'],
  zh:['定格动画','让文字和照片动起来','帧/秒','幅度','颜色循环','变换颜色','文字','文字底板','剪贴图','色相偏移','速度','按调色板跳色','使用「文字」页的颜色','交替显示镂空和普通文字'],
  ko:['스톱 모션','글자와 사진 움직이기','초당 프레임','움직임 폭','색상 순환','색상 바꾸기','글자','글자 배경','오려낸 이미지','색조 이동','속도','팔레트 색으로 즉시 전환','텍스트 탭의 색상 사용','오려낸 글자와 일반 글자 번갈아 표시'],
  de:['Stop-Motion','Schrift und Fotos animieren','Bilder/s','Stärke','Farbwechsel','Farben wechseln','Buchstaben','Textflächen','Ausschnitte','Farbtonänderung','Tempo','Palettenfarben abrupt wechseln','Farben aus dem Text-Tab','Ausgestanzte und normale Schrift abwechseln'],
  ar:['إيقاف الحركة','تحريك النص والصور','إطارات/ث','مدى الحركة','تدوير الألوان','تغيير الألوان','الحروف','خلفيات النص','القصاصات','إزاحة درجة اللون','السرعة','تبديل ألوان اللوحة فورًا','يستخدم ألوان تبويب النص','التناوب بين الحروف المفرغة والعادية'],
};
export function updateAnimationLabels() {
  const values=catalogs[document.documentElement.lang] ?? catalogs.en;
  for (const node of document.querySelectorAll('[data-anim-label]')) node.textContent=values[keys.indexOf(node.dataset.animLabel)];
}
