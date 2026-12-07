// Built-in sticker packs: a panda and a fox, 25 stickers each, sorted into categories.
// Every sticker is drawn here as SVG from shared parts (body, face, props, caption).
const StickerArt = (() => {
  const INK = '#2a2a2e';
  const FONT = "'Arial Rounded MT Bold','Avenir Next Rounded','Avenir Next',Helvetica,Arial,sans-serif";

  // white die-cut edge + soft shadow around the whole drawing
  const wrap = (inner, W = 200, H = 200) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}">` +
    `<defs><filter id="o" x="-15%" y="-15%" width="130%" height="130%"><feMorphology in="SourceAlpha" operator="dilate" radius="5" result="d"/>` +
    `<feFlood flood-color="#fff"/><feComposite in2="d" operator="in" result="w"/><feOffset in="d" dy="2.5" result="so"/>` +
    `<feFlood flood-color="#000" flood-opacity=".2"/><feComposite in2="so" operator="in" result="s"/>` +
    `<feMerge><feMergeNode in="s"/><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>` +
    `<g filter="url(#o)">${inner}</g></svg>`;

  // ---------------- animals ----------------
  const SPECIES = {
    panda: {
      fur: '#ffffff', dark: INK, eyeInk: '#ffffff', belly: null, nose: INK,
      back: () => '',
      ears: () => `<circle cx="60" cy="50" r="17" fill="${INK}"/><circle cx="140" cy="50" r="17" fill="${INK}"/>`,
      body: () => `<ellipse cx="100" cy="148" rx="40" ry="31" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
        `<ellipse cx="80" cy="176" rx="14" ry="9" fill="${INK}"/><ellipse cx="120" cy="176" rx="14" ry="9" fill="${INK}"/>`,
      arm: (x, y, rot) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="17" transform="rotate(${rot} ${x} ${y})" fill="${INK}"/>`,
      head: () => `<ellipse cx="100" cy="86" rx="52" ry="46" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
        `<ellipse cx="79" cy="86" rx="13" ry="16" transform="rotate(-28 79 86)" fill="${INK}"/>` +
        `<ellipse cx="121" cy="86" rx="13" ry="16" transform="rotate(28 121 86)" fill="${INK}"/>`,
      eyeY: 85, eyeX: 21, noseY: 101, mouthY: 108, blushY: 104,
    },
    fox: {
      fur: '#f28a3c', dark: '#3a2a24', eyeInk: '#3a2a24', nose: '#3a2a24',
      back: () => `<ellipse cx="148" cy="150" rx="17" ry="36" transform="rotate(38 148 150)" fill="#f28a3c" stroke="${INK}" stroke-width="3"/>` +
        `<ellipse cx="164" cy="128" rx="9" ry="13" transform="rotate(38 164 128)" fill="#fff6ea"/>`,
      ears: () => `<path d="M54 66 L62 18 L94 46 Z" fill="#f28a3c" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
        `<path d="M146 66 L138 18 L106 46 Z" fill="#f28a3c" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
        `<path d="M63 54 L66 31 L82 46 Z" fill="#3a2a24"/><path d="M137 54 L134 31 L118 46 Z" fill="#3a2a24"/>`,
      body: () => `<ellipse cx="100" cy="150" rx="37" ry="29" fill="#f28a3c" stroke="${INK}" stroke-width="3"/>` +
        `<ellipse cx="100" cy="157" rx="21" ry="17" fill="#fff6ea"/>` +
        `<ellipse cx="81" cy="177" rx="13" ry="8" fill="#3a2a24"/><ellipse cx="119" cy="177" rx="13" ry="8" fill="#3a2a24"/>`,
      arm: (x, y, rot) => `<ellipse cx="${x}" cy="${y}" rx="10" ry="16" transform="rotate(${rot} ${x} ${y})" fill="#e07428" stroke="${INK}" stroke-width="2.5"/>`,
      head: () => `<ellipse cx="100" cy="86" rx="54" ry="44" fill="#f28a3c" stroke="${INK}" stroke-width="3"/>` +
        `<path d="M48 90 Q74 84 100 106 Q126 84 152 90 Q142 128 100 130 Q58 128 48 90 Z" fill="#fff6ea"/>`,
      eyeY: 82, eyeX: 21, noseY: 104, mouthY: 110, blushY: 102,
    },
  };

  // more animals, built from a few shared pieces
  const bodyOf = (fur, belly, foot) => () => `<ellipse cx="100" cy="150" rx="38" ry="30" fill="${fur}" stroke="${INK}" stroke-width="3"/>` +
    (belly ? `<ellipse cx="100" cy="157" rx="22" ry="18" fill="${belly}"/>` : '') +
    `<ellipse cx="81" cy="177" rx="13" ry="8" fill="${foot}" stroke="${INK}" stroke-width="2"/><ellipse cx="119" cy="177" rx="13" ry="8" fill="${foot}" stroke="${INK}" stroke-width="2"/>`;
  const armOf = (fur) => (x, y, rot) => `<ellipse cx="${x}" cy="${y}" rx="10" ry="16" transform="rotate(${rot} ${x} ${y})" fill="${fur}" stroke="${INK}" stroke-width="2.5"/>`;
  const headOf = (fur, rx = 52, ry = 45, cy = 86) => `<ellipse cx="100" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fur}" stroke="${INK}" stroke-width="3"/>`;
  const poly = (d, fill, sw = 3) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const tailLine = (d, fur, w = 13) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${fur}" stroke-width="${w}" stroke-linecap="round"/>`;
  const dotNose = (y, c) => () => `<ellipse cx="100" cy="${y}" rx="6.5" ry="4.5" fill="${c}"/>`;
  const triNose = (y, c, w = 7) => () => `<path d="M${100 - w} ${y - 3} Q100 ${y - 5} ${100 + w} ${y - 3} Q100 ${y + 8} ${100 - w} ${y - 3} Z" fill="${c}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
  Object.assign(SPECIES, {
    cat: {
      dark: INK, eyeInk: INK, eyeY: 84, eyeX: 22, noseY: 100, mouthY: 105, blushY: 102,
      back: () => tailLine('M136 168 Q178 168 170 122', '#aeb4c2'),
      ears: () => poly('M54 70 L58 20 L94 46 Z', '#aeb4c2') + poly('M146 70 L142 20 L106 46 Z', '#aeb4c2') + poly('M62 58 L63 34 L80 46 Z', '#ffb3c1', 0) + poly('M138 58 L137 34 L120 46 Z', '#ffb3c1', 0),
      body: bodyOf('#aeb4c2', '#eef0f5', '#aeb4c2'), arm: armOf('#aeb4c2'),
      head: () => headOf('#aeb4c2', 54, 44) + `<path d="M92 44 v10 M100 42 v12 M108 44 v10" stroke="#7d8497" stroke-width="3" stroke-linecap="round"/><ellipse cx="100" cy="104" rx="22" ry="15" fill="#eef0f5"/>` +
        `<path d="M44 98 l-18 -4 M44 106 l-18 4 M156 98 l18 -4 M156 106 l18 4" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
      noseDraw: triNose(98, '#ff8fa3', 6),
    },
    dog: {
      dark: INK, eyeInk: INK, eyeY: 82, eyeX: 21, noseY: 99, mouthY: 105, blushY: 101,
      back: () => tailLine('M136 162 Q160 150 158 124', '#d9a066', 12),
      ears: () => `<ellipse cx="48" cy="82" rx="16" ry="31" transform="rotate(14 48 82)" fill="#8a5a35" stroke="${INK}" stroke-width="3"/><ellipse cx="152" cy="82" rx="16" ry="31" transform="rotate(-14 152 82)" fill="#8a5a35" stroke="${INK}" stroke-width="3"/>`,
      body: bodyOf('#d9a066', '#fff1dc', '#d9a066'), arm: armOf('#d9a066'),
      head: () => headOf('#d9a066', 50, 44) + `<ellipse cx="124" cy="78" rx="14" ry="16" fill="#8a5a35" opacity=".9"/><ellipse cx="100" cy="104" rx="25" ry="18" fill="#fff1dc"/>`,
      noseDraw: () => `<ellipse cx="100" cy="97" rx="9" ry="6" fill="#2a2a2e"/><ellipse cx="97" cy="95" rx="3" ry="1.6" fill="#fff" opacity=".7"/>`,
    },
    rabbit: {
      dark: INK, eyeInk: INK, eyeY: 86, eyeX: 21, noseY: 101, mouthY: 107, blushY: 103,
      back: () => `<circle cx="144" cy="164" r="13" fill="#fff" stroke="${INK}" stroke-width="3"/>`,
      ears: () => `<ellipse cx="74" cy="36" rx="14" ry="36" transform="rotate(-8 74 36)" fill="#fff" stroke="${INK}" stroke-width="3"/><ellipse cx="126" cy="36" rx="14" ry="36" transform="rotate(8 126 36)" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
        `<ellipse cx="74" cy="38" rx="7" ry="26" transform="rotate(-8 74 38)" fill="#ffc2d1"/><ellipse cx="126" cy="38" rx="7" ry="26" transform="rotate(8 126 38)" fill="#ffc2d1"/>`,
      body: bodyOf('#fff', '#ffe3ea', '#fff'), arm: armOf('#fff'),
      head: () => headOf('#fff', 50, 44),
      noseDraw: () => `<path d="M94 98 Q100 94 106 98 Q100 106 94 98 Z" fill="#ff8fa3" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`,
    },
    bear: {
      dark: INK, eyeInk: INK, eyeY: 82, eyeX: 21, noseY: 98, mouthY: 106, blushY: 100,
      back: () => '',
      ears: () => `<circle cx="58" cy="50" r="17" fill="#b9834f" stroke="${INK}" stroke-width="3"/><circle cx="142" cy="50" r="17" fill="#b9834f" stroke="${INK}" stroke-width="3"/><circle cx="58" cy="51" r="8" fill="#e6c79f"/><circle cx="142" cy="51" r="8" fill="#e6c79f"/>`,
      body: bodyOf('#b9834f', '#e6c79f', '#b9834f'), arm: armOf('#b9834f'),
      head: () => headOf('#b9834f', 52, 45) + `<ellipse cx="100" cy="102" rx="24" ry="18" fill="#e6c79f"/>`,
      noseDraw: () => `<ellipse cx="100" cy="97" rx="8" ry="5.5" fill="#3a2a24"/>`,
    },
    frog: {
      dark: INK, eyeInk: INK, eyeY: 55, eyeX: 31, noseY: 96, mouthY: 104, blushY: 99,
      back: () => '',
      ears: () => `<circle cx="69" cy="54" r="21" fill="#7ccf5a" stroke="${INK}" stroke-width="3"/><circle cx="131" cy="54" r="21" fill="#7ccf5a" stroke="${INK}" stroke-width="3"/>`,
      body: bodyOf('#7ccf5a', '#eefbd0', '#7ccf5a'), arm: armOf('#7ccf5a'),
      head: () => headOf('#7ccf5a', 54, 40, 92) + `<circle cx="69" cy="55" r="14" fill="#fff"/><circle cx="131" cy="55" r="14" fill="#fff"/>`,
      noseDraw: () => `<circle cx="93" cy="95" r="2.4" fill="#3d8a26"/><circle cx="107" cy="95" r="2.4" fill="#3d8a26"/>`,
    },
    penguin: {
      dark: INK, eyeInk: INK, eyeY: 86, eyeX: 19, noseY: 100, mouthY: 108, blushY: 104,
      back: () => '',
      ears: () => '',
      body: bodyOf('#3d4660', '#fff', '#ffa94d'), arm: armOf('#3d4660'),
      head: () => headOf('#3d4660', 50, 46) + `<path d="M56 84 Q76 70 100 86 Q124 70 144 84 Q150 118 100 128 Q50 118 56 84 Z" fill="#fff"/>`,
      noseDraw: () => `<path d="M90 98 Q100 94 110 98 Q100 112 90 98 Z" fill="#ffa94d" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    },
    owl: {
      dark: INK, eyeInk: INK, eyeY: 84, eyeX: 22, noseY: 99, mouthY: 108, blushY: 104,
      back: () => '',
      ears: () => poly('M52 70 L50 22 L90 46 Z', '#a9764b') + poly('M148 70 L150 22 L110 46 Z', '#a9764b'),
      body: bodyOf('#a9764b', '#f1d9b5', '#ffa94d'), arm: armOf('#8f6038'),
      head: () => headOf('#a9764b', 54, 46) + `<circle cx="78" cy="84" r="20" fill="#fff" stroke="${INK}" stroke-width="2.5"/><circle cx="122" cy="84" r="20" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`,
      noseDraw: () => `<path d="M93 96 Q100 92 107 96 Q100 110 93 96 Z" fill="#ffb703" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    },
    pig: {
      dark: INK, eyeInk: INK, eyeY: 80, eyeX: 24, noseY: 104, mouthY: 116, blushY: 98,
      back: () => `<path d="M136 164 q20 -2 14 -16 q-10 -8 -16 3" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M136 164 q20 -2 14 -16 q-10 -8 -16 3" fill="none" stroke="#ffb3c7" stroke-width="4.5" stroke-linecap="round"/>`,
      ears: () => poly('M56 68 L48 30 L88 48 Z', '#ffb3c7') + poly('M144 68 L152 30 L112 48 Z', '#ffb3c7') + poly('M60 56 L57 40 L76 49 Z', '#ff8fab', 0) + poly('M140 56 L143 40 L124 49 Z', '#ff8fab', 0),
      body: bodyOf('#ffb3c7', '#ffd6e2', '#ff8fab'), arm: armOf('#ffb3c7'),
      head: () => headOf('#ffb3c7', 52, 44),
      noseDraw: () => `<ellipse cx="100" cy="102" rx="17" ry="12" fill="#ff8fab" stroke="${INK}" stroke-width="2.5"/><ellipse cx="93" cy="102" rx="3" ry="4.5" fill="${INK}"/><ellipse cx="107" cy="102" rx="3" ry="4.5" fill="${INK}"/>`,
    },
    unicorn: {
      dark: INK, eyeInk: '#5b3f8c', eyeY: 88, eyeX: 21, noseY: 104, mouthY: 110, blushY: 106,
      back: () => tailLine('M136 170 Q176 168 168 124', '#ff8fb1', 12) + tailLine('M136 170 Q166 170 160 134', '#74c0fc', 6),
      ears: () => `<circle cx="52" cy="70" r="17" fill="#ff8fb1"/><circle cx="148" cy="70" r="17" fill="#74c0fc"/><circle cx="56" cy="50" r="14" fill="#b197fc"/><circle cx="144" cy="50" r="14" fill="#8ce99a"/>` +
        poly('M62 62 L60 24 L88 46 Z', '#fff') + poly('M138 62 L140 24 L112 46 Z', '#fff'),
      body: bodyOf('#fff', '#f3e8ff', '#fff'), arm: armOf('#fff'),
      head: () => headOf('#fff', 52, 44, 90) + poly('M100 6 L89 46 L111 46 Z', '#ffd43b') + `<path d="M93 34 l14 -5 M91 42 l18 -6" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><path d="M84 52 Q100 40 116 52 Q108 60 100 56 Q92 60 84 52 Z" fill="#ff8fb1"/>`,
      noseDraw: dotNose(104, '#ffb3c7'),
    },
    lion: {
      dark: INK, eyeInk: INK, eyeY: 84, eyeX: 20, noseY: 99, mouthY: 106, blushY: 102,
      back: () => tailLine('M136 166 Q172 164 166 126', '#f2b14c', 9) + `<circle cx="166" cy="122" r="11" fill="#b9702f" stroke="${INK}" stroke-width="3"/>` +
        `<circle cx="100" cy="88" r="66" fill="#b9702f" stroke="${INK}" stroke-width="3"/>`,
      ears: () => `<circle cx="64" cy="48" r="13" fill="#f2b14c" stroke="${INK}" stroke-width="3"/><circle cx="136" cy="48" r="13" fill="#f2b14c" stroke="${INK}" stroke-width="3"/>`,
      body: bodyOf('#f2b14c', '#ffe7b3', '#f2b14c'), arm: armOf('#f2b14c'),
      head: () => headOf('#f2b14c', 46, 42) + `<ellipse cx="100" cy="103" rx="23" ry="16" fill="#ffe7b3"/>`,
      noseDraw: triNose(97, '#7a3e12', 7),
    },
  });
  const ANIMALS = [['panda', 'Panda', '🐼'], ['fox', 'Lisek', '🦊'], ['cat', 'Kotek', '🐱'], ['dog', 'Piesek', '🐶'], ['rabbit', 'Króliczek', '🐰'], ['bear', 'Miś', '🐻'],
    ['frog', 'Żabka', '🐸'], ['penguin', 'Pingwin', '🐧'], ['owl', 'Sowa', '🦉'], ['pig', 'Świnka', '🐷'], ['unicorn', 'Jednorożec', '🦄'], ['lion', 'Lew', '🦁']];

  // ---------------- face parts ----------------
  function eye(sp, x, y, type, side) {
    const ink = sp.eyeInk, panda = sp === SPECIES.panda;
    const dot = (r = 6) => panda
      ? `<circle cx="${x}" cy="${y}" r="${r + 1}" fill="#fff"/><circle cx="${x}" cy="${y + 0.5}" r="${r - 2}" fill="${INK}"/><circle cx="${x - 1.5}" cy="${y - 1.5}" r="1.6" fill="#fff"/>`
      : `<ellipse cx="${x}" cy="${y}" rx="${r - 0.5}" ry="${r + 1}" fill="${ink}"/><circle cx="${x - 1.8}" cy="${y - 2.5}" r="2" fill="#fff"/>`;
    switch (type) {
      case 'happy': return `<path d="M${x - 7} ${y + 2} Q${x} ${y - 8} ${x + 7} ${y + 2}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`;
      case 'closed': return `<path d="M${x - 7} ${y} Q${x} ${y + 6} ${x + 7} ${y}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`;
      case 'heart': return `<path d="M${x} ${y + 8} C${x - 12} ${y} ${x - 9} ${y - 9} ${x} ${y - 3} C${x + 9} ${y - 9} ${x + 12} ${y} ${x} ${y + 8} Z" fill="#ff4d6d" stroke="${panda ? '#fff' : 'none'}" stroke-width="1.5"/>`;
      case 'wide': return panda
        ? `<circle cx="${x}" cy="${y}" r="9" fill="#fff"/><circle cx="${x}" cy="${y}" r="4.5" fill="${INK}"/><circle cx="${x - 1.5}" cy="${y - 1.5}" r="1.5" fill="#fff"/>`
        : `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="${ink}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="4.5" fill="${ink}"/>`;
      case 'up': return panda
        ? `<circle cx="${x}" cy="${y}" r="7" fill="#fff"/><circle cx="${x + 2}" cy="${y - 3}" r="3.5" fill="${INK}"/>`
        : `<ellipse cx="${x + 1.5}" cy="${y - 2}" rx="5.5" ry="7" fill="${ink}"/><circle cx="${x}" cy="${y - 5}" r="2" fill="#fff"/>`;
      case 'down': return panda
        ? `<circle cx="${x}" cy="${y}" r="7" fill="#fff"/><circle cx="${x}" cy="${y + 3}" r="3.5" fill="${INK}"/>`
        : `<path d="M${x - 6} ${y + 1} Q${x} ${y + 5} ${x + 6} ${y + 1}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`;
      case 'wink': return side < 0 ? dot() : eye(sp, x, y, 'happy');
      case 'sad': return dot() + `<path d="M${x - 8 * side} ${y - 13} L${x + 7 * side} ${y - 9}" stroke="${panda ? INK : ink}" stroke-width="3" stroke-linecap="round" transform="translate(0 ${panda ? -5 : 0})"/>`;
      case 'angry': return dot() + `<path d="M${x - 9 * side} ${y - 15} L${x + 6 * side} ${y - 9}" stroke="${panda ? INK : ink}" stroke-width="3.5" stroke-linecap="round" transform="translate(0 ${panda ? -4 : 0})"/>`;
      default: return dot();
    }
  }
  function mouth(sp, y, type) {
    const x = 100, ink = sp.dark;
    const st = `fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
    switch (type) {
      case 'open': return `<path d="M${x - 11} ${y - 2} Q${x} ${y + 17} ${x + 11} ${y - 2} Z" fill="#7a2230" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/><path d="M${x - 6} ${y + 7} Q${x} ${y + 3} ${x + 6} ${y + 7} Q${x} ${y + 12} ${x - 6} ${y + 7} Z" fill="#ff8fa3"/>`;
      case 'frown': return `<path d="M${x - 8} ${y + 6} Q${x} ${y - 3} ${x + 8} ${y + 6}" ${st}/>`;
      case 'o': return `<ellipse cx="${x}" cy="${y + 4}" rx="5" ry="6.5" fill="#7a2230" stroke="${ink}" stroke-width="2"/>`;
      case 'small': return `<path d="M${x - 4} ${y + 2} Q${x} ${y + 5} ${x + 4} ${y + 2}" ${st}/>`;
      case 'tongue': return `<path d="M${x - 9} ${y} Q${x} ${y + 9} ${x + 9} ${y}" ${st}/><path d="M${x + 1} ${y + 4} q0 9 6 9 q6 0 5 -10" fill="#ff8fa3" stroke="${ink}" stroke-width="2"/>`;
      case 'smirk': return `<path d="M${x - 8} ${y + 3} Q${x + 2} ${y + 7} ${x + 10} ${y - 2}" ${st}/>`;
      case 'chew': return `<path d="M${x - 9} ${y + 1} Q${x - 4.5} ${y + 7} ${x} ${y + 1} Q${x + 4.5} ${y + 7} ${x + 9} ${y + 1}" ${st}/>`;
      default: return `<path d="M${x - 9} ${y} Q${x} ${y + 10} ${x + 9} ${y}" ${st}/>`;
    }
  }
  function face(sp, eyes, m) {
    const y = sp.eyeY, d = sp.eyeX;
    return `<ellipse cx="70" cy="${sp.blushY}" rx="8" ry="4.5" fill="#ff9aaa" opacity=".75"/><ellipse cx="130" cy="${sp.blushY}" rx="8" ry="4.5" fill="#ff9aaa" opacity=".75"/>` +
      eye(sp, 100 - d, y, eyes, -1) + eye(sp, 100 + d, y, eyes, 1) +
      (sp.noseDraw ? sp.noseDraw() : `<ellipse cx="100" cy="${sp.noseY}" rx="6.5" ry="4.5" fill="${sp.nose}"/>`) + mouth(sp, sp.mouthY, m);
  }

  // ---------------- props and extras ----------------
  const P = {
    book: () => `<path d="M64 136 L100 142 L136 136 L136 172 L100 178 L64 172 Z" fill="#2d5bd7" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M68 132 L100 139 L100 173 L68 167 Z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M132 132 L100 139 L100 173 L132 167 Z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M74 144 L94 148 M74 152 L94 156 M74 160 L90 163 M106 148 L126 144 M106 156 L126 152 M106 163 L122 160" stroke="#9fb3d9" stroke-width="2" stroke-linecap="round"/>`,
    pencil: () => `<g transform="rotate(-40 132 140)"><rect x="124" y="104" width="16" height="64" rx="2" fill="#ffc531" stroke="${INK}" stroke-width="2.5"/><rect x="124" y="98" width="16" height="12" rx="3" fill="#ff8fa3" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M124 168 L132 184 L140 168 Z" fill="#f6d7a7" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M129.5 179 L132 184 L134.5 179 Z" fill="${INK}"/></g>` +
      `<rect x="64" y="138" width="44" height="34" rx="3" fill="#fff" stroke="${INK}" stroke-width="2.5" transform="rotate(-6 86 155)"/><path d="M70 150 L100 147 M71 158 L98 155" stroke="#9fb3d9" stroke-width="2" stroke-linecap="round"/>`,
    grade: () => `<g transform="rotate(-8 100 150)"><rect x="72" y="118" width="56" height="62" rx="4" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
      `<text x="100" y="166" text-anchor="middle" font-family="${FONT}" font-size="44" font-weight="900" fill="#e03131">6</text><circle cx="100" cy="150" r="22" fill="none" stroke="#e03131" stroke-width="3"/></g>`,
    backpack: () => `<rect x="120" y="116" width="46" height="56" rx="12" fill="#e64949" stroke="${INK}" stroke-width="3"/><rect x="128" y="142" width="30" height="20" rx="5" fill="#ff8080" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M132 116 Q143 100 154 116" fill="none" stroke="${INK}" stroke-width="3"/><rect x="138" y="138" width="10" height="6" rx="2" fill="#ffd43b" stroke="${INK}" stroke-width="2"/>`,
    pizza: () => `<path d="M76 130 L132 136 L100 184 Z" fill="#ffd166" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M74 128 Q104 122 134 134 L132 140 Q104 130 76 134 Z" fill="#d98b3a" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<circle cx="96" cy="146" r="6" fill="#e03131"/><circle cx="112" cy="152" r="5" fill="#e03131"/><circle cx="101" cy="164" r="5" fill="#e03131"/>`,
    icecream: () => `<path d="M86 144 L100 186 L114 144 Z" fill="#e8b46a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M90 152 L108 166 M92 162 L105 175 M110 152 L95 168" stroke="#b9853f" stroke-width="2"/>` +
      `<circle cx="100" cy="134" r="16" fill="#ff9ec4" stroke="${INK}" stroke-width="3"/><circle cx="100" cy="114" r="13" fill="#9be3c2" stroke="${INK}" stroke-width="3"/><circle cx="100" cy="100" r="4" fill="#e03131"/>`,
    donut: () => `<circle cx="100" cy="152" r="26" fill="#e3a35b" stroke="${INK}" stroke-width="3"/><path d="M76 150 Q78 128 100 126 Q124 126 126 150 Q118 160 108 154 Q100 164 92 155 Q82 162 76 150 Z" fill="#ff8fc1"/>` +
      `<circle cx="100" cy="150" r="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/><path d="M88 136 l4 -2 M108 134 l3 3 M116 144 l3 -2 M84 146 l-2 3 M96 132 l4 1" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`,
    cake: () => `<rect x="70" y="140" width="60" height="34" rx="5" fill="#ffd8e4" stroke="${INK}" stroke-width="3"/><path d="M70 150 Q80 158 90 150 Q100 158 110 150 Q120 158 130 150" fill="none" stroke="#ff6b9a" stroke-width="4"/>` +
      `<rect x="96" y="120" width="8" height="20" rx="2" fill="#74c0fc" stroke="${INK}" stroke-width="2"/><path d="M100 104 Q107 112 100 118 Q93 112 100 104 Z" fill="#ffb703" stroke="${INK}" stroke-width="2"/>`,
    bamboo: () => `<g transform="rotate(14 126 140)"><rect x="120" y="92" width="13" height="92" rx="4" fill="#6cc04a" stroke="${INK}" stroke-width="2.5"/><path d="M120 122 h13 M120 152 h13" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M133 110 Q154 96 160 104 Q148 116 133 114 Z" fill="#8bd36a" stroke="${INK}" stroke-width="2"/><path d="M120 140 Q100 128 96 136 Q106 146 120 144 Z" fill="#8bd36a" stroke="${INK}" stroke-width="2"/></g>`,
    apple: () => `<path d="M100 134 C86 122 66 132 70 154 C73 172 88 182 100 174 C112 182 127 172 130 154 C134 132 114 122 100 134 Z" fill="#ef4444" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M100 134 Q100 124 104 118" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M104 124 Q116 114 122 122 Q112 130 104 124 Z" fill="#6cc04a" stroke="${INK}" stroke-width="2"/><ellipse cx="84" cy="146" rx="4" ry="7" fill="#fff" opacity=".6"/>`,
    ball: () => `<circle cx="134" cy="160" r="22" fill="#fff" stroke="${INK}" stroke-width="3"/><path d="M134 151 l8 6 -3 9 h-10 l-3 -9 z" fill="${INK}"/>` +
      `<path d="M134 151 v-12 M142 157 l11 -4 M139 166 l7 9 M129 166 l-7 9 M126 157 l-11 -4" stroke="${INK}" stroke-width="2"/>`,
    gamepad: () => `<path d="M68 142 Q66 132 78 130 H122 Q134 132 132 142 L136 166 Q137 176 127 174 L116 162 H84 L73 174 Q63 176 64 166 Z" fill="#7048e8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M82 140 v14 M75 147 h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="116" cy="142" r="4" fill="#ffd43b"/><circle cx="124" cy="150" r="4" fill="#ff6b6b"/>`,
    trophy: () => `<path d="M80 124 H120 V140 Q120 162 100 164 Q80 162 80 140 Z" fill="#ffc531" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M80 130 Q66 130 68 142 Q70 152 82 150 M120 130 Q134 130 132 142 Q130 152 118 150" fill="none" stroke="${INK}" stroke-width="3"/>` +
      `<rect x="94" y="164" width="12" height="8" fill="#ffc531" stroke="${INK}" stroke-width="2.5"/><rect x="84" y="172" width="32" height="9" rx="2" fill="#a0632b" stroke="${INK}" stroke-width="2.5"/><path d="M100 132 l3 6 6 1 -4.5 4 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4 6 -1 z" fill="#fff"/>`,
    sign: () => `<rect x="134" y="100" width="7" height="80" rx="2" fill="#a0632b" stroke="${INK}" stroke-width="2.5"/><rect x="116" y="96" width="62" height="44" rx="6" fill="#ffe066" stroke="${INK}" stroke-width="3" transform="rotate(8 147 118)"/>` +
      `<text x="147" y="134" text-anchor="middle" font-family="${FONT}" font-size="36" font-weight="900" fill="#e03131" transform="rotate(8 147 118)">!</text>`,
    note: () => `<g transform="rotate(-7 100 150)"><rect x="72" y="122" width="56" height="54" fill="#ffe066" stroke="${INK}" stroke-width="3"/><rect x="86" y="116" width="28" height="11" fill="#9be3c2" opacity=".85"/>` +
      `<path d="M80 140 H120 M80 150 H118 M80 160 H108" stroke="#c9a227" stroke-width="2.5" stroke-linecap="round"/></g>`,
    check: () => `<circle cx="134" cy="150" r="24" fill="#40c057" stroke="${INK}" stroke-width="3"/><path d="M122 150 L131 159 L147 141" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
  };
  const X = {
    hearts: () => heart(34, 40, 11) + heart(166, 36, 9) + heart(172, 70, 6),
    tear: () => `<path d="M128 92 Q124 104 128 110 Q134 104 128 92 Z" fill="#74c0fc" stroke="#1c7ed6" stroke-width="1.5"/>`,
    laughTears: () => `<path d="M64 84 Q56 92 60 98 Q66 94 64 84 Z" fill="#74c0fc"/><path d="M136 84 Q144 92 140 98 Q134 94 136 84 Z" fill="#74c0fc"/>`,
    anger: () => `<path d="M155 16 Q155 26 145 26 M161 16 Q161 26 171 26 M155 42 Q155 32 145 32 M161 42 Q161 32 171 32" fill="none" stroke="#e03131" stroke-width="4.5" stroke-linecap="round"/>` +
      `<path d="M38 50 q-6 -8 0 -14 q6 -6 0 -14" fill="none" stroke="#adb5bd" stroke-width="3.5" stroke-linecap="round"/>`,
    question: () => `<text x="160" y="58" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="900" fill="#2d5bd7">?</text><text x="182" y="34" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="900" fill="#74c0fc">?</text>`,
    sleep: () => `<text x="150" y="44" font-family="${FONT}" font-size="22" font-weight="900" fill="#5c7cfa">Z</text><text x="166" y="28" font-family="${FONT}" font-size="16" font-weight="900" fill="#748ffc">z</text><text x="178" y="16" font-family="${FONT}" font-size="12" font-weight="900" fill="#91a7ff">z</text>` +
      `<path d="M52 52 Q86 4 128 40 L136 50 Q96 34 60 62 Z" fill="#4c6ef5" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="134" cy="46" r="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`,
    shades: (sp) => `<g transform="translate(0 ${sp.eyeY - 85})"><rect x="64" y="76" width="30" height="18" rx="7" fill="${INK}"/><rect x="106" y="76" width="30" height="18" rx="7" fill="${INK}"/>` +
      `<path d="M94 82 H106 M64 82 L50 76 M136 82 L150 76" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/><path d="M70 81 l8 -2" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><path d="M112 81 l8 -2" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></g>`,
    headphones: () => `<path d="M48 92 Q46 30 100 30 Q154 30 152 92" fill="none" stroke="#343a40" stroke-width="7" stroke-linecap="round"/>` +
      `<rect x="38" y="80" width="18" height="30" rx="8" fill="#ff6b6b" stroke="${INK}" stroke-width="3"/><rect x="144" y="80" width="18" height="30" rx="8" fill="#ff6b6b" stroke="${INK}" stroke-width="3"/>` +
      note(26, 54, '#7048e8') + note(168, 40, '#2d5bd7'),
    stars: () => star(30, 44, 13, '#ffc531') + star(168, 34, 11, '#ffc531') + star(176, 84, 7, '#ffd43b') + star(24, 96, 7, '#ffd43b'),
  };
  function heart(x, y, r, c = '#ff4d6d', sw = 2) { return `<path d="M${x} ${y + r} C${x - r * 1.6} ${y} ${x - r} ${y - r * 1.2} ${x} ${y - r * 0.35} C${x + r} ${y - r * 1.2} ${x + r * 1.6} ${y} ${x} ${y + r} Z" fill="${c}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`; }
  function star(x, y, r, c) {
    let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (x + rr * Math.cos(a)).toFixed(1) + ' ' + (y + rr * Math.sin(a)).toFixed(1); }
    return `<path d="${d}Z" fill="${c}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  }
  function note(x, y, c) { return `<path d="M${x} ${y} v-18 l12 -4 v18" fill="none" stroke="${c}" stroke-width="3"/><ellipse cx="${x - 3}" cy="${y}" rx="5" ry="4" fill="${c}"/><ellipse cx="${x + 9}" cy="${y - 4}" rx="5" ry="4" fill="${c}"/>`; }

  function banner(text, color) {
    const w = Math.min(176, text.length * 10.5 + 30), x = 100 - w / 2;
    return `<rect x="${x}" y="163" width="${w}" height="30" rx="15" fill="${color}" stroke="${INK}" stroke-width="3"/>` +
      `<text x="100" y="184.5" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="900" fill="#fff">${text}</text>`;
  }

  // pose: 'wave' = right paw up, 'chin' = paw at the chin; otherwise paws down or holding the prop
  function animal(kind, d, caps = true) {
    const sp = SPECIES[kind];
    const front = d.prop ? P[d.prop](sp) : '';
    // props held in front of the body get both paws on top of them
    const propOnTop = ['book', 'pizza', 'icecream', 'donut', 'cake', 'grade', 'note', 'trophy', 'gamepad', 'apple'].includes(d.prop);
    const propAfterArms = ['check', 'ball', 'sign'].includes(d.prop);
    const arms = propOnTop ? [] : d.pose === 'wave' || d.pose === 'chin' ? [[64, 146, 18]] : [[64, 146, 18], [136, 146, -18]];
    let out = sp.back() + sp.ears() + sp.body();
    if (!propOnTop && !propAfterArms) out += front;
    out += arms.map(([x, y, r]) => sp.arm(x, y, r)).join('');
    if (propAfterArms) out += front;
    out += sp.head() + face(sp, d.eyes || 'dot', d.mouth || 'smile');
    if (propOnTop) out += front + sp.arm(72, 150, 40) + sp.arm(128, 150, -40);
    if (d.pose === 'wave') out += sp.arm(150, 104, -150);
    if (d.pose === 'chin') out += sp.arm(130, 132, -130);
    if (d.extra) out += X[d.extra](sp);
    // with a caption the animal is drawn a bit smaller and higher, so what it holds stays visible
    if (d.text && caps) out = `<g transform="translate(14 -3) scale(.86)">${out}</g>` + banner(d.text, d.tc || '#2d5bd7');
    return wrap(out);
  }

  const RUBRICS = [['emocje', 'Emocje'], ['szkola', 'Szkoła'], ['jedzenie', 'Jedzenie'], ['zabawa', 'Zabawa'], ['pochwaly', 'Pochwały i notatki']];
  const DEFS = (kind) => [
    ['emocje', 'Cześć', { eyes: 'dot', mouth: 'smile', pose: 'wave', text: 'Cześć!', tc: '#2d5bd7' }],
    ['emocje', 'Haha', { eyes: 'happy', mouth: 'open', extra: 'laughTears', text: 'Haha!', tc: '#f59f00' }],
    ['emocje', 'Kocham', { eyes: 'heart', mouth: 'smile', extra: 'hearts', text: 'Kocham!', tc: '#e64980' }],
    ['emocje', 'Smutno', { eyes: 'sad', mouth: 'frown', extra: 'tear', text: 'Smutno…', tc: '#4c6ef5' }],
    ['emocje', 'Złość', { eyes: 'angry', mouth: 'frown', extra: 'anger', text: 'Grrr!', tc: '#e03131' }],
    ['szkola', 'Czytam', { eyes: 'down', mouth: 'small', prop: 'book', text: 'Czytam', tc: '#2d5bd7' }],
    ['szkola', 'Notuję', { eyes: 'down', mouth: 'tongue', prop: 'pencil', text: 'Notuję', tc: '#f08c00' }],
    ['szkola', 'Myślę', { eyes: 'up', mouth: 'small', pose: 'chin', extra: 'question', text: 'Hmm…', tc: '#7048e8' }],
    ['szkola', 'Szóstka', { eyes: 'happy', mouth: 'open', prop: 'grade', text: 'Szóstka!', tc: '#e03131' }],
    ['szkola', 'Do szkoły', { eyes: 'dot', mouth: 'smile', prop: 'backpack', text: 'Do szkoły!', tc: '#2b8a3e' }],
    ['jedzenie', 'Pizza', { eyes: 'happy', mouth: 'open', prop: 'pizza', text: 'Mniam!', tc: '#f08c00' }],
    ['jedzenie', 'Lody', { eyes: 'dot', mouth: 'tongue', prop: 'icecream', text: 'Lody!', tc: '#e64980' }],
    ['jedzenie', 'Pączek', { eyes: 'heart', mouth: 'smile', prop: 'donut', text: 'Pączek', tc: '#d6336c' }],
    ['jedzenie', 'Sto lat', { eyes: 'happy', mouth: 'smile', prop: 'cake', text: 'Sto lat!', tc: '#7048e8' }],
    kind === 'panda'
      ? ['jedzenie', 'Bambus', { eyes: 'happy', mouth: 'chew', prop: 'bamboo', text: 'Przerwa!', tc: '#2b8a3e' }]
      : ['jedzenie', 'Jabłko', { eyes: 'dot', mouth: 'smile', prop: 'apple', text: 'Przerwa!', tc: '#2b8a3e' }],
    ['zabawa', 'Gol', { eyes: 'wide', mouth: 'open', prop: 'ball', text: 'Gol!', tc: '#2b8a3e' }],
    ['zabawa', 'Gram', { eyes: 'wide', mouth: 'tongue', prop: 'gamepad', text: 'Gramy!', tc: '#7048e8' }],
    ['zabawa', 'Muzyka', { eyes: 'closed', mouth: 'smile', extra: 'headphones', text: 'Muzyka', tc: '#1c7ed6' }],
    ['zabawa', 'Dobranoc', { eyes: 'closed', mouth: 'small', extra: 'sleep', text: 'Dobranoc', tc: '#364fc7' }],
    ['zabawa', 'Luz', { eyes: 'dot', mouth: 'smirk', extra: 'shades', text: 'Luz!', tc: '#212529' }],
    ['pochwaly', 'Super', { eyes: 'happy', mouth: 'open', pose: 'wave', extra: 'stars', text: 'Super!', tc: '#f59f00' }],
    ['pochwaly', 'Brawo', { eyes: 'happy', mouth: 'open', prop: 'trophy', text: 'Brawo!', tc: '#e67700' }],
    ['pochwaly', 'Ważne', { eyes: 'wide', mouth: 'o', prop: 'sign', text: 'Ważne!', tc: '#e03131' }],
    ['pochwaly', 'Pamiętaj', { eyes: 'dot', mouth: 'smile', prop: 'note', text: 'Pamiętaj!', tc: '#f08c00' }],
    ['pochwaly', 'Zrobione', { eyes: 'wink', mouth: 'smile', prop: 'check', text: 'Zrobione!', tc: '#2b8a3e' }],
  ];

  // ---------------- decorations (for underlining and decorating notes) ----------------
  const petals = (cx, cy, n, rx, ry, dist, fill, sw = 2.5) => Array.from({ length: n }, (_, i) => `<ellipse cx="${cx}" cy="${cy - dist}" rx="${rx}" ry="${ry}" transform="rotate(${i * 360 / n} ${cx} ${cy})" fill="${fill}" stroke="${INK}" stroke-width="${sw}"/>`).join('');
  const sparkle = (c, x = 100, y = 100, r = 78) => `<path d="M${x} ${y - r} Q${x + 8} ${y - 8} ${x + r} ${y} Q${x + 8} ${y + 8} ${x} ${y + r} Q${x - 8} ${y + 8} ${x - r} ${y} Q${x - 8} ${y - 8} ${x} ${y - r} Z" fill="${c}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  const squiggle = (c, w = 8) => { let d = 'M14 32'; for (let i = 0; i < 21; i++) d += ` q6.5 ${i % 2 ? 22 : -22} 13 0`; return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; };
  const zig = (c) => { let d = 'M14 40'; for (let i = 0; i < 27; i++) d += ` l10 ${i % 2 ? 18 : -18}`; return `<path d="${d}" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`; };
  const tape = (id, defs) => {
    let r = '', l = '';
    for (let i = 1; i <= 7; i++) r += ` L${i % 2 ? 296 : 288} ${8 + i * 7.4}`;
    for (let i = 1; i <= 7; i++) l += ` L${i % 2 ? 4 : 12} ${60 - i * 7.4}`;
    return `<defs>${defs}</defs><path d="M12 8 H288${r} L288 60 H12${l} Z" fill="url(#${id})" stroke="${INK}" stroke-width="2" stroke-linejoin="round" transform="rotate(-2 150 34)"/>`;
  };
  const pat = (id, base, inner, size = 22, rot = 0) => `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" patternTransform="rotate(${rot})"><rect width="${size}" height="${size}" fill="${base}"/>${inner}</pattern>`;
  const badge = (c, inner) => `<circle cx="100" cy="100" r="72" fill="${c}" stroke="${INK}" stroke-width="4"/>${inner}`;
  const DECOR = [
    // [rubric, name, width, height, svg inner]
    ['gwiazdki', 'Gwiazdka złota', 200, 200, star(100, 104, 82, '#ffc531')],
    ['gwiazdki', 'Gwiazdka różowa', 200, 200, star(100, 104, 82, '#ff8fb1')],
    ['gwiazdki', 'Gwiazdka niebieska', 200, 200, star(100, 104, 82, '#74c0fc')],
    ['gwiazdki', 'Gwiazdka zielona', 200, 200, star(100, 104, 82, '#8ce99a')],
    ['gwiazdki', 'Iskra żółta', 200, 200, sparkle('#ffd43b')],
    ['gwiazdki', 'Iskra fioletowa', 200, 200, sparkle('#b197fc')],
    ['gwiazdki', 'Trzy gwiazdki', 200, 200, star(100, 70, 52, '#ffc531') + star(52, 142, 36, '#ff8fb1') + star(148, 140, 40, '#74c0fc')],
    ['gwiazdki', 'Księżyc i gwiazdka', 200, 200, `<path d="M122 24 A76 76 0 1 0 176 130 A62 62 0 0 1 122 24 Z" fill="#ffd43b" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` + star(150, 62, 22, '#fff3bf')],
    ['serca', 'Serce czerwone', 200, 200, heart(100, 96, 72, '#ff4d6d', 4) + `<ellipse cx="62" cy="76" rx="9" ry="15" transform="rotate(30 62 76)" fill="#fff" opacity=".6"/>`],
    ['serca', 'Serce różowe', 200, 200, heart(100, 96, 72, '#ff8fb1', 4) + `<ellipse cx="62" cy="76" rx="9" ry="15" transform="rotate(30 62 76)" fill="#fff" opacity=".6"/>`],
    ['serca', 'Serce fioletowe', 200, 200, heart(100, 96, 72, '#b197fc', 4)],
    ['serca', 'Serce niebieskie', 200, 200, heart(100, 96, 72, '#74c0fc', 4)],
    ['serca', 'Dwa serca', 200, 200, heart(70, 110, 48, '#ff4d6d', 3.5) + heart(130, 86, 40, '#ff8fb1', 3.5)],
    ['serca', 'Serduszka', 200, 200, heart(56, 60, 28, '#ff4d6d') + heart(144, 56, 22, '#ff8fb1') + heart(100, 132, 34, '#ffa8c5') + heart(36, 146, 16, '#b197fc') + heart(166, 142, 18, '#74c0fc')],
    ['kwiaty', 'Stokrotka', 200, 200, petals(100, 100, 12, 11, 33, 46, '#fff') + `<circle cx="100" cy="100" r="22" fill="#ffd43b" stroke="${INK}" stroke-width="3"/>`],
    ['kwiaty', 'Kwiat różowy', 200, 200, petals(100, 100, 5, 28, 34, 40, '#ff9ec4') + `<circle cx="100" cy="100" r="17" fill="#ffd43b" stroke="${INK}" stroke-width="3"/>`],
    ['kwiaty', 'Kwiat niebieski', 200, 200, petals(100, 100, 6, 22, 33, 42, '#8fb8ff') + `<circle cx="100" cy="100" r="16" fill="#fff3bf" stroke="${INK}" stroke-width="3"/>`],
    ['kwiaty', 'Słonecznik', 200, 200, petals(100, 100, 16, 11, 28, 56, '#ffc531', 2) + `<circle cx="100" cy="100" r="34" fill="#8a5a2b" stroke="${INK}" stroke-width="3"/><circle cx="92" cy="94" r="3" fill="#c28a4a"/><circle cx="108" cy="92" r="3" fill="#c28a4a"/><circle cx="100" cy="108" r="3" fill="#c28a4a"/><circle cx="88" cy="110" r="3" fill="#c28a4a"/><circle cx="112" cy="108" r="3" fill="#c28a4a"/>`],
    ['kwiaty', 'Sakura', 200, 200, petals(100, 100, 5, 27, 33, 40, '#ffc2d9') + `<circle cx="100" cy="100" r="10" fill="#e64980"/>`],
    ['kwiaty', 'Tulipan', 200, 200, `<path d="M100 120 V186" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M100 120 V186" stroke="#6cc04a" stroke-width="6" stroke-linecap="round"/>` +
      `<path d="M100 180 Q66 170 60 132 Q86 150 100 168 Z" fill="#6cc04a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M58 40 L58 90 Q58 124 100 124 Q142 124 142 90 L142 40 L120 62 L100 34 L80 62 Z" fill="#ff5d73" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`],
    ['kwiaty', 'Czterolistna koniczyna', 200, 200, [0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 100 100)">${heart(100, 62, 28, '#6cc04a', 3)}</g>`).join('') + `<path d="M100 100 Q112 150 132 176" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M100 100 Q112 150 132 176" fill="none" stroke="#4c9a2a" stroke-width="3.5" stroke-linecap="round"/>`],
    ['kwiaty', 'Listek', 200, 200, `<path d="M40 160 Q30 50 150 36 Q166 150 60 164 Z" fill="#6cc04a" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M42 160 Q90 100 146 42" fill="none" stroke="#2f7d1c" stroke-width="3.5" stroke-linecap="round"/>`],
    ['kwiaty', 'Kiełek', 200, 200, `<path d="M100 184 V110" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M100 184 V110" stroke="#6cc04a" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M100 120 Q44 116 40 60 Q96 62 100 120 Z" fill="#8bd36a" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="M100 110 Q150 104 158 52 Q104 54 100 110 Z" fill="#6cc04a" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`],
    ['podkreslenia', 'Falka czerwona', 300, 60, squiggle('#ef4444')],
    ['podkreslenia', 'Falka niebieska', 300, 60, squiggle('#3b82f6')],
    ['podkreslenia', 'Falka zielona', 300, 60, squiggle('#22a559')],
    ['podkreslenia', 'Falka pomarańczowa', 300, 60, squiggle('#f59f00')],
    ['podkreslenia', 'Zygzak różowy', 300, 60, zig('#ec4899')],
    ['podkreslenia', 'Zygzak fioletowy', 300, 60, zig('#8b5cf6')],
    ['podkreslenia', 'Podwójna linia', 300, 60, `<path d="M14 22 H286" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/><path d="M14 40 H286" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/>`],
    ['podkreslenia', 'Kropki', 300, 60, Array.from({ length: 14 }, (_, i) => `<circle cx="${22 + i * 20}" cy="30" r="6.5" fill="${['#ef4444', '#f59f00', '#22a559', '#3b82f6', '#8b5cf6'][i % 5]}"/>`).join('')],
    ['podkreslenia', 'Zakreślacz żółty', 300, 60, `<path d="M10 20 Q150 8 290 16 Q296 30 288 44 Q150 54 12 46 Q4 32 10 20 Z" fill="#ffe066" stroke="#e8b800" stroke-width="2.5" stroke-linejoin="round"/>`],
    ['podkreslenia', 'Zakreślacz różowy', 300, 60, `<path d="M10 20 Q150 8 290 16 Q296 30 288 44 Q150 54 12 46 Q4 32 10 20 Z" fill="#ffc2d9" stroke="#f06595" stroke-width="2.5" stroke-linejoin="round"/>`],
    ['podkreslenia', 'Zakreślacz zielony', 300, 60, `<path d="M10 20 Q150 8 290 16 Q296 30 288 44 Q150 54 12 46 Q4 32 10 20 Z" fill="#b2f2bb" stroke="#37b24d" stroke-width="2.5" stroke-linejoin="round"/>`],
    ['podkreslenia', 'Zakreślacz niebieski', 300, 60, `<path d="M10 20 Q150 8 290 16 Q296 30 288 44 Q150 54 12 46 Q4 32 10 20 Z" fill="#a5d8ff" stroke="#339af0" stroke-width="2.5" stroke-linejoin="round"/>`],
    ['podkreslenia', 'Strzałka', 300, 60, `<path d="M14 30 H262" stroke="${INK}" stroke-width="14" stroke-linecap="round"/><path d="M14 30 H262" stroke="#ef4444" stroke-width="8" stroke-linecap="round"/><path d="M246 10 L288 30 L246 50 Z" fill="#ef4444" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`],
    ['podkreslenia', 'Strzałka falista', 300, 60, `<path d="M14 34 Q56 6 98 34 T182 34 T252 30" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M14 34 Q56 6 98 34 T182 34 T252 30" fill="none" stroke="#3b82f6" stroke-width="6" stroke-linecap="round"/><path d="M244 12 L290 30 L244 50 Z" fill="#3b82f6" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`],
    ['podkreslenia', 'Kółko do zaznaczania', 200, 200, `<path d="M40 112 C26 52 150 18 176 80 C196 130 92 178 44 142 C14 118 60 48 124 40" fill="none" stroke="#ef4444" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`],
    ['podkreslenia', 'Ramka', 300, 60, `<rect x="12" y="10" width="276" height="40" rx="12" fill="#fff" stroke="#3b82f6" stroke-width="6" stroke-dasharray="14 9" stroke-linecap="round"/>`],
    ['tasmy', 'Taśma różowa w paski', 300, 70, tape('t1', pat('t1', '#ffd1e0', '<rect width="22" height="9" fill="#ff8fb1"/>', 22, 45))],
    ['tasmy', 'Taśma niebieska w kropki', 300, 70, tape('t2', pat('t2', '#cfe6ff', '<circle cx="6" cy="6" r="3.2" fill="#fff"/><circle cx="17" cy="17" r="3.2" fill="#fff"/>', 22))],
    ['tasmy', 'Taśma zielona w kratkę', 300, 70, tape('t3', pat('t3', '#d3f5d8', '<rect width="11" height="11" fill="#8ce99a"/><rect x="11" y="11" width="11" height="11" fill="#8ce99a"/>', 22))],
    ['tasmy', 'Taśma żółta w gwiazdki', 300, 70, tape('t4', pat('t4', '#fff3bf', '<path d="M11 4 l2.2 4.8 5.2 .6 -3.9 3.5 1.1 5.1 -4.6 -2.6 -4.6 2.6 1.1 -5.1 -3.9 -3.5 5.2 -.6 z" fill="#ffc531"/>', 22))],
    ['tasmy', 'Taśma fioletowa w serduszka', 300, 70, tape('t5', pat('t5', '#e5dbff', '<path d="M11 17 C3 11 4 5 8.5 5 C10 5 11 6.2 11 7 C11 6.2 12 5 13.5 5 C18 5 19 11 11 17 Z" fill="#b197fc"/>', 22))],
    ['tasmy', 'Taśma pomarańczowa w ukośne paski', 300, 70, tape('t6', pat('t6', '#ffe8cc', '<rect width="22" height="6" fill="#ffa94d"/>', 22, -45))],
    ['tasmy', 'Taśma mietowa', 300, 70, tape('t7', pat('t7', '#c3fae8', '<rect width="22" height="22" fill="#c3fae8"/>', 22))],
    ['tasmy', 'Taśma kropkowana szara', 300, 70, tape('t8', pat('t8', '#e9ecef', '<circle cx="11" cy="11" r="3.5" fill="#adb5bd"/>', 22))],
    ['znaczki', 'Ptaszek', 200, 200, badge('#40c057', `<path d="M64 102 L90 128 L138 76" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>`)],
    ['znaczki', 'Krzyżyk', 200, 200, badge('#fa5252', `<path d="M70 70 L130 130 M130 70 L70 130" stroke="#fff" stroke-width="15" stroke-linecap="round"/>`)],
    ['znaczki', 'Wykrzyknik', 200, 200, `<path d="M100 20 L184 168 H16 Z" fill="#ffd43b" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><text x="100" y="146" text-anchor="middle" font-family="${FONT}" font-size="90" font-weight="900" fill="${INK}">!</text>`],
    ['znaczki', 'Pytajnik', 200, 200, badge('#4c6ef5', `<text x="100" y="134" text-anchor="middle" font-family="${FONT}" font-size="100" font-weight="900" fill="#fff">?</text>`)],
    ['znaczki', 'Ważne', 200, 200, (() => { let d = ''; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, r = i % 2 ? 66 : 88; d += (i ? 'L' : 'M') + (100 + r * Math.cos(a)).toFixed(1) + ' ' + (100 + r * Math.sin(a)).toFixed(1); } return `<path d="${d}Z" fill="#ff6b6b" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><text x="100" y="128" text-anchor="middle" font-family="${FONT}" font-size="80" font-weight="900" fill="#fff">!</text>`; })()],
    ['znaczki', 'Żarówka', 200, 200, `<path d="M100 18 C60 18 38 48 46 80 C52 102 70 112 72 132 H128 C130 112 148 102 154 80 C162 48 140 18 100 18 Z" fill="#ffe066" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><rect x="74" y="132" width="52" height="16" rx="4" fill="#ced4da" stroke="${INK}" stroke-width="4"/><rect x="82" y="148" width="36" height="14" rx="5" fill="#ced4da" stroke="${INK}" stroke-width="4"/><path d="M84 66 q16 -22 32 0" fill="none" stroke="#e67700" stroke-width="4" stroke-linecap="round"/>`],
    ['znaczki', 'Pinezka', 200, 200, `<path d="M100 188 L96 130 H104 Z" fill="#868e96" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M68 34 H132 L124 88 Q150 104 150 126 H50 Q50 104 76 88 Z" fill="#ff6b6b" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M78 44 l-4 40" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>`],
    ['znaczki', 'Zakładka', 200, 200, `<path d="M56 18 H144 V184 L100 148 L56 184 Z" fill="#e64980" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` + star(100, 74, 24, '#fff3bf')],
    ['znaczki', 'Dymek', 200, 200, `<path d="M30 44 Q30 22 54 22 H146 Q170 22 170 44 V112 Q170 134 146 134 H98 L62 172 L66 134 H54 Q30 134 30 112 Z" fill="#fff" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><circle cx="72" cy="78" r="8" fill="${INK}"/><circle cx="100" cy="78" r="8" fill="${INK}"/><circle cx="128" cy="78" r="8" fill="${INK}"/>`],
    ['znaczki', 'Myśl', 200, 200, `<path d="M52 108 C22 108 20 66 50 62 C50 30 100 22 116 48 C140 30 176 52 164 82 C188 92 176 118 150 114 C140 126 112 128 100 116 C84 124 60 120 52 108 Z" fill="#fff" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><circle cx="64" cy="140" r="11" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="42" cy="168" r="7" fill="#fff" stroke="${INK}" stroke-width="3.5"/>`],
    ['znaczki', 'Zegar', 200, 200, `<circle cx="100" cy="100" r="76" fill="#fff" stroke="${INK}" stroke-width="5"/>` + [0, 90, 180, 270].map((a) => `<path d="M100 32 V44" stroke="${INK}" stroke-width="5" stroke-linecap="round" transform="rotate(${a} 100 100)"/>`).join('') + `<path d="M100 100 V62 M100 100 L128 116" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><circle cx="100" cy="100" r="6" fill="#ef4444"/>`],
    ['znaczki', 'Flaga', 200, 200, `<path d="M52 20 V186" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M52 28 H160 L136 62 L160 96 H52 Z" fill="#ff5d73" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>`],
    ['natura', 'Słońce', 200, 200, Array.from({ length: 12 }, (_, i) => `<path d="M100 14 L112 44 H88 Z" fill="#ffb703" stroke="${INK}" stroke-width="3" stroke-linejoin="round" transform="rotate(${i * 30} 100 100)"/>`).join('') + `<circle cx="100" cy="100" r="46" fill="#ffd43b" stroke="${INK}" stroke-width="4"/>`],
    ['natura', 'Chmurka', 200, 200, `<path d="M56 140 C20 140 18 90 58 90 C60 54 114 46 128 84 C166 78 184 138 146 140 Z" fill="#e7f5ff" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>`],
    ['natura', 'Tęcza', 200, 200, ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'].map((c, i) => `<path d="M${16 + i * 9} 150 A${84 - i * 9} ${84 - i * 9} 0 0 1 ${184 - i * 9} 150" fill="none" stroke="${c}" stroke-width="10"/>`).join('') + `<path d="M12 150 A88 88 0 0 1 188 150" fill="none" stroke="${INK}" stroke-width="2.5"/><path d="M62 150 A38 38 0 0 1 138 150" fill="none" stroke="${INK}" stroke-width="2.5"/>`],
    ['natura', 'Kropla', 200, 200, `<path d="M100 18 C130 64 154 92 154 124 C154 154 130 176 100 176 C70 176 46 154 46 124 C46 92 70 64 100 18 Z" fill="#74c0fc" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M72 128 Q72 152 94 158" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".8"/>`],
    ['natura', 'Śnieżynka', 200, 200, [0, 60, 120].map((a) => `<g transform="rotate(${a} 100 100)"><path d="M100 22 V178" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M100 22 V178" stroke="#a5d8ff" stroke-width="7" stroke-linecap="round"/><path d="M100 52 l-18 -14 M100 52 l18 -14 M100 148 l-18 14 M100 148 l18 14" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M100 52 l-18 -14 M100 52 l18 -14 M100 148 l-18 14 M100 148 l18 14" stroke="#a5d8ff" stroke-width="5.5" stroke-linecap="round"/></g>`).join('')],
    ['natura', 'Piorun', 200, 200, `<path d="M112 14 L48 108 H92 L76 186 L156 80 H110 Z" fill="#ffd43b" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>`],
    ['natura', 'Muszelka', 200, 200, `<path d="M24 136 Q16 62 100 40 Q184 62 176 136 Q100 190 24 136 Z" fill="#ffd1b3" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>` + [-52, -26, 0, 26, 52].map((d) => `<path d="M100 164 Q${100 + d * 1.5} 100 ${100 + d * 1.6} 56" fill="none" stroke="#f08c5a" stroke-width="4" stroke-linecap="round"/>`).join('') + `<path d="M76 168 H124 V182 H76 Z" fill="#ffd1b3" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`],
    ['natura', 'Rozgwiazda', 200, 200, star(100, 106, 84, '#ff9a62').replace('stroke-width="2"', 'stroke-width="4"') + [[100, 56], [70, 92], [130, 92], [82, 138], [118, 138]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#ffd8b8"/>`).join('')],
    ['natura', 'Rybka', 200, 200, `<path d="M150 100 L186 66 V134 Z" fill="#4dabf7" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><ellipse cx="94" cy="100" rx="64" ry="44" fill="#74c0fc" stroke="${INK}" stroke-width="4.5"/><path d="M92 58 Q112 36 126 64" fill="#4dabf7" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><circle cx="62" cy="90" r="9" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="60" cy="91" r="4" fill="${INK}"/><path d="M50 116 Q62 124 74 116" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`],
  ];
  const DECOR_RUBRICS = [['gwiazdki', 'Gwiazdki i iskry'], ['serca', 'Serca'], ['kwiaty', 'Kwiaty i rośliny'], ['podkreslenia', 'Podkreślenia, zakreślacze i strzałki'], ['tasmy', 'Taśmy washi'], ['znaczki', 'Znaczki i oznaczenia'], ['natura', 'Natura i pogoda']];

  // ---------------- brushes: a pen that paints with small stickers ----------------
  const daisy = petals(100, 100, 12, 11, 33, 46, '#fff') + `<circle cx="100" cy="100" r="22" fill="#ffd43b" stroke="${INK}" stroke-width="3"/>`;
  const BRUSHES = [
    ['stars', 'Gwiazdki', 0.85, ['#ffc531', '#ff8fb1', '#74c0fc'].map((c) => star(100, 104, 82, c))],
    ['hearts', 'Serduszka', 0.85, ['#ff4d6d', '#ff8fb1', '#b197fc'].map((c) => heart(100, 96, 72, c, 4))],
    ['sparkles', 'Iskierki', 0.8, ['#ffd43b', '#b197fc', '#74c0fc'].map((c) => sparkle(c))],
    ['flowers', 'Kwiatki', 0.95, [daisy, petals(100, 100, 5, 28, 34, 40, '#ff9ec4') + `<circle cx="100" cy="100" r="17" fill="#ffd43b" stroke="${INK}" stroke-width="3"/>`, petals(100, 100, 6, 22, 33, 42, '#8fb8ff') + `<circle cx="100" cy="100" r="16" fill="#fff3bf" stroke="${INK}" stroke-width="3"/>`]],
    ['clover', 'Koniczynki', 0.95, [[0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 100 100)">${heart(100, 62, 28, '#6cc04a', 3)}</g>`).join('') + `<path d="M100 100 Q112 150 132 176" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M100 100 Q112 150 132 176" fill="none" stroke="#4c9a2a" stroke-width="3.5" stroke-linecap="round"/>`]],
    ['leaves', 'Listki', 0.9, ['#6cc04a', '#8bd36a'].map((c) => `<path d="M40 160 Q30 50 150 36 Q166 150 60 164 Z" fill="${c}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M42 160 Q90 100 146 42" fill="none" stroke="#2f7d1c" stroke-width="3.5" stroke-linecap="round"/>`)],
    ['dots', 'Kropki', 0.75, ['#ef4444', '#f59f00', '#22a559', '#3b82f6', '#8b5cf6'].map((c) => `<circle cx="100" cy="100" r="74" fill="${c}" stroke="${INK}" stroke-width="4"/><ellipse cx="76" cy="74" rx="14" ry="9" transform="rotate(-35 76 74)" fill="#fff" opacity=".55"/>`)],
    ['drops', 'Kropelki', 0.85, ['#74c0fc', '#4dabf7'].map((c) => `<path d="M100 18 C130 64 154 92 154 124 C154 154 130 176 100 176 C70 176 46 154 46 124 C46 92 70 64 100 18 Z" fill="${c}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M72 128 Q72 152 94 158" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".8"/>`)],
  ].map(([id, name, gap, inners]) => ({ id, name, gap, svgs: inners.map((i) => wrap(i)) }));
  function brushes() { return BRUSHES.map((b) => ({ id: b.id, name: b.name, gap: b.gap, urls: b.svgs.map(url) })); }
  const brushCache = {};
  function brush(id) { return brushCache[id] || (brushCache[id] = brushes().find((b) => b.id === id) || brushes()[0]); }

  const cache = {};
  // one animal pack, with captions or without
  function pack(kind, caps = true) {
    const key = kind + (caps ? '+' : '-');
    if (cache[key]) return cache[key];
    return (cache[key] = DEFS(kind).map(([rubric, name, d]) => ({ rubric, name, id: `${kind}-${rubric}-${name}-${caps ? 'z' : 'b'}`, svg: animal(kind, d, caps), w: 200, h: 200 })));
  }
  function decor() {
    if (cache.decor) return cache.decor;
    return (cache.decor = DECOR.map(([rubric, name, w, h, inner]) => ({ rubric, name, id: `deco-${rubric}-${name}`, svg: wrap(inner, w, h), w, h })));
  }
  const url = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return { pack, decor, url, brush, brushes, ANIMALS, RUBRICS, DECOR_RUBRICS };
})();
