import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { isApproved, photosFor } from './testimonial-photos.mjs';

const folder = mkdtempSync(join(tmpdir(), 'photos-'));
writeFileSync(join(folder, 'mina.jpg'), Buffer.from([0xff, 0xd8, 1, 2]));
writeFileSync(join(folder, 'lucas.jpg'), 'not a picture');

test('preview: the photos that are there; a missing or wrong file is said and left out', () => {
  const said = [];
  assert.deepEqual(photosFor('preview', folder, false, (l) => said.push(l)), { mina: 'data:image/jpeg;base64,/9gBAg==' });
  assert.equal(said.length, 2);
});

test('production: no photo until the written OKs are there', () => {
  assert.deepEqual(photosFor('production', folder, false), {});
  assert.deepEqual(Object.keys(photosFor('production', folder, true)), ['mina']);
  assert.equal(isApproved('export const TESTIMONIALS_APPROVED = false;'), false);
  assert.equal(isApproved('export const TESTIMONIALS_APPROVED = true;'), true);
});

test('both iPhone build scripts pass them in, for their own channel', () => {
  assert.match(readFileSync('scripts/ios/testflight.sh', 'utf8'), /testimonial-photos\.mjs" "\$LOCKWORDS_UPDATE_CHANNEL"/);
  assert.match(readFileSync('scripts/ota-update.sh', 'utf8'), /testimonial-photos\.mjs" "\$CHANNEL"/);
});

test('no photo of a person is in git: the folder is private and only its name is known here', () => {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8', maxBuffer: 1e8 });
  assert.doesNotMatch(files, /(mina|lucas|sofia)\.jpe?g/i);
});
