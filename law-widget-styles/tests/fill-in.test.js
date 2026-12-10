const fs = require('fs');
const path = require('path');

beforeEach(async () => {
  await page.setContent(`<div class="akoma-ntoso" style="font-size:16px;width:300px">
    <span class="akn-p akn-fillIn-container" id="short">Name <span class="akn-fillIn akn-fillIn--line"></span></span>
    <span class="akn-p akn-fillIn-container" id="long">Name of the training institution that you are attending or plan to attend <span class="akn-fillIn akn-fillIn--line"></span></span>
    <span class="akn-p" id="fixed">Dated <span class="akn-fillIn akn-fillIn--fixed" style="width:6em"></span> after</span>
    <table style="table-layout:fixed"><tr><td><span class="akn-p akn-fillIn-container" id="cell">Signature <span class="akn-fillIn akn-fillIn--line"></span></span></td><td>Other cell</td></tr></table>
    <div style="width:200px;overflow-x:auto" id="scroller"><table style="width:1200px"><tr><td><span class="akn-p akn-fillIn-container" id="wide">Wide cell <span class="akn-fillIn akn-fillIn--line"></span></span></td></tr></table></div>
    <span class="akn-p" id="filled">Before <span class="akn-fillIn akn-fillIn--content akn-fillIn--sized" data-width="8em" style="width:8em">AUTHORED <i>VALUE</i></span> After</span>
    <span class="akn-p" id="nested">Before <span id="nested-container" class="akn-fillIn akn-fillIn--content akn-fillIn--sized akn-fillIn-container" data-width="12em" style="width:12em">NAME <span class="akn-fillIn akn-fillIn--line"></span><br/>SECOND <span class="akn-fillIn akn-fillIn--line"></span></span> After</span>
    <span class="akn-p akn-fillIn-container" id="blank-width">Outer <span id="blank-width-content" class="akn-fillIn akn-fillIn--content" data-width="   ">Name <span class="akn-fillIn akn-fillIn--line"></span></span></span>
    <span class="akn-p" id="fallback">Before <span class="akn-fillIn akn-fillIn--fixed" data-width="bad" style="width:2em"></span> After</span>
    <span class="akn-p" id="decimal">Date <span class="akn-fillIn akn-fillIn--fixed" style="width:.5em"></span></span>
    <span class="akn-p" id="ordinary">Ordinary text</span>
    <span class="akn-p" id="nonempty">Nonempty <span class="akn-fillIn akn-fillIn--content">AUTHORED VALUE</span></span>
  </div>`);
  await page.addStyleTag({content: fs.readFileSync(path.join(__dirname, '../css/law-widget-styles.css'), 'utf8')});
});

test('a fixed field keeps its declared inline width and text follows it', async () => {
  const result = await page.$eval('#fixed .akn-fillIn', el => [el.getBoundingClientRect().width, getComputedStyle(el).borderBottomStyle]);
  expect(result).toEqual([96, 'dotted']);
});

test('a flexible field follows the final wrapped label line without changing prose flow', async () => {
  const result = await page.evaluate(() => ['short', 'long'].map(id => {
    const p = document.getElementById(id), f = p.querySelector('.akn-fillIn');
    return {height: p.getBoundingClientRect().height, fieldBottom: f.getBoundingClientRect().bottom, bottom: p.getBoundingClientRect().bottom, display: getComputedStyle(f).display};
  }));
  expect(result[1].height).toBeGreaterThan(result[0].height);
  for (const r of result) {
    expect(r.bottom - r.fieldBottom).toBeLessThan(10);
    expect(r.display).toBe('inline-block');
  }
});

test('the dotted rule uses the paragraph boundary, including a cell wider than the viewport', async () => {
  const result = await page.evaluate(() => ['short', 'cell', 'wide'].map(id => {
    const p = document.getElementById(id), field = p.querySelector('.akn-fillIn');
    return [p.getBoundingClientRect().width, parseFloat(getComputedStyle(field, '::after').width), getComputedStyle(p).overflowX];
  }));
  for (const [paragraphWidth, ruleWidth, overflow] of result) {
    expect(Math.abs(paragraphWidth - ruleWidth)).toBeLessThan(1);
    expect(overflow).toBe('hidden');
  }
  expect(result[2][0]).toBeGreaterThan(1024);
});

test('cell padding is retained and only field-bearing paragraphs gain clipping', async () => {
  const result = await page.evaluate(() => {
    const p = document.getElementById('cell'), td = p.closest('td');
    return [getComputedStyle(td).paddingRight, td.getBoundingClientRect().right - p.getBoundingClientRect().right,
      getComputedStyle(document.getElementById('ordinary')).overflowX,
      getComputedStyle(document.querySelector('#nonempty .akn-fillIn')).display];
  });
  expect(result[0]).toBe('5px');
  expect(result[1]).toBeGreaterThanOrEqual(5);
  expect(result[2]).toBe('visible');
  expect(result[3]).toBe('inline');
});


test('nonempty fields respect width, retain content and generate no dots', async () => {
  const result = await page.$eval('#filled .akn-fillIn', el => ({
    width: el.getBoundingClientRect().width, text: el.textContent,
    border: getComputedStyle(el).borderBottomStyle,
    pseudo: getComputedStyle(el, '::after').content
  }));
  expect(result.width).toBe(128);
  expect(result.text).toBe('AUTHORED VALUE');
  expect(result.border).toBe('none');
  expect(result.pseudo).toBe('none');
});

test('nested blanks use the containing field width rather than the outer paragraph', async () => {
  const result = await page.$eval('#nested-container', el => ({
    width: el.getBoundingClientRect().width,
    fields: [...el.querySelectorAll('.akn-fillIn--line')].map(f => ({
      y: f.getBoundingClientRect().y,
      ruleWidth: parseFloat(getComputedStyle(f, '::after').width)
    }))
  }));
  expect(result.width).toBe(192);
  expect(result.fields[0].ruleWidth).toBe(192);
  expect(result.fields[1].ruleWidth).toBe(192);
  expect(result.fields[1].y).toBeGreaterThan(result.fields[0].y);
});


test('raw whitespace width metadata keeps content inline and nested blanks paragraph-bound', async () => {
  const result = await page.$eval('#blank-width-content', el => ({
    display: getComputedStyle(el).display,
    rule: parseFloat(getComputedStyle(el.querySelector('.akn-fillIn--line'), '::after').width),
    paragraph: el.closest('.akn-p').getBoundingClientRect().width,
    text: el.textContent
  }));
  expect(result.display).toBe('inline');
  expect(result.rule).toBe(result.paragraph);
  expect(result.text).toBe('Name ');
});

test('CSS-compatible fractional widths retain their writing space', async () => {
  const width = await page.$eval('#decimal .akn-fillIn', el => el.getBoundingClientRect().width);
  expect(width).toBe(8);
});


test('a fallback blank preserves following text and uses a fixed 2em border', async () => {
  const result = await page.$eval('#fallback', el => {
    const field = el.querySelector('.akn-fillIn');
    return {width: field.getBoundingClientRect().width, border: getComputedStyle(field).borderBottomStyle,
      overflow: getComputedStyle(el).overflowX, text: el.textContent, metadata: field.dataset.width};
  });
  expect(result).toEqual({width: 32, border: 'dotted', overflow: 'visible', text: 'Before  After', metadata: 'bad'});
});

test('structure labels preserve field widths and the full-line dot anchor', async () => {
  await page.addStyleTag({content: fs.readFileSync(path.join(__dirname, 'structure.css'), 'utf8')});
  const before = await page.$eval('#short', p => getComputedStyle(p.querySelector('.akn-fillIn'), '::after').width);
  for (const mode of ['show-structure', 'show-structure-inline']) {
    await page.$eval('.akoma-ntoso', (el, mode) => { el.className = `akoma-ntoso ${mode}`; }, mode);
    for (const id of ['short', 'fixed', 'filled']) {
      await page.hover(`#${id} .akn-fillIn`);
      const result = await page.$eval(`#${id} .akn-fillIn`, el => ({
        label: getComputedStyle(el, '::before').content,
        colour: getComputedStyle(el).backgroundColor,
        width: el.getBoundingClientRect().width,
        dots: getComputedStyle(el, '::after').width,
        border: getComputedStyle(el, '::after').borderBottomStyle
      }));
      expect(result.label).toBe('"fillIn"');
      expect(result.colour).not.toBe('rgba(0, 0, 0, 0)');
      if (id === 'short') {
        expect(result.dots).toBe(before);
        expect(parseFloat(result.dots)).toBe(300);
        expect(result.border).toBe('dotted');
      } else {
        expect(result.width).toBe(id === 'fixed' ? 96 : 128);
      }
    }
  }
  await page.$eval('.akoma-ntoso', el => { el.className = 'akoma-ntoso'; });
  expect(await page.$eval('#filled .akn-fillIn', el => getComputedStyle(el, '::before').content)).toBe('none');
});
