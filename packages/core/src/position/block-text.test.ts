// The block text index: offsets map to (block, offset), a match start on a boundary is in the later block and a match end
// in the earlier, empty blocks take no room, and the answer agrees with a plain scan of the blocks.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { buildBlockTextIndex } from './block-text.ts';

test('an offset is placed in its block; a boundary is the later block for a start and the earlier for an end', () => {
  const index = buildBlockTextIndex(['foo ', 'bar baz']);
  assert.equal(index.text, 'foo bar baz');
  assert.equal(index.count, 2);
  assert.deepEqual(index.locate(4), { block: 1, offset: 0 });
  assert.deepEqual(index.locate(4, true), { block: 0, offset: 4 });
  assert.deepEqual(index.locate(2), { block: 0, offset: 2 });
  assert.deepEqual(index.locate(11), { block: 1, offset: 7 });
  assert.deepEqual(index.locate(0, true), { block: 0, offset: 0 });
});

test('empty blocks take no room and are never answered; an index with no text answers block 0', () => {
  const index = buildBlockTextIndex(['', 'ab', '', 'cd', '']);
  assert.deepEqual(index.locate(0), { block: 1, offset: 0 });
  assert.deepEqual(index.locate(2), { block: 3, offset: 0 });
  assert.deepEqual(index.locate(2, true), { block: 1, offset: 2 });
  assert.deepEqual(index.locate(99), { block: 3, offset: 2 });
  assert.deepEqual(index.locate(-5), { block: 1, offset: 0 });
  assert.deepEqual(buildBlockTextIndex([]).locate(3), { block: 0, offset: 0 });
  assert.deepEqual(buildBlockTextIndex(['', '']).locate(3), { block: 0, offset: 0 });
});

test('every offset agrees with a scan of the blocks', () => {
  const texts = ['one', '', 'two words', 'x', '', '', 'last block here'];
  const index = buildBlockTextIndex(texts);
  for (let at = 0; at < index.text.length; at += 1) {
    let rest = at;
    let block = 0;
    while (rest >= texts[block]!.length) rest -= texts[block++]!.length;
    assert.deepEqual(index.locate(at), { block, offset: rest }, `offset ${at}`);
  }
});
