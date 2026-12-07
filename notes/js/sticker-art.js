// Built-in sticker packs: a panda and a fox, 25 stickers each, sorted into categories.
// Every sticker is drawn here as SVG from shared parts (body, face, props, caption).
const StickerArt = (() => {
  const INK = '#2a2a2e';
  const FONT = "'Arial Rounded MT Bold','Avenir Next Rounded','Avenir Next',Helvetica,Arial,sans-serif";

  // white die-cut edge + soft shadow around the whole drawing
  const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400">` +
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
      `<ellipse cx="100" cy="${sp.noseY}" rx="6.5" ry="4.5" fill="${sp.nose}"/>` + mouth(sp, sp.mouthY, m);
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
  function heart(x, y, r) { return `<path d="M${x} ${y + r} C${x - r * 1.6} ${y} ${x - r} ${y - r * 1.2} ${x} ${y - r * 0.35} C${x + r} ${y - r * 1.2} ${x + r * 1.6} ${y} ${x} ${y + r} Z" fill="#ff4d6d" stroke="${INK}" stroke-width="2"/>`; }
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
  function animal(kind, d) {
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
    if (d.text) out = `<g transform="translate(14 -3) scale(.86)">${out}</g>` + banner(d.text, d.tc || '#2d5bd7');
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

  let cache = null;
  // [{ pack, packName, rubric, name, id, svg }]
  function all() {
    if (cache) return cache;
    cache = [];
    [['panda', 'Panda'], ['fox', 'Lisek']].forEach(([kind, packName]) => {
      DEFS(kind).forEach(([rubric, name, d]) => cache.push({ pack: kind, packName, rubric, name, id: `${kind}-${rubric}-${name}`, svg: animal(kind, d) }));
    });
    return cache;
  }
  const url = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return { all, url, RUBRICS };
})();
