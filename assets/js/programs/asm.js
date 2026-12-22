// The bench around asm-engine.js: source, listing, registers, storage and job log.
(() => {
  'use strict';
  const own = document.currentScript.src;
  const need = (file, loaded) => loaded() ? null : new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = own.replace('/asm.js', '/' + file);
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error(script.src)); };
    document.head.append(script);
  });

  // The names IBM gives them. They help more than the mnemonics the first time around.
  const names = Object.fromEntries(`SPM SET PROGRAM MASK|BALR BRANCH AND LINK|BCTR BRANCH ON COUNT|BCR BRANCH ON CONDITION|SVC SUPERVISOR CALL|BASR BRANCH AND SAVE
    |MVCL MOVE LONG|LPR LOAD POSITIVE|LNR LOAD NEGATIVE|LTR LOAD AND TEST|LCR LOAD COMPLEMENT|NR AND|CLR COMPARE LOGICAL|OR OR|XR EXCLUSIVE OR|LR LOAD|CR COMPARE|AR ADD
    |SR SUBTRACT|MR MULTIPLY|DR DIVIDE|ALR ADD LOGICAL|SLR SUBTRACT LOGICAL|STH STORE HALFWORD|LA LOAD ADDRESS|STC STORE CHARACTER|IC INSERT CHARACTER|EX EXECUTE
    |BAL BRANCH AND LINK|BCT BRANCH ON COUNT|BC BRANCH ON CONDITION|LH LOAD HALFWORD|CH COMPARE HALFWORD|AH ADD HALFWORD|SH SUBTRACT HALFWORD|MH MULTIPLY HALFWORD
    |BAS BRANCH AND SAVE|CVD CONVERT TO DECIMAL|CVB CONVERT TO BINARY|ST STORE|N AND|CL COMPARE LOGICAL|O OR|X EXCLUSIVE OR|L LOAD|C COMPARE|A ADD|S SUBTRACT|M MULTIPLY|D DIVIDE
    |AL ADD LOGICAL|SL SUBTRACT LOGICAL|BXH BRANCH ON INDEX HIGH|BXLE BRANCH ON INDEX LOW OR EQUAL|SRL SHIFT RIGHT LOGICAL|SLL SHIFT LEFT LOGICAL|SRA SHIFT RIGHT ARITHMETIC
    |SLA SHIFT LEFT ARITHMETIC|SRDL SHIFT RIGHT DOUBLE LOGICAL|SLDL SHIFT LEFT DOUBLE LOGICAL|SRDA SHIFT RIGHT DOUBLE ARITHMETIC|SLDA SHIFT LEFT DOUBLE ARITHMETIC|STM STORE MULTIPLE
    |TM TEST UNDER MASK|MVI MOVE IMMEDIATE|NI AND IMMEDIATE|CLI COMPARE LOGICAL IMMEDIATE|OI OR IMMEDIATE|XI EXCLUSIVE OR IMMEDIATE|LM LOAD MULTIPLE|CLM COMPARE CHARACTERS UNDER MASK
    |STCM STORE CHARACTERS UNDER MASK|ICM INSERT CHARACTERS UNDER MASK|MVN MOVE NUMERICS|MVC MOVE CHARACTERS|MVZ MOVE ZONES|NC AND CHARACTERS|CLC COMPARE LOGICAL CHARACTERS
    |OC OR CHARACTERS|XC EXCLUSIVE OR CHARACTERS|TR TRANSLATE|TRT TRANSLATE AND TEST|ED EDIT|EDMK EDIT AND MARK|SRP SHIFT AND ROUND DECIMAL|MVO MOVE WITH OFFSET|PACK PACK|UNPK UNPACK
    |ZAP ZERO AND ADD|CP COMPARE DECIMAL|AP ADD DECIMAL|SP SUBTRACT DECIMAL|MP MULTIPLY DECIMAL|DP DIVIDE DECIMAL`
    .split('|').map(entry => { const [name, ...words] = entry.trim().split(' '); return [name, words.join(' ')]; }));

  // What each condition code meant to the instruction that set it.
  const conditions = {
    sign: [['noll', 'zero'], ['minus', 'minus'], ['plus', 'plus'], ['spill', 'overflow']],
    compare: [['lika', 'equal'], ['lägre', 'low'], ['högre', 'high'], ['', '']],
    logical: [['bara nollor', 'all zeros'], ['inte bara nollor', 'not all zeros'], ['', ''], ['', '']],
    carry: [['noll', 'zero'], ['inte noll, ingen minnessiffra', 'not zero, no carry'], ['noll, minnessiffra', 'zero, carry'], ['inte noll, minnessiffra', 'not zero, carry']],
    mask: [['alla nollor', 'all zeros'], ['blandat', 'mixed'], ['', ''], ['alla ettor', 'all ones']],
    scan: [['ingen träff', 'nothing found'], ['träff', 'found'], ['träff på sista', 'found at the end'], ['', '']],
    length: [['lika långa', 'same length'], ['första kortare', 'first shorter'], ['första längre', 'first longer'], ['överlapp', 'overlap']]
  };

  PortfolioPrograms.define('asm', async api => {
    await Promise.all([need('asm-engine.js', () => typeof Asm370 !== 'undefined'), need('asm-samples.js', () => typeof Asm370Samples !== 'undefined')]);
    const {choose, text} = api, {hex} = Asm370;

    const make = (tag, className = '', content = '') => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      node.textContent = content;
      return node;
    };
    const {panel, open} = api.makeWindow('asm', {
      className: 'asm-window', focus: '[data-do=run]', onOpen: opened, onClose: closed,
      body: `
      <div class="asm-top">
        <div class="asm-bar">
          <label><span data-en="Program">Program</span> <select class="asm-sample"></select></label>
          <div class="asm-actions">
            <button type="button" class="system-button" data-do="assemble"><span data-en="Assemble">Assemblera</span><kbd>F2</kbd></button>
            <button type="button" class="system-button" data-do="step"><span data-en="Step">Stega</span><kbd>F8</kbd></button>
            <button type="button" class="system-button" data-do="run"><span data-en="Run">Kör</span><kbd>F9</kbd></button>
            <button type="button" class="system-button" data-do="restart"><span data-en="From the top">Från början</span><kbd>F4</kbd></button>
          </div>
        </div>
        <p class="asm-message" role="status"></p>
      </div>
      <div class="asm-screen">
        <section class="asm-code">
          <header><h3></h3><span class="asm-links"><button type="button" data-do="edit"></button><button type="button" data-do="reset"></button></span></header>
          <div class="asm-editor"><pre class="asm-gutter" aria-hidden="true"></pre>
            <textarea wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-label="Källkod" data-en-aria-label="Source code"></textarea></div>
          <div class="asm-listing" hidden>
            <div class="asm-row asm-columns" aria-hidden="true"><span></span><span>LOC</span><span>OBJECT CODE</span><span>ADDR1</span><span>ADDR2</span><span>STMT</span><span>SOURCE STATEMENT</span></div>
            <div class="asm-rows" role="listbox" tabindex="0" aria-label="Listning. Retur sätter en brytpunkt." data-en-aria-label="Listing. Enter sets a breakpoint."></div>
          </div>
          <p class="asm-format"></p>
        </section>
        <section class="asm-machine">
          <header><h3 data-en="Registers">Register</h3></header>
          <div class="asm-registers"></div>
          <p class="asm-psw"></p>
          <header><h3 data-en="Storage">Minne</h3><span class="asm-legend"><i class="changed" data-en="just changed">nyss ändrat</i> <i class="next" data-en="used next">används härnäst</i></span></header>
          <div class="asm-storage" tabindex="0" role="region" aria-label="Minnesdump" data-en-aria-label="Storage dump"></div>
          <header><h3 data-en="Job log">Jobblogg</h3></header>
          <div class="asm-log" tabindex="0" role="log" aria-label="Jobblogg" data-en-aria-label="Job log"></div>
        </section>
      </div>`
    });
    const find = selector => panel.querySelector(selector);
    const chooser = find('.asm-sample'), editor = find('textarea'), gutter = find('.asm-gutter'), listing = find('.asm-listing'), rows = find('.asm-rows');
    const format = find('.asm-format'), message = find('.asm-message'), storage = find('.asm-storage'), log = find('.asm-log'), screen = find('.asm-screen');
    const narrow = matchMedia('(max-width: 650px)');

    let sample = Asm370Samples[0], program = null, machine = null, listed = [], selected = -1, breakpoints = new Set();
    let before = null, cells = [], replaced = null, tell = () => '', tone = '';

    const kept = new Map();
    const recall = key => { try { return sessionStorage.getItem('moleni-asm-' + key) ?? kept.get(key); } catch { return kept.get(key); } };
    const keep = (key, value) => {
      kept.set(key, value);
      try { sessionStorage.setItem('moleni-asm-' + key, value); } catch { /* The copy in memory lasts as long as the page. */ }
    };

    function say(words, mood = '') { tell = words; tone = mood; message.textContent = tell(); message.dataset.tone = tone; }

    /* Source */
    function numberLines() {
      const lines = editor.value.split('\n').length;
      if (gutter.childElementCount !== lines) gutter.replaceChildren(...Array.from({length: lines}, (_, i) => make('span', '', `${i + 1}\n`)));
      gutter.scrollTop = editor.scrollTop;
    }
    function offers() {
      find('[data-do=edit]').hidden = listing.hidden;
      const changed = editor.value !== sample.source, back = replaced !== null && !changed;
      const reset = find('[data-do=reset]');
      reset.hidden = !changed && !back;
      text(find('[data-do=edit]'), 'Ändra källan', 'Edit the source');
      text(reset, back ? 'Din version' : 'Återställ', back ? 'Your version' : 'Restore');
    }
    function write(source) {
      editor.value = source;
      keep(sample.id, source);
      numberLines();
    }
    function edit(line = null) {
      const target = line ?? listed[selected]?.row.line ?? null;
      listing.hidden = true;
      find('.asm-editor').hidden = false;
      format.textContent = '';
      heading();
      offers();
      numberLines();
      editor.focus({preventScroll: true});
      if (target !== null) {
        const start = editor.value.split('\n').slice(0, target).join('\n').length + (target ? 1 : 0);
        const end = editor.value.indexOf('\n', start);
        editor.setSelectionRange(start, end < 0 ? editor.value.length : end);
        const height = parseFloat(getComputedStyle(editor).lineHeight);
        editor.scrollTop = Math.max(0, (target - 5) * height);
        editor.scrollLeft = 0;
      }
    }
    function select(id) {
      sample = Asm370Samples.find(item => item.id === id) ?? Asm370Samples[0];
      chooser.value = sample.id;
      keep('program', sample.id);
      program = machine = before = replaced = null;
      listed = [];
      selected = -1;
      breakpoints = new Set();
      editor.value = recall(sample.id) ?? sample.source;
      editor.scrollTop = 0;
      listing.hidden = true;
      find('.asm-editor').hidden = false;
      format.textContent = '';
      say(() => choose(...sample.note));
      numberLines();
      // Registers and storage are worth a look before anything has run.
      const first = Asm370.assemble(editor.value);
      if (first.severity < 8 && first.text.length <= 0x2000) machine = Asm370.load(program = first);
      log.replaceChildren();
      heading();
      offers();
      layOut();
      paint();
    }
    function heading() {
      const title = program?.name ?? sample.id.toUpperCase();
      text(find('.asm-code h3'), `${title} · ${listing.hidden ? 'källa' : 'listning'}`, `${title} · ${listing.hidden ? 'source' : 'listing'}`);
    }

    /* Listing */
    function objectCode({object, kind}) {
      if (!object) return '';
      const digits = Array.from(object.slice(0, 8), byte => hex(byte, 2)).join('');
      return kind === 'code' ? digits.match(/.{1,4}/g).join(' ') : digits;
    }
    function operandsEnd(source) {
      const start = /^\S*\s*\S*\s*/.exec(source)[0].length;
      // An open quote takes the rest of the line.
      try { return Asm370.fieldEnd(source, start); } catch { return source.length; }
    }
    function colour(source, kind) {
      if (kind === 'comment') return [make('span', 'remark', source)];
      if (kind === 'literal') return [make('span', '', source)];
      const [, name, gap, op, rest] = /^(\S*)(\s*)(\S*)(\s*)/.exec(source);
      const start = name.length + gap.length + op.length + rest.length;
      const end = operandsEnd(source);
      return [make('span', 'name', name + gap), make('span', 'op', op + rest), make('span', '', source.slice(start, end)), make('span', 'remark', source.slice(end))];
    }
    function list() {
      rows.replaceChildren();
      listed = [];
      const add = (node, row) => {
        node.id = 'asm-row-' + listed.length;
        node.setAttribute('role', 'option');
        listed.push({node, row});
        rows.append(node);
      };
      for (const row of program.rows) {
        if (!row.hidden) {
          const node = make('div', 'asm-row');
          node.append(make('span', 'mark'), make('span', 'loc', row.loc === null ? '' : hex(row.loc, 6)),
            make('span', 'object', row.using === undefined ? objectCode(row) : `R:${hex(row.using, 1)}`.padStart(14)),
            make('span', 'address', row.addr1 === null ? '' : hex(row.addr1, 5)), make('span', 'address', row.addr2 === null ? '' : hex(row.addr2, 5)),
            make('span', 'number', row.stmt + (row.generated ? '+' : ' ')));
          const source = make('span', 'source');
          source.append(...colour(row.source, row.kind));
          for (const more of row.more ?? []) source.append('\n' + more);
          node.append(source);
          if (row.kind) node.dataset.kind = row.kind;
          add(node, row);
        }
        for (const note of row.messages) {
          const node = make('div', 'asm-note', `** ${note.id} ${note.text}`);
          node.dataset.severity = note.severity;
          add(node, row);
        }
      }
    }
    // Statements hidden by PRINT NOGEN belong to the macro call above them.
    function rowAt(address) {
      const offset = address - machine.address;
      const row = program.rows.find(item => item.object && item.kind !== 'literal' && item.loc <= offset && offset < item.loc + item.object.length);
      return listed.findIndex(item => item.row === (row?.hidden ? row.parent : row) && item.node.className === 'asm-row');
    }
    function pick(index, reveal = true) {
      listed[selected]?.node.removeAttribute('aria-selected');
      selected = Math.max(0, Math.min(index, listed.length - 1));
      const {node} = listed[selected] ?? {};
      if (!node) return;
      node.setAttribute('aria-selected', 'true');
      rows.setAttribute('aria-activedescendant', node.id);
      if (reveal) uncover(rows, node);
      explain(selected);
    }
    function uncover(box, node) {
      const top = node.offsetTop - box.offsetTop, room = node.offsetHeight * 2;
      if (top < box.scrollTop + room) box.scrollTop = top - room;
      else if (top > box.scrollTop + box.clientHeight - room * 2) box.scrollTop = top - box.clientHeight / 2;
    }
    function mark(index) {
      const {row, node} = listed[index] ?? {};
      if (!row) return;
      if (node.className !== 'asm-row') { edit(row.line); return; }
      if (row.kind !== 'code' || row.loc === null || !machine) return;
      const address = machine.address + row.loc, on = !breakpoints.delete(address);
      if (on) breakpoints.add(address);
      node.toggleAttribute('data-break', on);
      node.querySelector('.mark').textContent = on ? '●' : '';
      node.querySelector('.mark').setAttribute('aria-label', on ? choose('Brytpunkt', 'Breakpoint') : '');
    }
    function explain(index) {
      const row = listed[index]?.row;
      const view = row?.kind === 'code' ? Asm370.describe(row.object) : null;
      format.replaceChildren();
      if (!view) return;
      format.append(make('b', '', view.name), names[view.name] === view.name ? '' : ` ${names[view.name] ?? ''} `, make('i', '', view.format));
      for (const {label, digits} of view.parts) if (label !== '-') {
        const part = make('span', '', label + ' ');
        part.append(make('b', '', digits));
        format.append(part);
      }
      if (machine?.state === 'ready' && machine.address + row.loc === machine.pc) {
        const places = Asm370.upcoming(machine).map(({address, length}) => `${hex(address, 6)}+${length}`);
        if (places.length) format.append(make('span', 'touches', '→ ' + places.join('  ')));
      }
    }

    /* Registers, PSW and storage */
    const registers = Array.from({length: 16}, (_, n) => {
      const cell = make('span'), value = make('b');
      cell.append(make('i', '', 'R' + n), value);
      find('.asm-registers').append(cell);
      return value;
    });
    const psw = {words: make('b'), codes: Array.from({length: 4}, (_, n) => make('i', '', String(n))), meaning: make('span'), length: make('b')};
    {
      const codes = make('span', 'codes', 'CC ');
      codes.append(...psw.codes, psw.meaning);
      const word = make('span', '', 'PSW '), length = make('span', '', 'ILC ');
      word.append(psw.words);
      length.append(psw.length);
      find('.asm-psw').append(word, codes, length);
    }
    // Sixteen bytes a line, eight when the screen is narrow. Every byte has a cell of its own so it can light up.
    const legible = byte => { const letter = Asm370.decode([byte]); return /[\wÅÄÖåäö .,:;'()*/+=-]/.test(letter) ? letter : '.'; };
    function layOut() {
      cells = [];
      storage.replaceChildren();
      if (!machine) return;
      const width = narrow.matches ? 8 : 16;
      const block = (title, from, to) => {
        storage.append(make('p', '', title));
        for (let line = from - from % width; line < to; line += width) {
          const row = make('div'), codes = make('span', 'hex'), letters = make('span', 'letters');
          for (let n = 0; n < width; n++) {
            if (n % 4 === 0) codes.append(n ? ' ' : '');
            const byte = make('span'), letter = make('span');
            if (line + n >= from && line + n < to) cells.push({address: line + n, byte, letter, value: null});
            else byte.textContent = '  ', letter.textContent = ' ';
            codes.append(byte);
            letters.append(letter);
          }
          row.append(make('i', '', hex(line)), codes, letters);
          storage.append(row);
        }
      };
      block(choose(`${program.name}, EBCDIC 278`, `${program.name}, EBCDIC 278`), machine.address, machine.address + machine.size);
      block(choose('Anroparens sparområde, dit R13 pekar', 'The caller’s save area, where R13 points'), Asm370.saveArea, Asm370.saveArea + 72);
    }
    function paint() {
      const next = new Set(), fault = new Set();
      const mark = (set, {address, length}) => { for (let n = 0; n < length; n++) set.add(address + n); };
      if (machine) Asm370.upcoming(machine).forEach(item => mark(next, item));
      machine?.abend?.operands.forEach(item => item.bytes && mark(fault, item));
      registers.forEach((node, n) => {
        node.textContent = machine ? hex(machine.regs[n]) : '········';
        node.title = machine ? String(machine.regs[n]) : '';
        flash(node, !!before && before.regs[n] !== machine.regs[n]);
      });
      psw.words.textContent = machine ? Asm370.psw(machine).join(' ') : '········ ········';
      psw.codes.forEach((node, n) => node.toggleAttribute('data-on', machine?.cc === n));
      const meaning = machine?.setBy && conditions[machine.setBy]?.[machine.cc];
      psw.meaning.textContent = meaning?.[0] ? ' ' + choose(...meaning) : '';
      psw.length.textContent = machine ? machine.ilc : '·';
      let show = null;
      for (const cell of cells) {
        const offset = cell.address - Asm370.region.low, value = machine.memory[offset];
        if (cell.value !== value) {
          cell.value = value;
          cell.byte.textContent = hex(value, 2);
          cell.letter.textContent = legible(value);
        }
        const changed = !!before && before.memory[offset] !== value;
        const state = fault.has(cell.address) ? 'fault' : changed ? 'changed' : next.has(cell.address) ? 'next' : '';
        if (state && (!show || state === 'fault' && show.state !== 'fault')) show = {state, cell};
        for (const node of [cell.byte, cell.letter]) {
          if (state === 'changed') flash(node, true);
          else node.className = state;
        }
      }
      if (show) uncover(storage, show.cell.byte.closest('div'));
      const now = machine && (machine.state === 'ready' ? machine.pc : machine.abend?.at);
      const current = now === null || now === undefined ? -1 : rowAt(now);
      listed.forEach(({node}, index) => {
        node.toggleAttribute('data-current', index === current);
        node.toggleAttribute('data-failed', index === current && machine.state === 'abend');
        if (index === current) node.setAttribute('aria-current', 'step');
        else node.removeAttribute('aria-current');
      });
      if (current >= 0) pick(current);
    }
    // Restart the flash when the same cell changes twice in a row.
    function flash(node, on) {
      const again = on && node.classList.contains('changed') && node.dataset.turn !== '1';
      node.className = on ? 'changed' : '';
      if (on) node.dataset.turn = again ? '1' : '0';
    }

    /* Job log */
    const printed = lines => lines.forEach(([content, kind = '']) => log.append(make('p', kind, content || ' ')));
    const symptoms = () => {
      const {abend, regs, pc, ilc, address} = machine, [left, right] = Asm370.psw(machine);
      const lines = [['IEA995I SYMPTOM DUMP OUTPUT', 'system'], [abend.user && abend.system === '000' ? `  USER COMPLETION CODE=${String(abend.user).padStart(4, '0')}` : `  SYSTEM COMPLETION CODE=${abend.system}  REASON CODE=${hex(abend.reason)}`, 'abend'],
        [`   PSW AT TIME OF ERROR  ${left}   ${right}  ILC ${ilc}${abend.program ? `  INTC ${hex(abend.reason, 2)}` : ''}`]];
      const inside = pc >= address && pc <= address + machine.size;
      lines.push(inside ? [`     ACTIVE LOAD MODULE  ADDRESS=${hex(address)}  OFFSET=${hex(pc - address)}`] : ['     NO ACTIVE MODULE FOUND'], ...inside ? [[`     NAME=${program.name}`]] : []);
      const data = Asm370.bytesAt(machine, pc - 6, 12);
      if (data) lines.push([`     DATA AT PSW  ${hex(pc - 6)} - ${[0, 4, 8].map(n => Array.from(data.slice(n, n + 4), byte => hex(byte, 2)).join('')).join('  ')}`]);
      for (let n = 0; n < 16; n += 4) lines.push([`     GPR ${String(n).padStart(2)}-${String(n + 3).padEnd(2)}  ${Array.from(regs.slice(n, n + 4), value => hex(value)).join('  ')}`]);
      lines.push(['   END OF SYMPTOM DUMP']);
      const digits = bytes => Array.from(bytes, byte => hex(byte, 2)).join('');
      if (abend.bytes) {
        const row = listed[rowAt(abend.at)]?.row;
        lines.push([''], ['FAILING INSTRUCTION', 'system'], [`  ${hex(abend.at)}  ${digits(abend.bytes)}${row ? '   ' + row.source.slice(9, operandsEnd(row.source)) : ''}`]);
        if (abend.executed) lines.push([`  EXECUTED  ${digits(abend.executed)}`]);
        for (const {operand, address: where, bytes, why} of abend.operands) {
          if (operand && operand < 3) lines.push([`  OPERAND ${operand} ${hex(where)}  ${bytes ? `${digits(bytes)}  *${Asm370.decode(bytes)}*` : why === 'outside' ? 'NOT OURS' : ''}`, 'abend']);
        }
      }
      return lines;
    };
    function printLog() {
      log.replaceChildren();
      if (!program) return;
      const severe = program.errors.filter(error => error.severity > 0).length;
      printed([[severe ? `${String(severe).padStart(3)} Statement${severe > 1 ? 's' : ''} Flagged in this Assembly   ${program.severity} was Highest Severity Code` : '    No Statements Flagged in this Assembly', severe ? 'abend' : 'system']]);
      if (!machine || !machine.count && machine.state === 'ready') return;
      printed([[`IEF403I ${program.name} - STARTED`, 'system'], ...machine.log.map(line => ['+' + line, 'output'])]);
      const job = `${program.name} STEP1 - `;
      if (machine.state === 'ended') printed([[`IEF142I ${job}STEP WAS EXECUTED - COND CODE ${String(machine.regs[15] & 0xfff).padStart(4, '0')}`, 'system']]);
      let dump = null;
      if (machine.state === 'abend') {
        const {system, user, reason} = machine.abend;
        dump = log.childElementCount;
        printed([...symptoms(), [''], [`IEF450I ${job}ABEND=S${system} U${String(user).padStart(4, '0')} REASON=${hex(reason)}`, 'abend']]);
      }
      log.scrollTop = dump === null ? log.scrollHeight : log.children[dump].offsetTop - log.offsetTop;
    }

    /* The same thing in plain words */
    function diagnosis() {
      const {abend, pc} = machine, [first] = abend.operands, code = `S${abend.system}. `;
      const row = listed[rowAt(abend.at)]?.row;
      const op = (Asm370.describe(abend.executed ?? abend.bytes) ?? {}).name ?? '';
      const raw = first?.bytes ? Array.from(first.bytes, byte => hex(byte, 2)).join('') : '';
      switch (abend.system) {
        case '0C1': return code + choose(`${raw || (abend.bytes ? Array.from(abend.bytes, byte => hex(byte, 2)).join('') : '')} är ingen instruktion. Oftast har programmet gått vidare in bland sina egna data.`, `${abend.bytes ? Array.from(abend.bytes, byte => hex(byte, 2)).join('') : ''} is no instruction. Usually the program has wandered into its own data.`);
        case '0C2': return code + choose('Den instruktionen är bara till för operativsystemet.', 'That instruction is for the operating system only.');
        case '0C3': return code + choose('EX pekar på en annan EX. Där går gränsen.', 'EX points at another EX. That is where the line is drawn.');
        case '0C4': return code + choose(`Adressen ${hex(first.address, 6)} hör inte till programmet. ${row ? 'Titta på basregistret.' : 'Programmet hoppade dit.'}`, `Address ${hex(first.address, 6)} does not belong to the program. ${row ? 'Check the base register.' : 'The program branched there.'}`);
        case '0C6': return code + (first?.why === 'odd' ? choose('Instruktioner börjar alltid på en jämn adress. Den här började på en udda.', 'Instructions always start at an even address. This one started at an odd one.')
          : /^[MD]P$/.test(op) ? choose(`${op} vill ha en kortare andra operand: högst 8 byte, och färre än den första.`, `${op} wants a shorter second operand: at most 8 bytes, and fewer than the first.`)
          : choose(`${op} arbetar med ett registerpar, och ett par börjar på ett jämnt nummer.`, `${op} works on a register pair, and a pair starts at an even number.`));
        case '0C7': {
          const which = choose(['', 'första', 'andra', 'tredje'], ['', 'first', 'second', 'third'])[first.operand];
          if (first.why === 'overlap') return code + choose('Fälten ligger ovanpå varandra men slutar inte i samma byte.', 'The fields overlap but do not end in the same byte.');
          if (first.why === 'zeros') return code + choose('Produkten får inte plats. MP vill ha lika många nollbyte först i fältet som multiplikatorn är lång.', 'The product will not fit. MP needs as many leading zero bytes as the multiplier is long.');
          if (first.why === 'round') return code + choose('Avrundningssiffran är ingen siffra.', 'The rounding digit is not a digit.');
          const bytes = [...first.bytes], shown = Asm370.decode(bytes);
          if (bytes.every(byte => byte >= 0xf0 && byte <= 0xf9)) return code + choose(`${op} fick ${raw} som ${which} operand. Det är texten "${shown}", inte det packade talet ${Number(shown)}.`, `${op} was given ${raw} as its ${which} operand. That is the text "${shown}", not the packed number ${Number(shown)}.`);
          if (bytes.every(byte => byte === 0x40)) return code + choose(`${op} fick blanksteg som ${which} operand. Ett packat tal slutar med ett tecken: C, D eller F.`, `${op} was given blanks as its ${which} operand. A packed number ends with a sign: C, D or F.`);
          if (bytes.every(byte => !byte)) return code + choose(`${op} fick ${raw} som ${which} operand. Fältet har aldrig fått något värde, inte ens noll. Noll är 0C.`, `${op} was given ${raw} as its ${which} operand. The field was never given a value, not even zero. Zero is 0C.`);
          return code + choose(`${op} fick ${raw} som ${which} operand. ${first.why === 'sign' ? 'Sista halvbyten är inget tecken' : 'Det är inte bara siffror'}.`, `${op} was given ${raw} as its ${which} operand. ${first.why === 'sign' ? 'The last half byte is no sign' : 'Not all of it is digits'}.`);
        }
        case '0C8': return code + choose('Resultatet fick inte plats i 32 bitar, och programmet har bett om att få veta det.', 'The result did not fit in 32 bits, and the program asked to be told.');
        case '0C9': return code + (op === 'CVB' ? choose('Talet är för stort för ett register.', 'The number is too large for a register.') : choose('Division med noll, eller en kvot som inte får plats i registret.', 'Division by zero, or a quotient that does not fit the register.'));
        case '0CA': return code + choose('Summan är längre än fältet, och programmet har bett om att få veta det.', 'The sum is longer than the field, and the program asked to be told.');
        case '0CB': return code + choose('Decimal division med noll, eller en kvot som inte får plats.', 'Decimal division by zero, or a quotient that does not fit.');
        case '322': return code + choose('Två miljoner instruktioner utan att bli klar. Någonstans går det runt.', 'Two million instructions and still not done. Something is going in circles.');
        case '722': return code + choose('Femhundra rader i loggen räcker.', 'Five hundred lines in the log will do.');
        case '000': return choose(`U${String(abend.user).padStart(4, '0')}. Programmet avbröt sig självt.`, `U${String(abend.user).padStart(4, '0')}. The program stopped itself.`);
        default: return code + choose('Operativsystemet kände inte igen det programmet bad om.', 'The operating system did not recognise what the program asked for.');
      }
    }

    /* The buttons */
    function load() {
      before = null;
      try { machine = Asm370.load(program); }
      catch (error) {
        machine = null;
        say(() => choose('S80A. Programmet är större än de 8 KB som finns här.', 'S80A. The program is larger than the 8 KB available here.'), 'bad');
      }
      layOut();
      printLog();
    }
    function assemble() {
      program = Asm370.assemble(editor.value);
      machine = before = null;
      breakpoints = new Set();
      selected = -1;
      list();
      const typing = document.activeElement === editor;
      listing.hidden = false;
      find('.asm-editor').hidden = true;
      if (typing) rows.focus({preventScroll: true});
      rows.scrollTop = rows.scrollLeft = 0;
      if (program.severity >= 8) {
        layOut();
        printLog();
        paint();
        const worst = listed.findIndex(({node}) => Number(node.dataset.severity) >= 8), {row, node} = listed[worst];
        pick(worst);
        say(() => choose(`Rad ${row.line + 1}: `, `Line ${row.line + 1}: `) + node.textContent.slice(3), 'bad');
      } else {
        load();
        if (machine) say(() => choose('Klart att köra. Stega tar en instruktion i taget. En klickad rad blir en brytpunkt.', 'Ready to run. Step takes one instruction at a time. Click a line to set a breakpoint.'));
        paint();
      }
      heading();
      offers();
      return !!machine;
    }
    function settle() {
      printLog();
      paint();
      if (machine.state === 'abend') say(diagnosis, 'bad');
      else if (machine.state === 'ended') finished();
      else if (breakpoints.has(machine.pc)) say(() => choose(`Stannade vid brytpunkten på ${hex(machine.pc)}.`, `Stopped at the breakpoint at ${hex(machine.pc)}.`));
      else say(() => {
        const bytes = Asm370.bytesAt(machine, machine.pc, 6);
        const name = bytes && Asm370.describe(bytes.slice(0, [2, 4, 4, 6][bytes[0] >> 6]))?.name;
        const words = names[name] === name ? name : `${name}, ${names[name]}`;
        return name ? choose(`Härnäst: ${words}.`, `Next: ${words}.`) : choose('Härnäst: något som inte är en instruktion.', 'Next: something that is not an instruction.');
      });
    }
    function finished() {
      const code = machine.regs[15] & 0xfff, field = program.symbols.get('TOTAL');
      // The verdict comes from storage. How the source got there does not matter.
      const total = sample.total && field?.relocatable ? Asm370.decimal(machine, machine.address + field.value, field.length) : null;
      if (sample.total && code === 0 && total === BigInt(sample.total)) {
        api.found('abend');
        say(() => choose(`RC=0000. ${total} bullar, packade och klara.`, `RC=0000. ${total} buns, packed and ready.`), 'good');
      } else if (sample.total && code === 0) {
        say(() => choose(`RC=0000, men ${total === null ? 'TOTAL går inte att läsa' : `TOTAL blev ${total}`}. Plåtarna rymmer ${sample.total}.`, `RC=0000, but ${total === null ? 'TOTAL cannot be read' : `TOTAL came to ${total}`}. The trays hold ${sample.total}.`), 'bad');
      } else say(() => choose(`Klart efter ${machine.count} instruktioner. Returkod ${code}.`, `Done after ${machine.count} instructions. Return code ${code}.`), code ? 'bad' : 'good');
    }
    function rewind() {
      load();
      paint();
      say(() => choose('Från början igen.', 'From the top again.'));
    }
    function advance(action) {
      if (!listing.hidden && machine) {
        if (machine.state !== 'ready') { rewind(); if (action === 'step') return; }
      } else if (!assemble() || action === 'step') return;
      before = {regs: machine.regs.slice(), memory: machine.memory.slice()};
      if (action === 'step') Asm370.step(machine);
      else Asm370.run(machine, breakpoints);
      settle();
    }
    const actions = {
      assemble,
      step: () => advance('step'),
      run: () => advance('run'),
      restart() {
        if (listing.hidden || !machine) assemble();
        else rewind();
      },
      edit: () => edit(),
      reset() {
        const mine = editor.value === sample.source ? replaced : sample.source;
        replaced = editor.value === sample.source ? null : editor.value;
        write(mine);
        edit(0);
        say(() => choose(...sample.note));
      }
    };

    for (const item of Asm370Samples) {
      const option = make('option');
      option.value = item.id;
      text(option, item.sv, item.en);
      chooser.append(option);
    }
    chooser.addEventListener('change', () => select(chooser.value));
    editor.addEventListener('input', () => { replaced = null; keep(sample.id, editor.value); numberLines(); offers(); });
    editor.addEventListener('scroll', () => { gutter.scrollTop = editor.scrollTop; });
    panel.addEventListener('click', event => {
      const button = event.target.closest('[data-do]');
      if (button) { actions[button.dataset.do](); return; }
      const node = event.target.closest('.asm-rows > *');
      if (!node) return;
      const index = listed.findIndex(item => item.node === node);
      pick(index, false);
      mark(index);
    });
    // Hovering shows the format of any line. Leaving the listing goes back to the selected one.
    rows.addEventListener('pointerover', event => {
      const node = event.target.closest('.asm-rows > *');
      if (node && event.pointerType === 'mouse') explain(listed.findIndex(item => item.node === node));
    });
    rows.addEventListener('scroll', () => { find('.asm-columns').style.marginLeft = `${-rows.scrollLeft}px`; });
    rows.addEventListener('pointerleave', () => { if (selected >= 0) explain(selected); });
    rows.addEventListener('keydown', event => {
      const page = Math.max(1, Math.floor(rows.clientHeight / (listed[0]?.node.offsetHeight || 20)) - 2);
      const to = {ArrowUp: selected - 1, ArrowDown: selected + 1, PageUp: selected - page, PageDown: selected + page, Home: 0, End: listed.length - 1}[event.key];
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (to !== undefined) pick(to);
      else if (event.key === 'Enter' || event.key === ' ') mark(selected);
      else return;
      event.preventDefault();
    });
    const functionKeys = {F2: 'assemble', F8: 'step', F9: 'run', F4: 'restart'};
    panel.addEventListener('keydown', event => {
      if (event.altKey || event.shiftKey || event.isComposing) return;
      const action = event.ctrlKey || event.metaKey ? event.key === 'Enter' && 'run' : functionKeys[event.key];
      if (!action) return;
      event.preventDefault();
      actions[action]();
    });

    function translated() {
      message.textContent = tell();
      heading();
      offers();
      layOut();
      paint();
    }
    function rearranged() { layOut(); paint(); }
    function opened() {
      window.addEventListener('portfolio-language', translated);
      narrow.addEventListener('change', rearranged);
      translated();
    }
    function closed() {
      window.removeEventListener('portfolio-language', translated);
      narrow.removeEventListener('change', rearranged);
    }
    select(recall('program'));
    return {open};
  });
})();
