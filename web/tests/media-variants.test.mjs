import assert from 'node:assert/strict';
import {test} from 'node:test';
import sharp from 'sharp';

const moduleUnderTest = '../lib/server/media-variants.mjs';
const fixture = (width, height, orientation) => {
  const image = sharp({create: {width, height, channels: 3, background: '#6f2030'}});
  return (orientation ? image.withMetadata({orientation}).withExif({IFD3: {
    GPSLatitudeRef: 'N', GPSLatitude: '30/1 0/1 0/1',
    GPSLongitudeRef: 'E', GPSLongitude: '104/1 0/1 0/1'
  }}) : image).jpeg().toBuffer();
};

test('builds correctly sized WebP images with actual dimensions', async () => {
  const {prepareMediaVariants} = await import(moduleUnderTest);
  const media = await prepareMediaVariants(await fixture(1920, 1080), {id: 'image-1', role: 'cover'});
  assert.deepEqual(media.variants.map(({width,height}) => [width,height]), [[480,270],[960,540],[1600,900]]);
  for (const {body,width,height,contentType} of media.variants) {
    const metadata = await sharp(body).metadata();
    assert.equal(contentType, 'image/webp');
    assert.deepEqual([metadata.width,metadata.height,metadata.format], [width,height,'webp']);
  }
});

test('applies orientation before sizing and strips input metadata including EXIF', async () => {
  const {prepareMediaVariants} = await import(moduleUnderTest);
  const input = await fixture(600, 300, 6);
  assert.equal((await sharp(input).metadata()).orientation, 6);
  assert.ok((await sharp(input).metadata()).exif);
  const media = await prepareMediaVariants(input, {id: 'image-2', role: 'kitchen'});
  assert.deepEqual(media.variants.map(({width,height}) => [width,height]), [[300,600]]);
  const metadata = await sharp(media.variants[0].body).metadata();
  for (const key of ['exif','icc','iptc','xmp','orientation']) assert.equal(metadata[key], undefined);
});

test('retains useful capped resolution without duplicates or upscale', async () => {
  const {prepareMediaVariants} = await import(moduleUnderTest);
  const media = await prepareMediaVariants(await fixture(720, 360), {id: 'image-3', role: 'dish'});
  assert.deepEqual(media.variants.map(({width}) => width), [480,720]);
});

test('creates immutable, nonoverlapping draft/original and published keys', async () => {
  const {prepareMediaVariants, buildMediaDeliveryPlan} = await import(moduleUnderTest);
  const a = await prepareMediaVariants(await fixture(500, 250), {id: 'image-4', role: 'cooking'});
  const same = await prepareMediaVariants(await fixture(500, 250), {id: 'image-4', role: 'cooking'});
  const changed = await prepareMediaVariants(await fixture(500, 260), {id: 'image-4', role: 'cooking'});
  const plan = buildMediaDeliveryPlan(a);
  assert.deepEqual(plan, buildMediaDeliveryPlan(same));
  assert.notEqual(plan.privateOriginalKey, buildMediaDeliveryPlan(changed).privateOriginalKey);
  assert.notEqual(plan.publications[0].publishedKey, buildMediaDeliveryPlan(changed).publications[0].publishedKey);
  assert.match(plan.privateOriginalKey, /^private\/originals\/image-4\/[a-f0-9]{64}\.jpg$/);
  for (const {draftKey,publishedKey} of plan.publications) {
    assert.match(draftKey, /^private\/variants\//);
    assert.match(publishedKey, /^published\/variants\//);
    assert.notEqual(draftKey, publishedKey);
    assert.ok(!publishedKey.includes('originals'));
  }
  assert.equal(JSON.stringify(plan).includes('"body"'), false);
});

test('rejects unsafe identifiers, unrecognized image roles, and non-photo data', async () => {
  const {prepareMediaVariants, mediaRoles} = await import(moduleUnderTest);
  assert.deepEqual(mediaRoles, ['cover','kitchen','surroundings','ingredients','cooking','dish']);
  const image = await fixture(20, 20);
  await assert.rejects(prepareMediaVariants(image, {id: '../x', role: 'cover'}), /identifier/i);
  await assert.rejects(prepareMediaVariants(image, {id: 'x', role: 'original'}), /role/i);
  await assert.rejects(prepareMediaVariants(Buffer.from('not an image'), {id: 'x', role: 'cover'}), /photo/i);
  await assert.rejects(prepareMediaVariants(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"></svg>'), {id: 'x', role: 'cover'}), /photo/i);
  await assert.rejects(prepareMediaVariants(Buffer.alloc(0), {id: 'x', role: 'cover'}), /size/i);
});
