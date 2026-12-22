// A pocket-sized Stockholm, from City Hall to the Katarina lift. A wider window shows
// more of the city, always at whole device pixels, with no animation loop.
(() => {
  'use strict';
  const view = document.querySelector('.stockholm');
  const frame = view.parentElement;
  const theme = document.getElementById('themeToggle');
  const canvas = view.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx || !theme) return;

  const seasons = [
    {
      names: ['Vinter', 'Winter'], sun: 56,
      day: ['#426eb5','#a5c9ed','#ffc6b3','#fff5d5'],
      night: ['#091334','#203d78','#6767aa','#f59090'],
      leaves: ['#334969','#758ab5','#e9faff']
    },
    {
      names: ['Vår', 'Spring'], sun: 53,
      day: ['#478eca','#89d1f1','#ffd7d9','#ffdc99'],
      night: ['#151c51','#4e518f','#ab71aa','#ffa595'],
      leaves: ['#804164','#dc7894','#ffcbda']
    },
    {
      names: ['Sommar', 'Summer'], sun: 51,
      day: ['#267ac3','#64c7e6','#ade5ec','#ffe79d'],
      night: ['#112754','#315f96','#a780b0','#ffb783'],
      leaves: ['#154856','#307d66','#8eb953']
    },
    {
      names: ['Höst', 'Autumn'], sun: 51,
      day: ['#484f91','#c387ae','#ff9773','#ffda7a'],
      night: ['#110f35','#352c6f','#874c88','#ed735a'],
      leaves: ['#702e43','#d15237','#ffb13b']
    }
  ];
  // The postcard follows Stockholm's calendar. Clouds and showers are illustrative.
  const date = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Stockholm', month: 'numeric', day: 'numeric'
  }).formatToParts(new Date());
  const part = name => Number(date.find(item => item.type === name).value);
  const day = part('day');
  const season = document.createElement('select');
  season.className = 'stockholm-season';
  season.setAttribute('aria-label', 'Årstid i Stockholm');
  season.dataset.enAriaLabel = 'Season in Stockholm';
  for (const { names } of seasons) {
    const option = document.createElement('option');
    PortfolioLanguage.text(option, ...names);
    season.append(option);
  }
  season.selectedIndex = Math.floor(part('month') % 12 / 3);
  frame.append(season);
  PortfolioLanguage.render(frame);
  season.addEventListener('change', draw);

  let width = 0, height = 0;
  function fit() {
    const box = frame.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const size = Math.max(1, Math.round(box.height * ratio / 125));
    const w = Math.max(160, Math.ceil(box.width * ratio / size));
    const h = Math.max(118, Math.ceil(box.height * ratio / size));
    if (!box.width || (w === width && h === height)) return;
    canvas.width = width = w;
    canvas.height = height = h;
    canvas.style.width = w * size / ratio + 'px';
    draw();
  }

  function draw() {
    const wide = width > 300;
    const lift = Math.max(0, height - 140); // A taller frame gets more sky.
    const bottom = height - lift;
    const quay = bottom - (bottom < 132 ? 8 : 12);
    const glow = wide ? 226 : Math.min(149, width - 70);
    const spread = n => Math.round(n * width / 240);
    ctx.setTransform(1, 0, 0, 1, 0, lift);
    const night = document.documentElement.dataset.theme === 'dark';
    const palette = seasons[season.selectedIndex];
    const { sun, leaves } = palette;
    const winter = season.selectedIndex === 0;
    const summer = season.selectedIndex === 2;
    const autumn = season.selectedIndex === 3;
    const showers = !winter && day % (summer ? 7 : autumn ? 3 : 5) === 0;
    const ink = night ? '#0c1028' : '#212542';
    const roof = night ? '#151a37' : '#384061';
    const stone = night ? '#25294e' : '#99546a';
    const light = night ? '#ffda80' : '#fff1ab';
    const pick = (day, dark) => night ? dark : day;
    const snow = pick('#f5fcff','#bfdbff');
    let seed = 3270;
    function random(n) {
      seed = seed * 16807 % 2147483647;
      return Math.floor(seed / 2147483647 * n);
    }
    function box(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function disc(x, y, r, color) {
      for (let dy = -r; dy <= r; dy++) {
        const half = Math.round(Math.sqrt(r*r - dy*dy));
        box(x-half, y+dy, half*2+1, 1, color);
      }
    }
    const sky = ctx.createLinearGradient(0, -lift, 0, 93);
    const colors = night ? palette.night : palette.day;
    colors.forEach((c,i) => sky.addColorStop(i / 3, c));
    box(0,-lift,width,94+lift,sky);
    if (night) {
      for (let i=0; i<spread(winter || showers ? 27 : 96); i++) {
        const x=random(width), y=random(63+lift)-lift;
        box(x,y,1,1,i%3 ? '#afbcff' : '#fffade');
        if (i%17 === 0) {
          box(x-1,y,3,1,'#fffae7');
          box(x,y-1,1,3,'#fffae7');
        }
      }
    }
    seed = 3270 + day;
    disc(glow,sun,23,'#ffd9a32b');
    disc(glow,sun,18,'#ffe9b541');
    disc(glow,sun,14,pick('#fff7bd','#fff6da'));
    if (night) disc(glow-6,sun-5,13,sky);
    for (const [x,y,w] of [[-5,20,75],[46,38,53],[97,56,48],[169,24,80],[184,52,48],[-4,62,69],[258,34,64],[322,17,84],[430,28,76],[540,22,80]]) {
      const drift = random(17)-8;
      for (let i=0;i<(summer && !showers ? 7 : 15);i++) {
        const dx=random(w-15), dy=random(6);
        box(x+drift+dx,y+dy,8+random(18),2,pick('#ffefdc90','#8789c542'));
      }
      box(x+drift,y+7,w,1,pick('#ffe8cc','#a18bc077'));
      box(x+drift+8,y+10,w-22,1,pick('#ffebca98','#bb89bb55'));
    }
    if (showers) box(0,-lift,width,94+lift,'#50558044');
    for (const [x,y] of [[93,29],[102,32],[114,24],[119,34]]) {
      const bird = pick(roof,'#d7dcff');
      box(x,y,2,1,bird); box(x+2,y+1,1,1,bird); box(x+3,y,2,1,bird);
    }

    // Distant ridges, then the steeples and the old town waterfront.
    seed = 3270; // Keep the architecture and window positions fixed in every scene.
    for (let x=0; x<width; x++) {
      const h=Math.round(14+5*Math.sin(x/26)+3*Math.cos(x/15))+random(3);
      box(x,94-h,1,h,winter ? pick('#8793bd','#494579') : pick('#af7888','#674375'));
    }
    function spire(x, top, width) {
      box(x-3,top+22,7,65-top,stone);
      box(x-3,top+22,2,65-top,roof);
      for (let i=0;i<23;i++) {
        const w=Math.floor((i/22)**2*width);
        box(x-w,top+i,1+w*2,1,roof);
        if (winter && w>0) box(x+w,top+i,1,1,snow);
      }
      box(x-1,top+24,2,3,light);
      box(x-1,top+1,3,1,roof);
    }
    spire(102,45,5);
    spire(190,28,5);
    spire(210,43,4);
    const shore = wide ? 268 : width; // Slussen, where the old town ends.
    for (let x=0; x<shore;) {
      const w=7+random(9), y=68+random(14);
      const wall=(night ? ['#393257','#2b2949','#322c50'] : ['#dc7964','#eaaa71','#bc6060'])[random(3)];
      box(x,y,w,94-y,wall);
      box(x,y,3,94-y,stone);
      box(x+2,y-5,w-4,2,roof);
      box(x,y-3,w,3,roof);
      box(x+3,y-7,1,3,roof);
      if (winter) {
        box(x+2,y-6,w-4,2,snow);
        box(x,y-4,w,1,snow);
      }
      box(x+3,y,w-3,1,pick('#ffcb88','#806188'));
      for(let j=x+4;j<x+w-1;j+=4) {
        for(let k=y+3;k<91;k+=5) {
          const lit = random(10) < (night ? 5 : winter ? 3 : 1);
          if (lit && night) box(j-1,k-1,4,5,'#ff93462b');
          box(j,k,2,3,lit ? light : roof);
        }
      }
      x+=w;
    }
    if (wide) {
      // Söder: the rock, the houses on it and Katarina church.
      const rock = pick('#725a66','#2b2546'), face = pick('#8d6d70','#393058');
      const ridge = x => Math.round(83 - 17*Math.min(1, Math.max(0,(x-292)/26)) + Math.sin(x/7));
      for (let x=286;x<width;x++) {
        const y=ridge(x);
        box(x,y,1,94-y,rock);
        box(x,y+3+random(5),1,2+random(9),face);
        if (winter) box(x,y-1,1,1+random(2),snow);
      }
      for (let x=314;x<width;) {
        const w=8+random(8), y=ridge(x)-9-random(10);
        const wall=(night ? ['#393257','#2b2949','#322c50'] : ['#e39a6c','#c9675d','#edbb7c'])[random(3)];
        box(x,y,w,ridge(x)-y+3,wall); box(x,y,2,ridge(x)-y+3,stone);
        box(x-1,y-2,w+1,2,roof); box(x+3,y-5,2,3,roof);
        if (winter) box(x-1,y-3,w+1,1,snow);
        for (let j=x+3;j<x+w-1;j+=3) for (let k=y+2;k<ridge(x)-1;k+=5) box(j,k,1,3,random(10)<(night ? 5 : 1) ? light : roof);
        x+=w+random(3);
      }
      const nave = pick('#e8b566','#44375e'), copper = pick('#3f5561','#1c2745');
      box(344,49,31,18,nave); box(344,49,3,18,stone); box(342,46,35,3,copper);
      for (let x=349;x<374;x+=6) box(x,54,2,7,night ? light : roof);
      box(351,36,17,11,nave); box(351,36,3,11,stone);
      for (let x=354;x<367;x+=4) box(x,39,2,5,night ? light : roof);
      for (let i=0;i<8;i++) { const w=Math.round(Math.sqrt(64-(7-i)**2)*1.15); box(359-w,28+i,w*2+1,1,copper); }
      box(357,22,5,6,nave); box(356,21,7,1,copper); box(358,18,3,3,copper); box(359,12,1,6,copper); box(358,13,3,1,'#f9b43a');
      if (winter) { box(342,45,35,1,snow); box(354,28,11,1,snow); }
      // The lift: a lattice tower, with a footbridge over to the rock.
      box(277,44,1,50,ink); box(284,44,1,50,ink);
      for (let y=52;y<92;y+=7) for (let i=0;i<7;i++) { box(277+i,y+i,1,1,ink); box(284-i,y+i,1,1,ink); }
      box(275,38,12,7,ink); box(277,40,8,3,light); box(280,31,1,7,ink);
      box(275,50,46,2,ink); box(284,46,37,1,ink); box(287,52,28,4,roof);
      for (let x=286;x<321;x+=5) box(x,47,1,3,ink);
      for (let x=289;x<314;x+=3) box(x,53,2,2,night || winter ? light : '#b9c6d8');
      if (winter) { box(275,37,12,1,snow); box(285,45,36,1,snow); }
    }
    // City Hall, copper lantern, three gold crowns and a row of arches.
    box(0,61,73,32,stone);
    box(0,57,71,5,roof);
    box(0,54,67,3,roof);
    if (winter) box(0,53,67,2,snow);
    box(0,62,71,1,'#ea996e');
    for(let i=1;i<72;i+=6) {
      box(i,68,2,7,roof); box(i,79,4,14,ink); box(i+1,78,2,1,ink);
    }
    box(49,33,17,59,pick('#ba5b4f','#33264a'));
    box(49,33,6,59,stone);
    box(65,33,1,58,'#ef9264');
    box(48,32,19,2,roof);
    for(let i=50;i<66;i+=4) box(i,36,2,5,ink);
    for(let i=46;i<79;i+=9) box(59,i,2,4,roof);
    box(50,27,15,5,roof);
    box(52,21,11,7,pick('#34717c','#244159'));
    for (let i=53;i<63;i+=4) box(i,22,2,5,ink);
    box(51,19,13,2,roof); box(54,17,7,2,roof); box(57,9,1,8,roof);
    if (winter) {
      box(48,31,19,1,snow);
      box(51,19,13,1,snow);
    }
    if (night || winter) {
      for(let x=50;x<66;x+=4) box(x,36,2,4,light);
      for(let y=46;y<79;y+=18) box(59,y,2,4,light);
    }
    for(const [x,y] of [[54,12],[59,12],[57,8]]) {
      box(x-1,y,3,1,'#f9b43a'); box(x-1,y-1,1,1,light); box(x+1,y-1,1,1,light);
    }
    function foliage(x,y,r) {
      disc(x,y,r,leaves[0]);
      disc(x+1,y-2,r-2,leaves[1]);
      for (let i=0;i<r;i++) {
        disc(x+random(r)-Math.floor(r/2),y-r+1+random(4),1+random(2),leaves[2]);
      }
      for (let i=0;i<r;i++) box(x+random(r)-Math.floor(r/2),y-r+random(r),1,1,leaves[1]);
      if (night) disc(x,y,r, winter ? '#141d523d' : '#141d5288');
    }
    for(let x=0;x<width;x+=5) {
      if(x<40 || (x>65 && x<91) || x>shore-25) foliage(x,89,4+random(6));
    }
    box(0,92,width,3,ink);
    if (winter) box(0,92,width,1,snow);
    for(let x=5;x<width;x+=11) {
      box(x,89,1,4,ink);
      box(x,88,1,2,light);
      if (night) disc(x,89,2,'#ffa54e47');
    }
    // Reflect the actual skyline in broken bands.
    ctx.imageSmoothingEnabled=false;
    for(let y=95;y<bottom;y++) {
      box(0,y,width,1,summer ? pick('#228cac','#18436a') : pick('#677ba9','#162145'));
      ctx.globalAlpha=.52;
      ctx.drawImage(canvas,0,186+lift-y-random(4),width,1,random(7)-3,y,width,1);
      ctx.globalAlpha=1;
      box(0,y,width,1,pick('#3764a34a','#12225185'));
      for(let i=0;i<spread(14);i++) box(random(width),y,random(10),1,i%2 ? '#f0d7fa40' : '#131b4133');
      box(glow-8+random(19),y,2+random(12),1,pick('#ffbb7a','#aa85d6'));
      if(y%3) box(glow-9+random(17),y,1+random(8),1,light);
    }
    if (night) {
      for(let x=5;x<width;x+=11) {
        for(let j=0;j<7;j++) box(x-2+random(4),95+random(9),1+random(3),1,'#ffbf6a99');
      }
    }
    if (summer) {
      // A small sailboat just beyond the ferry.
      ctx.translate(wide ? 118 : 0, Math.min(0, quay-119));
      box(174,109,19,1,ink); box(176,110,15,2,ink);
      box(183,94,1,15,ink);
      for(let i=0;i<13;i++) {
        const w=Math.ceil(i*.6);
        box(183-w,95+i,w,1,pick('#fff7dc','#d5d7f3'));
        box(184,95+i,w,1,'#e56b4f');
      }
      ctx.setTransform(1, 0, 0, 1, 0, lift);
    }
    // A small passenger ferry and its wake, clear of the quay.
    ctx.translate(wide ? 42 : 0, Math.min(0, quay-123));
    box(61,117,64,1,'#ffd6a990'); box(78,119,38,1,'#ffefcb');
    box(90,115,31,2,ink); box(88,112,35,3,ink); box(86,111,39,1,'#d65447');
    box(90,106,30,5,'#fff0cf'); box(95,102,20,4,'#ffedd2');
    box(94,101,22,1,ink); box(99,98,3,3,ink); box(110,95,1,6,ink);
    for(let i=92;i<118;i+=4) box(i,107,3,2,roof);
    for(let i=97;i<114;i+=4) box(i,103,3,2,roof);
    if (night || winter) {
      for(let i=92;i<118;i+=8) box(i,107,3,2,light);
      box(96,103,4,2,light);
    }
    ctx.setTransform(1, 0, 0, 1, 0, lift);
    // Foreground branches and quayside.
    seed = 2948;
    for(const side of [0,width-1]) {
      for(let i=0;i<19;i++) {
        const offset=random(30);
        foliage(Math.abs(side-offset),quay-10+Math.floor(offset/2)+random(6),5+random(5));
      }
      for(let i=0;i<95;i++) {
        const x=Math.abs(side-random(32)), y=quay-6+random(25)+Math.abs(side-x)/3;
        disc(x,Math.floor(y),random(8)+1,ink);
      }
    }
    for(let x=0;x<width;x+=34) box(x,quay,3,12,ink);
    box(0,quay,width,2,ink); box(0,quay+8,width,4,ink);
    ctx.translate(width-240, quay-128);
    box(213,82,3,55,ink); box(209,80,11,4,ink);
    box(208,68,13,13,ink); box(210,70,9,10,light);
    box(214,70,1,10,'#b67b50'); box(206,66,17,2,ink);
    box(209,64,11,2,ink); box(212,62,5,2,ink); box(214,59,1,3,ink);
    if (winter) {
      box(206,65,17,2,snow);
      box(209,63,11,2,snow);
      box(212,61,5,2,snow);
    }
    if (night || winter) {
      disc(214,75,17,'#ffad4012');
      disc(214,75,11,'#ffad4024');
      disc(214,75,8,'#ffcf6938');
    }
    ctx.setTransform(1, 0, 0, 1, 0, lift);
    if (winter) {
      box(0,quay-2,width,2,snow);
      // Festoon lights hung between railing posts.
      for(let x=1;x<width;x++) {
        const offset=(x-1)%34;
        const y=quay+1+Math.round(4*Math.sin(Math.PI*offset/34));
        box(x,y,1,1,ink);
        if (offset%6===5) {
          disc(x,y+2,2,'#ff942c57');
          box(x,y+1,1,2,light);
        }
      }
    }
    seed = (day+1)*1433;
    if (winter || showers) {
      for (let i=0;i<spread(85+day%4*20);i++) {
        const x=random(width), y=random(height)-lift;
        if (winter) {
          const size=i%12 ? 1 : 2;
          box(x,y,size,size,i%3 ? '#ffffffac' : '#fff');
        } else {
          box(x,y,1,2,'#e2edff66');
          box(x-1,y+2,1,2,'#e2edff52');
        }
      }
    }
  }
  view.hidden = false;
  fit();
  new ResizeObserver(fit).observe(frame);
  let switches = 0;
  view.addEventListener('click', () => {
    theme.click();
    // A visitor from the arcade has a clue about Winamp's missing title.
    if (++switches % 3 !== 0 || view.querySelector('.flyby')) return;
    const flight = document.createElement('span');
    flight.className = 'flyby';
    flight.innerHTML = '<span>Track07.mp3</span><img src="./assets/images/periapsis-icon.svg" width="40" height="28" alt="">';
    view.append(flight);
    window.dispatchEvent(new Event('portfolio-flyby'));
    setTimeout(() => flight.remove(), 6500);
  });
  new MutationObserver(draw).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
})();
