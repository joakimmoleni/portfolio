// Rules, charts and the proof that a chart can be swept without guessing.
// No DOM and no clock: the same seed and the same first cell give the same mines.
globalThis.MinesCore = (() => {
  'use strict';
  // A channel lies down on a desk and stands up on a phone. About the same area
  // and the same number of mines, so the times can share a list.
  const sizes = {
    small: {wide: [9, 9], tall: [9, 9], mines: 10, land: 7},
    medium: {wide: [16, 12], tall: [9, 21], mines: 30, land: 20},
    large: {wide: [24, 14], tall: [9, 37], mines: 60, land: 36}
  };
  const HIDDEN = 0, OPEN = 1, MINE = 2, LAND = 3; // What the solver knows about a cell.

  function random(seed) {
    let state = seed >>> 0;
    return n => {
      state = state + 0x6d2b79f5 >>> 0;
      let t = Math.imul(state ^ state >>> 15, state | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n);
    };
  }

  function around(cell, cols, rows, diagonal = true) {
    const x = cell % cols, y = (cell - x) / cols, cells = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy || !diagonal && dx && dy) continue;
      if (x + dx >= 0 && x + dx < cols && y + dy >= 0 && y + dy < rows) cells.push(cell + dy * cols + dx);
    }
    return cells;
  }

  // Islets are land, not cells. They grow until there is enough of them, and any
  // that would dam up the water is taken back.
  function draw({cols, rows, land}, next) {
    const isLand = new Uint8Array(cols * rows);
    const connected = () => {
      const start = isLand.indexOf(0), seen = new Set([start]);
      for (const cell of seen) for (const other of around(cell, cols, rows, false)) if (!isLand[other]) seen.add(other);
      return seen.size + isLand.reduce((sum, value) => sum + value, 0) === isLand.length;
    };
    for (let left = land; left > 0;) {
      let cell = next(isLand.length);
      for (let size = 1 + next(5); size > 0 && left > 0; size--) {
        if (!isLand[cell]) {
          isLand[cell] = 1;
          if (connected()) left--; else isLand[cell] = 0;
        }
        const beside = around(cell, cols, rows, false);
        cell = beside[next(beside.length)];
      }
    }
    return isLand;
  }

  const count = (near, mines) => near.map(cells => cells.reduce((sum, cell) => sum + mines[cell], 0));

  function flood(near, counts, state, start) {
    const opened = [], queue = [start];
    for (const cell of queue) {
      if (state[cell] !== HIDDEN) continue;
      state[cell] = OPEN;
      opened.push(cell);
      if (counts[cell] === 0) queue.push(...near[cell]);
    }
    return opened;
  }

  // Everything that follows from one number, else from two numbers side by side,
  // else from the number of mines left. Nothing that takes more than that.
  function deduce(near, counts, state, mines) {
    const safe = new Set(), mined = new Set(), facts = new Map();
    for (let cell = 0; cell < state.length; cell++) {
      if (state[cell] !== OPEN || !counts[cell]) continue;
      const hidden = near[cell].filter(other => state[other] === HIDDEN);
      if (!hidden.length) continue;
      const missing = counts[cell] - near[cell].filter(other => state[other] === MINE).length;
      facts.set(cell, {hidden, missing});
      if (missing === 0) hidden.forEach(other => safe.add(other));
      if (missing === hidden.length) hidden.forEach(other => mined.add(other));
    }
    if (safe.size || mined.size) return {safe, mined};
    for (const [cell, a] of facts) {
      for (const other of new Set(a.hidden.flatMap(hidden => near[hidden]))) {
        const b = facts.get(other);
        if (!b || other === cell) continue;
        // If a needs that many more mines than b, everything only a can see is
        // mined, and what only b can see is not.
        const only = a.hidden.filter(hidden => !b.hidden.includes(hidden));
        if (a.missing - b.missing !== only.length) continue;
        only.forEach(hidden => mined.add(hidden));
        b.hidden.forEach(hidden => { if (!a.hidden.includes(hidden)) safe.add(hidden); });
      }
    }
    if (!safe.size && !mined.size && mines === state.filter(value => value === MINE).length) {
      state.forEach((value, cell) => { if (value === HIDDEN) safe.add(cell); });
    }
    return {safe, mined};
  }

  // Sweeps the chart the way a careful person would. Returns what is still hidden.
  function solve(near, mines, isLand, first) {
    const counts = count(near, mines), total = mines.reduce((sum, value) => sum + value, 0);
    const state = Uint8Array.from(isLand, value => value ? LAND : HIDDEN);
    flood(near, counts, state, first);
    for (;;) {
      const {safe, mined} = deduce(near, counts, state, total);
      if (!safe.size && !mined.size) break;
      mined.forEach(cell => { state[cell] = MINE; });
      safe.forEach(cell => flood(near, counts, state, cell));
    }
    return {hidden: [...state.keys()].filter(cell => state[cell] === HIDDEN), state};
  }

  // Lay the mines at random and try to solve the chart. Where that gets stuck, move
  // one mine from the edge of the unknown and try again. Keep the move unless it made
  // things worse. A dozen tries usually do, a new shuffle comes to the rescue when
  // they do not, and the limit is counted in tries so that a seed means the same on
  // every computer.
  function lay({near, isLand, water, total}, first, next, limit = 600) {
    const clear = new Set([first, ...near[first]]);
    const pool = water.filter(cell => !clear.has(cell));
    const pick = list => list[next(list.length)];
    let mines, best;
    for (let tries = 0; tries < limit; tries++) {
      let from, to;
      if (tries % 60 === 0) {
        mines = new Uint8Array(isLand.length);
        for (let i = 0; i < total; i++) {
          const j = i + next(pool.length - i);
          [pool[i], pool[j]] = [pool[j], pool[i]];
          mines[pool[i]] = 1;
        }
      } else {
        const {state} = best;
        const laid = pool.filter(cell => mines[cell]);
        const edge = laid.filter(cell => near[cell].some(other => state[other] === OPEN) &&
          (state[cell] === HIDDEN || near[cell].some(other => state[other] === HIDDEN)));
        from = pick(edge.length ? edge : laid);
        to = pick(pool.filter(cell => !mines[cell]));
        mines[from] = 0;
        mines[to] = 1;
      }
      const result = solve(near, mines, isLand, first);
      if (!result.hidden.length) return {mines, proven: true, tries: tries + 1};
      if (from === undefined || result.hidden.length <= best.hidden.length) best = result;
      else { mines[from] = 1; mines[to] = 0; }
    }
    return {mines, proven: false, tries: limit};
  }

  function create({size = 'small', tall = false, seed}) {
    const {mines: total, land, ...layouts} = sizes[size];
    const [cols, rows] = tall ? layouts.tall : layouts.wide;
    const next = random(seed);
    const isLand = draw({cols, rows, land}, next);
    const near = Array.from(isLand, (value, cell) => value ? [] : around(cell, cols, rows).filter(other => !isLand[other]));
    const water = [...isLand.keys()].filter(cell => !isLand[cell]);
    const open = new Uint8Array(isLand.length), marked = new Uint8Array(isLand.length);
    const game = {
      size, seed, cols, rows, total, isLand, near, water, open, marked,
      status: 'ready', mines: null, counts: null, proven: false, tries: 0,
      hit: null, hint: null, verdict: null,
      get left() { return total - marked.reduce((sum, value) => sum + value, 0); },
      sweep, mark, chord, known, fairway
    };

    function reveal(cells) {
      // The verdict needs to know what could be known before the mine went off.
      const hit = cells.find(cell => game.mines[cell]);
      if (hit !== undefined) {
        const {safe, mined} = known();
        const reach = cell => Math.hypot(cell % cols - hit % cols, Math.floor(cell / cols) - Math.floor(hit / cols));
        const [hint = null] = [...safe].filter(cell => !cells.includes(cell)).sort((a, b) => reach(a) - reach(b));
        Object.assign(game, {status: 'lost', hit, hint, verdict: mined.has(hit) ? 'mined' : hint === null ? 'guess' : 'elsewhere'});
        return [hit];
      }
      const state = Uint8Array.from(open, (value, cell) => value || marked[cell] || isLand[cell] ? OPEN : HIDDEN);
      const opened = cells.flatMap(cell => flood(near, game.counts, state, cell));
      opened.forEach(cell => { open[cell] = 1; });
      if (water.every(cell => open[cell] || game.mines[cell])) {
        game.status = 'won';
        water.forEach(cell => { marked[cell] = game.mines[cell]; });
      }
      return opened;
    }
    function sweep(cell) {
      if (isLand[cell] || open[cell] || marked[cell] || !['ready', 'playing'].includes(game.status)) return [];
      if (game.status === 'ready') {
        Object.assign(game, lay(game, cell, next), {status: 'playing'});
        game.counts = count(near, game.mines);
      }
      return reveal([cell]);
    }
    function mark(cell) {
      if (isLand[cell] || open[cell] || !['ready', 'playing'].includes(game.status)) return false;
      marked[cell] ^= 1;
      return true;
    }
    function chord(cell) {
      if (!open[cell] || !game.counts[cell] || game.status !== 'playing') return [];
      const rest = near[cell].filter(other => !open[other] && !marked[other]);
      if (!rest.length || near[cell].filter(other => marked[other]).length !== game.counts[cell]) return [];
      return reveal(rest);
    }
    // All that can be worked out from the open numbers, without opening anything.
    function known() {
      const state = Uint8Array.from(open, (value, cell) => isLand[cell] ? LAND : value ? OPEN : HIDDEN);
      const all = {safe: new Set(), mined: new Set()};
      for (let more = true; more;) {
        const {safe, mined} = deduce(near, game.counts, state, total);
        const before = all.safe.size + all.mined.size;
        safe.forEach(cell => all.safe.add(cell));
        mined.forEach(cell => { all.mined.add(cell); state[cell] = MINE; });
        more = all.safe.size + all.mined.size > before && mined.size > 0;
      }
      return all;
    }
    // A way through the swept water, end to end, or null. It prefers open water to
    // squares next to a mine, and only cuts a corner when there is no other way.
    function fairway() {
      const along = cols >= rows, last = along ? cols - 1 : rows - 1;
      const at = cell => along ? cell % cols : Math.floor(cell / cols);
      const danger = cell => isLand[cell] || game.mines[cell];
      const cost = new Map(), from = new Map(), done = new Set();
      for (const cell of water) if (at(cell) === 0 && !danger(cell)) cost.set(cell, 1 + game.counts[cell]);
      for (;;) {
        let cell = null;
        for (const [other, value] of cost) if (!done.has(other) && (cell === null || value < cost.get(cell))) cell = other;
        if (cell === null) return null;
        done.add(cell);
        if (at(cell) === last) {
          const route = [];
          for (let step = cell; step !== undefined; step = from.get(step)) route.unshift(step);
          return route;
        }
        for (const other of near[cell]) {
          if (danger(other)) continue;
          // Where the row of one meets the column of the other. Straight ahead, both are safe.
          const corner = Math.floor(cell / cols) * cols + other % cols;
          const tight = danger(corner) || danger(cell + other - corner);
          const slanted = corner !== cell && corner !== other;
          const value = cost.get(cell) + 1 + game.counts[other] + (tight ? 30 : slanted ? .4 : 0);
          if (value < (cost.get(other) ?? Infinity)) { cost.set(other, value); from.set(other, cell); }
        }
      }
    }
    return game;
  }
  return {sizes, random, around, create, solve, lay};
})();
