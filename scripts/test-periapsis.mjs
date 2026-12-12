import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
const engine=readFileSync(new URL('../assets/js/periapsis-engine.js',import.meta.url),'utf8');
const game=vm.runInNewContext(engine+'\nPeriapsis');

test('cells gradually unlock laser patterns, then replace lasers with missiles',()=>{
  const s=game.flight();
  for (let cells=0;cells<=16;cells++) {
    s.bolts=[]; s.tick=0; game.step(s);
    const tier=[3,6,10,15].filter(min=>cells>=min).length;
    assert.equal(s.weapon,tier);
    assert.equal(s.bolts.length,[1,2,4,1,2][tier]);
    assert.equal(s.bolts.some(b=>b.rocket),tier>=3);
    s.cells.push({x:s.x,y:s.y}); game.step(s);
  }
});
test('streak breaks on damage or an escaping ship, and simultaneous hits only cost one hull point',()=>{
  const s=game.flight();
  s.chain=12; assert.equal(game.multiplier(s),3);
  s.enemies[0].x=-36; game.step(s); assert.equal(s.chain,0);
  s.chain=15; assert.equal(game.multiplier(s),4);
  const hit=()=>s.hostile.push({x:s.x,y:s.y,vx:0,vy:0});
  hit();hit();game.step(s);
  assert.equal(s.hull,2); assert.equal(s.chain,0);
  for(let i=0;i<2;i++) { s.grace=0;hit();game.step(s); }
  assert.equal(s.result,'lost');
  const tick=s.tick;game.step(s);assert.equal(s.tick,tick);
});
function play(x,follow,dodge=false) {
  const s=game.flight();
  let dx=0, dy=0, locks=0;
  while(!s.result && s.tick<15000) {
    if (s.beam?.ticks===1) locks++;
    // Use normal keyboard resolution and only change course every 100 ms.
    if (s.tick && s.tick%6===0) {
      const target=s.cells.find(c=>c.x>s.x-8) || s.enemies.find(e=>e.carrier && e.x>s.x) || s.enemies.find(e=>e.x>s.x);
      let aim=target?.y ?? 96;
      if (dodge && s.beam && s.beam.ticks<30) aim=s.beam.y+(s.beam.y<96?36:-36);
      dy=follow && Math.abs(aim-s.y)>5 ? Math.sign(aim-s.y) : 0;
      dx=Math.abs(x-s.x)>6 ? Math.sign(x-s.x) : 0;
    }
    const scale=dx && dy ? 90/127 : 1;
    game.step(s,dx*scale,dy*scale);
  }
  return {...s,locks};
}
test('four sectors and both flagship phases can be cleared with different scores',()=>{
  const rear=play(32,true,true), forward=play(120,true,true);
  for (const s of [rear,forward]) {
    assert.equal(s.wave,33); assert.equal(s.weapon,4); assert.equal(s.result,'won');
    assert.equal(s.locks,8);
    assert.ok(s.tick>=120*60 && s.tick<135*60);
  }
  assert.notEqual(rear.score,forward.score);
  const idle=play(48,false), follow=play(120,true);
  assert.equal(idle.result,'lost');
  assert.equal(follow.result,'lost');
  assert.ok(follow.weapon===4 && follow.score<forward.score);
});
test('a locked lane gives time to react, then hits once only inside its bounds',()=>{
  for (const dodge of [false,true]) {
    const s=game.flight();
    s.enemies=[]; s.beam={y:s.y,ticks:game.warningTicks};
    for (let i=0;i<game.warningTicks-1;i++) game.step(s,0,dodge && i>36?1:0);
    assert.equal(s.hull,3);
    for(let i=0;i<20;i++) game.step(s);
    assert.equal(s.hull,dodge?3:2);
    assert.equal(s.beam,null);
  }
});
test('a fresh cell is worth more while both count toward the next weapon',()=>{
  const collect=x=>{
    const s=game.flight(); s.x=x; s.cells.push({x,y:s.y}); game.step(s);
    assert.equal(s.collected,1);
    return s.score;
  };
  assert.equal(collect(80),100);
  assert.ok(collect(240)>collect(175) && collect(175)>100);
});

test('flagship countdown predicts each salvo and replay skips only cosmetic particles',()=>{
  const s=game.flight(false);
  s.enemies=[{boss:true,hp:game.bossHull,x:317,y:96,age:120}];
  s.nextWave=9999;
  for (let age=121;age<=240;age++) {
    s.hostile=[];
    game.step(s);
    if (age===121 || age===217) assert.equal(game.untilSalvo(age),23);
    assert.equal(s.hostile.length,age===144 || age===240?3:0);
  }
  assert.equal(s.sparks.length,0);
});
