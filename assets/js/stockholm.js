// A pocket-sized Stockholm. Work at native pixel resolution and redraw only on theme changes.
(() => {
  const view = document.querySelector('.stockholm');
  const theme = document.getElementById('themeToggle');
  const canvas = view.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx || !theme) return;

  function draw() {
    const night = document.documentElement.dataset.theme === 'dark';
    const ink = night ? '#0c1028' : '#212542';
    const roof = night ? '#151a37' : '#384061';
    const stone = night ? '#25294e' : '#99546a';
    const light = night ? '#ffda80' : '#fff1ab';
    const pick = (day, dark) => night ? dark : day;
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
    const sky = ctx.createLinearGradient(0, 0, 0, 93);
    const colors = night ? ['#0c133a','#263576','#774d99','#e48092'] : ['#467bc4','#94c4e6','#ffb18a','#ffde8c'];
    colors.forEach((c,i) => sky.addColorStop(i / 3, c));
    box(0,0,240,94,sky);
    if (night) {
      for (let i=0; i<96; i++) {
        const x=random(240), y=random(63);
        box(x,y,1,1,i%3 ? '#afbcff' : '#fffade');
        if (i%17 === 0) {
          box(x-1,y,3,1,'#fffae7');
          box(x,y-1,1,3,'#fffae7');
        }
      }
    }
    seed = 3270; // Keep windows and reflections in the same place after dark.
    disc(149,48,21,'#ffd9a32b');
    disc(149,48,17,'#ffe9b541');
    disc(149,48,14,pick('#fff7bd','#fff6da'));
    if (night) disc(143,43,13,'#3c407f');
    for (const [x,y,w] of [[-5,20,75],[46,38,53],[97,56,48],[169,24,80],[184,52,48],[-4,62,69]]) {
      for (let i=0;i<15;i++) {
        const dx=random(w-15), dy=random(6);
        box(x+dx,y+dy,8+random(18),2,pick('#ffefcf90','#7773af42'));
      }
      box(x,y+7,w,1,pick('#ffe8ba','#a18bc077'));
      box(x+8,y+10,w-22,1,pick('#ffebca98','#bb89bb55'));
    }
    for (const [x,y] of [[93,29],[102,32],[114,24],[119,34]]) {
      box(x,y,2,1,roof); box(x+2,y+1,1,1,roof); box(x+3,y,2,1,roof);
    }

    // Distant ridges, then the steeples and the old town waterfront.
    for (let x=0; x<240; x++) {
      const h=Math.round(14+5*Math.sin(x/26)+3*Math.cos(x/15))+random(3);
      box(x,94-h,1,h,pick('#af7888','#674375'));
    }
    function spire(x, top, width) {
      box(x-3,top+22,7,65-top,stone);
      box(x-3,top+22,2,65-top,roof);
      for (let i=0;i<23;i++) {
        const w=Math.floor((i/22)**2*width);
        box(x-w,top+i,1+w*2,1,roof);
      }
      box(x-1,top+24,2,3,light);
      box(x-1,top+1,3,1,roof);
    }
    spire(102,45,5);
    spire(190,28,5);
    spire(210,43,4);
    for (let x=0; x<240;) {
      const w=7+random(9), y=68+random(14);
      const wall=(night ? ['#393257','#2b2949','#322c50'] : ['#dc7964','#eaaa71','#bc6060'])[random(3)];
      box(x,y,w,94-y,wall);
      box(x,y,3,94-y,stone);
      box(x+2,y-5,w-4,2,roof);
      box(x,y-3,w,3,roof);
      box(x+3,y-7,1,3,roof);
      box(x+3,y,w-3,1,pick('#ffcb88','#806188'));
      for(let j=x+4;j<x+w-1;j+=4) {
        for(let k=y+3;k<91;k+=5) box(j,k,2,3,random(4) ? roof : light);
      }
      x+=w;
    }
    // City Hall, copper lantern, three gold crowns and a row of arches.
    box(0,61,73,32,stone);
    box(0,57,71,5,roof);
    box(0,54,67,3,roof);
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
    for(const [x,y] of [[54,12],[59,12],[57,8]]) {
      box(x-1,y,3,1,'#f9b43a'); box(x-1,y-1,1,1,light); box(x+1,y-1,1,1,light);
    }
    for(let x=0;x<240;x+=3) {
      if(x<40 || (x>65 && x<91) || x>215) disc(x,89,4+random(6),roof);
    }
    box(0,92,240,3,ink);
    // Reflect the actual skyline in broken bands.
    ctx.imageSmoothingEnabled=false;
    for(let y=95;y<140;y++) {
      box(0,y,240,1,pick('#677ba9','#162145'));
      ctx.globalAlpha=.52;
      ctx.drawImage(canvas,0,186-y-random(4),240,1,random(7)-3,y,240,1);
      ctx.globalAlpha=1;
      box(0,y,240,1,pick('#3764a34a','#12225185'));
      for(let i=0;i<14;i++) box(random(240),y,random(10),1,i%2 ? '#f0d7fa40' : '#131b4133');
      box(141+random(19),y,2+random(12),1,pick('#ffbb7a','#aa85d6'));
      if(y%3) box(140+random(17),y,1+random(8),1,light);
    }
    // A small passenger ferry and its wake.
    box(61,117,64,1,'#ffd6a990'); box(78,119,38,1,'#ffefcb');
    box(90,115,31,2,ink); box(88,112,35,3,ink); box(86,111,39,1,'#d65447');
    box(90,106,30,5,'#fff0cf'); box(95,102,20,4,'#ffedd2');
    box(94,101,22,1,ink); box(99,98,3,3,ink); box(110,95,1,6,ink);
    for(let i=92;i<118;i+=4) box(i,107,3,2,roof);
    for(let i=97;i<114;i+=4) box(i,103,3,2,roof);
    // Foreground branches and quayside.
    for(const side of [0,239]) {
      for(let i=0;i<95;i++) {
        const x=Math.abs(side-random(32)), y=122+random(25)+Math.abs(side-x)/3;
        disc(x,Math.floor(y),random(8)+1,ink);
      }
    }
    for(let x=0;x<240;x+=34) box(x,128,3,12,ink);
    box(0,128,240,2,ink); box(0,136,240,4,ink);
    box(213,82,3,55,ink); box(209,80,11,4,ink);
    box(208,68,13,13,ink); box(210,70,9,10,light);
    box(214,70,1,10,'#b67b50'); box(206,66,17,2,ink);
    box(209,64,11,2,ink); box(212,62,5,2,ink); box(214,59,1,3,ink);
  }
  draw();
  view.hidden = false;
  let switches = 0;
  view.addEventListener('click', () => {
    theme.click();
    // A visitor from the arcade has a clue about Winamp's missing title.
    if (++switches % 3 !== 0 || view.querySelector('.flyby')) return;
    const flight = document.createElement('span');
    flight.className = 'flyby';
    flight.innerHTML = '<span>Track07.mp3</span><img src="./assets/images/periapsis-icon.svg" width="40" height="28" alt="">';
    view.append(flight);
    setTimeout(() => flight.remove(), 6500);
  });
  new MutationObserver(draw).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
})();
